import { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../constants/Theme';
import { getDevice } from '../../lib/db';
import { getOrCreateChat } from '../../lib/db';
import { useChatStore } from '../../stores/chatStore';
import { useMarketplaceStore } from '../../stores/marketplaceStore';
import { Device } from '../../index/types';
import Avatar from '../../components/ui/Avatar';

export default function PeerProfileScreen() {
  const { deviceId } = useLocalSearchParams<{ deviceId: string }>();
  const router = useRouter();
  const { colors, spacing, radius, fontSize } = useTheme();
  const insets = useSafeAreaInsets();

  const { loadChats, chats } = useChatStore();
  const { listings } = useMarketplaceStore();

  const [device,  setDevice]  = useState<Device | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      if (!deviceId) { setLoading(false); return; }
      const d = await getDevice(deviceId);
      setDevice(d);
      setLoading(false);
    }
    load();
  }, [deviceId]);

  const peerChats    = chats.filter(c => c.peer_device_id === deviceId);
  const peerListings = listings.filter(l => l.seller_device_id === deviceId);
  const chatCount    = peerChats.length;
  const listingCount = peerListings.length;

  async function handleStartChat() {
    const chat = await getOrCreateChat(deviceId, null, 'direct');
    await loadChats();
    router.push(`/chat/${chat.id}`);
  }

  if (loading) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.surface }]}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  const displayName = device?.username ?? deviceId ?? 'Unknown';
  const isNearby    = device ? (Date.now() - device.last_seen < 120000) : false;

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]}>
      {/* Header */}
      <View style={[styles.header, {
        paddingTop: insets.top + 4,
        backgroundColor: colors.surface + 'CC',
        borderBottomColor: colors.outlineVariant + '25',
      }]}>
        <View style={[styles.headerInner, { height: 52, paddingHorizontal: spacing.gutter }]}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={22} color={colors.onSurface} />
          </TouchableOpacity>
          <View style={styles.headerTitle}>
            <Ionicons name="bluetooth" size={14} color={colors.secondary} />
            <Text style={[styles.headerTitleText, { color: colors.onSurface, fontSize: fontSize.bodyLg }]}>
              B-chat Profile
            </Text>
          </View>
          <TouchableOpacity style={styles.moreBtn}>
            <Ionicons name="ellipsis-vertical" size={20} color={colors.onSurfaceVariant} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24, paddingHorizontal: spacing.gutter }]}>
        {/* Avatar section */}
        <View style={styles.avatarSection}>
          <View style={[styles.avatarRing, { borderRadius: radius.xxl, shadowColor: '#000' }]}>
            <Avatar uri={device?.avatar_uri ?? null} name={displayName} size={128} />
            {isNearby && (
              <View style={[styles.onlineDot, { backgroundColor: colors.statusConnected, borderColor: colors.surface }]} />
            )}
          </View>
          <Text style={[styles.peerName, { color: colors.onSurface, fontSize: fontSize.headlineMd }]}>
            {displayName}
          </Text>
          {isNearby && (
            <View style={[styles.nearbyBadge, { backgroundColor: colors.statusConnected + '1A', borderColor: colors.statusConnected + '44', borderRadius: radius.full }]}>
              <Ionicons name="radio-outline" size={12} color={colors.statusConnected} />
              <Text style={[styles.nearbyText, { color: colors.statusConnected, fontSize: fontSize.statusLabel }]}>
                NEARBY  •  {device?.hop_distance === 0 ? 'DIRECT' : `${device?.hop_distance} HOP${device?.hop_distance !== 1 ? 'S' : ''}`}
              </Text>
            </View>
          )}
          {(device as any)?.bio && (
            <Text style={[styles.bio, { color: colors.onSurfaceVariant, fontSize: fontSize.bodyMd }]}>
              {(device as any).bio}
            </Text>
          )}
        </View>

        {/* CTA buttons */}
        <View style={styles.ctaRow}>
          <TouchableOpacity
            style={[styles.ctaBtn, styles.ctaBtnPrimary, { backgroundColor: colors.primary, borderRadius: radius.xl }]}
            onPress={handleStartChat}
            activeOpacity={0.85}
          >
            <Ionicons name="chatbubble-outline" size={18} color={colors.onPrimary} />
            <Text style={[styles.ctaBtnText, { color: colors.onPrimary, fontSize: fontSize.labelCaps }]}>
              START CHAT
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.ctaBtn, { backgroundColor: colors.surfaceContainerHigh, borderRadius: radius.xl }]}
            onPress={() => router.push('/(tabs)/market')}
            activeOpacity={0.85}
          >
            <Ionicons name="storefront-outline" size={18} color={colors.onSurface} />
            <Text style={[styles.ctaBtnText, { color: colors.onSurface, fontSize: fontSize.labelCaps }]}>
              VIEW LISTINGS
            </Text>
          </TouchableOpacity>
        </View>

        {/* Stats */}
        <View style={styles.statsRow}>
          {[
            { value: String(chatCount),    label: 'CHATS' },
            { value: String(listingCount), label: 'LISTINGS' },
            { value: `${device?.trust_score ?? 99}%`, label: 'RELIABILITY' },
          ].map(stat => (
            <View key={stat.label} style={[styles.statCard, { backgroundColor: colors.surfaceContainerLow, borderColor: colors.outlineVariant + '33', borderRadius: radius.xxl }]}>
              <Text style={[styles.statValue, { color: colors.secondary, fontSize: fontSize.headlineMd }]}>
                {stat.value}
              </Text>
              <Text style={[styles.statLabel, { color: colors.outline, fontSize: fontSize.statusLabel }]}>
                {stat.label}
              </Text>
            </View>
          ))}
        </View>

        {/* Technical specs */}
        <View style={styles.specsSection}>
          <Text style={[styles.specsSectionLabel, { color: colors.outline, fontSize: fontSize.labelCaps }]}>
            TECHNICAL SPECS
          </Text>
          <View style={[styles.specsCard, { backgroundColor: colors.surfaceContainerLow, borderColor: colors.outlineVariant + '33', borderRadius: radius.xxl }]}>
            {[
              { icon: 'hardware-chip-outline', label: 'Device',       value: 'Mesh Node' },
              { icon: 'radio-outline',         label: 'Last Seen',    value: device ? `${Math.round((Date.now() - device.last_seen) / 60000)}m ago` : 'Unknown' },
              { icon: 'git-merge-outline',     label: 'Hop Distance', value: device?.hop_distance === 0 ? 'Direct' : `${device?.hop_distance} hops` },
              { icon: 'finger-print-outline',  label: 'Public Key',   value: (device?.public_key?.substring(0, 12) ?? 'N/A') + '...' },
            ].map((spec, i, arr) => (
              <View key={spec.label} style={[styles.specRow, { borderBottomWidth: i < arr.length - 1 ? 1 : 0, borderBottomColor: colors.outlineVariant + '1A' }]}>
                <View style={[styles.specIcon, { backgroundColor: colors.surfaceVariant + '55', borderRadius: radius.lg }]}>
                  <Ionicons name={spec.icon as any} size={14} color={colors.onSurfaceVariant} />
                </View>
                <Text style={[styles.specLabel, { color: colors.onSurface, fontSize: fontSize.bodyMd }]}>
                  {spec.label}
                </Text>
                <Text style={[styles.specValue, { color: colors.onSurfaceVariant, fontSize: fontSize.labelCaps }]}>
                  {spec.value}
                </Text>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root:              { flex: 1 },
  centered:          { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header:            { borderBottomWidth: 1 },
  headerInner:       { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  backBtn:           { width: 32, height: 32, justifyContent: 'center' },
  headerTitle:       { flexDirection: 'row', alignItems: 'center', gap: 5, flex: 1, justifyContent: 'center' },
  headerTitleText:   { fontWeight: '600' },
  moreBtn:           { width: 32, height: 32, justifyContent: 'center', alignItems: 'center' },
  content:           { gap: 20, paddingTop: 24 },
  avatarSection:     { alignItems: 'center', gap: 10 },
  avatarRing:        { overflow: 'hidden', position: 'relative', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.15, shadowRadius: 8, elevation: 4 },
  onlineDot:         { position: 'absolute', bottom: 4, right: 4, width: 18, height: 18, borderRadius: 9, borderWidth: 3 },
  peerName:          { fontWeight: '700', letterSpacing: -0.5 },
  nearbyBadge:       { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 4, borderWidth: 1 },
  nearbyText:        { fontWeight: '700', letterSpacing: 0.8 },
  bio:               { textAlign: 'center', lineHeight: 20, maxWidth: 300 },
  ctaRow:            { flexDirection: 'row', gap: 12 },
  ctaBtn:            { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14 },
  ctaBtnPrimary:     {},
  ctaBtnText:        { fontWeight: '700', letterSpacing: 0.5 },
  statsRow:          { flexDirection: 'row', gap: 12 },
  statCard:          { flex: 1, padding: 16, alignItems: 'center', borderWidth: 1, gap: 4 },
  statValue:         { fontWeight: '700', letterSpacing: -0.5 },
  statLabel:         { fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
  specsSection:      { gap: 8 },
  specsSectionLabel: { fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase', paddingHorizontal: 4 },
  specsCard:         { borderWidth: 1, overflow: 'hidden' },
  specRow:           { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  specIcon:          { width: 32, height: 32, justifyContent: 'center', alignItems: 'center' },
  specLabel:         { flex: 1, fontWeight: '500' },
  specValue:         { fontWeight: '700', letterSpacing: 0.5, fontFamily: 'monospace' },
});
