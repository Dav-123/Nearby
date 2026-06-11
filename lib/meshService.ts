import { Platform, AppState, AppStateStatus } from 'react-native';
import { MeshPacket, Peer } from '../types';

let NC: any = null;
if (Platform.OS === 'android') {
  try { NC = require('expo-nearby-connections'); } catch { NC = null; }
}

type PeerHandler     = (peer: Peer)   => void;
type PeerLostHandler = (id: string)   => void;
type MessageHandler  = (p: MeshPacket, from: string) => void;
type StatusHandler   = (s: 'scanning' | 'advertising' | 'connected' | 'offline') => void;

// ─── Shared service identifier ────────────────────────────────────────────────
// CRITICAL: This string MUST be identical on every device running the app.
// It is how Nearby Connections matches advertisers <-> discoverers.
// (Previously this was set to `localDeviceId`, which is unique PER DEVICE —
// so two phones were each advertising/discovering their own private "channel"
// and could never see each other. That was the reason scanning never found peers.)
const MESH_SERVICE_ID = 'ng.bchat.mesh.v1';

// ─── State ─────────────────────────────────────────────────────────────────────
// Key: endpointId (NC internal id)   Value: Peer (contains our bchat device_id)
const peerMap         = new Map<string, Peer>();
const reconnectTimers = new Map<string, ReturnType<typeof setTimeout>>();
let isRunning         = false;
let localDeviceId     = '';
let localUsername     = '';
let localPublicKey    = '';

let cbPeerFound: PeerHandler     | null = null;
let cbPeerLost:  PeerLostHandler | null = null;
let cbMessage:   MessageHandler  | null = null;
let cbStatus:    StatusHandler   | null = null;

// ─── Init ─────────────────────────────────────────────────────────────────────

export function initMeshService(deviceId: string, username: string, publicKey = '') {
  localDeviceId  = deviceId;
  localUsername  = username;
  localPublicKey = publicKey;
}

// ─── Start ────────────────────────────────────────────────────────────────────

export async function startMeshService(
  onPeerFound: PeerHandler,
  onPeerLost:  PeerLostHandler,
  onMessage:   MessageHandler,
  onStatus:    StatusHandler
): Promise<void> {
  if (Platform.OS !== 'android' || !NC) { onStatus('offline'); return; }
  if (isRunning) return;

  cbPeerFound = onPeerFound;
  cbPeerLost  = onPeerLost;
  cbMessage   = onMessage;
  cbStatus    = onStatus;

  try {
    // Advertise our presence to nearby scanners using a SHARED service id.
    // Our actual identity (device_id/username/public_key) rides along as
    // the endpointInfo payload, which is what onEndpointFoundListener parses.
    await NC.startAdvertisingAsync(
      MESH_SERVICE_ID,
      JSON.stringify({ username: localUsername, device_id: localDeviceId, public_key: localPublicKey }),
      'P2P_CLUSTER'
    );
    onStatus('advertising');

    // Also discover peers ourselves — must search for the SAME service id
    // every device advertises under, not our own device id.
    await NC.startDiscoveryAsync(MESH_SERVICE_ID, 'P2P_CLUSTER');
    isRunning = true;
    onStatus('scanning');

    // ── EndpointFound: peer is visible, attempt connection ───────────────────
    NC.addOnEndpointFoundListener((event: any) => {
      const endpointId = event.endpointId as string;
      let info: any = {};
      try { info = JSON.parse(event.endpointInfo ?? '{}'); } catch {}

      const peer: Peer = {
        device_id:       info.device_id ?? endpointId,
        username:        info.username  ?? endpointId,
        avatar_uri:      null,
        signal_strength: null,
        hop_distance:    0,
        connection_type: 'nearby',
        is_connected:    false,       // not yet connected — just found
        last_seen:       Date.now(),
        public_key:      info.public_key ?? null,
      };
      // Insert into map BEFORE connection attempt so broadcastToAllNearby can reach it
      peerMap.set(endpointId, peer);
      cbPeerFound?.(peer);
      _connect(endpointId);
    });

    // ── EndpointLost ────────────────────────────────────────────────────────
    NC.addOnEndpointLostListener((event: any) => {
      const peer = peerMap.get(event.endpointId);
      if (peer) cbPeerLost?.(peer.device_id);
      peerMap.delete(event.endpointId);
      _scheduleReconnect(event.endpointId);
    });

    // ── ConnectionResult ────────────────────────────────────────────────────
    NC.addOnConnectionResultListener((event: any) => {
      if (event.isSuccess) {
        const existing = peerMap.get(event.endpointId);
        if (existing) {
          const updated = { ...existing, is_connected: true };
          peerMap.set(event.endpointId, updated);
          cbPeerFound?.(updated); // re-emit with is_connected:true so store updates
        }
        cbStatus?.('connected');
        _clearTimer(event.endpointId);
      }
    });

    // ── Payload received ────────────────────────────────────────────────────
    NC.addOnPayloadReceivedListener((event: any) => {
      try {
        const raw    = typeof event.payload === 'string' ? event.payload : JSON.stringify(event.payload);
        const packet = JSON.parse(raw) as MeshPacket;
        const peer   = peerMap.get(event.endpointId);
        cbMessage?.(packet, peer?.device_id ?? event.endpointId);
      } catch (e) {
        console.warn('[Nearby] bad payload:', e);
      }
    });

  } catch (e: any) {
    console.warn('[Nearby] start failed:', e?.message ?? e, e?.code ? `(code: ${e.code})` : '');
    isRunning = false;
    onStatus('offline');
  }
}

