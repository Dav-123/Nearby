import { create } from 'zustand';
import { Peer, MeshPacket, QueuedMessage } from '../types';
import { broadcastToAllNearby, sendToNearbyPeer, isMeshAvailable } from '../lib/meshService';
import { broadcastViaBle, sendViaBle, getBleConnectedPeers, isBleAvailable } from '../lib/bleService';

type ConnectionStatus = 'scanning' | 'advertising' | 'connected' | 'offline';

interface MeshState {
  peers: Peer[];
  isScanning: boolean;
  isAdvertising: boolean;
  connectionStatus: ConnectionStatus;
  pendingOutbox: QueuedMessage[];

  addPeer: (peer: Peer) => void;
  removePeer: (deviceId: string) => void;
  updatePeerSignal: (deviceId: string, signal: number) => void;
  setConnectionStatus: (status: ConnectionStatus) => void;
  setScanning: (scanning: boolean) => void;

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

  addPeer: (peer: Peer) => {
    set((state) => {
      const existing = state.peers.findIndex((p) => p.device_id === peer.device_id);
      if (existing >= 0) {
        const updated = [...state.peers];
        updated[existing] = { ...updated[existing], ...peer, is_connected: true };
        return { peers: updated };
      }
      return { peers: [...state.peers, peer] };
    });
  },

  removePeer: (deviceId: string) => {
    set((state) => ({
      peers: state.peers.map((p) =>
        p.device_id === deviceId ? { ...p, is_connected: false } : p
      ),
    }));
  },

  updatePeerSignal: (deviceId: string, signal: number) => {
    set((state) => ({
      peers: state.peers.map((p) =>
        p.device_id === deviceId ? { ...p, signal_strength: signal } : p
      ),
    }));
  },

  setConnectionStatus: (status: ConnectionStatus) => {
    set({ connectionStatus: status });
  },

  setScanning: (scanning: boolean) => {
    set({ isScanning: scanning });
  },

  sendPacket: async (packet: MeshPacket, targetDeviceId?: string): Promise<boolean> => {
    if (!targetDeviceId) return false;

    const peer = get().peers.find(
      (p) => p.device_id === targetDeviceId && p.is_connected
    );

    if (!peer) {
      get().queueMessage({
        packet,
        recipient_device_id: targetDeviceId,
        queued_at: Date.now(),
        attempts: 0,
      });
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

  broadcastPacket: async (packet: MeshPacket, excludeId?: string): Promise<void> => {
    const tasks: Promise<any>[] = [];

    if (isMeshAvailable()) {
      tasks.push(broadcastToAllNearby(packet, excludeId));
    }

    if (isBleAvailable()) {
      tasks.push(broadcastViaBle(packet, excludeId));
    }

    await Promise.allSettled(tasks);
  },

  queueMessage: (queued: QueuedMessage) => {
    set((state) => ({
      pendingOutbox: [...state.pendingOutbox, queued],
    }));
  },

  flushOutbox: async () => {
    const { pendingOutbox, peers, sendPacket, broadcastPacket } = get();
    const remaining: QueuedMessage[] = [];

    for (const queued of pendingOutbox) {
      if (queued.attempts >= 5) continue;

      let sent = false;

      if (queued.packet.packet_type === 'message' && queued.packet.auto_relay) {
        await broadcastPacket(queued.packet);
        sent = true;
      } else if (queued.recipient_device_id) {
        const peer = peers.find(
          (p) => p.device_id === queued.recipient_device_id && p.is_connected
        );
        if (peer) {
          sent = await sendPacket(queued.packet, queued.recipient_device_id);
        }
      }

      if (!sent) {
        remaining.push({ ...queued, attempts: queued.attempts + 1 });
      }
    }

    set({ pendingOutbox: remaining });
  },

  clearPeers: () => {
    set({ peers: [] });
  },

  getAllPeers: () => {
    const { peers } = get();
    const blePeers = isBleAvailable() ? getBleConnectedPeers() : [];

    const mergedMap = new Map<string, Peer>();
    peers.forEach((p) => mergedMap.set(p.device_id, p));
    blePeers.forEach((p) => {
      if (!mergedMap.has(p.device_id)) {
        mergedMap.set(p.device_id, p);
      }
    });

    return Array.from(mergedMap.values());
  },
}));
