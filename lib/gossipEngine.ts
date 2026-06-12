/**
 * gossipEngine.ts
 *
 * FIXES applied:
 *  1. handleMessage: upsertDevice now stores the REAL username/avatar from
 *     the Peer store rather than falling back to the raw device_id string.
 *  2. handleDeviceInfo: after saving to SQLite, calls the new onEnrichPeer
 *     callback so the live in-memory peer list in meshStore is updated too
 *     (username + avatar_uri appear in the UI without a restart).
 *  3. buildDeviceInfoPacket exported so meshService can call it right after
 *     a peer connects.
 */

import {
  MeshPacket, MessagePacket, ListingPacket, ReceiptPacket,
  DeviceInfoPacket, LedgerPacket,
  Message, MarketplaceListing, LedgerTransaction,
} from '../types';
import {
  isMessageSeen, insertMessage, insertMessageRelay,
  updateChatLastMessage, incrementUnread, getOrCreateChat,
  upsertDevice, upsertMarketplaceListing, insertLedgerTransaction,
  updateMessageStatus, getDevice,
} from './db';
import { generateUUID } from './crypto';
import { DEFAULT_TTL, BROADCAST_TTL, MAX_SEEN_CACHE_SIZE } from '../constants/Mesh';

// ─── In-memory dedup cache ────────────────────────────────────────────────────
const seenMessageCache = new Set<string>();
const bleChunkBuffers  = new Map<string, Map<number, string>>();
const bleChunkMeta     = new Map<string, { total: number; timer: ReturnType<typeof setTimeout> }>();

type OnRelayCallback      = (packet: MeshPacket, excludePeerId?: string) => void;
type OnChatUpdateCallback = (chatId: string) => void;
type OnListingCallback    = (listing: MarketplaceListing) => void;
type OnEnrichPeerCallback = (deviceId: string, patch: { username?: string; avatar_uri?: string | null; public_key?: string }) => void;

let onRelayCallback:      OnRelayCallback      | null = null;
let onChatUpdateCallback: OnChatUpdateCallback | null = null;
let onListingCallback:    OnListingCallback    | null = null;
let onEnrichPeerCallback: OnEnrichPeerCallback | null = null;  // FIX: new callback
let localDeviceId = '';

// ─── Init ─────────────────────────────────────────────────────────────────────

export function initGossipEngine(
  deviceId: string,
  onRelay: OnRelayCallback,
  onChatUpdate: OnChatUpdateCallback,
  onListing: OnListingCallback,
  onEnrichPeer?: OnEnrichPeerCallback   // FIX: optional — set from meshStore
) {
  localDeviceId        = deviceId;
  onRelayCallback      = onRelay;
  onChatUpdateCallback = onChatUpdate;
  onListingCallback    = onListing;
  onEnrichPeerCallback = onEnrichPeer ?? null;
}

// ─── Main entry point ─────────────────────────────────────────────────────────

export async function processIncomingPacket(
  packet: MeshPacket,
  fromPeerId: string
): Promise<void> {
  if (!packet?.id) return;

  if (seenMessageCache.has(packet.id)) return;

  const alreadyInDB = await isMessageSeen(packet.id);
  if (alreadyInDB) {
    seenMessageCache.add(packet.id);
    return;
  }

  seenMessageCache.add(packet.id);
  if (seenMessageCache.size > MAX_SEEN_CACHE_SIZE) {
    const keys = Array.from(seenMessageCache).slice(0, 200);
    keys.forEach(k => seenMessageCache.delete(k));
  }

  switch (packet.packet_type) {
    case 'message':          await handleMessage(packet, fromPeerId);   break;
    case 'listing':          await handleListing(packet);               break;
    case 'ledger':           await handleLedger(packet);                break;
    case 'delivery_receipt': await handleReceipt(packet);               break;
    case 'device_info':      await handleDeviceInfo(packet);            break;
  }

  if (packet.ttl > 0) {
    const isAddressedToMe =
      packet.packet_type === 'message' && packet.recipient_device_id === localDeviceId;
    const isChannel =
      packet.packet_type === 'message' && packet.channel_name !== null;
    const shouldAutoRelay =
      packet.packet_type === 'message' && packet.auto_relay;

    if (shouldAutoRelay || isChannel || !isAddressedToMe) {
      const relayPacket: MeshPacket = {
        ...packet,
        sender_device_id: localDeviceId,
        ttl:              packet.ttl - 1,
        hop_count:        packet.hop_count + 1,
      } as MeshPacket;

      onRelayCallback?.(relayPacket, fromPeerId);

      insertMessageRelay(
        generateUUID(), packet.id, localDeviceId, 'broadcast', packet.hop_count + 1
      ).catch(() => {});
    }
  }
}

