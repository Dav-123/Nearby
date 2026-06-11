import { useState, useEffect, ReactNode } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Platform,
  ScrollView,
  PermissionsAndroid,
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
    description: Platform.OS === 'android'
      ? 'Required by Android for Bluetooth device scanning (system requirement, not GPS tracking).'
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
    title: 'Nearby Devices',
    description: Platform.OS === 'android'
      ? 'Allows Android Nearby Connections for high-bandwidth peer links.'
      : 'iOS uses BLE only — Nearby Connections is Android-only.',
    required: Platform.OS === 'android',
  },
];

interface Props {
  children: ReactNode;
}

type PermStatus = 'idle' | 'granted' | 'denied' | 'asking';

// Android 12 (API 31) introduced runtime BT permissions; Android 13 (API 33)
// added NEARBY_WIFI_DEVICES, which expo-nearby-connections' P2P_CLUSTER
// strategy needs (it falls back to Wi-Fi for higher-bandwidth links).
function getAndroidBlePerms(apiLevel: number): string[] {
  if (apiLevel < 31) return []; // BLUETOOTH/BLUETOOTH_ADMIN are normal perms pre-12, auto-granted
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

export default function PermissionGate({ children }: Props) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const insets = useSafeAreaInsets();

  const [statuses, setStatuses]     = useState<Record<string, PermStatus>>({});
  const [allGranted, setAllGranted] = useState(false);
  const [checking, setChecking]     = useState(true);

  useEffect(() => {
    checkExisting();
  }, []);

  async function checkExisting() {
    setChecking(true);
    const { status: locStatus } = await Location.getForegroundPermissionsAsync();
    const initial: Record<string, PermStatus> = {
      location: locStatus === 'granted' ? 'granted' : 'idle',
      bluetooth: 'idle',
      nearby: 'idle',
    };

    if (Platform.OS === 'android') {
      const apiLevel = Platform.Version as number;
      const blePerms = getAndroidBlePerms(apiLevel);

      if (blePerms.length === 0) {
        // Pre-Android-12: BLUETOOTH/BLUETOOTH_ADMIN are normal install-time perms.
        initial.bluetooth = 'granted';
        initial.nearby    = 'granted';
      } else {
        const nearbyPermName = 'android.permission.NEARBY_WIFI_DEVICES';
        const btPerms = blePerms.filter((p) => p !== nearbyPermName);
        const hasNearbyPerm = blePerms.includes(nearbyPermName);

        const btChecks = await Promise.all(btPerms.map((p) => PermissionsAndroid.check(p as any)));
        initial.bluetooth = btChecks.every(Boolean) ? 'granted' : 'idle';

        if (hasNearbyPerm) {
          const ok = await PermissionsAndroid.check(nearbyPermName as any);
          initial.nearby = ok ? 'granted' : 'idle';
        } else {
          initial.nearby = initial.bluetooth; // no separate permission needed below API 33
        }
      }
    } else {
      // iOS: ble-plx triggers the system Bluetooth prompt on first scan,
      // and Nearby Connections (Multipeer) doesn't need a separate grant.
      initial.bluetooth = 'idle';
      initial.nearby    = 'granted';
    }

    setStatuses(initial);

    const required = PERMISSIONS.filter((p) => p.required);
    const allOk = required.every((p) => initial[p.key] === 'granted');
    setAllGranted(allOk);
    setChecking(false);
  }

  async function requestAll() {
    const next = { ...statuses };

    // Location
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

        const results: Record<string, string> = await PermissionsAndroid.requestMultiple(blePerms as any);

        const nearbyPermName = 'android.permission.NEARBY_WIFI_DEVICES';
        const btPerms = blePerms.filter((p) => p !== nearbyPermName);
        const hasNearbyPerm = blePerms.includes(nearbyPermName);

        const btGranted = btPerms.every(
          (p) => results[p] === PermissionsAndroid.RESULTS.GRANTED
        );
        next.bluetooth = btGranted ? 'granted' : 'denied';

        if (hasNearbyPerm) {
          next.nearby = results[nearbyPermName] === PermissionsAndroid.RESULTS.GRANTED
            ? 'granted' : 'denied';
        } else {
          next.nearby = next.bluetooth;
        }
      }
    } else {
      // iOS — react-native-ble-plx triggers the system Bluetooth prompt the
      // first time it starts scanning; Nearby (Multipeer) needs no separate grant.
      next.bluetooth = 'granted';
      next.nearby    = 'granted';
    }

    setStatuses({ ...next });

    const required = PERMISSIONS.filter((p) => p.required);
    const allOk = required.every((p) => next[p.key] === 'granted');
    setAllGranted(allOk);
  }

  if (checking) return null;
  if (allGranted) return <>{children}</>;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.surface }}
      contentContainerStyle={[
        styles.container,
        {
          paddingTop: insets.top + 24,
          paddingBottom: insets.bottom + 24,
          paddingHorizontal: spacing.gutter,
        },
      ]}
    >
      <View style={styles.top}>
        <View
          style={[
            styles.iconWrap,
            { backgroundColor: colors.primaryContainer + '33', borderRadius: radius.full },
          ]}
        >
          <Ionicons name="radio-outline" size={36} color={colors.onPrimaryContainer} />
        </View>
        <Text style={[styles.title, { color: colors.onSurface, fontSize: fontSize.headlineMd }]}>
          Scanning Permissions
        </Text>
        <Text style={[styles.body, { color: colors.onSurfaceVariant, fontSize: fontSize.bodyMd }]}>
          B-chat needs a few permissions to discover
          nearby devices and relay messages offline.
          No data leaves your device.
        </Text>
      </View>

      <View style={styles.permList}>
        {PERMISSIONS.map((perm) => {
          const s = statuses[perm.key] ?? 'idle';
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
              <View
                style={[
                  styles.permIcon,
                  {
                    backgroundColor: granted
                      ? colors.statusConnected + '22'
                      : colors.surfaceContainer,
                    borderRadius: radius.full,
                  },
                ]}
              >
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
                  granted  ? 'checkmark-circle'       :
                  denied   ? 'close-circle-outline'   :
                  s === 'asking' ? 'sync-outline'      :
                  'ellipse-outline'
                }
                size={22}
                color={
                  granted  ? colors.statusConnected :
                  denied   ? colors.error           :
                  colors.outline
                }
              />
            </View>
          );
        })}
      </View>

      {Object.values(statuses).some((s) => s === 'denied') && (
        <View style={[styles.deniedNote, { backgroundColor: colors.errorContainer, borderRadius: radius.md }]}>
          <Ionicons name="information-circle-outline" size={16} color={colors.onErrorContainer} />
          <Text style={[styles.deniedText, { color: colors.onErrorContainer, fontSize: fontSize.bodyMd }]}>
            Some permissions were denied. Open Settings to grant them manually.
          </Text>
        </View>
      )}

      <TouchableOpacity
        style={[
          styles.grantBtn,
          { backgroundColor: colors.primaryContainer, borderRadius: radius.lg },
        ]}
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
  container: { gap: 24 },
  top: { gap: 12, alignItems: 'flex-start' },
  iconWrap: { width: 72, height: 72, justifyContent: 'center', alignItems: 'center' },
  title: { fontWeight: '700' },
  body: { lineHeight: 22 },
  permList: { gap: 10 },
  permRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderWidth: 1,
  },
  permIcon: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
  permText: { flex: 1, gap: 3 },
  permTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  permTitle: { fontWeight: '600' },
  optionalTag: { fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.8 },
  permDesc: { lineHeight: 18 },
  deniedNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 12,
  },
  deniedText: { flex: 1, lineHeight: 20 },
  grantBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 16,
  },
  grantText: { fontWeight: '600' },
});