/**
 * BLE Fallback Mesh Layer
 *
 * Handles Android-to-iOS transfers and serves as fallback when
 * expo-nearby-connections is unavailable or fails.
 *
 * Architecture:
 *  - Each device runs as BOTH peripheral (advertise) AND central (scan)
 *  - Service UUID: BLE_SERVICE_UUID
 *  - RX char: peer writes packets TO us
 *  - TX char: we write packets TO peer
 *  - INFO char: readable device identity JSON
 *  - Large payloads chunked to BLE_MTU-byte writes with reassembly
 *
 * NEEDS VERIFICATION FROM DOCS: react-native-ble-plx v3 exact API surface
 */

import { Platform, NativeEventEmitter, NativeModules } from 'react-native';
import { MeshPacket, Peer, BleChunk } from '../types';
import { assembleBleChunk } from './gossipEngine';
import {
  BLE_SERVICE_UUID, BLE_TX_CHAR_UUID, BLE_RX_CHAR_UUID, BLE_INFO_CHAR_UUID,
  BLE_PAYLOAD_SIZE,
} from '../constants/Mesh';

// ─── BLE module import (conditional – won't crash if module missing) ──────────
let BleManagerCls: any = null;
try {
  BleManagerCls = require('react-native-ble-plx').BleManager;
} catch {
  BleManagerCls = null;
}

type PeerHandler     = (peer: Peer) => void;
type PeerLostHandler = (deviceId: string) => void;
type MessageHandler  = (packet: MeshPacket, fromPeerId: string) => void;

// ─── State ────────────────────────────────────────────────────────────────────
let bleManager:          any  = null;
let isScanning           = false;
let isInitialised        = false;

const connectedDevices    = new Map<string, any>();   // bleId  -> device object
const bleToDeviceId       = new Map<string, string>(); // bleId  -> bchat device_id
const deviceToBle         = new Map<string, string>(); // bchat device_id -> bleId
const reconnectAttempts   = new Map<string, number>();

let localDeviceId   = '';
let localUsername   = '';
let localPublicKey  = '';

let cbPeerFound:  PeerHandler     | null = null;
let cbPeerLost:   PeerLostHandler | null = null;
let cbMessage:    MessageHandler  | null = null;
let cbStatus:     ((s: string) => void) | null = null;

// ─── Init ─────────────────────────────────────────────────────────────────────

export function initBleService(
  deviceId: string, username: string, publicKey: string
) {
  localDeviceId  = deviceId;
  localUsername  = username;
  localPublicKey = publicKey;

  if (!BleManagerCls || isInitialised) return;
  try {
    bleManager    = new BleManagerCls();
    isInitialised = true;
  } catch (e) {
    console.warn('[BLE] manager init failed', e);
    bleManager = null;
  }
}

// ─── Start ────────────────────────────────────────────────────────────────────

export async function startBleService(
  onPeerFound: PeerHandler,
  onPeerLost:  PeerLostHandler,
  onMessage:   MessageHandler,
  onStatus?:   (s: string) => void
): Promise<void> {
  if (!bleManager) {
    onStatus?.('offline');
    return;
  }

  cbPeerFound = onPeerFound;
  cbPeerLost  = onPeerLost;
  cbMessage   = onMessage;
  cbStatus    = onStatus ?? null;

  // Wait for BLE to power on, then start scanning
  const sub = bleManager.onStateChange((state: string) => {
    if (state === 'PoweredOn') {
      sub.remove();
      _startScan();
    } else if (state === 'PoweredOff' || state === 'Unauthorized') {
      cbStatus?.('offline');
    }
  }, true /* emit current state immediately */);
}

