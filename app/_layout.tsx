import { useEffect, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import * as Network from 'expo-network';
import { StatusBar } from 'expo-status-bar';

import { ThemeProvider, useTheme } from '../context/ThemeContext';
import { initDatabase } from '../lib/db';
import { useAuthStore } from '../stores/authStore';
import { useChatStore } from '../stores/chatStore';
import { useMeshStore } from '../stores/meshStore';
import { useMarketplaceStore } from '../stores/marketplaceStore';
import { useLedgerStore } from '../stores/ledgerStore';
import {
  initGossipEngine, processIncomingPacket, buildDeviceInfoPacket,
} from '../lib/gossipEngine';
import { initMeshService, startMeshService, stopMeshService } from '../lib/meshService';
import { initBleService, startBleService, stopBleService } from '../lib/bleService';
import { MeshPacket, Peer } from '../types';

SplashScreen.preventAutoHideAsync();

// Inner layout that can use ThemeProvider context
function InnerLayout() {
  const router   = useRouter();
  const segments = useSegments();
  const { colors, isDark } = useTheme();

  const { loadUserFromDB, currentUser, isLoaded } = useAuthStore();
  const { loadChats, onMeshMessageReceived }       = useChatStore();
  const { addPeer, removePeer, setConnectionStatus, broadcastPacket, flushOutbox } = useMeshStore();
  const { loadListings, receiveBroadcastListing }  = useMarketplaceStore();
  const { loadTransactions }                       = useLedgerStore();

  const [appReady, setAppReady] = useState(false);

  // ── Bootstrap ──────────────────────────────────────────────────────────────
  useEffect(() => { initApp(); }, []);

  async function initApp() {
    try { await initDatabase(); }
    catch (e) { console.error('[DB] init failed', e); }

    const hasUser = await loadUserFromDB();
    if (hasUser) {
      await Promise.all([loadChats(), loadListings(), loadTransactions()]);
    }

    setAppReady(true);
    await SplashScreen.hideAsync();
  }

  // ── Auth routing guard ─────────────────────────────────────────────────────
  useEffect(() => {
    if (!isLoaded || !appReady) return;
    const inAuth = segments[0] === 'auth';
    const authScreen = (segments as readonly string[]).slice(1)[0] ?? '';
    // Allow journey screen even when user exists (shown right after profile setup)
    const allowedWithUser = authScreen === 'journey';
    if (!currentUser && !inAuth) router.replace('/auth/splash');
    else if (currentUser && inAuth && !allowedWithUser) router.replace('/(tabs)');
  }, [currentUser, isLoaded, appReady, segments]);

  // ── Start mesh when user is ready ──────────────────────────────────────────
  useEffect(() => {
    if (!currentUser) return;

    const { id: deviceId, username, public_key } = currentUser;

    // Init gossip engine with relay + chat update callbacks
    initGossipEngine(
      deviceId,
      (packet, excludeId) => broadcastPacket(packet, excludeId),
      (chatId)            => onMeshMessageReceived(chatId),
      (listing)           => receiveBroadcastListing(listing)
    );

    initMeshService(deviceId, username, public_key);
    initBleService(deviceId, username, public_key);

    const onPeerFound = (peer: Peer) => {
      addPeer(peer);
      // Immediately flush any queued messages to this newly connected peer
      flushOutbox();
      // Send our identity to the new peer
      const infoPacket = buildDeviceInfoPacket({
        id: deviceId, username, avatar_uri: currentUser.avatar_uri, public_key,
      });
      broadcastPacket(infoPacket);
    };

    const onMessage = (packet: MeshPacket, fromPeerId: string) => {
      processIncomingPacket(packet, fromPeerId).catch(e =>
        console.warn('[Mesh] processIncomingPacket error', e)
      );
    };

    // Single status handler — last write wins, BLE 'offline' is overridden by Nearby 'connected'
    const onStatus = (status: any) => {
      // Map ble-specific offline to store status
      setConnectionStatus(status as any);
    };
    const onLost   = (peerId: string) => removePeer(peerId);

    startMeshService(onPeerFound, onLost, onMessage, onStatus).catch(() => {});
    startBleService(onPeerFound, onLost, onMessage, onStatus).catch(() => {});

    // Real-time BLE hardware state monitor — updates UI when user toggles BT
    try {
      const { BleManager } = require("react-native-ble-plx");
      const monitor = new BleManager();
      const sub = monitor.onStateChange((state: string) => {
        if (state === "PoweredOn")  setConnectionStatus("scanning");
        if (state === "PoweredOff") setConnectionStatus("offline");
        if (state === "Unauthorized") setConnectionStatus("offline");
      }, true);
      return () => {
        sub.remove();
        stopMeshService().catch(() => {});
        stopBleService().catch(() => {});
      };
    } catch {
      // react-native-ble-plx not available
    }

    return () => {
      stopMeshService().catch(() => {});
      stopBleService().catch(() => {});
    };
  }, [currentUser?.id]);

  // ── Network sync ───────────────────────────────────────────────────────────
  useEffect(() => {
    try {
      const sub = Network.addNetworkStateListener(state => {
        if (state.isConnected && state.isInternetReachable) {
          loadListings().catch(() => {});
          loadTransactions().catch(() => {});
        }
      });
      return () => sub.remove();
    } catch { return () => {}; }
  }, []);

  if (!appReady) {
    return <View style={[styles.root, { backgroundColor: colors.surface }]} />;
  }

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="auth"               options={{ animation: 'fade' }} />
        <Stack.Screen name="(tabs)"               options={{ animation: 'none' }} />
        <Stack.Screen name="chat/[id]"          options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="discovery/index"    options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="marketplace/[id]"   options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="marketplace/create" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="marketplace/edit"   options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="profile/[deviceId]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="profile/edit"       options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="ledger"             options={{ animation: 'slide_from_right' }} />
      </Stack>
    </View>
  );
}

export default function RootLayout() {
  return (
    <ThemeProvider>
      <InnerLayout />
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });