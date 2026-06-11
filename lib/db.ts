import * as SQLite from 'expo-sqlite';
import { Message, Chat, User, Device, MarketplaceListing, LedgerTransaction } from '../types';
import { generateUUID } from './crypto';

let db: SQLite.SQLiteDatabase | null = null;

export function getDB(): SQLite.SQLiteDatabase {
  if (!db) {
    db = SQLite.openDatabaseSync('bchat.db');
  }
  return db;
}

export async function initDatabase(): Promise<void> {
  const database = getDB();

  await database.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id              TEXT PRIMARY KEY,
      username        TEXT NOT NULL,
      email           TEXT DEFAULT '',
      avatar_uri      TEXT,
      bio             TEXT DEFAULT '',
      device_secret   TEXT DEFAULT '',
      public_key      TEXT DEFAULT '',
      created_at      INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS devices (
      id                 TEXT PRIMARY KEY,
      username           TEXT NOT NULL DEFAULT '',
      avatar_uri         TEXT,
      last_seen          INTEGER NOT NULL,
      signal_strength    INTEGER,
      is_trusted         INTEGER DEFAULT 0,
      hop_distance       INTEGER DEFAULT 0,
      public_key         TEXT DEFAULT '',
      trust_score        INTEGER DEFAULT 80,
      relay_success_rate REAL DEFAULT 0.8
    );

    CREATE TABLE IF NOT EXISTS chats (
      id              TEXT PRIMARY KEY,
      peer_device_id  TEXT,
      channel_name    TEXT,
      chat_type       TEXT NOT NULL DEFAULT 'direct',
      last_message    TEXT,
      last_message_at INTEGER,
      unread_count    INTEGER DEFAULT 0,
      created_at      INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS messages (
      id                  TEXT PRIMARY KEY,
      chat_id             TEXT NOT NULL,
      sender_device_id    TEXT NOT NULL,
      origin_device_id    TEXT NOT NULL,
      recipient_device_id TEXT,
      content             TEXT NOT NULL DEFAULT '',
      content_type        TEXT NOT NULL DEFAULT 'text',
      file_uri            TEXT,
      file_name           TEXT,
      file_size           INTEGER,
      timestamp           INTEGER NOT NULL,
      received_at         INTEGER NOT NULL,
      status              TEXT NOT NULL DEFAULT 'pending',
      ttl                 INTEGER NOT NULL DEFAULT 7,
      hop_count           INTEGER NOT NULL DEFAULT 0,
      is_duplicate_flag   INTEGER DEFAULT 0,
      auto_relay          INTEGER DEFAULT 0,
      signature           TEXT,
      FOREIGN KEY(chat_id) REFERENCES chats(id)
    );

    CREATE INDEX IF NOT EXISTS idx_messages_chat_id  ON messages(chat_id);
    CREATE INDEX IF NOT EXISTS idx_messages_timestamp ON messages(timestamp);
    CREATE INDEX IF NOT EXISTS idx_messages_status    ON messages(status);
    CREATE INDEX IF NOT EXISTS idx_messages_recipient ON messages(recipient_device_id);

    CREATE TABLE IF NOT EXISTS message_relays (
      id          TEXT PRIMARY KEY,
      message_id  TEXT NOT NULL,
      relayed_by  TEXT NOT NULL,
      relayed_to  TEXT NOT NULL,
      relayed_at  INTEGER NOT NULL,
      hop_number  INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS marketplace_items (
      id               TEXT PRIMARY KEY,
      seller_device_id TEXT NOT NULL,
      title            TEXT NOT NULL,
      description      TEXT DEFAULT '',
      price            TEXT DEFAULT 'free',
      item_type        TEXT NOT NULL DEFAULT 'goods',
      file_uri         TEXT,
      file_name        TEXT,
      file_size        INTEGER,
      image_uri        TEXT,
      tags             TEXT DEFAULT '[]',
      created_at       INTEGER NOT NULL,
      updated_at       INTEGER NOT NULL DEFAULT 0,
      expires_at       INTEGER,
      hop_count        INTEGER DEFAULT 0,
      origin_device_id TEXT NOT NULL,
      is_local         INTEGER DEFAULT 0,
      version          INTEGER DEFAULT 1,
      contact_info     TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_marketplace_created ON marketplace_items(created_at DESC);

    CREATE TABLE IF NOT EXISTS user_prefs (
      key   TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ledger_transactions (
      id                 TEXT PRIMARY KEY,
      sender_device_id   TEXT NOT NULL,
      receiver_device_id TEXT NOT NULL,
      amount             TEXT NOT NULL,
      currency           TEXT DEFAULT 'mesh-coin',
      description        TEXT DEFAULT '',
      status             TEXT NOT NULL DEFAULT 'pending',
      timestamp          INTEGER NOT NULL,
      signature          TEXT,
      synced             INTEGER DEFAULT 0
    );
  `);

  // Run migrations for existing DBs (add columns if they don't exist)
  try {
    await database.execAsync(`ALTER TABLE messages ADD COLUMN recipient_device_id TEXT;`);
  } catch { /* already exists */ }
  try {
    await database.execAsync(`ALTER TABLE users ADD COLUMN device_secret TEXT DEFAULT '';`);
  } catch { /* already exists */ }
  try {
    await database.execAsync(`ALTER TABLE devices ADD COLUMN trust_score INTEGER DEFAULT 80;`);
  } catch { /* already exists */ }
  try {
    await database.execAsync(`ALTER TABLE devices ADD COLUMN relay_success_rate REAL DEFAULT 0.8;`);
  } catch { /* already exists */ }
  try {
    await database.execAsync(`ALTER TABLE marketplace_items ADD COLUMN contact_info TEXT;`);
  } catch { /* already exists */ }
  try {
    await database.execAsync(`ALTER TABLE users ADD COLUMN is_visible INTEGER DEFAULT 1;`);
  } catch { /* already exists */ }
  try {
    await database.execAsync(`ALTER TABLE users ADD COLUMN is_broadcasting INTEGER DEFAULT 1;`);
  } catch { /* already exists */ }
  try {
    await database.execAsync(`ALTER TABLE marketplace_items ADD COLUMN version INTEGER DEFAULT 1;`);
  } catch { /* already exists */ }
  try {
    await database.execAsync(`ALTER TABLE marketplace_items ADD COLUMN updated_at INTEGER NOT NULL DEFAULT 0;`);
  } catch { /* already exists */ }
}

// ─── Users ───────────────────────────────────────────────────────────────────

export async function getUser(): Promise<User | null> {
  const row = await getDB().getFirstAsync<User>('SELECT * FROM users LIMIT 1');
  return row || null;
}

export async function saveUser(user: User): Promise<void> {
  await getDB().runAsync(
    `INSERT OR REPLACE INTO users
     (id, username, email, avatar_uri, bio, device_secret, public_key, created_at)
     VALUES (?,?,?,?,?,?,?,?)`,
    [user.id, user.username, user.email, user.avatar_uri, user.bio,
     user.device_secret, user.public_key, user.created_at]
  );
}

export async function updateUserProfile(
  id: string, username: string, email: string, bio: string, avatar_uri: string | null
): Promise<void> {
  await getDB().runAsync(
    `UPDATE users SET username=?, email=?, bio=?, avatar_uri=? WHERE id=?`,
    [username, email, bio, avatar_uri, id]
  );
}

// ─── Device ID persistence ────────────────────────────────────────────────────

export async function getPersistedDeviceId(): Promise<string | null> {
  try {
    const row = await getDB().getFirstAsync<{ id: string }>('SELECT id FROM users LIMIT 1');
    return row?.id ?? null;
  } catch { return null; }
}

export async function persistDeviceId(_id: string): Promise<void> {
  // No-op until full user record is saved via saveUser()
}

// ─── Devices ─────────────────────────────────────────────────────────────────

export async function upsertDevice(device: Device): Promise<void> {
  await getDB().runAsync(
    `INSERT OR REPLACE INTO devices
     (id, username, avatar_uri, last_seen, signal_strength, is_trusted,
      hop_distance, public_key, trust_score, relay_success_rate)
     VALUES (?,?,?,?,?,?,?,?,?,?)`,
    [device.id, device.username, device.avatar_uri, device.last_seen,
     device.signal_strength, device.is_trusted ? 1 : 0,
     device.hop_distance, device.public_key,
     device.trust_score ?? 80, device.relay_success_rate ?? 0.8]
  );
}

export async function getDevice(id: string): Promise<Device | null> {
  const row = await getDB().getFirstAsync<any>(`SELECT * FROM devices WHERE id=?`, [id]);
  if (!row) return null;
  return { ...row, is_trusted: row.is_trusted === 1 };
}

export async function getAllDevices(): Promise<Device[]> {
  const rows = await getDB().getAllAsync<any>(`SELECT * FROM devices ORDER BY last_seen DESC`);
  return rows.map(r => ({ ...r, is_trusted: r.is_trusted === 1 }));
}

// ─── Chats ────────────────────────────────────────────────────────────────────

export async function getOrCreateChat(
  peerDeviceId: string | null,
  channelName: string | null,
  chatType: 'direct' | 'channel',
  chatId?: string
): Promise<Chat> {
  const db = getDB();

  if (chatType === 'direct' && peerDeviceId) {
    const existing = await db.getFirstAsync<Chat>(
      `SELECT * FROM chats WHERE peer_device_id=? AND chat_type='direct'`, [peerDeviceId]
    );
    if (existing) return existing;
  } else if (chatType === 'channel' && channelName) {
    const existing = await db.getFirstAsync<Chat>(
      `SELECT * FROM chats WHERE channel_name=? AND chat_type='channel'`, [channelName]
    );
    if (existing) return existing;
  }

  const id = chatId || generateUUID();
  const now = Date.now();
  await db.runAsync(
    `INSERT INTO chats (id, peer_device_id, channel_name, chat_type, unread_count, created_at)
     VALUES (?,?,?,?,0,?)`,
    [id, peerDeviceId, channelName, chatType, now]
  );
  return { id, peer_device_id: peerDeviceId, channel_name: channelName,
           chat_type: chatType, last_message: null, last_message_at: null,
           unread_count: 0, created_at: now };
}

export async function getAllChats(): Promise<Chat[]> {
  return getDB().getAllAsync<Chat>(
    `SELECT * FROM chats ORDER BY last_message_at DESC NULLS LAST`
  );
}

export async function updateChatLastMessage(
  chatId: string, lastMessage: string, timestamp: number
): Promise<void> {
  await getDB().runAsync(
    `UPDATE chats SET last_message=?, last_message_at=? WHERE id=?`,
    [lastMessage, timestamp, chatId]
  );
}

export async function incrementUnread(chatId: string): Promise<void> {
  await getDB().runAsync(
    `UPDATE chats SET unread_count = unread_count + 1 WHERE id=?`, [chatId]
  );
}

export async function markChatRead(chatId: string): Promise<void> {
  await getDB().runAsync(`UPDATE chats SET unread_count=0 WHERE id=?`, [chatId]);
}

// ─── Messages ────────────────────────────────────────────────────────────────

export async function insertMessage(message: Message): Promise<void> {
  await getDB().runAsync(
    `INSERT OR IGNORE INTO messages
     (id, chat_id, sender_device_id, origin_device_id, recipient_device_id,
      content, content_type, file_uri, file_name, file_size, timestamp,
      received_at, status, ttl, hop_count, is_duplicate_flag, auto_relay, signature)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [message.id, message.chat_id, message.sender_device_id, message.origin_device_id,
     message.recipient_device_id, message.content, message.content_type,
     message.file_uri, message.file_name, message.file_size, message.timestamp,
     message.received_at, message.status, message.ttl, message.hop_count,
     message.is_duplicate_flag ? 1 : 0, message.auto_relay ? 1 : 0, message.signature]
  );
}

export async function getMessages(chatId: string, limit = 60, offset = 0): Promise<Message[]> {
  const rows = await getDB().getAllAsync<any>(
    `SELECT * FROM messages WHERE chat_id=? AND is_duplicate_flag=0
     ORDER BY timestamp ASC LIMIT ? OFFSET ?`,
    [chatId, limit, offset]
  );
  return rows.map(r => ({
    ...r,
    is_duplicate_flag: r.is_duplicate_flag === 1,
    auto_relay: r.auto_relay === 1,
  }));
}

export async function updateMessageStatus(id: string, status: Message['status']): Promise<void> {
  await getDB().runAsync(`UPDATE messages SET status=? WHERE id=?`, [status, id]);
}

export async function isMessageSeen(id: string): Promise<boolean> {
  const row = await getDB().getFirstAsync<{ id: string }>(
    `SELECT id FROM messages WHERE id=? LIMIT 1`, [id]
  );
  return !!row;
}

export async function getPendingOutboxMessages(recipientId?: string): Promise<Message[]> {
  const rows = await getDB().getAllAsync<any>(
    `SELECT * FROM messages
     WHERE (status='pending' OR status='sent')
     AND (recipient_device_id=? OR auto_relay=1)
     ORDER BY timestamp ASC LIMIT 50`,
    [recipientId ?? '']
  );
  return rows.map(r => ({
    ...r,
    is_duplicate_flag: r.is_duplicate_flag === 1,
    auto_relay: r.auto_relay === 1,
  }));
}

// ─── Relays ──────────────────────────────────────────────────────────────────

export async function insertMessageRelay(
  id: string, messageId: string, relayedBy: string,
  relayedTo: string, hopNumber: number
): Promise<void> {
  const now = Date.now();
  await getDB().runAsync(
    `INSERT OR IGNORE INTO message_relays
     (id, message_id, relayed_by, relayed_to, relayed_at, hop_number)
     VALUES (?,?,?,?,?,?)`,
    [id, messageId, relayedBy, relayedTo, now, hopNumber]
  );
}

// ─── Marketplace ─────────────────────────────────────────────────────────────

export async function upsertMarketplaceListing(listing: MarketplaceListing): Promise<void> {
  await getDB().runAsync(
    `INSERT OR REPLACE INTO marketplace_items
     (id, seller_device_id, title, description, price, item_type, file_uri,
      file_name, file_size, image_uri, tags, created_at, updated_at, expires_at,
      hop_count, origin_device_id, is_local, version, contact_info)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [listing.id, listing.seller_device_id, listing.title, listing.description,
     listing.price, listing.item_type, listing.file_uri, listing.file_name,
     listing.file_size, listing.image_uri, JSON.stringify(listing.tags),
     listing.created_at, listing.updated_at ?? Date.now(), listing.expires_at,
     listing.hop_count, listing.origin_device_id, listing.is_local ? 1 : 0,
     listing.version ?? 1, listing.contact_info]
  );
}

export async function getAllListings(): Promise<MarketplaceListing[]> {
  const rows = await getDB().getAllAsync<any>(
    `SELECT * FROM marketplace_items ORDER BY created_at DESC`
  );
  return rows.map(r => ({
    ...r,
    tags: JSON.parse(r.tags || '[]'),
    is_local: r.is_local === 1,
  }));
}

export async function getListingById(id: string): Promise<MarketplaceListing | null> {
  const row = await getDB().getFirstAsync<any>(
    `SELECT * FROM marketplace_items WHERE id=?`, [id]
  );
  if (!row) return null;
  return { ...row, tags: JSON.parse(row.tags || '[]'), is_local: row.is_local === 1 };
}

export async function deleteListingById(id: string): Promise<void> {
  await getDB().runAsync(`DELETE FROM marketplace_items WHERE id=?`, [id]);
}

// ─── Ledger ──────────────────────────────────────────────────────────────────

export async function insertLedgerTransaction(tx: LedgerTransaction): Promise<void> {
  await getDB().runAsync(
    `INSERT OR IGNORE INTO ledger_transactions
     (id, sender_device_id, receiver_device_id, amount, currency,
      description, status, timestamp, signature, synced)
     VALUES (?,?,?,?,?,?,?,?,?,?)`,
    [tx.id, tx.sender_device_id, tx.receiver_device_id, tx.amount,
     tx.currency, tx.description, tx.status, tx.timestamp,
     tx.signature, tx.synced ? 1 : 0]
  );
}

export async function getAllTransactions(): Promise<LedgerTransaction[]> {
  const rows = await getDB().getAllAsync<any>(
    `SELECT * FROM ledger_transactions ORDER BY timestamp DESC`
  );
  return rows.map(r => ({ ...r, synced: r.synced === 1 }));
}
