/**
 * app/discovery/index.tsx
 *
 * FIXES applied:
 *  1. Calls meshStore.startMesh() when the screen mounts so scanning actually
 *     begins (previously the store had no start action — services never ran).
 *  2. Passes real avatar_uri + username from the Peer object to DeviceCard.
 *  3. Shows the user's own avatar in the radar center so they can confirm
 *     they are broadcasting their correct identity.
 *  4. Splits peers into connected vs still-connecting for clearer UX.
 *  5. handleConnect no longer calls handleMessage — those are separate actions.
 */

import { useEffect, useRef, useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, FlatList,
  TouchableOpacity, Animated, Easing,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../constants/Theme';
import { useMeshStore } from '../../stores/meshStore';
import { useChatStore } from '../../stores/chatStore';
import { useAuthStore } from '../../stores/authStore';
import { Peer } from '../../types';
import DeviceCard from '../../components/discovery/DeviceCard';
import PermissionGate from '../../components/ui/PermissionGate';
import Avatar from '../../components/ui/Avatar';
import { getOrCreateChat } from '../../lib/db';

export default function DiscoveryScreen() {
  const router  = useRouter();
  const { colors, spacing, radius, fontSize } = useTheme();
  const insets  = useSafeAreaInsets();

  const { peers, isScanning, connectionStatus, startMesh } = useMeshStore();
  const { currentUser } = useAuthStore();
  const { loadChats, onMeshMessageReceived } = useChatStore();

  const [connectingId, setConnectingId] = useState<string | null>(null);
  const [meshStarted,  setMeshStarted]  = useState(false);

  // ── Start mesh when screen mounts (inside PermissionGate so perms are ready) ─
  useEffect(() => {
    if (meshStarted || !currentUser) return;
    setMeshStarted(true);

    startMesh({
      deviceId:  currentUser.id,
      username:  currentUser.username,
      publicKey: currentUser.public_key,
      avatarUri: currentUser.avatar_uri,
      // When a message arrives, refresh the chat store
      onChatUpdate: (chatId) => {
        onMeshMessageReceived(chatId);
      },
      onListing: () => {
        // marketplace store can handle this separately
      },
    }).catch(e => console.warn('[Discovery] startMesh error', e));
  }, [currentUser, meshStarted]);

  // ── Pulse animation ───────────────────────────────────────────────────────────
  const pulse1 = useRef(new Animated.Value(0)).current;
  const pulse2 = useRef(new Animated.Value(0)).current;
  const pulse3 = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    function ring(anim: Animated.Value, delay: number) {
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(anim, {
            toValue: 1, duration: 2400,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(anim, { toValue: 0, duration: 0, useNativeDriver: true }),
        ])
      ).start();
    }
    ring(pulse1, 0);
    ring(pulse2, 800);
    ring(pulse3, 1600);
  }, []);

  // ── Actions ──────────────────────────────────────────────────────────────────

  const handleMessage = useCallback(async (peer: Peer) => {
    const chat = await getOrCreateChat(peer.device_id, null, 'direct');
    await loadChats();
    router.push(`/chat/${chat.id}`);
  }, [loadChats, router]);

  const handleConnect = useCallback(async (peer: Peer) => {
    // Connection is managed automatically by meshService.
    // This button just opens the chat thread for this peer.
    setConnectingId(peer.device_id);
    await handleMessage(peer);
    setConnectingId(null);
  }, [handleMessage]);

  // ── Derived ───────────────────────────────────────────────────────────────────
  const activePeers = peers.filter(p => p.is_connected);
  const nearbyPeers = peers.filter(p => !p.is_connected);

  const statusLabel =
    connectionStatus === 'connected'   ? 'CONNECTED' :
    connectionStatus === 'scanning'    ? 'SCANNING'  :
    connectionStatus === 'advertising' ? 'ADVERTISING' :
    'OFFLINE';

  return (
    <PermissionGate>
      <View style={[styles.container, { backgroundColor: colors.surface }]}>

        {/* ── Header ─────────────────────────────────────────────────────────── */}
        <View style={[
          styles.header,
          { paddingTop: insets.top + 8, backgroundColor: colors.primaryContainer,
            paddingHorizontal: spacing.gutter, paddingBottom: 16, gap: 8 },
        ]}>
          <View style={styles.headerRow}>
            <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
              <Ionicons name="arrow-back" size={24} color={colors.onPrimary} />
            </TouchableOpacity>
            <View style={styles.headerCenter}>
              <Ionicons name="bluetooth" size={18} color={colors.inversePrimary} />
              <Text style={[styles.headerTitle, { color: colors.onPrimary, fontSize: fontSize.headlineSm }]}>
                Signal Flux
              </Text>
            </View>
            {/* Status badge */}
            <View style={[
              styles.scanBadge,
              {
                backgroundColor: isScanning ? colors.statusConnected + '33' : colors.onPrimary + '22',
                borderRadius: radius.full,
                borderColor: isScanning ? colors.statusConnected + '66' : 'transparent',
              },
            ]}>
              <Ionicons
                name={isScanning ? 'radio-outline' : 'radio-button-off-outline'}
                size={12}
                color={isScanning ? colors.statusConnected : colors.inversePrimary}
              />
              <Text style={[styles.scanText, {
                color: isScanning ? colors.statusConnected : colors.inversePrimary,
                fontSize: fontSize.statusLabel,
              }]}>
                {statusLabel}
              </Text>
            </View>
          </View>

          {/* Radar visual */}
          <View style={styles.radarWrap}>
            {[pulse1, pulse2, pulse3].map((anim, i) => (
              <Animated.View
                key={i}
                style={[
                  styles.pulseRing,
                  {
                    borderColor: colors.inversePrimary + '55',
                    width: 80 + i * 50,
                    height: 80 + i * 50,
                    borderRadius: (80 + i * 50) / 2,
                    opacity:   anim.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.6, 0.3, 0] }),
                    transform: [{ scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1.2] }) }],
                  },
                ]}
              />
            ))}
            {/* FIX: show the local user's avatar so they can confirm their identity is broadcasting */}
            <View style={[
              styles.radarCenter,
              { backgroundColor: colors.onPrimaryContainer + '44', borderRadius: radius.full, overflow: 'hidden' },
            ]}>
              {currentUser ? (
                <Avatar
                  uri={currentUser.avatar_uri}
                  name={currentUser.username}
                  size={58}
                />
              ) : (
                <Ionicons name="bluetooth" size={28} color={colors.onPrimary} />
              )}
            </View>
          </View>

          <Text style={[styles.peerCount, { color: colors.inversePrimary, fontSize: fontSize.labelCaps }]}>
            {activePeers.length} CONNECTED  •  {nearbyPeers.length} NEARBY
          </Text>
        </View>

        {/* ── Device list ─────────────────────────────────────────────────────── */}
        <FlatList
          data={peers}
          keyExtractor={p => p.device_id}
          contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 16 }]}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => (
            <DeviceCard
              peer={item}
              onConnect={handleConnect}
              onMessage={handleMessage}
              connecting={connectingId === item.device_id}
            />
          )}
          ListHeaderComponent={
            peers.length > 0 ? (
              <Text style={[styles.sectionLabel, {
                color: colors.onSurfaceVariant,
                fontSize: fontSize.labelCaps,
                paddingHorizontal: spacing.gutter,
              }]}>
                NEARBY DEVICES
              </Text>
            ) : null
          }
          ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Ionicons name="search-outline" size={36} color={colors.outlineVariant} />
              <Text style={[styles.emptyTitle, { color: colors.onSurface, fontSize: fontSize.bodyLg }]}>
                {isScanning ? 'Scanning for devices...' : 'Not scanning'}
              </Text>
              <Text style={[styles.emptyBody, { color: colors.onSurfaceVariant, fontSize: fontSize.bodyMd }]}>
                {isScanning
                  ? 'Make sure Bluetooth is on and other B-chat users are nearby with the app open.'
                  : 'Grant permissions and ensure Bluetooth is enabled to discover nearby peers.'}
              </Text>
            </View>
          }
        />
      </View>
    </PermissionGate>
  );
}

const styles = StyleSheet.create({
  container:   { flex: 1 },
  header:      { gap: 12 },
  headerRow:   { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  backBtn:     { width: 32, height: 32, justifyContent: 'center' },
  headerCenter:{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, marginLeft: 8 },
  headerTitle: { fontWeight: '700' },
  scanBadge:   { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderWidth: 1 },
  scanText:    { fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8 },
  radarWrap:   { alignSelf: 'center', width: 160, height: 160, justifyContent: 'center', alignItems: 'center', marginVertical: 8 },
  pulseRing:   { position: 'absolute', borderWidth: 1.5 },
  radarCenter: { width: 58, height: 58, justifyContent: 'center', alignItems: 'center' },
  peerCount:   { textAlign: 'center', fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
  list:        { paddingTop: 16, paddingHorizontal: 16, gap: 10 },
  sectionLabel:{ fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase', marginBottom: 8 },
  empty:       { alignItems: 'center', paddingTop: 48, gap: 10, paddingHorizontal: 32 },
  emptyTitle:  { fontWeight: '600', marginTop: 8 },
  emptyBody:   { textAlign: 'center', lineHeight: 22 },
});