// ─── Type-safe handlers ───────────────────────────────────────────────────────

async function handleMessage(packet: MessagePacket, _fromPeerId: string): Promise<void> {
  const isForMe =
    packet.recipient_device_id === localDeviceId ||
    packet.auto_relay ||
    packet.channel_name !== null;

  if (!isForMe) return;

  const chat = await getOrCreateChat(
    packet.channel_name ? null : packet.origin_device_id,
    packet.channel_name ?? null,
    packet.channel_name ? 'channel' : 'direct'
  );

  const message: Message = {
    id:                  packet.id,
    chat_id:             chat.id,
    sender_device_id:    packet.sender_device_id,
    origin_device_id:    packet.origin_device_id,
    recipient_device_id: packet.recipient_device_id,
    content:             packet.content,
    content_type:        packet.content_type,
    file_uri:            null,
    file_name:           packet.file_name,
    file_size:           packet.file_size,
    timestamp:           packet.timestamp,
    received_at:         Date.now(),
    status:              'delivered',
    ttl:                 packet.ttl,
    hop_count:           packet.hop_count,
    is_duplicate_flag:   false,
    auto_relay:          packet.auto_relay,
    signature:           packet.signature,
  };

  await insertMessage(message);

  const preview =
    packet.content_type === 'text'
      ? packet.content.substring(0, 60)
      : packet.file_name ?? 'File';

  await updateChatLastMessage(chat.id, preview, packet.timestamp);
  await incrementUnread(chat.id);

  // FIX: look up the real username from the DB devices table before falling
  // back to the raw device_id string.  This avoids showing "abc123..." in chat.
  const existingDevice = await getDevice(packet.origin_device_id);
  await upsertDevice({
    id:                 packet.origin_device_id,
    username:           existingDevice?.username ?? packet.origin_device_id,  // FIX
    avatar_uri:         existingDevice?.avatar_uri ?? null,                   // FIX
    last_seen:          Date.now(),
    signal_strength:    null,
    is_trusted:         existingDevice?.is_trusted ?? false,
    hop_distance:       packet.hop_count,
    public_key:         existingDevice?.public_key ?? '',
    trust_score:        existingDevice?.trust_score ?? 80,
    relay_success_rate: existingDevice?.relay_success_rate ?? 0.8,
  });

  if (packet.recipient_device_id === localDeviceId) {
    const receipt: ReceiptPacket = {
      id:               generateUUID(),
      origin_device_id: localDeviceId,
      sender_device_id: localDeviceId,
      recipient_device_id: packet.origin_device_id,
      timestamp:        Date.now(),
      ttl:              DEFAULT_TTL,
      hop_count:        0,
      signature:        null,
      packet_type:      'delivery_receipt',
      content:          JSON.stringify({ message_id: packet.id, delivered_at: Date.now() }),
    };
    onRelayCallback?.(receipt, '');
  }

  onChatUpdateCallback?.(chat.id);
}

async function handleListing(packet: ListingPacket): Promise<void> {
  try {
    const listingData = JSON.parse(packet.content) as MarketplaceListing;
    const listing: MarketplaceListing = { ...listingData, hop_count: packet.hop_count, is_local: false };
    await upsertMarketplaceListing(listing);
    onListingCallback?.(listing);
  } catch (e) {
    console.warn('[gossip] bad listing packet', e);
  }
}

async function handleLedger(packet: LedgerPacket): Promise<void> {
  try {
    const tx = JSON.parse(packet.content) as LedgerTransaction;
    await insertLedgerTransaction(tx);
  } catch (e) {
    console.warn('[gossip] bad ledger packet', e);
  }
}

async function handleReceipt(packet: ReceiptPacket): Promise<void> {
  try {
    const receipt = JSON.parse(packet.content);
    if (receipt.message_id) {
      await updateMessageStatus(receipt.message_id, 'delivered');
    }
  } catch (e) {
    console.warn('[gossip] bad receipt', e);
  }
}

