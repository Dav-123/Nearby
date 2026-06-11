import { View, Text, StyleSheet, TouchableOpacity, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../constants/Theme';
import { MarketplaceListing } from '../../types';

interface Props {
  listing: MarketplaceListing;
  onPress: () => void;
}

function formatSize(bytes: number | null): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1048576).toFixed(1)} MB`;
}

function hopLabel(count: number): string {
  if (count === 0) return 'Direct';
  return `${count} hop${count > 1 ? 's' : ''}`;
}

export default function MarketplaceCard({ listing, onPress }: Props) {
  const { colors, radius, fontSize } = useTheme();

  const typeIcon: any =
    listing.item_type === 'file'    ? 'document-outline' :
    listing.item_type === 'service' ? 'construct-outline' :
    'cube-outline';

  const hopColor =
    listing.hop_count === 0 ? colors.statusConnected :
    listing.hop_count <= 2  ? colors.statusWeak       :
    colors.outline;

  return (
    <TouchableOpacity
      style={[
        styles.card,
        {
          backgroundColor: colors.surfaceContainerLow,
          borderColor: colors.outlineVariant + '44',
          borderRadius: radius.xxl,
        },
      ]}
      onPress={onPress}
      activeOpacity={0.8}
    >
      {/* Image or type icon */}
      <View
        style={[
          styles.thumb,
          {
            backgroundColor: colors.surfaceContainer,
            borderRadius: radius.xl,
          },
        ]}
      >
        {listing.image_uri ? (
          <Image
            source={{ uri: listing.image_uri }}
            style={[styles.thumbImg, { borderRadius: radius.xl }]}
          />
        ) : (
          <Ionicons name={typeIcon} size={28} color={colors.onSurfaceVariant} />
        )}
        {listing.is_local && (
          <View
            style={[
              styles.localBadge,
              { backgroundColor: colors.primaryContainer, borderRadius: radius.sm },
            ]}
          >
            <Text style={[styles.localText, { color: colors.onPrimary, fontSize: fontSize.statusLabel }]}>
              MINE
            </Text>
          </View>
        )}
      </View>

      {/* Content */}
      <View style={styles.content}>
        <Text
          style={[styles.title, { color: colors.onSurface, fontSize: fontSize.bodyLg }]}
          numberOfLines={2}
        >
          {listing.title}
        </Text>

        {listing.description.length > 0 && (
          <Text
            style={[styles.desc, { color: colors.onSurfaceVariant, fontSize: fontSize.bodyMd }]}
            numberOfLines={2}
          >
            {listing.description}
          </Text>
        )}

        {/* File info */}
        {listing.file_name && (
          <View style={[styles.fileChip, { backgroundColor: colors.surfaceContainer, borderRadius: radius.md }]}>
            <Ionicons name="document-outline" size={12} color={colors.onSurfaceVariant} />
            <Text style={[styles.fileText, { color: colors.onSurfaceVariant, fontSize: fontSize.labelCaps }]}>
              {listing.file_name}
            </Text>
            {listing.file_size && (
              <Text style={[styles.fileSizeText, { color: colors.outline, fontSize: fontSize.statusLabel }]}>
                {formatSize(listing.file_size)}
              </Text>
            )}
          </View>
        )}

        {/* Tags */}
        {listing.tags.length > 0 && (
          <View style={styles.tags}>
            {listing.tags.slice(0, 3).map((tag) => (
              <View
                key={tag}
                style={[
                  styles.tag,
                  {
                    backgroundColor: colors.primaryContainer + '22',
                    borderColor: colors.outlineVariant + '55',
                    borderRadius: radius.full,
                  },
                ]}
              >
                <Text style={[styles.tagText, { color: colors.onPrimaryContainer, fontSize: fontSize.statusLabel }]}>
                  {tag}
                </Text>
              </View>
            ))}
          </View>
        )}

        {/* Footer */}
        <View style={styles.footer}>
          <Text style={[styles.price, { color: colors.primary, fontSize: fontSize.bodyLg }]}>
            {listing.price === 'free' ? 'Free' : listing.price}
          </Text>
          <View style={styles.footerRight}>
            <View style={[styles.hopChip, { backgroundColor: colors.surfaceContainer, borderRadius: radius.full }]}>
              <Ionicons name="git-merge-outline" size={10} color={hopColor} />
              <Text style={[styles.hopText, { color: hopColor, fontSize: fontSize.statusLabel }]}>
                {hopLabel(listing.hop_count)}
              </Text>
            </View>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    overflow: 'hidden',
  },
  thumb: {
    height: 120,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  thumbImg: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  localBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  localText: {
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  content: {
    padding: 12,
    gap: 7,
  },
  title: {
    fontWeight: '600',
    lineHeight: 20,
  },
  desc: {
    lineHeight: 18,
  },
  fileChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    alignSelf: 'flex-start',
  },
  fileText: {
    fontWeight: '500',
    letterSpacing: 0.3,
  },
  fileSizeText: {
    fontWeight: '400',
  },
  tags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  tag: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderWidth: 1,
  },
  tagText: {
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
  },
  price: {
    fontWeight: '700',
  },
  footerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  hopChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  hopText: {
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    fontSize: 9,
  },
});