import { useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView, Switch,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { isOnline, syncAll } from '../../lib/syncService';
import { useAuthStore } from '../../stores/authStore';
import { useMeshStore } from '../../stores/meshStore';
import Avatar from '../../components/ui/Avatar';

export default function ProfileTab() {
  const router  = useRouter();
  const { colors, spacing, radius, fontSize, isDark, toggleTheme } = useTheme();
  const insets  = useSafeAreaInsets();

  const { currentUser, clearUser } = useAuthStore();
  const { connectionStatus, peers } = useMeshStore();

  const [btEnabled,   setBtEnabled]   = useState(true);
  const [syncStatus,  setSyncStatus]  = useState<'idle' | 'syncing' | 'ok' | 'offline'>('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [notifOn,     setNotifOn]     = useState(true);

  const connectedPeers = peers.filter(p => p.is_connected).length;

  const handleSync = useCallback(async () => {
    if (syncStatus === 'syncing') return; // prevent double taps

    setSyncStatus('syncing');
    const online = await isOnline();
    if (!online) {
      setSyncStatus('offline');
      setTimeout(() => setSyncStatus('idle'), 3000);
      return;
    }
    const result = await syncAll();
    if (result.ok) {
      setSyncStatus('ok');
      setLastSyncedAt(new Date());
    } else {
      setSyncStatus('offline');
    }
    setTimeout(() => setSyncStatus('idle'), 3000);
  }, [syncStatus]);

  const deviceIdShort = currentUser?.id?.substring(0, 12) ?? 'N/A';

  // Derived display values for the Data Sync row
  const syncDotColor =
    syncStatus === 'syncing' ? colors.secondary
    : syncStatus === 'offline' ? colors.statusOffline
    : colors.statusConnected; // 'idle' and 'ok' both read as "good"

  const formatLastSynced = (date: Date | null) => {
    if (!date) return 'Not synced yet';
    const diffMs = Date.now() - date.getTime();
    const diffMin = Math.floor(diffMs / 60000);
    if (diffMin < 1) return 'Synced just now';
    if (diffMin === 1) return 'Synced 1m ago';
    if (diffMin < 60) return `Synced ${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    return `Synced ${diffHr}h ago`;
  };

  const syncSubtitle =
    syncStatus === 'syncing' ? 'Syncing…'
    : syncStatus === 'offline' ? 'Offline — sync failed'
    : formatLastSynced(lastSyncedAt);

  const syncButtonLabel = syncStatus === 'syncing' ? 'SYNCING…' : 'SYNC NOW';

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]}>
      {/* Header */}
      <View style={[styles.header, {
        paddingTop: insets.top,
        backgroundColor: colors.surfaceContainerLowest,
        borderBottomColor: colors.outlineVariant + '33',
        height: insets.top + 56,
      }]}>
        <View style={[styles.headerInner, { paddingHorizontal: spacing.gutter }]}>
          <View style={styles.headerLeft}>
            <Ionicons name="bluetooth" size={16} color={colors.secondary} />
            <Text style={[styles.headerTitle, { color: colors.secondary, fontSize: fontSize.headlineSm }]}>
              B-chat
            </Text>
          </View>
          <TouchableOpacity style={[styles.iconBtn, { backgroundColor: colors.surfaceContainerHigh, borderRadius: radius.full }]}>
            <Ionicons name="ellipsis-vertical" size={18} color={colors.onSurfaceVariant} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 32, paddingHorizontal: spacing.gutter }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Profile card */}
        <View style={[styles.profileCard, {
          backgroundColor: colors.surfaceContainer,
          borderColor: colors.outlineVariant + '33',
          borderRadius: radius.xl,
          marginTop: spacing.md,
        }]}>
          <Avatar uri={currentUser?.avatar_uri ?? null} name={currentUser?.username ?? 'U'} size={64} />
          <View style={styles.profileInfo}>
            <Text style={[styles.profileName, { color: colors.onSurface, fontSize: fontSize.headlineSm }]}>
              {currentUser?.username ?? 'Unknown Operator'}
            </Text>
            <View style={styles.profileMetaRow}>
              <View style={[styles.idBadge, { backgroundColor: colors.surfaceContainerHigh, borderColor: colors.outlineVariant + '33', borderRadius: radius.md }]}>
                <Text style={[styles.idText, { color: colors.onSurfaceVariant, fontSize: fontSize.statusLabel }]}>
                  {deviceIdShort}...
                </Text>
              </View>
              <Text style={[{ color: colors.onSurfaceVariant, fontSize: 12 }]}>
                Mesh Node
              </Text>
            </View>
            {currentUser?.bio ? (
              <Text style={[{ color: colors.onSurfaceVariant, fontSize: fontSize.bodyMd, lineHeight: 18 }]} numberOfLines={2}>
                {currentUser.bio}
              </Text>
            ) : null}
          </View>
          <TouchableOpacity
            style={[styles.iconBtn, { backgroundColor: colors.surfaceContainerHighest, borderRadius: radius.full }]}
            onPress={() => router.push('/profile/edit')}
          >
            <Ionicons name="pencil-outline" size={16} color={colors.onSurface} />
          </TouchableOpacity>
        </View>

        {/* CONNECTIVITY */}
        <Text style={[styles.sectionLabel, { color: colors.onSurfaceVariant, fontSize: fontSize.labelCaps, marginTop: 24 }]}>
          CONNECTIVITY
        </Text>
        <View style={[styles.card, { backgroundColor: colors.surfaceContainer, borderColor: colors.outlineVariant + '33', borderRadius: radius.xl }]}>
          <View style={[styles.settingRow, { borderBottomColor: colors.outlineVariant + '1A' }]}>
            <View style={[styles.settingIcon, { backgroundColor: colors.statusConnected + '18', borderRadius: radius.lg }]}>
              <Ionicons name="bluetooth-outline" size={16} color={colors.onSurface} />
            </View>
            <View style={styles.settingText}>
              <Text style={[styles.settingTitle, { color: colors.onSurface, fontSize: fontSize.bodyLg }]}>Bluetooth Mesh</Text>
              <Text style={[styles.settingSubtitle, { color: colors.onSurfaceVariant, fontSize: fontSize.labelCaps }]}>
                {btEnabled ? `Visible  •  ${connectedPeers} peer${connectedPeers !== 1 ? 's' : ''} active` : 'Hidden from peers'}
              </Text>
            </View>
            <Switch value={btEnabled} onValueChange={setBtEnabled}
              trackColor={{ true: colors.primaryContainer, false: colors.outlineVariant }} thumbColor="#fff" />
          </View>

          <View style={[styles.settingRow, { borderBottomWidth: 0 }]}>
            <View style={[styles.settingIcon, { backgroundColor: colors.outline + '18', borderRadius: radius.lg }]}>
              <Ionicons name="sync-outline" size={16} color={colors.onSurface} />
            </View>
            <View style={styles.settingText}>
              <Text style={[styles.settingTitle, { color: colors.onSurface, fontSize: fontSize.bodyLg }]}>Data Sync</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <View style={[styles.statusDot, { backgroundColor: syncDotColor }]} />
                <Text style={[styles.settingSubtitle, { color: colors.onSurfaceVariant, fontSize: fontSize.labelCaps }]}>
                  {syncSubtitle}
                </Text>
              </View>
            </View>
            <TouchableOpacity
              style={[
                styles.smallBtn,
                {
                  backgroundColor: colors.surfaceContainerHighest,
                  borderRadius: radius.lg,
                  opacity: syncStatus === 'syncing' ? 0.6 : 1,
                },
              ]}
              onPress={handleSync}
              disabled={syncStatus === 'syncing'}
            >
              <Text style={[{ color: colors.secondary, fontSize: fontSize.labelCaps, fontWeight: '700' }]}>
                {syncButtonLabel}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* PREFERENCES */}
        <Text style={[styles.sectionLabel, { color: colors.onSurfaceVariant, fontSize: fontSize.labelCaps, marginTop: 24 }]}>
          PREFERENCES
        </Text>
        <View style={[styles.card, { backgroundColor: colors.surfaceContainer, borderColor: colors.outlineVariant + '33', borderRadius: radius.xl }]}>
          <View style={[styles.settingRow, { borderBottomColor: colors.outlineVariant + '1A' }]}>
            <View style={[styles.settingIcon, { backgroundColor: colors.secondary + '18', borderRadius: radius.lg }]}>
              <Ionicons name="notifications-outline" size={16} color={colors.onSurface} />
            </View>
            <View style={styles.settingText}>
              <Text style={[styles.settingTitle, { color: colors.onSurface, fontSize: fontSize.bodyLg }]}>Push Notifications</Text>
              <Text style={[styles.settingSubtitle, { color: colors.onSurfaceVariant, fontSize: fontSize.labelCaps }]}>Relay alerts and messages</Text>
            </View>
            <Switch value={notifOn} onValueChange={setNotifOn}
              trackColor={{ true: colors.primaryContainer, false: colors.outlineVariant }} thumbColor="#fff" />
          </View>

          <View style={[styles.settingRow, { borderBottomColor: colors.outlineVariant + '1A' }]}>
            <View style={[styles.settingIcon, { backgroundColor: colors.surfaceContainerHigh, borderRadius: radius.lg }]}>
              <Ionicons name="lock-closed-outline" size={16} color={colors.onSurface} />
            </View>
            <View style={styles.settingText}>
              <Text style={[styles.settingTitle, { color: colors.onSurface, fontSize: fontSize.bodyLg }]}>Privacy</Text>
              <Text style={[styles.settingSubtitle, { color: colors.onSurfaceVariant, fontSize: fontSize.labelCaps }]}>Device visibility settings</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.onSurfaceVariant} />
          </View>

          {/* DARK MODE — controls the entire app */}
          <View style={[styles.settingRow, { borderBottomWidth: 0 }]}>
            <View style={[styles.settingIcon, {
              backgroundColor: isDark ? colors.primaryContainer + '44' : colors.surfaceContainerHigh,
              borderRadius: radius.lg,
            }]}>
              <Ionicons name={isDark ? 'moon' : 'sunny-outline'} size={16} color={isDark ? colors.inversePrimary : colors.onSurface} />
            </View>
            <View style={styles.settingText}>
              <Text style={[styles.settingTitle, { color: colors.onSurface, fontSize: fontSize.bodyLg }]}>
                {isDark ? 'Dark Mode' : 'Light Mode'}
              </Text>
              <Text style={[styles.settingSubtitle, { color: colors.onSurfaceVariant, fontSize: fontSize.labelCaps }]}>
                Tap to switch  •  affects entire app
              </Text>
            </View>
            <Switch
              value={isDark}
              onValueChange={toggleTheme}
              trackColor={{ true: colors.primaryContainer, false: colors.outlineVariant }}
              thumbColor={isDark ? colors.inversePrimary : '#fff'}
            />
          </View>
        </View>

        {/* TECHNICAL SPECS */}
        <Text style={[styles.sectionLabel, { color: colors.onSurfaceVariant, fontSize: fontSize.labelCaps, marginTop: 24 }]}>
          TECHNICAL SPECS
        </Text>
        <View style={[styles.card, { backgroundColor: colors.surfaceContainer, borderColor: colors.outlineVariant + '33', borderRadius: radius.xl }]}>
          {[
            { icon: 'hardware-chip-outline', label: 'Device ID',       value: deviceIdShort + '...' },
            { icon: 'git-network-outline',   label: 'Protocol',        value: 'B-CHAT V1.0' },
            { icon: 'radio-outline',         label: 'Peers Connected', value: String(connectedPeers) },
            { icon: 'shield-outline',        label: 'Crypto Layer',    value: 'HMAC-SHA256' },
            { icon: 'wifi-outline',          label: 'Status',          value: connectionStatus.toUpperCase() },
          ].map((s, i, arr) => (
            <View key={s.label} style={[styles.specRow, {
              borderBottomWidth: i < arr.length - 1 ? 1 : 0,
              borderBottomColor: colors.outlineVariant + '1A',
            }]}>
              <View style={[styles.settingIcon, { backgroundColor: colors.surfaceVariant + '55', borderRadius: radius.lg }]}>
                <Ionicons name={s.icon as any} size={14} color={colors.onSurfaceVariant} />
              </View>
              <Text style={[{ flex: 1, color: colors.onSurface, fontSize: fontSize.bodyMd, fontWeight: '500' }]}>{s.label}</Text>
              <Text style={[{ color: colors.onSurfaceVariant, fontSize: fontSize.labelCaps, fontWeight: '700', fontFamily: 'monospace' }]}>{s.value}</Text>
            </View>
          ))}
        </View>

        {/* Mesh Ledger */}
        <TouchableOpacity
          style={[styles.ledgerBtn, {
            backgroundColor: colors.primaryContainer + '1A',
            borderColor: colors.outlineVariant + '44',
            borderRadius: radius.xl,
            marginTop: 24,
          }]}
          onPress={() => router.push('/ledger')}
          activeOpacity={0.85}
        >
          <Ionicons name="receipt-outline" size={22} color={colors.onPrimaryContainer} />
          <View style={{ flex: 1 }}>
            <Text style={[{ color: colors.onSurface, fontSize: fontSize.bodyLg, fontWeight: '600' }]}>Mesh Ledger</Text>
            <Text style={[{ color: colors.onSurfaceVariant, fontSize: fontSize.bodyMd, lineHeight: 18 }]}>Offline transactions and relay stats</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.onSurfaceVariant} />
        </TouchableOpacity>

        {/* Sign out */}
        <TouchableOpacity
          style={[styles.signOutBtn, {
            backgroundColor: colors.errorContainer + '44',
            borderColor: colors.error + '33',
            borderRadius: radius.xl,
            marginTop: 16,
          }]}
          onPress={() => { clearUser(); router.replace('/auth/splash'); }}
          activeOpacity={0.85}
        >
          <Ionicons name="log-out-outline" size={18} color={colors.error} />
          <Text style={[{ color: colors.error, fontSize: fontSize.bodyLg, fontWeight: '600' }]}>Sign Out</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root:           { flex: 1 },
  header:         { borderBottomWidth: 1, justifyContent: 'flex-end' },
  headerInner:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 8 },
  headerLeft:     { flexDirection: 'row', alignItems: 'center', gap: 6 },
  headerTitle:    { fontWeight: '700', letterSpacing: -0.3 },
  iconBtn:        { width: 36, height: 36, justifyContent: 'center', alignItems: 'center' },
  scroll:         { gap: 0 },
  profileCard:    { flexDirection: 'row', alignItems: 'flex-start', padding: 16, gap: 12, borderWidth: 1 },
  profileInfo:    { flex: 1, gap: 5 },
  profileName:    { fontWeight: '600' },
  profileMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  idBadge:        { paddingHorizontal: 6, paddingVertical: 2, borderWidth: 1 },
  idText:         { fontWeight: '700', letterSpacing: 0.4, fontFamily: 'monospace' },
  sectionLabel:   { fontWeight: '700', letterSpacing: 1.5, textTransform: 'uppercase', paddingHorizontal: 4, marginBottom: 8 },
  card:           { borderWidth: 1, overflow: 'hidden' },
  settingRow:     { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderBottomWidth: 1 },
  settingIcon:    { width: 32, height: 32, justifyContent: 'center', alignItems: 'center' },
  settingText:    { flex: 1, gap: 2 },
  settingTitle:   { fontWeight: '600' },
  settingSubtitle:{ fontWeight: '500', textTransform: 'uppercase', letterSpacing: 0.5 },
  statusDot:      { width: 6, height: 6, borderRadius: 3 },
  smallBtn:       { paddingHorizontal: 10, paddingVertical: 7 },
  specRow:        { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  ledgerBtn:      { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderWidth: 1 },
  signOutBtn:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 14, borderWidth: 1 },
});