/**
 * meshStore.ts (FINAL FIXED VERSION)
 */

import { create } from 'zustand';
import { Peer, MeshPacket, QueuedMessage } from '../types';
import {
  startMeshService, stopMeshService,
  broadcastToAllNearby, sendToNearbyPeer,
  isMeshAvailable, initMeshService,
} from '../lib/meshService';
import {
  startBleService, stopBleService,
  broadcastViaBle, sendViaBle,
  getBleConnectedPeers, isBleAvailable, initBleService,
} from '../lib/bleService';
import { processIncomingPacket, initGossipEngine } from '../lib/gossipEngine';

type ConnectionStatus = 'scanning' | 'advertising' | 'connected' | 'offline';

interface MeshState {
  peers: Peer[];
  isScanning: boolean;
  isAdvertising: boolean;
  connectionStatus: ConnectionStatus;
  pendingOutbox: QueuedMessage[];

  startMesh: (params: {
    deviceId: string;
    username: string;
    publicKey: string;
    avatarUri: string | null;
    onChatUpdate: (chatId: string) => void;
    onListing: (listing: any) => void;
  }) => Promise<void>;

  stopMesh: () => Promise<void>;

  addPeer: (peer: Peer) => void;
  removePeer: (deviceId: string) => void;

  enrichPeer: (
    deviceId: string,
    patch: Partial<Pick<Peer, 'username' | 'avatar_uri' | 'public_key'>>
  ) => void;

  updatePeerSignal: (deviceId: string, signal: number) => void;

  setConnectionStatus: (status: ConnectionStatus) => void;

  sendPacket: (packet: MeshPacket, targetDeviceId?: string) => Promise<boolean>;
  broadcastPacket: (packet: MeshPacket, excludeId?: string) => Promise<void>;

  queueMessage: (queued: QueuedMessage) => void;
  flushOutbox: () => Promise<void>;

  clearPeers: () => void;
  getAllPeers: () => Peer[];
}

