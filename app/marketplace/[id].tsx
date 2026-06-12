import { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Image, ActivityIndicator,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../constants/Theme';
import { useMarketplaceStore } from '../../stores/marketplaceStore';
import { useMeshStore } from '../../stores/meshStore';
import { useAuthStore } from '../../stores/authStore';
import { useLedgerStore } from '../../stores/ledgerStore';
import { getOrCreateChat } from '../../lib/db';
import { useChatStore } from '../../stores/chatStore';

function formatSize(bytes: number | null): string {
  if (!bytes) return '';
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1048576).toFixed(1)} MB`;
}

export default function ListingDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router  = useRouter();
  const { colors, spacing, radius, fontSize } = useTheme();
  const insets  = useSafeAreaInsets();

  const { listings, loadListings } = useMarketplaceStore();
  const { currentUser } = useAuthStore();
  const { loadChats } = useChatStore();
  const { createTransaction } = useLedgerStore();
  const { broadcastPacket } = useMeshStore();

  const listing = listings.find(l => l.id === id);
  const [paying, setPaying] = useState(false);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (listing) return;
    // Listing not in store yet (e.g. just created) — refresh once, then
    // give up gracefully instead of spinning forever.
    let cancelled = false;
    loadListings().finally(() => {
      if (!cancelled) setNotFound(true);
    });
    return () => { cancelled = true; };
  }, [id, listing]);

  if (!listing) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.surface }]}>
        {notFound ? (
          <>
            <Ionicons name="alert-circle-outline" size={32} color={colors.onSurfaceVariant} />
            <Text style={[styles.notFoundText, { color: colors.onSurfaceVariant, fontSize: fontSize.bodyLg }]}>
              Listing not found.
            </Text>
            <TouchableOpacity
              style={[styles.notFoundBtn, { backgroundColor: colors.primaryContainer, borderRadius: radius.lg }]}
              onPress={() => router.back()}
              activeOpacity={0.85}
            >
              <Text style={[styles.actionText, { color: colors.onPrimary, fontSize: fontSize.bodyMd }]}>
                Go back
              </Text>
            </TouchableOpacity>
          </>
        ) : (
          <ActivityIndicator color={colors.primary} />
        )}
      </View>
    );
  }

  const isMine = listing.seller_device_id === currentUser?.id;

  async function handleMessage() {
    if (!listing) return;
    const chat = await getOrCreateChat(listing.seller_device_id, null, 'direct');
    await loadChats();
    router.push(`/chat/${chat.id}`);
  }

  async function handlePay() {
    if (!listing || !currentUser || isMine) return;
    setPaying(true);
    try {
      await createTransaction({
        senderDeviceId:   currentUser.id,
        receiverDeviceId: listing.seller_device_id,
        amount:           listing.price === 'free' ? '0' : '1',
        currency:         'mesh-coin',
        description:      `Payment for: ${listing.title}`,
        privateKey:       currentUser.device_secret,
        broadcast:        broadcastPacket,
      });
      router.back();
    } finally {
      setPaying(false);
    }
  }

  const hopColor =
    listing.hop_count === 0 ? colors.statusConnected :
    listing.hop_count <= 2  ? colors.statusWeak :
    colors.outline;

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]}>
      {/* Header */}
      <View style={[styles.header, {
        paddingTop: insets.top + 4,
        backgroundColor: colors.surface,
        borderBottomColor: colors.outlineVariant + '25',
      }]}>
        <View style={[styles.headerInner, { height: 52, paddingHorizontal: spacing.gutter }]}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={22} color={colors.onSurface} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: colors.onSurface, fontSize: fontSize.bodyLg }]} numberOfLines={1}>
            {listing.title}
          </Text>
          <View style={{ width: 32 }} />
        </View>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 100 }]}>
        {/* Cover image */}
        {listing.image_uri ? (
          <Image source={{ uri: listing.image_uri }} style={styles.coverImg} resizeMode="cover" />
        ) : (
          <View style={[styles.coverPlaceholder, { backgroundColor: colors.surfaceContainerLow }]}>
            <Ionicons
              name={listing.item_type === 'file' ? 'document-outline' : listing.item_type === 'service' ? 'construct-outline' : 'cube-outline'}
              size={48}
              color={colors.onSurfaceVariant}
            />
          </View>
        )}

        <View style={{ paddingHorizontal: spacing.gutter, gap: 16, marginTop: 16 }}>
          {/* Title + price */}
          <View style={styles.titleRow}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={[styles.title, { color: colors.onSurface, fontSize: fontSize.headlineMd }]}>
                {listing.title}
              </Text>
              <View style={styles.metaRow}>
                <View style={[styles.typeBadge, { backgroundColor: colors.surfaceContainer, borderRadius: radius.full }]}>
                  <Text style={[styles.typeTxt, { color: colors.onSurfaceVariant, fontSize: fontSize.statusLabel }]}>
                    {listing.item_type.toUpperCase()}
                  </Text>
                </View>
                <View style={[styles.hopBadge, { backgroundColor: colors.surfaceContainer, borderRadius: radius.full }]}>
                  <Ionicons name="git-merge-outline" size={10} color={hopColor} />
                  <Text style={[styles.hopTxt, { color: hopColor, fontSize: fontSize.statusLabel }]}>
                    {listing.hop_count === 0 ? 'DIRECT' : `${listing.hop_count} HOPS`}
                  </Text>
                </View>
              </View>
            </View>
            <Text style={[styles.price, { color: colors.primary, fontSize: fontSize.headlineMd }]}>
              {listing.price === 'free' ? 'Free' : listing.price}
            </Text>
          </View>

          {/* Description */}
          {listing.description.length > 0 && (
            <View style={[styles.descCard, { backgroundColor: colors.surfaceContainerLow, borderColor: colors.outlineVariant + '33', borderRadius: radius.xl }]}>
              <Text style={[styles.sectionLabel, { color: colors.onSurfaceVariant, fontSize: fontSize.labelCaps }]}>
                DESCRIPTION
              </Text>
              <Text style={[styles.descText, { color: colors.onSurface, fontSize: fontSize.bodyMd }]}>
                {listing.description}
              </Text>
            </View>
          )}

          {/* File info */}
          {listing.file_name && (
            <View style={[styles.fileCard, { backgroundColor: colors.surfaceContainerLow, borderColor: colors.outlineVariant + '33', borderRadius: radius.xl }]}>
              <Ionicons name="document-outline" size={20} color={colors.statusConnected} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.fileName, { color: colors.onSurface, fontSize: fontSize.bodyMd }]} numberOfLines={2}>
                  {listing.file_name}
                </Text>
                <Text style={[styles.fileSize, { color: colors.onSurfaceVariant, fontSize: fontSize.labelCaps }]}>
                  {formatSize(listing.file_size)}  •  READY FOR MESH RELAY
                </Text>
              </View>
            </View>
          )}

          {/* Tags */}
          {listing.tags.length > 0 && (
            <View style={styles.tags}>
              {listing.tags.map(t => (
                <View key={t} style={[styles.tagChip, { backgroundColor: colors.primaryContainer + '22', borderColor: colors.outlineVariant + '44', borderRadius: radius.full }]}>
                  <Text style={[styles.tagText, { color: colors.onPrimaryContainer, fontSize: fontSize.statusLabel }]}>
                    #{t}
                  </Text>
                </View>
              ))}
            </View>
          )}

          {/* Contact info */}
          {listing.contact_info && (
            <View style={[styles.contactCard, { backgroundColor: colors.surfaceContainerLow, borderColor: colors.outlineVariant + '33', borderRadius: radius.xl }]}>
              <Text style={[styles.sectionLabel, { color: colors.onSurfaceVariant, fontSize: fontSize.labelCaps }]}>
                CONTACT
              </Text>
              <View style={styles.contactRow}>
                <Ionicons name="person-outline" size={18} color={colors.onSurfaceVariant} />
                <Text style={[styles.contactText, { color: colors.onSurface, fontSize: fontSize.bodyLg }]}>
                  {listing.contact_info}
                </Text>
              </View>
            </View>
          )}

          {/* Propagation info */}
          <View style={[styles.propCard, { backgroundColor: colors.primaryContainer + '15', borderColor: colors.outlineVariant + '33', borderRadius: radius.xl }]}>
            <Ionicons name="git-network-outline" size={18} color={colors.onPrimaryContainer} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.propTitle, { color: colors.onSurface, fontSize: fontSize.bodyMd }]}>
                Mesh Propagation
              </Text>
              <Text style={[styles.propBody, { color: colors.onSurfaceVariant, fontSize: fontSize.labelCaps }]}>
                This listing has traveled {listing.hop_count} hop{listing.hop_count !== 1 ? 's' : ''} from its origin.
                It was automatically relayed by peer devices on the mesh network.
              </Text>
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Action bar - fixed bottom */}
      {!isMine && (
        <View style={[styles.actionBar, {
          backgroundColor: colors.surfaceContainerLow,
          borderTopColor: colors.outlineVariant + '33',
          paddingBottom: insets.bottom + 8,
          paddingHorizontal: spacing.gutter,
          paddingTop: 10,
        }]}>
          <TouchableOpacity
            style={[styles.msgBtn, { backgroundColor: colors.surfaceContainerHigh, borderColor: colors.outlineVariant + '55', borderRadius: radius.lg }]}
            onPress={handleMessage}
            activeOpacity={0.85}
          >
            <Ionicons name="chatbubble-outline" size={18} color={colors.onSurface} />
            <Text style={[styles.actionText, { color: colors.onSurface, fontSize: fontSize.bodyLg }]}>
              Message
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.payBtn, { backgroundColor: colors.primaryContainer, borderRadius: radius.lg }]}
            onPress={handlePay}
            disabled={paying}
            activeOpacity={0.85}
          >
            {paying
              ? <ActivityIndicator color={colors.onPrimary} size="small" />
              : <>
                  <Ionicons name="send-outline" size={18} color={colors.onPrimary} />
                  <Text style={[styles.actionText, { color: colors.onPrimary, fontSize: fontSize.bodyLg }]}>
                    {listing.price === 'free' ? 'Request Free' : 'Pay & Request'}
                  </Text>
                </>
            }
          </TouchableOpacity>
        </View>
      )}
      {isMine && (
        <View style={[styles.actionBar, {
          backgroundColor: colors.surfaceContainerLow,
          borderTopColor: colors.outlineVariant + '33',
          paddingBottom: insets.bottom + 8,
          paddingHorizontal: spacing.gutter,
          paddingTop: 10,
        }]}>
          <View style={[styles.myListingNote, { backgroundColor: colors.primaryContainer + '22', borderRadius: radius.lg }]}>
            <Ionicons name="checkmark-circle" size={16} color={colors.statusConnected} />
            <Text style={[styles.myListingText, { color: colors.onSurfaceVariant, fontSize: fontSize.bodyMd }]}>
              This is your listing. Broadcasting to the mesh.
            </Text>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root:            { flex: 1 },
  centered:        { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12 },
  notFoundText:    { fontWeight: '500' },
  notFoundBtn:     { paddingHorizontal: 20, paddingVertical: 12 },
  header:          { borderBottomWidth: 1 },
  headerInner:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  backBtn:         { width: 32, height: 32, justifyContent: 'center' },
  headerTitle:     { flex: 1, fontWeight: '600', textAlign: 'center', marginHorizontal: 8 },
  content:         { gap: 0 },
  coverImg:        { width: '100%', height: 220 },
  coverPlaceholder:{ height: 160, justifyContent: 'center', alignItems: 'center' },
  titleRow:        { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  title:           { fontWeight: '700', letterSpacing: -0.3 },
  metaRow:         { flexDirection: 'row', gap: 8 },
  typeBadge:       { paddingHorizontal: 8, paddingVertical: 3 },
  typeTxt:         { fontWeight: '700', letterSpacing: 0.8 },
  hopBadge:        { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 8, paddingVertical: 3 },
  hopTxt:          { fontWeight: '700', letterSpacing: 0.5 },
  price:           { fontWeight: '700', letterSpacing: -0.5 },
  descCard:        { padding: 14, borderWidth: 1, gap: 8 },
  sectionLabel:    { fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
  descText:        { lineHeight: 20 },
  fileCard:        { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderWidth: 1 },
  fileName:        { fontWeight: '500', lineHeight: 18 },
  fileSize:        { fontWeight: '700', letterSpacing: 0.5, marginTop: 2 },
  tags:            { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tagChip:         { paddingHorizontal: 10, paddingVertical: 4, borderWidth: 1 },
  tagText:         { fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase' },
  contactCard:     { padding: 14, borderWidth: 1, gap: 8 },
  contactRow:      { flexDirection: 'row', alignItems: 'center', gap: 8 },
  contactText:     { fontWeight: '500' },
  propCard:        { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 14, borderWidth: 1 },
  propTitle:       { fontWeight: '600' },
  propBody:        { lineHeight: 16, fontWeight: '500', letterSpacing: 0.3, textTransform: 'uppercase', marginTop: 2 },
  actionBar:       { borderTopWidth: 1, flexDirection: 'row', gap: 10 },
  msgBtn:          { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingVertical: 14, borderWidth: 1 },
  payBtn:          { flex: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingVertical: 14 },
  actionText:      { fontWeight: '600' },
  myListingNote:   { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12, paddingHorizontal: 14 },
  myListingText:   { flex: 1, lineHeight: 20 },
});
