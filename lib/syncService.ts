import * as Network from 'expo-network';
import { getDB } from './db';

let backendUrl = '';
let isSyncing  = false;

export function initSyncService(url: string) {
  backendUrl = url;
}

export async function isOnline(): Promise<boolean> {
  try {
    const state = await Network.getNetworkStateAsync();
    return !!(state.isConnected && state.isInternetReachable);
  } catch { return false; }
}

// ─── Main sync entry point ────────────────────────────────────────────────────

export async function syncAll(): Promise<{ ok: boolean; detail: string }> {
  if (isSyncing) return { ok: false, detail: 'sync already in progress' };
  if (!backendUrl) return { ok: false, detail: 'no backend URL configured' };

  const online = await isOnline();
  if (!online) return { ok: false, detail: 'no internet connection' };

  isSyncing = true;
  let synced = 0;
  let errors = 0;

  try {
    synced += await _syncLedger();
    synced += await _syncListings();
  } catch (e) {
    errors++;
    console.warn('[Sync] error:', e);
  } finally {
    isSyncing = false;
  }

  return {
    ok:     errors === 0,
    detail: `synced ${synced} record${synced !== 1 ? 's' : ''}, ${errors} error${errors !== 1 ? 's' : ''}`,
  };
}

// ─── Ledger sync ──────────────────────────────────────────────────────────────

async function _syncLedger(): Promise<number> {
  const db   = getDB();
  const rows = await db.getAllAsync<any>(
    `SELECT * FROM ledger_transactions WHERE synced=0 ORDER BY timestamp ASC LIMIT 50`
  );
  if (rows.length === 0) return 0;

  let count = 0;
  for (const tx of rows) {
    const ok = await _post('/ledger/transactions', tx);
    if (ok) {
      await db.runAsync(`UPDATE ledger_transactions SET synced=1 WHERE id=?`, [tx.id]);
      count++;
    }
  }
  return count;
}

// ─── Marketplace sync ─────────────────────────────────────────────────────────

async function _syncListings(): Promise<number> {
  const db   = getDB();
  // Only sync our own local listings
  const rows = await db.getAllAsync<any>(
    `SELECT * FROM marketplace_items WHERE is_local=1 ORDER BY created_at DESC LIMIT 30`
  );
  if (rows.length === 0) return 0;

  let count = 0;
  for (const item of rows) {
    const parsed = { ...item, tags: JSON.parse(item.tags || '[]') };
    const ok = await _post('/marketplace/listings', parsed);
    if (ok) count++;
  }
  return count;
}

// ─── HTTP helper ──────────────────────────────────────────────────────────────

async function _post(path: string, body: object): Promise<boolean> {
  try {
    const res = await fetch(`${backendUrl}${path}`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify(body),
      signal:  AbortSignal.timeout(8000),
    });
    return res.ok;
  } catch (e) {
    console.warn('[Sync] POST failed:', path, (e as any)?.message);
    return false;
  }
}
