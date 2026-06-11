import { getDB } from './db';
import { generateUUID } from './crypto';

export type FlagReason =
  | 'spam'
  | 'inappropriate_content'
  | 'malicious_relay'
  | 'fake_identity'
  | 'harassment';

export interface FlagRecord {
  id: string;
  flagged_device_id: string;
  flagged_by_device_id: string;
  reason: FlagReason;
  description: string;
  timestamp: number;
  message_id: string | null;
}

// ─── DB Init (called from db.ts initDatabase) ─────────────────────────────────

export async function initFlagTable(): Promise<void> {
  const db = getDB();
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS node_flags (
      id                   TEXT PRIMARY KEY,
      flagged_device_id    TEXT NOT NULL,
      flagged_by_device_id TEXT NOT NULL,
      reason               TEXT NOT NULL,
      description          TEXT DEFAULT '',
      timestamp            INTEGER NOT NULL,
      message_id           TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_flags_device ON node_flags(flagged_device_id);
  `);
}

// ─── Flag a node ──────────────────────────────────────────────────────────────

export async function flagNode(params: {
  flaggedDeviceId:   string;
  flaggedByDeviceId: string;
  reason:            FlagReason;
  description:       string;
  messageId?:        string;
}): Promise<void> {
  const db    = getDB();
  const now   = Date.now();
  const flagId = generateUUID();

  // 1. Record the flag
  await db.runAsync(
    `INSERT OR IGNORE INTO node_flags
     (id, flagged_device_id, flagged_by_device_id, reason, description, timestamp, message_id)
     VALUES (?,?,?,?,?,?,?)`,
    [flagId, params.flaggedDeviceId, params.flaggedByDeviceId,
     params.reason, params.description, now, params.messageId ?? null]
  );

  // 2. Count total flags against this device
  const row = await db.getFirstAsync<{ cnt: number }>(
    `SELECT COUNT(*) as cnt FROM node_flags WHERE flagged_device_id=?`,
    [params.flaggedDeviceId]
  );
  const totalFlags = row?.cnt ?? 1;

  // 3. Decrease trust_score (−20 per flag, floor 0)
  const penalty     = Math.min(totalFlags * 20, 100);
  const newScore    = Math.max(100 - penalty, 0);
  const relayRate   = newScore / 100;

  await db.runAsync(
    `UPDATE devices SET trust_score=?, relay_success_rate=? WHERE id=?`,
    [newScore, relayRate, params.flaggedDeviceId]
  );
}

// ─── Check if a device should be relayed to ──────────────────────────────────

export async function getDeviceTrustScore(deviceId: string): Promise<number> {
  const db  = getDB();
  const row = await db.getFirstAsync<{ trust_score: number }>(
    `SELECT trust_score FROM devices WHERE id=?`, [deviceId]
  );
  return row?.trust_score ?? 80;
}

export async function isDeviceBlacklisted(deviceId: string): Promise<boolean> {
  const score = await getDeviceTrustScore(deviceId);
  return score < 20;
}

export async function shouldDeprioritiseRelay(deviceId: string): Promise<boolean> {
  const score = await getDeviceTrustScore(deviceId);
  return score < 40;
}

// ─── Get all flags ────────────────────────────────────────────────────────────

export async function getFlagsForDevice(deviceId: string): Promise<FlagRecord[]> {
  const db = getDB();
  return db.getAllAsync<FlagRecord>(
    `SELECT * FROM node_flags WHERE flagged_device_id=? ORDER BY timestamp DESC`,
    [deviceId]
  );
}

export async function getAllFlags(): Promise<FlagRecord[]> {
  const db = getDB();
  return db.getAllAsync<FlagRecord>(
    `SELECT * FROM node_flags ORDER BY timestamp DESC LIMIT 200`
  );
}
