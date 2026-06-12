/**
 * meshService.ts — expo-nearby-connections (DEBUG + FIXED)
 */

import { Platform } from 'react-native';
import { MeshPacket, Peer } from '../types';
import { buildDeviceInfoPacket } from './gossipEngine';

let NC: any = null;

if (Platform.OS === 'android') {
  try {
    NC = require('expo-nearby-connections');
    console.log('🔥 [NC] module loaded');
  } catch (e) {
    console.log('❌ [NC] failed to load:', e);
    NC = null;
  }
}

type PeerHandler = (peer: Peer) => void;
type PeerLostHandler = (id: string) => void;
type MessageHandler = (p: MeshPacket, from: string) => void;
type StatusHandler = (s: 'scanning' | 'advertising' | 'connected' | 'offline') => void;

export const MESH_SERVICE_ID = 'ng.bchat.mesh.v1';

const peerMap = new Map<string, Peer>();
const listenerHandles: Array<{ remove: () => void }> = [];

let isRunning = false;

let localDeviceId = '';
let localUsername = '';
let localPublicKey = '';
let localAvatarUri: string | null = null;

let cbPeerFound: PeerHandler | null = null;
let cbPeerLost: PeerLostHandler | null = null;
let cbMessage: MessageHandler | null = null;
let cbStatus: StatusHandler | null = null;

// ───────── INIT ─────────
export function initMeshService(
  deviceId: string,
  username: string,
  publicKey = '',
  avatarUri: string | null = null
) {
  console.log('🟡 [initMeshService]', { deviceId, username, publicKey, avatarUri });

  localDeviceId = deviceId;
  localUsername = username;
  localPublicKey = publicKey;
  localAvatarUri = avatarUri;
}

// ───────── START ─────────
export async function startMeshService(
  onPeerFound: PeerHandler,
  onPeerLost: PeerLostHandler,
  onMessage: MessageHandler,
  onStatus: StatusHandler
): Promise<void> {

  console.log('🚀 [startMeshService] called');

  if (Platform.OS !== 'android') {
    console.log('❌ [startMeshService] not android');
    onStatus('offline');
    return;
  }

  if (!NC) {
    console.log('❌ [startMeshService] NC missing');
    onStatus('offline');
    return;
  }

  if (isRunning) {
    console.log('⚠️ [startMeshService] already running');
    return;
  }

  cbPeerFound = onPeerFound;
  cbPeerLost = onPeerLost;
  cbMessage = onMessage;
  cbStatus = onStatus;

  const STRATEGY = 1; // P2P_CLUSTER

  try {
    // ───── ADVERTISE ─────
    console.log('📡 [NC] startAdvertise...');
    await NC.startAdvertise(MESH_SERVICE_ID, STRATEGY);
    console.log('✅ [NC] advertising started');

    cbStatus?.('advertising');

    // ───── DISCOVERY ─────
    console.log('🔍 [NC] startDiscovery...');
    await NC.startDiscovery(MESH_SERVICE_ID, STRATEGY);
    console.log('✅ [NC] discovery started');

    cbStatus?.('scanning');
    isRunning = true;

    // ───── PEER FOUND ─────
    const h1 = NC.onPeerFound((event: any) => {
      console.log('👀 [PeerFound]', event);

      const peerId = event.peerId || event.endpointId;
      const name = event.name || peerId;

      const peer: Peer = {
        device_id: peerId,
        username: name,
        avatar_uri: null,
        signal_strength: null,
        hop_distance: 0,
        connection_type: 'nearby',
        is_connected: false,
        last_seen: Date.now(),
        public_key: null,
      };

      peerMap.set(peerId, peer);

      console.log('➕ [PeerAdded]', peer);

      cbPeerFound?.(peer);

      _connect(peerId);
    });

    listenerHandles.push(h1);

    // ───── PEER LOST ─────
    const h2 = NC.onPeerLost((event: any) => {
      console.log('💀 [PeerLost]', event);

      const id = event.peerId || event.endpointId;
      const peer = peerMap.get(id);

      if (peer) cbPeerLost?.(peer.device_id);

      peerMap.delete(id);
    });

    listenerHandles.push(h2);

    // ───── CONNECTED ─────
    const h3 = NC.onConnected((event: any) => {
      console.log('🤝 [Connected]', event);

      const id = event.peerId || event.endpointId;

      const existing = peerMap.get(id);
      if (existing) {
        const updated = { ...existing, is_connected: true };
        peerMap.set(id, updated);

        console.log('✅ [PeerConnected]', updated);

        cbPeerFound?.(updated);

        _sendDeviceInfo(id);
      }

      cbStatus?.('connected');
    });

    listenerHandles.push(h3);

    // ───── MESSAGE ─────
    const h4 = NC.onTextReceived((event: any) => {
      console.log('📩 [MessageReceived]', event);

      try {
        const packet = JSON.parse(event.text);
        const from = event.peerId || event.endpointId;

        cbMessage?.(packet, from);
      } catch (e) {
        console.log('❌ [BadMessage]', e);
      }
    });

    listenerHandles.push(h4);

  } catch (e: any) {
    console.log('🔥 [MESH START ERROR]', {
      message: e?.message,
      code: e?.code,
      stack: e?.stack,
      raw: e,
    });

    cbStatus?.('offline');
    isRunning = false;
  }
}

// ───────── CONNECT ─────────
async function _connect(peerId: string) {
  console.log('🔗 [ConnectAttempt]', peerId);

  try {
    await NC.requestConnection(peerId);
    await NC.acceptConnection(peerId);

    console.log('✅ [ConnectSuccess]', peerId);
  } catch (e) {
    console.log('❌ [ConnectFail]', peerId, e);
  }
}

// ───────── DEVICE INFO ─────────
async function _sendDeviceInfo(peerId: string) {
  console.log('📤 [SendDeviceInfo]', peerId);

  try {
    const packet = buildDeviceInfoPacket({
      id: localDeviceId,
      username: localUsername,
      avatar_uri: localAvatarUri,
      public_key: localPublicKey,
    });

    await NC.sendText(peerId, JSON.stringify(packet));

    console.log('✅ [DeviceInfoSent]', peerId);
  } catch (e) {
    console.log('❌ [DeviceInfoFail]', peerId, e);
  }
}

// ───────── SEND MESSAGE ─────────
export async function sendToNearbyPeer(peerId: string, packet: MeshPacket) {
  console.log('📤 [SendMessage]', peerId, packet);

  try {
    await NC.sendText(peerId, JSON.stringify(packet));
    return true;
  } catch (e) {
    console.log('❌ [SendFail]', peerId, e);
    return false;
  }
}

// ───────── STOP ─────────
export async function stopMeshService() {
  console.log('🛑 [stopMeshService]');

  try {
    NC.stopAdvertise();
    NC.stopDiscovery();
  } catch (e) {
    console.log('❌ [StopError]', e);
  }

  listenerHandles.forEach(h => h.remove?.());
  listenerHandles.length = 0;

  peerMap.clear();
  isRunning = false;

  console.log('🧹 [MeshStopped]');
}

// ───────── HELPERS ─────────
export function isMeshAvailable() {
  return Platform.OS === 'android' && !!NC;
}

export function getNearbyConnectedPeers(): Peer[] {
  return Array.from(peerMap.values()).filter(p => p.is_connected);
}