async function handleDeviceInfo(packet: DeviceInfoPacket): Promise<void> {
  try {
    const info = JSON.parse(packet.content);

    // Save to SQLite
    await upsertDevice({
      id:                 packet.origin_device_id,
      username:           info.username   ?? packet.origin_device_id,
      avatar_uri:         info.avatar_uri ?? null,
      last_seen:          Date.now(),
      signal_strength:    info.signal_strength ?? null,
      is_trusted:         false,
      hop_distance:       packet.hop_count,
      public_key:         info.public_key ?? '',
      trust_score:        80,
      relay_success_rate: 0.8,
    });

    // FIX: also update the live in-memory peer in meshStore so the
    // discovery screen + chat header show the real name + avatar immediately.
    onEnrichPeerCallback?.(packet.origin_device_id, {
      username:   info.username   ?? undefined,
      avatar_uri: info.avatar_uri ?? null,
      public_key: info.public_key ?? undefined,
    });

  } catch (e) {
    console.warn('[gossip] bad device_info', e);
  }
}

// ─── Packet builders ──────────────────────────────────────────────────────────

export function buildMessagePacket(params: {
  id: string;
  content: string;
  contentType: Message['content_type'];
  recipientDeviceId: string | null;
  channelName: string | null;
  autoRelay: boolean;
  fileName?: string | null;
  fileSize?: number | null;
  signature?: string | null;
}): MessagePacket {
  return {
    id:                  params.id,
    origin_device_id:    localDeviceId,
    sender_device_id:    localDeviceId,
    recipient_device_id: params.recipientDeviceId,
    channel_name:        params.channelName,
    content:             params.content,
    content_type:        params.contentType,
    file_name:           params.fileName ?? null,
    file_size:           params.fileSize ?? null,
    timestamp:           Date.now(),
    ttl:                 params.autoRelay ? BROADCAST_TTL : DEFAULT_TTL,
    hop_count:           0,
    auto_relay:          params.autoRelay,
    signature:           params.signature ?? null,
    packet_type:         'message',
  };
}

export function buildListingPacket(listing: MarketplaceListing): ListingPacket {
  return {
    id:               generateUUID(),
    origin_device_id: localDeviceId,
    sender_device_id: localDeviceId,
    timestamp:        Date.now(),
    ttl:              BROADCAST_TTL,
    hop_count:        0,
    signature:        null,
    packet_type:      'listing',
    content:          JSON.stringify(listing),
  };
}

export function buildLedgerPacket(tx: LedgerTransaction): LedgerPacket {
  return {
    id:                  generateUUID(),
    origin_device_id:    localDeviceId,
    sender_device_id:    localDeviceId,
    recipient_device_id: tx.receiver_device_id,
    timestamp:           Date.now(),
    ttl:                 DEFAULT_TTL,
    hop_count:           0,
    signature:           null,
    packet_type:         'ledger',
    content:             JSON.stringify(tx),
  };
}

export function buildDeviceInfoPacket(user: {
  id: string; username: string; avatar_uri: string | null; public_key: string;
}): DeviceInfoPacket {
  return {
    id:               generateUUID(),
    origin_device_id: user.id,
    sender_device_id: user.id,
    timestamp:        Date.now(),
    ttl:              2,
    hop_count:        0,
    signature:        null,
    packet_type:      'device_info',
    content:          JSON.stringify({
      username:   user.username,
      avatar_uri: user.avatar_uri,
      public_key: user.public_key,
    }),
  };
}

// ─── BLE chunk reassembly ─────────────────────────────────────────────────────

export function assembleBleChunk(chunk: {
  message_id: string; seq_num: number; total_chunks: number;
  is_final: boolean; payload: string;
}): string | null {
  if (!bleChunkBuffers.has(chunk.message_id)) {
    bleChunkBuffers.set(chunk.message_id, new Map());
    const timer = setTimeout(() => {
      bleChunkBuffers.delete(chunk.message_id);
      bleChunkMeta.delete(chunk.message_id);
    }, 8000);
    bleChunkMeta.set(chunk.message_id, { total: chunk.total_chunks, timer });
  }

  const buffer = bleChunkBuffers.get(chunk.message_id)!;
  buffer.set(chunk.seq_num, chunk.payload);

  const meta = bleChunkMeta.get(chunk.message_id);
  if (meta && buffer.size >= meta.total) {
    clearTimeout(meta.timer);
    bleChunkBuffers.delete(chunk.message_id);
    bleChunkMeta.delete(chunk.message_id);
    let assembled = '';
    for (let i = 0; i < meta.total; i++) assembled += buffer.get(i) ?? '';
    return assembled;
  }

  return null;
}

export function isInSeenCache(id: string): boolean { return seenMessageCache.has(id); }
export function addToSeenCache(id: string)         { seenMessageCache.add(id); }
export function clearSeenCache()                   { seenMessageCache.clear(); }