// ─── Connect ──────────────────────────────────────────────────────────────────

async function _connect(endpointId: string): Promise<void> {
  if (!NC) return;
  try {
    await NC.requestConnectionAsync(localDeviceId, endpointId);
    await NC.acceptConnectionAsync(endpointId);
  } catch (e) {
    console.warn('[Nearby] connect failed:', endpointId, (e as any)?.message);
    // Peer stays in map as is_connected:false, will retry
    _scheduleReconnect(endpointId);
  }
}

// ─── Reconnect ────────────────────────────────────────────────────────────────

function _scheduleReconnect(endpointId: string) {
  _clearTimer(endpointId);
  let attempt = 0;
  const retry = () => {
    if (attempt >= 5 || !isRunning) return;
    attempt++;
    const delay = Math.min(1_000 * 2 ** attempt, 30_000);
    const t = setTimeout(() => {
      if (!peerMap.has(endpointId)) return; // already gone
      const peer = peerMap.get(endpointId);
      if (!peer?.is_connected) _connect(endpointId);
    }, delay);
    reconnectTimers.set(endpointId, t);
  };
  retry();
}

function _clearTimer(id: string) {
  const t = reconnectTimers.get(id);
  if (t) { clearTimeout(t); reconnectTimers.delete(id); }
}

// ─── Send ─────────────────────────────────────────────────────────────────────

export async function sendToNearbyPeer(endpointId: string, packet: MeshPacket): Promise<boolean> {
  if (!NC || Platform.OS !== 'android') return false;
  try {
    await NC.sendPayloadAsync(endpointId, JSON.stringify(packet));
    return true;
  } catch (e) {
    console.warn('[Nearby] send failed:', endpointId, (e as any)?.message);
    return false;
  }
}

export async function broadcastToAllNearby(packet: MeshPacket, excludeDeviceId?: string): Promise<void> {
  if (!NC || Platform.OS !== 'android') return;
  const tasks: Promise<boolean>[] = [];
  peerMap.forEach((peer, endpointId) => {
    // Exclude by bchat device_id
    if (peer.device_id === excludeDeviceId) return;
    // Only send to connected peers (is_connected:true)
    if (!peer.is_connected) return;
    tasks.push(sendToNearbyPeer(endpointId, packet));
  });
  await Promise.allSettled(tasks);
}

// ─── Stop ─────────────────────────────────────────────────────────────────────

export async function stopMeshService(): Promise<void> {
  if (!NC || Platform.OS !== 'android') return;
  isRunning = false;
  try { await NC.stopAdvertisingAsync(); }  catch {}
  try { await NC.stopDiscoveryAsync(); }    catch {}
  reconnectTimers.forEach(t => clearTimeout(t));
  reconnectTimers.clear();
  peerMap.clear();
}

// ─── Accessors ────────────────────────────────────────────────────────────────

export function getNearbyConnectedPeers(): Peer[] {
  return Array.from(peerMap.values()).filter(p => p.is_connected);
}
export function isMeshAvailable(): boolean { return Platform.OS === 'android' && NC !== null; }