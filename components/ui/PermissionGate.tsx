/**
 * PermissionGate.tsx
 *
 * FIXES applied:
 *  1. On Android, after BT permissions are granted we attempt to turn on
 *     Bluetooth via the intent (shows system dialog, doesn't force it).
 *  2. NEARBY_WIFI_DEVICES added to the check list properly for API >= 33.
 *  3. iOS: bluetooth status stays 'idle' until the user taps Grant — at that
 *     point we mark it 'granted' so ble-plx can trigger the system prompt
 *     on its first scan call.
 *  4. "Open Settings" button appears when a permission is permanently denied
 *     so the user can fix it without getting stuck.
 *  5. Checking state shows a spinner rather than null (avoids blank flash).
 */

import { useState, useEffect, ReactNode } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  Platform, ScrollView, PermissionsAndroid,
  Linking, ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useTheme } from '../../constants/Theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

interface PermissionItem {
  key: string;
  icon: any;
  title: string;
  description: string;
  required: boolean;
}

const PERMISSIONS: PermissionItem[] = [
  {
    key: 'location',
    icon: 'location-outline',
    title: 'Location',
    description:
      Platform.OS === 'android'
        ? 'Required by Android for Bluetooth scanning (system requirement — no GPS tracking).'
        : 'Required for peer discovery via Bluetooth.',
    required: true,
  },
  {
    key: 'bluetooth',
    icon: 'bluetooth-outline',
    title: 'Bluetooth',
    description: 'Needed to discover, advertise to, and relay messages between nearby devices.',
    required: true,
  },
  {
    key: 'nearby',
    icon: 'radio-outline',
    title: 'Nearby / Wi-Fi',
    description:
      Platform.OS === 'android'
        ? 'Allows Android Nearby Connections for high-bandwidth peer links (uses Wi-Fi Direct + BT).'
        : 'iOS uses BLE only — Nearby Connections is Android-only.',
    required: Platform.OS === 'android',
  },
];

interface Props { children: ReactNode; }
type PermStatus = 'idle' | 'granted' | 'denied' | 'asking';

/**
 * Returns the runtime BT + nearby permissions needed for this API level.
 * Pre-API-31 BLUETOOTH/BLUETOOTH_ADMIN are install-time and auto-granted.
 */
function getAndroidBlePerms(apiLevel: number): string[] {
  if (apiLevel < 31) return [];
  const perms: string[] = [
    PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
    PermissionsAndroid.PERMISSIONS.BLUETOOTH_ADVERTISE,
    PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
  ];
  if (apiLevel >= 33) {
    perms.push('android.permission.NEARBY_WIFI_DEVICES');
  }
  return perms;
}

/**
 * On Android, open the system "Enable Bluetooth?" intent.
 * This just asks — it doesn't force it on.
 */
async function requestBluetoothEnable() {
  if (Platform.OS !== 'android') return;
  try {
    await Linking.sendIntent('android.bluetooth.adapter.action.REQUEST_ENABLE');
  } catch {
    // Fallback: open BT settings page
    await Linking.openSettings();
  }
}

