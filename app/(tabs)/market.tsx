import { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  TextInput,
  ScrollView,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../constants/Theme';
import { useMarketplaceStore } from '../../stores/marketplaceStore';
import { useMeshStore } from '../../stores/meshStore';
import { MarketplaceListing } from '../../index/types';
import MarketplaceCard from '../../components/marketplace/MarketplaceCard';

type Filter = 'nearby' | 'newest' | 'trending' | 'files';

const FILTERS: { key: Filter; label: string; icon: any }[] = [
  { key: 'nearby',   label: 'Nearby',   icon: 'radio-outline' },
  { key: 'newest',   label: 'Newest',   icon: 'time-outline' },
  { key: 'trending', label: 'Trending', icon: 'trending-up-outline' },
  { key: 'files',    label: 'Files',    icon: 'document-outline' },
];

export default function MarketScreen() {
  const router = useRouter();
  const { colors, spacing, radius, fontSize } = useTheme();
  const insets = useSafeAreaInsets();

  const { listings, loadListings, isLoading, setSearchQuery, setFilter, getFilteredListings, activeFilter, searchQuery } =
    useMarketplaceStore();
  const { peers } = useMeshStore();

  const connectedCount = peers.filter((p) => p.is_connected).length;
  const filtered = getFilteredListings();

  useEffect(() => {
    loadListings();
  }, []);

  function openListing(l: MarketplaceListing) {
    router.push(`/marketplace/${l.id}`);
  }

  function openNewListing() {
    router.push('/marketplace/create');
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.surface }]}>
      {/* Header */}
      <View
        style={[
          styles.header,
          {
            paddingTop: insets.top + spacing.sm,
            paddingHorizontal: spacing.gutter,
            backgroundColor: colors.surface,
            borderBottomColor: colors.outlineVariant + '30',
          },
        ]}
      >
        <View style={styles.headerTop}>
          <View style={styles.headerLeft}>
            <Ionicons name="storefront-outline" size={20} color={colors.primary} />
            <Text style={[styles.title, { color: colors.onSurface, fontSize: fontSize.headlineMd }]}>
              Market
            </Text>
          </View>
          <TouchableOpacity
            style={[
              styles.createBtn,
              { backgroundColor: colors.primaryContainer, borderRadius: radius.lg },
            ]}
            onPress={openNewListing}
            activeOpacity={0.85}
          >
            <Ionicons name="add" size={18} color={colors.onPrimary} />
            <Text style={[styles.createText, { color: colors.onPrimary, fontSize: fontSize.bodyMd }]}>
              List Item
            </Text>
          </TouchableOpacity>
        </View>

        {/* Peer count pill */}
        <View
          style={[
            styles.peerPill,
            { backgroundColor: colors.primaryContainer + '22', borderRadius: radius.full, borderColor: colors.outlineVariant + '44' },
          ]}
        >
          <View style={[styles.peerDot, { backgroundColor: colors.statusConnected }]} />
          <Text style={[styles.peerText, { color: colors.onSurfaceVariant, fontSize: fontSize.labelCaps }]}>
            {connectedCount} PEERS NEARBY  •  {filtered.length} LISTING{filtered.length !== 1 ? 'S' : ''}
          </Text>
        </View>

        {/* Search */}
        <View
          style={[
            styles.searchRow,
            {
              backgroundColor: colors.surfaceContainerLow,
              borderColor: colors.outlineVariant + '55',
              borderRadius: radius.xl,
            },
          ]}
        >
          <Ionicons name="search-outline" size={16} color={colors.onSurfaceVariant} />
          <TextInput
            style={[styles.searchInput, { color: colors.onSurface, fontSize: fontSize.bodyMd }]}
            placeholder="Search listings..."
            placeholderTextColor={colors.onSurfaceVariant + '88'}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={16} color={colors.onSurfaceVariant} />
            </TouchableOpacity>
          )}
        </View>

        {/* Filter tabs */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterScroll}>
          <View style={styles.filterRow}>
            {FILTERS.map((f) => {
              const active = activeFilter === f.key;
              return (
                <TouchableOpacity
                  key={f.key}
                  style={[
                    styles.filterChip,
                    {
                      backgroundColor: active ? colors.primaryContainer : colors.surfaceContainerLow,
                      borderColor: active ? colors.onPrimaryContainer + '55' : colors.outlineVariant + '44',
                      borderRadius: radius.full,
                    },
                  ]}
                  onPress={() => setFilter(f.key)}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name={f.icon}
                    size={13}
                    color={active ? colors.inversePrimary : colors.onSurfaceVariant}
                  />
                  <Text
                    style={[
                      styles.filterText,
                      {
                        color: active ? colors.inversePrimary : colors.onSurfaceVariant,
                        fontSize: fontSize.bodyMd,
                      },
                    ]}
                  >
                    {f.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </ScrollView>
      </View>

      {/* Listings grid */}
      <FlatList
        data={filtered}
        keyExtractor={(l) => l.id}
        numColumns={2}
        columnWrapperStyle={styles.row}
        contentContainerStyle={[
          styles.listContent,
          { paddingBottom: insets.bottom + 24 },
        ]}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => (
          <View style={styles.cardWrap}>
            <MarketplaceCard listing={item} onPress={() => openListing(item)} />
          </View>
        )}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="storefront-outline" size={40} color={colors.outlineVariant} />
            <Text style={[styles.emptyTitle, { color: colors.onSurface, fontSize: fontSize.headlineSm }]}>
              No listings yet
            </Text>
            <Text style={[styles.emptyBody, { color: colors.onSurfaceVariant, fontSize: fontSize.bodyMd }]}>
              Listings from nearby devices propagate
              automatically via the mesh network.
              Be the first to post one.
            </Text>
            <TouchableOpacity
              style={[
                styles.emptyBtn,
                { backgroundColor: colors.primaryContainer, borderRadius: radius.lg },
              ]}
              onPress={openNewListing}
              activeOpacity={0.85}
            >
              <Ionicons name="add-outline" size={18} color={colors.onPrimary} />
              <Text style={[styles.emptyBtnText, { color: colors.onPrimary, fontSize: fontSize.bodyLg }]}>
                Create Listing
              </Text>
            </TouchableOpacity>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    gap: 10,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontWeight: '700' },
  createBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  createText: { fontWeight: '600' },
  peerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    alignSelf: 'flex-start',
    borderWidth: 1,
  },
  peerDot: { width: 6, height: 6, borderRadius: 3 },
  peerText: { fontWeight: '600', letterSpacing: 0.8, textTransform: 'uppercase' },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
  },
  searchInput: { flex: 1, padding: 0 },
  filterScroll: { marginHorizontal: -16 },
  filterRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 16 },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderWidth: 1,
  },
  filterText: { fontWeight: '500' },
  listContent: { paddingHorizontal: 12, paddingTop: 12, gap: 10 },
  row: { gap: 10 },
  cardWrap: { flex: 1 },
  empty: {
    alignItems: 'center',
    paddingTop: 64,
    paddingHorizontal: 32,
    gap: 12,
  },
  emptyTitle: { fontWeight: '600', marginTop: 8 },
  emptyBody: { textAlign: 'center', lineHeight: 22 },
  emptyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 20,
    paddingVertical: 12,
    marginTop: 8,
  },
  emptyBtnText: { fontWeight: '600' },
});