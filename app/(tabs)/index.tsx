import { useEffect, useCallback, useState } from 'react';
import {
  View, Text, FlatList, StyleSheet, TouchableOpacity,
  TextInput, RefreshControl, Animated,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../constants/Theme';
import { useChatStore } from '../../stores/chatStore';
import { useMeshStore } from '../../stores/meshStore';
import { useAuthStore } from '../../stores/authStore';
import { Chat, Device } from '../../index/types';
import ChatListItem from '../../components/chat/ChatListItem';
import Avatar from '../../components/ui/Avatar';
import { useRef } from 'react';

export default function HomeScreen() {
  const router = useRouter();
  const { colors, spacing, fontSize, radius } = useTheme();
  const insets = useSafeAreaInsets();

  const { chats, loadChats, getPeerForChat } = useChatStore();
  const { connectionStatus, peers } = useMeshStore();
  const { currentUser } = useAuthStore();

  const [peerMap,    setPeerMap]    = useState<Record<string, Device | null>>({});
  const [search,     setSearch]     = useState('');
  const [refreshing, setRefreshing] = useState(false);

  // Scanning bar animation
  const scanX = useRef(new Animated.Value(-1)).current;
  useEffect(() => {
    Animated.loop(
      Animated.timing(scanX, { toValue: 1, duration: 2200, useNativeDriver: true })
    ).start();
  }, []);

  useEffect(() => { loadChats(); }, []);

  useEffect(() => {
    let active = true;
    async function loadPeers() {
      const map: Record<string, Device | null> = {};
      for (const chat of chats) {
        if (chat.peer_device_id) map[chat.id] = await getPeerForChat(chat);
      }
      if (active) setPeerMap(map);
    }
    loadPeers();
    return () => { active = false; };
  }, [chats]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadChats();
    setRefreshing(false);
  }, []);

  const filtered = search.trim()
    ? chats.filter(c => {
        const peer = peerMap[c.id];
        const name = peer?.username ?? c.peer_device_id ?? c.channel_name ?? '';
        return name.toLowerCase().includes(search.toLowerCase());
      })
    : chats;

  const isScanning = connectionStatus === 'scanning' || connectionStatus === 'connected';
  const connectedCount = peers.filter(p => p.is_connected).length;

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]}>
      {/* Sticky header */}
      <View style={[styles.header, {
        paddingTop: insets.top,
        backgroundColor: colors.surface + 'CC',
        borderBottomColor: colors.outlineVariant + '33',
      }]}>
        {/* Scanning gradient bar */}
        <View style={[styles.scanBarTrack, { backgroundColor: colors.surfaceContainer }]}>
          <Animated.View style={[styles.scanBarFill, {
            backgroundColor: colors.secondary,
            opacity: isScanning ? 0.6 : 0,
            transform: [{ translateX: scanX.interpolate({ inputRange: [-1, 1], outputRange: ['-100%' as any, '200%' as any] }) }],
          }]} />
        </View>

        <View style={[styles.headerInner, { paddingHorizontal: spacing.gutter, height: 64 }]}>
          {/* Left: avatar + name */}
          <View style={styles.headerLeft}>
            <View style={{ position: 'relative' }}>
              <Avatar uri={currentUser?.avatar_uri ?? null} name={currentUser?.username ?? 'U'} size={44} />
              <View style={[styles.onlineDot, { backgroundColor: colors.statusConnected, borderColor: colors.surface }]} />
            </View>
            <View style={styles.titleBlock}>
              <View style={styles.titleRow}>
                <Ionicons name="bluetooth" size={14} color={colors.secondary} />
                <Text style={[styles.appTitle, { color: colors.secondary, fontSize: fontSize.headlineSm }]}>
                  B-chat
                </Text>
              </View>
              <View style={styles.statusRow}>
                <View style={[styles.statusDot, { backgroundColor: isScanning ? colors.statusSearching : colors.statusOffline }]} />
                <Text style={[styles.statusText, { color: colors.onSurfaceVariant, fontSize: fontSize.statusLabel }]}>
                  {isScanning ? `Searching...` : 'Offline'}
                </Text>
              </View>
            </View>
          </View>
         {/* Right buttons */}
<View style={{ flexDirection: 'row', gap: 10 }}>
  {/* Market button */}
  <TouchableOpacity
    style={[styles.iconBtn, { backgroundColor: colors.surfaceContainerLow }]}
    onPress={() => router.push('/market')}
  >
    <Ionicons name="storefront-outline" size={20} color={colors.onSurface} />
  </TouchableOpacity>

  {/* Profile button */}
  <TouchableOpacity
    style={[styles.iconBtn, { backgroundColor: colors.surfaceContainerLow }]}
    onPress={() => router.push('/(tabs)/profile')}
  >
    <Ionicons name="settings-outline" size={20} color={colors.onSurface} />
  </TouchableOpacity>
