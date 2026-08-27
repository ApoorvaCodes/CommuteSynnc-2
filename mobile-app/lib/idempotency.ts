/**
 * Idempotency Key Generator
 *
 * Per Section 13.4:
 *  "All write operations from mobile clients must be idempotent.
 *   The client generates a unique Idempotency-Key header (UUID v4)
 *   for every mutation request."
 */
function generateFallbackUUID() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

/**
 * Generate a new idempotency key for a write operation.
 * Each key is unique and should be used exactly once per mutation.
 */
export function generateIdempotencyKey(): string {
  return generateFallbackUUID();
}

/**
 * Generate a deterministic idempotency key for retrying the same operation.
 * If the caller already has a key from a previous attempt, reuse it.
 */
export function getOrCreateIdempotencyKey(existingKey?: string): string {
  return existingKey ?? generateIdempotencyKey();
}
