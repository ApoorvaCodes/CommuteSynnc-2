/**
 * Network Connectivity Monitor
 *
 * Per Section 5.3:
 *  "Indian mobile networks exhibit high latency (200–800ms on 3G),
 *   frequent packet loss, and intermittent connectivity."
 *
 * This module provides reactive connectivity state for the entire app.
 */
import NetInfo, { NetInfoState } from '@react-native-community/netinfo';

type ConnectivityListener = (isConnected: boolean) => void;

let isConnected = true;
const listeners: Set<ConnectivityListener> = new Set();

/**
 * Initialize the network monitor. Call once at app startup.
 */
export function initNetworkMonitor(): () => void {
  const unsubscribe = NetInfo.addEventListener((state: NetInfoState) => {
    const newConnected = state.isConnected ?? false;
    if (newConnected !== isConnected) {
      isConnected = newConnected;
      listeners.forEach((fn) => fn(isConnected));
    }
  });

  return unsubscribe;
}

/**
 * Get current connectivity status.
 */
export function getIsConnected(): boolean {
  return isConnected;
}

/**
 * Subscribe to connectivity changes.
 * Returns an unsubscribe function.
 */
export function onConnectivityChange(listener: ConnectivityListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
