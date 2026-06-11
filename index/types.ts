// ─────────────────────────────────────────────
// CORE ENTITY TYPES
// ─────────────────────────────────────────────

export interface User {
  id: string;
  username: string;
  email: string;
  avatar_uri: string | null;
  bio: string;
  device_secret: string;   // replaces private_key for prototype signing
  public_key: string;      // derived fingerprint, shareable
  created_at: number;
}

export interface Device {
  id: string;
  username: string;
  avatar_uri: string | null;
  last_seen: number;
  signal_strength: number | null;
  is_trusted: boolean;
  hop_distance: number;
  public_key: string;
  trust_score: number;        // 0-100, calculated from relay reliability
  relay_success_rate: number; // 0.0 – 1.0
}

export interface Chat {
  id: string;
  peer_device_id: string | null;
  channel_name: string | null;
  chat_type: 'direct' | 'channel';
  last_message: string | null;
  last_message_at: number | null;
  unread_count: number;
  created_at: number;
  peer?: Device;
}

export interface Channel {
  id: string;
  name: string;            // e.g. "#venue-announcements"
  member_count: number;
  created_at: number;
  last_activity: number;
  is_subscribed: boolean;
}

// ─────────────────────────────────────────────
// MESSAGE TYPES
// ─────────────────────────────────────────────

export type MessageStatus =
  | 'pending'
  | 'sent'
  | 'delivered'
  | 'relayed'
  | 'seen'
  | 'failed';

export type MessageContentType =
  | 'text'
  | 'file'
  | 'image'
  | 'listing'
  | 'ledger';

export interface Message {
  id: string;
  chat_id: string;
  sender_device_id: string;
  origin_device_id: string;
  recipient_device_id: string | null;   // ADDED – required for direct delivery + receipts
  content: string;
  content_type: MessageContentType;
  file_uri: string | null;
  file_name: string | null;
  file_size: number | null;
  timestamp: number;
  received_at: number;
  status: MessageStatus;
  ttl: number;
  hop_count: number;
  is_duplicate_flag: boolean;
  auto_relay: boolean;
  signature: string | null;
  // NOTE: encryption_key removed – content obfuscation handled at packet level
}

// ─────────────────────────────────────────────
// SPLIT MESH PACKET TYPES  (union discriminated by packet_type)
// ─────────────────────────────────────────────

interface BasePacket {
  id: string;
  origin_device_id: string;
  sender_device_id: string;
  timestamp: number;
  ttl: number;
  hop_count: number;
  signature: string | null;
}

export interface MessagePacket extends BasePacket {
  packet_type: 'message';
  recipient_device_id: string | null;
  channel_name: string | null;
  content: string;
  content_type: MessageContentType;
  file_name: string | null;
  file_size: number | null;
  auto_relay: boolean;
}

export interface ListingPacket extends BasePacket {
  packet_type: 'listing';
  content: string;   // JSON-serialised MarketplaceListing
}

export interface ReceiptPacket extends BasePacket {
  packet_type: 'delivery_receipt';
  recipient_device_id: string;
  content: string;   // JSON: { message_id, delivered_at }
}

export interface DeviceInfoPacket extends BasePacket {
  packet_type: 'device_info';
  content: string;   // JSON: { username, avatar_uri, public_key }
}

export interface LedgerPacket extends BasePacket {
  packet_type: 'ledger';
  recipient_device_id: string;
  content: string;   // JSON-serialised LedgerTransaction
}

/** Union of all packet types – used everywhere packets are handled */
export type MeshPacket =
  | MessagePacket
  | ListingPacket
  | ReceiptPacket
  | DeviceInfoPacket
  | LedgerPacket;

// ─────────────────────────────────────────────
// MARKETPLACE
// ─────────────────────────────────────────────

export interface MarketplaceListing {
  id: string;
  seller_device_id: string;
  title: string;
  description: string;
  price: string;
  item_type: 'file' | 'service' | 'goods';
  file_uri: string | null;
  file_name: string | null;
  file_size: number | null;
  image_uri: string | null;
  tags: string[];
  created_at: number;
  updated_at: number;          // ADDED – for last-write-wins conflict resolution
  expires_at: number | null;
  hop_count: number;
  origin_device_id: string;
  is_local: boolean;
  version: number;             // ADDED – increment on every edit
  contact_info: string | null; // ADDED – seller contact detail (mesh handle, signal, etc.)
  seller?: Device;
}

// ─────────────────────────────────────────────
// LEDGER
// ─────────────────────────────────────────────

export interface LedgerTransaction {
  id: string;
  sender_device_id: string;
  receiver_device_id: string;
  amount: string;
  currency: string;
  description: string;
  status: 'pending' | 'confirmed' | 'disputed';
  timestamp: number;
  signature: string | null;
  synced: boolean;
}

// ─────────────────────────────────────────────
// PEER / CONNECTION
// ─────────────────────────────────────────────

export interface Peer {
  device_id: string;
  username: string;
  avatar_uri: string | null;
  signal_strength: number | null;
  hop_distance: number;
  connection_type: 'nearby' | 'ble' | 'unknown';
  is_connected: boolean;
  last_seen: number;
  public_key: string | null;
}

// ─────────────────────────────────────────────
// STORE-AND-FORWARD
// ─────────────────────────────────────────────

export interface QueuedMessage {
  packet: MeshPacket;
  recipient_device_id: string | null;
  queued_at: number;
  attempts: number;
}

// ─────────────────────────────────────────────
// BLE CHUNKING
// ─────────────────────────────────────────────

export interface BleChunk {
  message_id: string;
  seq_num: number;
  total_chunks: number;
  is_final: boolean;
  payload: string;
}

// ─────────────────────────────────────────────
// RECEIPTS
// ─────────────────────────────────────────────

export interface DeliveryReceipt {
  message_id: string;
  origin_device_id: string;    // ADDED – so receipt can be routed back to origin
  recipient_device_id: string;
  delivered_at: number;
  hop_count: number;
}

// ─────────────────────────────────────────────
// MESH METRICS  (for hackathon demo dashboard)
// ─────────────────────────────────────────────

export interface MeshMetrics {
  messages_relayed: number;
  peers_discovered: number;
  listings_shared: number;
  bytes_forwarded: number;
  uptime_ms: number;
}

// ─────────────────────────────────────────────
// TRUST / REPUTATION
// ─────────────────────────────────────────────

export interface TrustScore {
  device_id: string;
  score: number;            // 0–100
  relay_attempts: number;
  relay_successes: number;
  last_calculated: number;
}