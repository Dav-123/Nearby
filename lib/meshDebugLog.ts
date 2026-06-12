/**
 * meshDebugLog
 *
 * A tiny in-memory pub/sub log used purely for on-device debugging of the
 * mesh + BLE layers. meshService / bleService push short status lines here;
 * the Discover Nearby screen subscribes and renders them live, so you can
 * SEE what's happening on each phone during a demo without a cable + Metro.
 */

export type MeshDebugEntry = {
  ts: number;
  tag: 'nearby' | 'ble' | 'gossip' | 'system';
  message: string;
};

const MAX_ENTRIES = 200;

let entries: MeshDebugEntry[] = [];
const listeners = new Set<(entries: MeshDebugEntry[]) => void>();

export function pushDebugLog(tag: MeshDebugEntry['tag'], message: string): void {
  entries = [{ ts: Date.now(), tag, message }, ...entries].slice(0, MAX_ENTRIES);
  listeners.forEach((fn) => {
    try { fn(entries); } catch {}
  });
}

export function getDebugLog(): MeshDebugEntry[] {
  return entries;
}

export function subscribeDebugLog(fn: (entries: MeshDebugEntry[]) => void): () => void {
  listeners.add(fn);
  fn(entries);
  return () => listeners.delete(fn);
}

export function clearDebugLog(): void {
  entries = [];
  listeners.forEach((fn) => {
    try { fn(entries); } catch {}
  });
}