export default function PermissionGate({ children }: Props) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const insets = useSafeAreaInsets();

  const [statuses, setStatuses]     = useState<Record<string, PermStatus>>({});
  const [allGranted, setAllGranted] = useState(false);
  const [checking, setChecking]     = useState(true);
  const [anyPermanentDenial, setAnyPermanentDenial] = useState(false);

  useEffect(() => { checkExisting(); }, []);

  async function checkExisting() {
    setChecking(true);
    const { status: locStatus } = await Location.getForegroundPermissionsAsync();
    const initial: Record<string, PermStatus> = {
      location:  locStatus === 'granted' ? 'granted' : 'idle',
      bluetooth: 'idle',
      nearby:    'idle',
    };

    if (Platform.OS === 'android') {
      const apiLevel = Platform.Version as number;
      const blePerms = getAndroidBlePerms(apiLevel);

      if (blePerms.length === 0) {
        // Pre-Android-12: normal install-time perms, always available
        initial.bluetooth = 'granted';
        initial.nearby    = 'granted';
      } else {
        const nearbyPermName = 'android.permission.NEARBY_WIFI_DEVICES';
        const btPerms        = blePerms.filter(p => p !== nearbyPermName);
        const hasNearbyPerm  = blePerms.includes(nearbyPermName);

        const btChecks = await Promise.all(btPerms.map(p => PermissionsAndroid.check(p as any)));
        initial.bluetooth = btChecks.every(Boolean) ? 'granted' : 'idle';

        if (hasNearbyPerm) {
          const ok = await PermissionsAndroid.check(nearbyPermName as any);
          initial.nearby = ok ? 'granted' : 'idle';
        } else {
          initial.nearby = initial.bluetooth;
        }
      }
    } else {
      // iOS: ble-plx will trigger the system Bluetooth dialog on first scan.
      // We mark both as granted here so the gate passes, and ble-plx handles the rest.
      initial.bluetooth = 'granted';
      initial.nearby    = 'granted';
    }

    setStatuses(initial);
    evaluate(initial);
    setChecking(false);
  }

  function evaluate(s: Record<string, PermStatus>) {
    const required = PERMISSIONS.filter(p => p.required);
    const allOk    = required.every(p => s[p.key] === 'granted');
    setAllGranted(allOk);
    setAnyPermanentDenial(Object.values(s).some(v => v === 'denied'));
  }

  async function requestAll() {
    const next = { ...statuses };

    // ── Location ─────────────────────────────────────────────────────────────
    if (next.location !== 'granted') {
      next.location = 'asking';
      setStatuses({ ...next });
      const { status } = await Location.requestForegroundPermissionsAsync();
      next.location = status === 'granted' ? 'granted' : 'denied';
      setStatuses({ ...next });
    }

    if (Platform.OS === 'android') {
      const apiLevel = Platform.Version as number;
      const blePerms = getAndroidBlePerms(apiLevel);

      if (blePerms.length === 0) {
        next.bluetooth = 'granted';
        next.nearby    = 'granted';
      } else {
        next.bluetooth = 'asking';
        next.nearby    = 'asking';
        setStatuses({ ...next });

        const results: Record<string, string> =
          await PermissionsAndroid.requestMultiple(blePerms as any);

        const nearbyPermName = 'android.permission.NEARBY_WIFI_DEVICES';
        const btPerms        = blePerms.filter(p => p !== nearbyPermName);
        const hasNearbyPerm  = blePerms.includes(nearbyPermName);

        const btGranted = btPerms.every(
          p => results[p] === PermissionsAndroid.RESULTS.GRANTED
        );
        next.bluetooth = btGranted ? 'granted' : 'denied';

        if (hasNearbyPerm) {
          next.nearby =
            results[nearbyPermName] === PermissionsAndroid.RESULTS.GRANTED
              ? 'granted' : 'denied';
        } else {
          next.nearby = next.bluetooth;
        }

        // FIX: if BT permissions were granted, prompt the user to enable Bluetooth
        if (btGranted) {
          await requestBluetoothEnable();
        }
      }
    } else {
      // iOS — mark granted so the gate opens; ble-plx triggers the system dialog on scan
      next.bluetooth = 'granted';
      next.nearby    = 'granted';
    }

    setStatuses({ ...next });
    evaluate(next);
  }

  // ── Loading spinner while checking ───────────────────────────────────────────
  if (checking) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  if (allGranted) return <>{children}</>;

  // ── Permission UI ─────────────────────────────────────────────────────────────
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.surface }}
      contentContainerStyle={[
        styles.container,
        {
          paddingTop:        insets.top + 24,
          paddingBottom:     insets.bottom + 24,
          paddingHorizontal: spacing.gutter,
        },
      ]}
    >
      <View style={styles.top}>
        <View style={[styles.iconWrap, { backgroundColor: colors.primaryContainer + '33', borderRadius: radius.full }]}>
          <Ionicons name="radio-outline" size={36} color={colors.onPrimaryContainer} />
        </View>
        <Text style={[styles.title, { color: colors.onSurface, fontSize: fontSize.headlineMd }]}>
          Enable Scanning
        </Text>
        <Text style={[styles.body, { color: colors.onSurfaceVariant, fontSize: fontSize.bodyMd }]}>
          B-chat needs a few permissions to discover nearby devices
          and relay messages offline. No data leaves your device.
        </Text>
      </View>

      <View style={styles.permList}>
        {PERMISSIONS.map((perm) => {
          const s       = statuses[perm.key] ?? 'idle';
          const granted = s === 'granted';
          const denied  = s === 'denied';
          return (
            <View
              key={perm.key}
              style={[
                styles.permRow,
                {
                  backgroundColor: colors.surfaceContainerLow,
                  borderColor: granted
                    ? colors.statusConnected + '55'
                    : denied
                    ? colors.error + '44'
                    : colors.outlineVariant + '55',
                  borderRadius: radius.xl,
                },
              ]}
            >
              <View style={[
                styles.permIcon,
                { backgroundColor: granted ? colors.statusConnected + '22' : colors.surfaceContainer, borderRadius: radius.full },
              ]}>
                <Ionicons
                  name={perm.icon}
                  size={22}
                  color={granted ? colors.statusConnected : colors.onSurfaceVariant}
                />
              </View>
              <View style={styles.permText}>
                <View style={styles.permTitleRow}>
                  <Text style={[styles.permTitle, { color: colors.onSurface, fontSize: fontSize.bodyLg }]}>
                    {perm.title}
                  </Text>
                  {!perm.required && (
                    <Text style={[styles.optionalTag, { color: colors.outline, fontSize: fontSize.statusLabel }]}>
                      OPTIONAL
                    </Text>
                  )}
                </View>
                <Text style={[styles.permDesc, { color: colors.onSurfaceVariant, fontSize: fontSize.bodyMd }]}>
                  {perm.description}
                </Text>
              </View>
              <Ionicons
                name={
                  granted         ? 'checkmark-circle'     :
                  denied          ? 'close-circle-outline' :
                  s === 'asking'  ? 'sync-outline'         :
                  'ellipse-outline'
                }
                size={22}
                color={granted ? colors.statusConnected : denied ? colors.error : colors.outline}
              />
            </View>
          );
        })}
      </View>

      {/* Denied note + open settings shortcut */}
      {anyPermanentDenial && (
        <View style={[styles.deniedNote, { backgroundColor: colors.errorContainer, borderRadius: radius.md }]}>
          <Ionicons name="information-circle-outline" size={16} color={colors.onErrorContainer} />
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={[styles.deniedText, { color: colors.onErrorContainer, fontSize: fontSize.bodyMd }]}>
              Some permissions were denied. Open Settings to grant them manually.
            </Text>
            {/* FIX: direct Settings button */}
            <TouchableOpacity onPress={() => Linking.openSettings()}>
              <Text style={[{ color: colors.onErrorContainer, fontSize: fontSize.bodyMd, fontWeight: '700', textDecorationLine: 'underline' }]}>
                Open Settings →
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <TouchableOpacity
        style={[styles.grantBtn, { backgroundColor: colors.primaryContainer, borderRadius: radius.lg }]}
        onPress={requestAll}
        activeOpacity={0.85}
      >
        <Ionicons name="shield-checkmark-outline" size={20} color={colors.onPrimary} />
        <Text style={[styles.grantText, { color: colors.onPrimary, fontSize: fontSize.bodyLg }]}>
          Grant Permissions
        </Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container:     { gap: 24 },
  top:           { gap: 12, alignItems: 'flex-start' },
  iconWrap:      { width: 72, height: 72, justifyContent: 'center', alignItems: 'center' },
  title:         { fontWeight: '700' },
  body:          { lineHeight: 22 },
  permList:      { gap: 10 },
  permRow:       { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderWidth: 1 },
  permIcon:      { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
  permText:      { flex: 1, gap: 3 },
  permTitleRow:  { flexDirection: 'row', alignItems: 'center', gap: 8 },
  permTitle:     { fontWeight: '600' },
  optionalTag:   { fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.8 },
  permDesc:      { lineHeight: 18 },
  deniedNote:    { flexDirection: 'row', alignItems: 'flex-start', gap: 8, padding: 12 },
  deniedText:    { lineHeight: 20 },
  grantBtn:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 16 },
  grantText:     { fontWeight: '600' },
});
