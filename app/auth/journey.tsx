import { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Dimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../constants/Theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const { width } = Dimensions.get('window');

const JOURNEYS = [
  {
    key: 'chat',
    icon: 'chatbubble' as const,
    badge: 'Node Active',
    title: 'Chat Nearby Users',
    description: 'Discover and message people nearby over encrypted peer-to-peer protocols.',
    route: '/auth/sign-in' as const,
  },
  {
    key: 'market',
    icon: 'storefront' as const,
    badge: 'Local Mesh',
    title: 'Explore Marketplace',
    description: 'See what people around you are listing for exchange or local services.',
    route: '/auth/sign-in' as const,
  },
];

export default function JourneyScreen() {
  const router = useRouter();
  const { colors, spacing, radius, fontSize } = useTheme();
  const insets = useSafeAreaInsets();
  const [currentIndex, setCurrentIndex] = useState(0);

  const handleSelect = (route: string) => {
    router.push(route as any);
  };

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.surface,
          paddingTop: insets.top + spacing.lg,
          paddingBottom: insets.bottom + spacing.md,
          paddingHorizontal: spacing.gutter,
        },
      ]}
    >
      <View style={styles.header}>
        <View style={[styles.logoWrap, { backgroundColor: colors.primaryContainer, borderRadius: radius.xl }]}>
          <Ionicons name="bluetooth" size={24} color={colors.inversePrimary} />
        </View>
        <Text style={[styles.appTitle, { color: colors.onSurface, fontSize: fontSize.headlineLg }]}>
          Bchat
        </Text>
        <Text style={[styles.appSub, { color: colors.onSurfaceVariant, fontSize: fontSize.bodyMd }]}>
          Establish your local connection intent.
        </Text>
      </View>

      <View style={styles.cards}>
        {JOURNEYS.map((journey, i) => (
          <TouchableOpacity
            key={journey.key}
            style={[
              styles.card,
              {
                backgroundColor: colors.surfaceContainerLow,
                borderRadius: radius.xxl,
                borderColor: colors.outlineVariant,
              },
            ]}
            onPress={() => handleSelect(journey.route)}
            activeOpacity={0.85}
          >
            <View style={styles.cardTop}>
              <View style={styles.cardLeft}>
                <View
                  style={[
                    styles.iconCircle,
                    {
                      borderColor: colors.outlineVariant,
                      borderRadius: radius.full,
                      borderWidth: 1,
                    },
                  ]}
                >
                  <Ionicons name={journey.icon} size={28} color={colors.onSurface} />
                </View>
                <View style={styles.cardTextBlock}>
                  <Text
                    style={[
                      styles.badgeText,
                      { color: colors.onPrimaryContainer, fontSize: fontSize.labelCaps },
                    ]}
                  >
                    {journey.badge}
                  </Text>
                  <Text
                    style={[styles.cardTitle, { color: colors.onSurface, fontSize: fontSize.headlineSm }]}
                  >
                    {journey.title}
                  </Text>
                  <Text
                    style={[
                      styles.cardDesc,
                      { color: colors.onSurfaceVariant, fontSize: fontSize.bodyMd },
                    ]}
                  >
                    {journey.description}
                  </Text>
                </View>
              </View>
              <View
                style={[
                  styles.arrowCircle,
                  { borderColor: colors.outlineVariant, borderWidth: 1, borderRadius: radius.full },
                ]}
              >
                <Ionicons name="arrow-forward" size={18} color={colors.onSurface} />
              </View>
            </View>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.dots}>
        {[0, 1, 2].map((i) => (
          <View
            key={i}
            style={[
              styles.dot,
              {
                backgroundColor:
                  i === 0 ? colors.primary : colors.outlineVariant + '99',
                width: i === 0 ? 24 : 8,
              },
            ]}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    alignItems: 'flex-start',
    marginBottom: 32,
    gap: 8,
  },
  logoWrap: {
    width: 48,
    height: 48,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
  },
  appTitle: {
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  appSub: {
    lineHeight: 20,
  },
  cards: {
    flex: 1,
    gap: 16,
  },
  card: {
    flex: 1,
    padding: 20,
    borderWidth: 1,
    overflow: 'hidden',
  },
  cardTop: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  cardLeft: {
    flex: 1,
    gap: 16,
  },
  iconCircle: {
    width: 56,
    height: 56,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardTextBlock: {
    gap: 4,
  },
  badgeText: {
    fontWeight: '500',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  cardTitle: {
    fontWeight: '600',
  },
  cardDesc: {
    lineHeight: 20,
    marginTop: 4,
  },
  arrowCircle: {
    width: 32,
    height: 32,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    paddingTop: 16,
  },
  dot: {
    height: 4,
    borderRadius: 2,
  },
});