async function _startScan() {
  if (!bleManager || isScanning) return;
  isScanning = true;
  cbStatus?.('scanning');

  bleManager.startDeviceScan(
    [BLE_SERVICE_UUID],
    { allowDuplicates: false, scanMode: 2 /* BALANCED */ },
    (error: any, device: any) => {
      if (error) {
        console.warn('[BLE] scan error', error.message);
        isScanning = false;
        // Retry after 5 s
        setTimeout(_startScan, 5000);
        return;
      }
      if (!device) return;
      if (!connectedDevices.has(device.id)) {
        _connectDevice(device).catch(() => {});
      }
    }
  );
}

// ─── Connect ─────────────────────────────────────────────────────────────────

async function _connectDevice(device: any): Promise<void> {
  if (!bleManager) return;
  try {
    const connected = await device.connect({ timeout: 12000 });
    const discovered = await connected.discoverAllServicesAndCharacteristics();
    connectedDevices.set(device.id, discovered);
    reconnectAttempts.set(device.id, 0);

    const info = await _readDeviceInfo(discovered);
    if (info) {
      bleToDeviceId.set(device.id, info.device_id);
      deviceToBle.set(info.device_id, device.id);

      const peer: Peer = {
        device_id:       info.device_id,
        username:        info.username ?? info.device_id,
        avatar_uri:      null,
        signal_strength: device.rssi ?? null,
        hop_distance:    0,
        connection_type: 'ble',
        is_connected:    true,
        last_seen:       Date.now(),
        public_key:      info.public_key ?? null,
      };
      cbPeerFound?.(peer);
      cbStatus?.('connected');
    }

    // Subscribe for incoming chunks
    _subscribeToRx(device.id, discovered);

    // Handle disconnect
    discovered.onDisconnected((_err: any, _dev: any) => {
      _handleDisconnect(device.id);
    });

  } catch (e) {
    connectedDevices.delete(device.id);
    console.warn('[BLE] connect failed', device.id, (e as any)?.message);
  }
}

function _handleDisconnect(bleId: string) {
  connectedDevices.delete(bleId);
  const deviceId = bleToDeviceId.get(bleId);
  if (deviceId) {
    deviceToBle.delete(deviceId);
    cbPeerLost?.(deviceId);
  }
  bleToDeviceId.delete(bleId);

  // Exponential backoff reconnect
  const attempts = reconnectAttempts.get(bleId) ?? 0;
  if (attempts < 5) {
    reconnectAttempts.set(bleId, attempts + 1);
    const delay = Math.min(1000 * Math.pow(2, attempts), 30000);
    setTimeout(() => {
      if (!connectedDevices.has(bleId) && bleManager) {
        bleManager.connectToDevice(bleId, { timeout: 10000 })
          .then((d: any) => _connectDevice(d))
          .catch(() => {});
      }
    }, delay);
  }
}

// ─── Read INFO characteristic ─────────────────────────────────────────────────

async function _readDeviceInfo(
  device: any
): Promise<{ device_id: string; username: string; public_key: string } | null> {
  try {
    const char = await device.readCharacteristicForService(BLE_SERVICE_UUID, BLE_INFO_CHAR_UUID);
    if (!char?.value) return null;
    return JSON.parse(_base64Decode(char.value));
  } catch { return null; }
}

// ─── Subscribe to RX notifications ───────────────────────────────────────────

function _subscribeToRx(bleId: string, device: any): void {
  try {
    device.monitorCharacteristicForService(
      BLE_SERVICE_UUID, BLE_RX_CHAR_UUID,
      (error: any, char: any) => {
        if (error || !char?.value) return;
        try {
          const json  = _base64Decode(char.value);
          const chunk = JSON.parse(json) as BleChunk;
          const full  = assembleBleChunk(chunk);
          if (full) {
            const packet = JSON.parse(full) as MeshPacket;
            const fromId = bleToDeviceId.get(bleId) ?? bleId;
            cbMessage?.(packet, fromId);
          }
        } catch (e) {
          console.warn('[BLE] rx parse error', e);
        }
      }
    );
  } catch (e) {
    console.warn('[BLE] subscribe failed', e);
  }
}

