import { useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, Animated, Dimensions,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../constants/Theme';

const { width } = Dimensions.get('window');

export default function SplashScreen() {
  const router = useRouter();
  const { colors, radius, fontSize } = useTheme();
  const insets = useSafeAreaInsets();

  const fadeAnim  = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(32)).current;
  const pulse1    = useRef(new Animated.Value(0.7)).current;
  const pulse2    = useRef(new Animated.Value(0.5)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim,  { toValue: 1, duration: 800, useNativeDriver: true }),
      Animated.timing(slideAnim, { toValue: 0, duration: 700, useNativeDriver: true }),
    ]).start();

    Animated.loop(Animated.sequence([
      Animated.timing(pulse1, { toValue: 1.15, duration: 1400, useNativeDriver: true }),
      Animated.timing(pulse1, { toValue: 0.7,  duration: 1400, useNativeDriver: true }),
    ])).start();
    Animated.loop(Animated.sequence([
      Animated.delay(700),
      Animated.timing(pulse2, { toValue: 1.3,  duration: 1400, useNativeDriver: true }),
      Animated.timing(pulse2, { toValue: 0.5,  duration: 1400, useNativeDriver: true }),
    ])).start();
  }, []);

  return (
    <View style={[styles.root, { backgroundColor: colors.primaryContainer, paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      {/* Fingerprint watermark */}
      <View style={styles.watermark} pointerEvents="none">
        <Ionicons name="finger-print-outline" size={width * 0.85} color={'#FFFFFF'} style={{ opacity: 0.03 }} />
      </View>

      <Animated.View style={[styles.hero, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
        {/* Radar rings */}
        <View style={styles.radarWrap}>
          <Animated.View style={[styles.ring, styles.ring2, { borderColor: colors.inversePrimary + '20', transform: [{ scale: pulse2 }] }]} />
          <Animated.View style={[styles.ring, styles.ring1, { borderColor: colors.inversePrimary + '35', transform: [{ scale: pulse1 }] }]} />
          <View style={[styles.iconCircle, { backgroundColor: colors.primary + 'AA', borderRadius: radius.xl }]}>
            <Ionicons name="bluetooth" size={36} color={colors.inversePrimary} />
          </View>
        </View>

        <Text style={[styles.appName, { color: colors.onPrimary, fontSize: fontSize.displayLg }]}>
          B-chat
        </Text>
        <Text style={[styles.tagline, { color: colors.inversePrimary, fontSize: fontSize.bodyLg }]}>
          Offline Proximity Messenger
        </Text>
        <View style={[styles.protocolChip, { backgroundColor: colors.primary + '55', borderRadius: radius.full }]}>
          <View style={[styles.chipDot, { backgroundColor: colors.statusSearching }]} />
          <Text style={[styles.chipText, { color: colors.inversePrimary, fontSize: fontSize.statusLabel }]}>
            B-CHAT PROTOCOL V1.0  //  P2P ENABLED
          </Text>
        </View>
      </Animated.View>

      <Animated.View style={[styles.bottom, { opacity: fadeAnim }]}>
        <TouchableOpacity
          style={[styles.primaryBtn, { backgroundColor: colors.onPrimary, borderRadius: radius.lg }]}
          onPress={() => router.push('/auth/journey')}
          activeOpacity={0.85}
        >
          <Ionicons name="flash" size={18} color={colors.primaryContainer} />
          <Text style={[styles.primaryBtnText, { color: colors.primaryContainer, fontSize: fontSize.headlineSm }]}>
            Get Started
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.secondaryBtn, { borderColor: colors.inversePrimary + '44', borderRadius: radius.lg }]}
          onPress={() => router.push('/auth/sign-in')}
          activeOpacity={0.85}
        >
          <Text style={[styles.secondaryBtnText, { color: colors.inversePrimary, fontSize: fontSize.bodyLg }]}>
            Already have an account?{'  '}
            <Text style={{ fontWeight: '700' }}>Sign In</Text>
          </Text>
        </TouchableOpacity>

        <View style={styles.iconRow}>
          <Ionicons name="radio-outline"       size={18} color={colors.inversePrimary + '44'} />
          <Ionicons name="git-network-outline" size={18} color={colors.inversePrimary + '44'} />
          <Ionicons name="wifi-outline"        size={18} color={colors.inversePrimary + '44'} />
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root:         { flex: 1, justifyContent: 'space-between', paddingHorizontal: 24, overflow: 'hidden' },
  watermark:    { position: 'absolute', top: -60, right: -80, opacity: 1 },
  hero:         { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 14 },
  radarWrap:    { width: 140, height: 140, justifyContent: 'center', alignItems: 'center', marginBottom: 8 },
  ring:         { position: 'absolute', borderWidth: 1, borderRadius: 999 },
  ring1:        { width: 110, height: 110 },
  ring2:        { width: 140, height: 140 },
  iconCircle:   { width: 72, height: 72, justifyContent: 'center', alignItems: 'center' },
  appName:      { fontWeight: '700', letterSpacing: -1, color: '#fff' },
  tagline:      { fontWeight: '500', textAlign: 'center' },
  protocolChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 5, marginTop: 4 },
  chipDot:      { width: 6, height: 6, borderRadius: 3 },
  chipText:     { fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
  bottom:       { paddingBottom: 32, gap: 12 },
  primaryBtn:   { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 16 },
  primaryBtnText: { fontWeight: '700' },
  secondaryBtn: { borderWidth: 1, alignItems: 'center', paddingVertical: 14 },
  secondaryBtnText: { fontWeight: '400', textAlign: 'center' },
  iconRow:      { flexDirection: 'row', justifyContent: 'center', gap: 24, marginTop: 4, opacity: 0.5 },
});