export const useMeshStore = create<MeshState>((set, get) => ({
  peers: [],
  isScanning: false,
  isAdvertising: false,
  connectionStatus: 'offline',
  pendingOutbox: [],

  // ─────────────────────────────────────────────
  // 🔥 LIFECYCLE
  // ─────────────────────────────────────────────

  startMesh: async ({ deviceId, username, publicKey, avatarUri, onChatUpdate, onListing }) => {
    console.log('🚀 [meshStore] startMesh called');

    const store = get();

    initGossipEngine(
      deviceId,
      (packet, excludePeerId) => {
        store.broadcastPacket(packet, excludePeerId);
      },
      onChatUpdate,
      onListing
    );

    const handlePeerFound = (peer: Peer) => {
      console.log('📡 [meshStore] peer found:', peer.device_id);
      get().addPeer(peer);

      if (peer.is_connected) {
        get().flushOutbox();
      }
    };

    const handlePeerLost = (deviceId: string) => {
      console.log('📴 [meshStore] peer lost:', deviceId);

      get().removePeer(deviceId);

      const remaining = get().peers.filter(p => p.is_connected);
      if (remaining.length === 0) {
        get().setConnectionStatus('scanning');
      }
    };

    const handleMessage = (packet: MeshPacket, fromPeerId: string) => {
      console.log('📩 [meshStore] message from:', fromPeerId);

      processIncomingPacket(packet, fromPeerId).catch(e =>
        console.warn('[meshStore] processIncomingPacket error', e)
      );
    };

    // 🔥 SINGLE SOURCE OF TRUTH FOR UI STATE
    const handleStatus = (s: ConnectionStatus) => {
      console.log('📶 [meshStore] status:', s);

      get().setConnectionStatus(s);
    };

    console.log('🧠 [meshStore] initMeshService');
    initMeshService(deviceId, username, publicKey, avatarUri);

    console.log('🛰️ [meshStore] startMeshService');
    await startMeshService(handlePeerFound, handlePeerLost, handleMessage, handleStatus);

    console.log('📡 [meshStore] startBleService');
    await startBleService(
      handlePeerFound,
      handlePeerLost,
      handleMessage,
      (bleStatus) => {
        const current = get().connectionStatus;

        // prevent BLE overriding Nearby incorrectly
        if (current === 'offline') {
          get().setConnectionStatus(bleStatus as ConnectionStatus);
        }
      }
    );
  },

  stopMesh: async () => {
    console.log('🛑 [meshStore] stopMesh');

    await stopMeshService();
    await stopBleService();

    set({
      peers: [],
      connectionStatus: 'offline',
      isScanning: false,
      isAdvertising: false,
    });
  },

  // ─────────────────────────────────────────────
  // 🔥 PEER MANAGEMENT
  // ─────────────────────────────────────────────

  addPeer: (peer: Peer) => {
    set((state) => {
      const idx = state.peers.findIndex(p => p.device_id === peer.device_id);

      if (idx >= 0) {
        const updated = [...state.peers];

        updated[idx] = {
          ...updated[idx],
          ...peer,
          username:
            peer.username !== peer.device_id
              ? peer.username
              : updated[idx].username,
          avatar_uri: peer.avatar_uri ?? updated[idx].avatar_uri,
        };

        return { peers: updated };
      }

      return { peers: [...state.peers, peer] };
    });
  },

  removePeer: (deviceId: string) => {
    set((state) => ({
      peers: state.peers.map(p =>
        p.device_id === deviceId ? { ...p, is_connected: false } : p
      ),
    }));
  },

  enrichPeer: (deviceId, patch) => {
    set((state) => ({
      peers: state.peers.map(p =>
        p.device_id === deviceId
          ? {
              ...p,
              username: patch.username ?? p.username,
              avatar_uri:
                patch.avatar_uri !== undefined ? patch.avatar_uri : p.avatar_uri,
              public_key: patch.public_key ?? p.public_key,
            }
          : p
      ),
    }));
  },

  updatePeerSignal: (deviceId: string, signal: number) => {
    set((state) => ({
      peers: state.peers.map(p =>
        p.device_id === deviceId ? { ...p, signal_strength: signal } : p
      ),
    }));
  },

  // ─────────────────────────────────────────────
  // 🔥 STATUS (FIXED SINGLE SOURCE OF TRUTH)
  // ─────────────────────────────────────────────

  setConnectionStatus: (status: ConnectionStatus) => {
    set({
      connectionStatus: status,
      isScanning: status === 'scanning' || status === 'advertising',
      isAdvertising: status === 'advertising',
    });
  },

  // ─────────────────────────────────────────────
  // 🔥 MESSAGING
  // ─────────────────────────────────────────────

  sendPacket: async (packet, targetDeviceId) => {
    if (!targetDeviceId) return false;

    const peer = get().peers.find(
      p => p.device_id === targetDeviceId && p.is_connected
    );

    if (!peer) {
      return false;
    }

    if (peer.connection_type === 'nearby' && isMeshAvailable()) {
      return await sendToNearbyPeer(targetDeviceId, packet);
    }

    if (peer.connection_type === 'ble' && isBleAvailable()) {
      return await sendViaBle(targetDeviceId, packet);
    }

    return false;
  },

  broadcastPacket: async (packet, excludeId) => {
    const tasks: Promise<any>[] = [];

    if (isMeshAvailable()) {
      tasks.push(broadcastToAllNearby(packet, excludeId));
    }

    if (isBleAvailable()) {
      tasks.push(broadcastViaBle(packet, excludeId));
    }

    await Promise.allSettled(tasks);
  },

  queueMessage: (queued) => {
    set(state => ({
      pendingOutbox: [...state.pendingOutbox, queued],
    }));
  },

  flushOutbox: async () => {
    const { pendingOutbox, peers } = get();

    const remaining: QueuedMessage[] = [];

    for (const queued of pendingOutbox) {
      let sent = false;

      if (queued.recipient_device_id) {
        const peer = peers.find(
          p => p.device_id === queued.recipient_device_id && p.is_connected
        );

        if (peer) {
          sent = await get().sendPacket(
            queued.packet,
            queued.recipient_device_id
          );
        }
      }

      if (!sent) {
        remaining.push({
          ...queued,
          attempts: queued.attempts + 1,
        });
      }
    }

    set({ pendingOutbox: remaining });
  },

  // ─────────────────────────────────────────────
  // 🔥 HELPERS
  // ─────────────────────────────────────────────

  clearPeers: () => set({ peers: [] }),

  getAllPeers: () => {
    const { peers } = get();
    const blePeers = isBleAvailable() ? getBleConnectedPeers() : [];

    const map = new Map<string, Peer>();

    peers.forEach(p => map.set(p.device_id, p));
    blePeers.forEach(p => {
      if (!map.has(p.device_id)) map.set(p.device_id, p);
    });

    return Array.from(map.values());
  },
}));