</View>
        </View>
      </View>

      {/* Chat list */}
      <FlatList
        data={filtered}
        keyExtractor={item => item.id}
        renderItem={({ item }) => (
          <ChatListItem
            chat={item}
            peer={peerMap[item.id] ?? null}
            onPress={() => router.push(`/chat/${item.id}`)}
          />
        )}
        ListHeaderComponent={
          <View style={[styles.searchWrap, { paddingHorizontal: spacing.gutter, paddingTop: 12, paddingBottom: 4 }]}>
            {/* Peer count badge */}
            {connectedCount > 0 && (
              <View style={[styles.peerBadge, { backgroundColor: colors.primaryContainer + '22', borderColor: colors.outlineVariant + '44', borderRadius: radius.full }]}>
                <View style={[styles.peerDot, { backgroundColor: colors.statusConnected }]} />
                <Text style={[styles.peerText, { color: colors.onSurfaceVariant, fontSize: fontSize.statusLabel }]}>
                  {connectedCount} PEER{connectedCount !== 1 ? 'S' : ''} ACTIVE
                </Text>
              </View>
            )}
          </View>
        }
        ItemSeparatorComponent={() => (
          <View style={{ height: 1, marginLeft: 76, backgroundColor: colors.outlineVariant + '25' }} />
        )}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="bluetooth-outline" size={48} color={colors.outlineVariant} />
            <Text style={[styles.emptyTitle, { color: colors.onSurface, fontSize: fontSize.headlineSm }]}>
              No conversations yet
            </Text>
            <Text style={[styles.emptyBody, { color: colors.onSurfaceVariant, fontSize: fontSize.bodyMd }]}>
              Discover nearby B-chat users to start
              messaging without an internet connection.
            </Text>
            <TouchableOpacity
              style={[styles.discoverCta, { backgroundColor: colors.primaryContainer, borderRadius: radius.lg }]}
              onPress={() => router.push('/discovery')}
            >
              <Ionicons name="radio-outline" size={18} color={colors.onPrimary} />
              <Text style={[styles.discoverCtaText, { color: colors.onPrimary, fontSize: fontSize.bodyLg }]}>
                Discover Nearby
              </Text>
            </TouchableOpacity>
          </View>
        }
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.secondary} colors={[colors.secondary]} />
        }
        contentContainerStyle={[{ paddingBottom: 80 }, filtered.length === 0 && styles.emptyContainer]}
        showsVerticalScrollIndicator={false}
      />

      {/* FAB */}
      <TouchableOpacity
        style={[styles.fab, { backgroundColor: colors.primaryContainer, borderRadius: radius.full, bottom: insets.bottom + 16 }]}
        onPress={() => router.push('/discovery')}
        activeOpacity={0.85}
      >
        <Ionicons name="add" size={28} color={colors.onPrimary} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  root:          { flex: 1 },
  header:        { borderBottomWidth: 1, zIndex: 40 },
  scanBarTrack:  { height: 2, width: '100%', overflow: 'hidden' },
  scanBarFill:   { position: 'absolute', top: 0, left: 0, width: '50%', height: '100%' },
  headerInner:   { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  headerLeft:    { flexDirection: 'row', alignItems: 'center', gap: 10 },
  onlineDot:     { position: 'absolute', bottom: 0, right: 0, width: 13, height: 13, borderRadius: 7, borderWidth: 2 },
  titleBlock:    { gap: 2 },
  titleRow:      { flexDirection: 'row', alignItems: 'center', gap: 4 },
  appTitle:      { fontWeight: '700', letterSpacing: -0.3 },
  statusRow:     { flexDirection: 'row', alignItems: 'center', gap: 4 },
  statusDot:     { width: 6, height: 6, borderRadius: 3 },
  statusText:    { fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase' },
  iconBtn:       { width: 40, height: 40, borderRadius: 20, justifyContent: 'center', alignItems: 'center' },
  searchWrap:    { gap: 8 },
  peerBadge:     { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 4, borderWidth: 1, alignSelf: 'flex-start' },
  peerDot:       { width: 6, height: 6, borderRadius: 3 },
  peerText:      { fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase' },
  emptyContainer:{ flexGrow: 1 },
  empty:         { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, paddingTop: 80, gap: 12 },
  emptyTitle:    { fontWeight: '600', textAlign: 'center', marginTop: 8 },
  emptyBody:     { textAlign: 'center', lineHeight: 22 },
  discoverCta:   { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 20, paddingVertical: 12, marginTop: 8 },
  discoverCtaText: { fontWeight: '600' },
  fab:           { position: 'absolute', right: 20, width: 54, height: 54, justifyContent: 'center', alignItems: 'center', elevation: 4, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.2, shadowRadius: 4 },
});