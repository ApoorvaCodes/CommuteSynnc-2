/**
 * Offline Sync Manager — Write-Ahead Log (WAL)
 *
 * Per Section 5.1 and 5.5:
 *  - Mutations queued in local write-ahead log when offline
 *  - On reconnect: replay queued mutations with idempotency keys
 *  - Server-wins conflict resolution with client notification
 *  - Exponential backoff with jitter for retries
 *
 * Client-Side Sync Flow on Reconnect (Section 5.5):
 *  1. Read local WAL (pending mutations)
 *  2. For each pending mutation (in order):
 *     - Send to server with Idempotency-Key + entity version
 *     - 200 OK → mark as synced, update local cache
 *     - 409 Conflict → discard mutation, update local with server state, show notification
 *     - 5xx / timeout → keep in WAL, retry next cycle
 *  3. After WAL drained: pull latest state to refresh all caches
 */
import { appStorage } from './storage';
import { getIsConnected, onConnectivityChange } from './networkMonitor';

const WAL_STORAGE_KEY = 'commutesync_wal';

export interface WalEntry {
  id: string;
  type: 'schedule_create' | 'schedule_update' | 'schedule_delete' | 'ride_confirm' | 'ride_cancel' | 'instant_booking_create' | 'instant_booking_cancel';
  idempotencyKey: string;
  payload: Record<string, unknown>;
  entityVersion?: number;
  createdAt: string;
  retryCount: number;
}

type SyncCallback = (entry: WalEntry, result: 'synced' | 'conflict' | 'error') => void;
type ConflictHandler = (entry: WalEntry, serverState: unknown) => void;

let syncCallbacks: SyncCallback[] = [];
let conflictHandlers: ConflictHandler[] = [];
let isSyncing = false;

/**
 * Add a mutation to the WAL for deferred sync.
 */
export async function addToWal(entry: WalEntry): Promise<void> {
  const wal = await getWal();
  wal.push(entry);
  await appStorage.set(WAL_STORAGE_KEY, wal);
}

/**
 * Get all pending WAL entries.
 */
export async function getWal(): Promise<WalEntry[]> {
  return (await appStorage.get<WalEntry[]>(WAL_STORAGE_KEY)) ?? [];
}

/**
 * Remove a processed entry from the WAL.
 */
async function removeFromWal(entryId: string): Promise<void> {
  const wal = await getWal();
  const filtered = wal.filter((e) => e.id !== entryId);
  await appStorage.set(WAL_STORAGE_KEY, filtered);
}

/**
 * Update a WAL entry (e.g., increment retry count).
 */
async function updateWalEntry(entryId: string, updates: Partial<WalEntry>): Promise<void> {
  const wal = await getWal();
  const idx = wal.findIndex((e) => e.id === entryId);
  if (idx >= 0) {
    wal[idx] = { ...wal[idx], ...updates };
    await appStorage.set(WAL_STORAGE_KEY, wal);
  }
}

/**
 * Calculate exponential backoff with jitter.
 * Formula: min(base * 2^attempt + random_jitter, max_delay)
 */
function backoffMs(retryCount: number): number {
  const base = 1000;
  const maxDelay = 30000;
  const exponential = base * Math.pow(2, retryCount);
  const jitter = Math.random() * 1000;
  return Math.min(exponential + jitter, maxDelay);
}

/**
 * Process all pending WAL entries. Called when connectivity is restored.
 * Implements the sync flow from Section 5.5.
 */
export async function processPendingSync(
  executeMutation: (entry: WalEntry) => Promise<{ status: number; data?: unknown }>
): Promise<void> {
  if (isSyncing) return;
  if (!getIsConnected()) return;

  isSyncing = true;

  try {
    const wal = await getWal();
    if (wal.length === 0) return;

    for (const entry of wal) {
      try {
        const result = await executeMutation(entry);

        if (result.status >= 200 && result.status < 300) {
          // Success — remove from WAL
          await removeFromWal(entry.id);
          syncCallbacks.forEach((cb) => cb(entry, 'synced'));
        } else if (result.status === 409) {
          // Conflict — server-wins, discard mutation
          await removeFromWal(entry.id);
          conflictHandlers.forEach((h) => h(entry, result.data));
          syncCallbacks.forEach((cb) => cb(entry, 'conflict'));
        } else {
          // Server error — keep in WAL for retry
          await updateWalEntry(entry.id, {
            retryCount: entry.retryCount + 1,
          });
          syncCallbacks.forEach((cb) => cb(entry, 'error'));
        }
      } catch {
        // Network error — keep in WAL
        await updateWalEntry(entry.id, {
          retryCount: entry.retryCount + 1,
        });
        syncCallbacks.forEach((cb) => cb(entry, 'error'));
      }
    }
  } finally {
    isSyncing = false;
  }
}

/**
 * Register a callback for sync results.
 */
export function onSyncResult(callback: SyncCallback): () => void {
  syncCallbacks.push(callback);
  return () => {
    syncCallbacks = syncCallbacks.filter((cb) => cb !== callback);
  };
}

/**
 * Register a handler for conflict resolution.
 */
export function onConflict(handler: ConflictHandler): () => void {
  conflictHandlers.push(handler);
  return () => {
    conflictHandlers = conflictHandlers.filter((h) => h !== handler);
  };
}

/**
 * Initialize auto-sync: process WAL when connectivity is restored.
 */
export function initAutoSync(
  executeMutation: (entry: WalEntry) => Promise<{ status: number; data?: unknown }>
): () => void {
  return onConnectivityChange((connected) => {
    if (connected) {
      processPendingSync(executeMutation);
    }
  });
}

/**
 * Get the count of pending mutations.
 */
export async function getPendingCount(): Promise<number> {
  const wal = await getWal();
  return wal.length;
}