// ─── Send helpers ─────────────────────────────────────────────────────────────

export async function sendViaBle(
  targetDeviceId: string, packet: MeshPacket
): Promise<boolean> {
  const bleId  = deviceToBle.get(targetDeviceId);
  const device = bleId ? connectedDevices.get(bleId) : null;
  if (!device) return false;

  return _writePacketToDevice(bleId!, device, packet);
}

export async function broadcastViaBle(
  packet: MeshPacket, excludeDeviceId?: string
): Promise<void> {
  const tasks: Promise<boolean>[] = [];
  connectedDevices.forEach((device, bleId) => {
    const mappedId = bleToDeviceId.get(bleId);
    if (mappedId === excludeDeviceId) return;
    tasks.push(_writePacketToDevice(bleId, device, packet));
  });
  await Promise.allSettled(tasks);
}

async function _writePacketToDevice(
  bleId: string, device: any, packet: MeshPacket
): Promise<boolean> {
  try {
    const payload  = JSON.stringify(packet);
    const chunks   = _chunkPayload(packet.id, payload);
    for (const chunk of chunks) {
      const encoded = _base64Encode(JSON.stringify(chunk));
      await device.writeCharacteristicWithResponseForService(
        BLE_SERVICE_UUID, BLE_TX_CHAR_UUID, encoded
      );
      // Small delay between chunks to avoid overwhelming the peer
      await new Promise(r => setTimeout(r, 20));
    }
    return true;
  } catch (e) {
    console.warn('[BLE] write failed', bleId, (e as any)?.message);
    _handleDisconnect(bleId);
    return false;
  }
}

// ─── Chunking ─────────────────────────────────────────────────────────────────

function _chunkPayload(messageId: string, payload: string): BleChunk[] {
  const totalChunks = Math.ceil(payload.length / BLE_PAYLOAD_SIZE);
  const chunks: BleChunk[] = [];
  for (let i = 0; i < totalChunks; i++) {
    chunks.push({
      message_id:   messageId,
      seq_num:      i,
      total_chunks: totalChunks,
      is_final:     i === totalChunks - 1,
      payload:      payload.substring(i * BLE_PAYLOAD_SIZE, (i + 1) * BLE_PAYLOAD_SIZE),
    });
  }
  return chunks;
}

// ─── Stop ─────────────────────────────────────────────────────────────────────

export async function stopBleService(): Promise<void> {
  if (!bleManager) return;
  try {
    bleManager.stopDeviceScan();
    isScanning = false;
    for (const [bleId, device] of connectedDevices) {
      try { await device.cancelConnection(); } catch {}
    }
    connectedDevices.clear();
    bleToDeviceId.clear();
    deviceToBle.clear();
  } catch {}
}

// ─── Accessors ────────────────────────────────────────────────────────────────

export function getBleConnectedPeers(): Peer[] {
  const peers: Peer[] = [];
  bleToDeviceId.forEach((deviceId, bleId) => {
    if (connectedDevices.has(bleId)) {
      peers.push({
        device_id:       deviceId,
        username:        deviceId,
        avatar_uri:      null,
        signal_strength: null,
        hop_distance:    0,
        connection_type: 'ble',
        is_connected:    true,
        last_seen:       Date.now(),
        public_key:      null,
      });
    }
  });
  return peers;
}

export function isBleAvailable(): boolean { return bleManager !== null; }

export function getLocalDeviceInfoPayload(): string {
  return JSON.stringify({
    device_id:  localDeviceId,
    username:   localUsername,
    public_key: localPublicKey,
  });
}

// ─── Base64 helpers (React Native compatible) ─────────────────────────────────

function _base64Encode(str: string): string {
  try { return btoa(unescape(encodeURIComponent(str))); }
  catch { return btoa(str); }
}

function _base64Decode(b64: string): string {
  try { return decodeURIComponent(escape(atob(b64))); }
  catch { return atob(b64); }
}
