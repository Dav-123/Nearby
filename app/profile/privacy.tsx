import { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView, Switch, ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { useAuthStore } from '../../stores/authStore';
import { getDB } from '../../lib/db';

export default function PrivacyScreen() {
  const router = useRouter();
  const { colors, spacing, radius, fontSize } = useTheme();
  const insets = useSafeAreaInsets();
  const { currentUser, updateProfile } = useAuthStore();

  // Load from DB
  const [isVisible,      setIsVisible]      = useState(true);
  const [isBroadcasting, setIsBroadcasting] = useState(true);
  const [hideLastSeen,   setHideLastSeen]   = useState(false);
  const [saving,         setSaving]         = useState(false);
  const [saved,          setSaved]          = useState(false);

  useEffect(() => {
    async function loadPrefs() {
      if (!currentUser) return;
      const db  = getDB();
      const row = await db.getFirstAsync<{ is_visible: number; is_broadcasting: number }>(
        `SELECT is_visible, is_broadcasting FROM users WHERE id=?`, [currentUser.id]
      );
      if (row) {
        setIsVisible(row.is_visible === 1);
        setIsBroadcasting(row.is_broadcasting === 1);
      }
    }
    loadPrefs();
  }, [currentUser?.id]);

  async function savePrefs(visible: boolean, broadcasting: boolean) {
    if (!currentUser) return;
    setSaving(true);
    try {
      const db = getDB();
      await db.runAsync(
        `UPDATE users SET is_visible=?, is_broadcasting=? WHERE id=?`,
        [visible ? 1 : 0, broadcasting ? 1 : 0, currentUser.id]
      );
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e) {
      console.warn('[Privacy] save failed:', e);
    } finally {
      setSaving(false);
    }
  }

  async function handleVisibleChange(val: boolean) {
    setIsVisible(val);
    // If turning off visibility, also turn off broadcasting
    if (!val) setIsBroadcasting(false);
    await savePrefs(val, val ? isBroadcasting : false);
  }

  async function handleBroadcastChange(val: boolean) {
    setIsBroadcasting(val);
    await savePrefs(isVisible, val);
  }

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]}>
      {/* Header */}
      <View style={[styles.header, {
        paddingTop: insets.top + 8,
        backgroundColor: colors.surface,
        borderBottomColor: colors.outlineVariant + '25',
      }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.onSurface} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: colors.onSurface, fontSize: fontSize.headlineSm }]}>
          Privacy
        </Text>
        <View style={styles.savedIndicator}>
          {saving && <ActivityIndicator size="small" color={colors.secondary} />}
          {saved  && <Ionicons name="checkmark-circle" size={18} color={colors.statusConnected} />}
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, {
          paddingHorizontal: spacing.gutter,
          paddingTop: 20,
          paddingBottom: insets.bottom + 32,
        }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Device Visibility section */}
        <Text style={[styles.sectionLabel, { color: colors.onSurfaceVariant, fontSize: fontSize.labelCaps }]}>
          DEVICE VISIBILITY
        </Text>
        <View style={[styles.card, {
          backgroundColor: colors.surfaceContainerLow,
          borderColor: colors.outlineVariant + '33',
          borderRadius: radius.xl,
        }]}>
          {/* Visible on mesh */}
          <View style={[styles.row, { borderBottomColor: colors.outlineVariant + '1A' }]}>
            <View style={[styles.rowIcon, { backgroundColor: isVisible ? colors.statusConnected + '1A' : colors.surfaceContainer, borderRadius: radius.lg }]}>
              <Ionicons name={isVisible ? 'eye-outline' : 'eye-off-outline'} size={18} color={isVisible ? colors.statusConnected : colors.onSurfaceVariant} />
            </View>
            <View style={styles.rowText}>
              <Text style={[styles.rowTitle, { color: colors.onSurface, fontSize: fontSize.bodyLg }]}>
                Visible on Mesh
              </Text>
              <Text style={[styles.rowDesc, { color: colors.onSurfaceVariant, fontSize: fontSize.bodyMd }]}>
                {isVisible
                  ? 'Other B-chat users can discover your device nearby.'
                  : 'Your device is hidden. Others cannot find you.'}
              </Text>
            </View>
            <Switch
              value={isVisible}
              onValueChange={handleVisibleChange}
              trackColor={{ true: colors.statusConnected + 'AA', false: colors.outlineVariant }}
              thumbColor={isVisible ? colors.statusConnected : '#fff'}
            />
          </View>

          {/* Auto-broadcast */}
          <View style={[styles.row, { borderBottomWidth: 0 }]}>
            <View style={[styles.rowIcon, {
              backgroundColor: isBroadcasting ? colors.primaryContainer + '33' : colors.surfaceContainer,
              borderRadius: radius.lg,
              opacity: isVisible ? 1 : 0.4,
            }]}>
              <Ionicons name="megaphone-outline" size={18} color={isBroadcasting ? colors.onPrimaryContainer : colors.onSurfaceVariant} />
            </View>
            <View style={[styles.rowText, { opacity: isVisible ? 1 : 0.4 }]}>
              <Text style={[styles.rowTitle, { color: colors.onSurface, fontSize: fontSize.bodyLg }]}>
                Auto-Broadcast
              </Text>
              <Text style={[styles.rowDesc, { color: colors.onSurfaceVariant, fontSize: fontSize.bodyMd }]}>
                {isBroadcasting
                  ? 'Your messages and listings can be relayed by the mesh.'
                  : 'Only direct messages. Nothing is relayed automatically.'}
              </Text>
            </View>
            <Switch
              value={isBroadcasting && isVisible}
              onValueChange={handleBroadcastChange}
              disabled={!isVisible}
              trackColor={{ true: colors.primaryContainer, false: colors.outlineVariant }}
              thumbColor={isBroadcasting ? colors.inversePrimary : '#fff'}
            />
          </View>
        </View>

        {/* Profile visibility */}
        <Text style={[styles.sectionLabel, { color: colors.onSurfaceVariant, fontSize: fontSize.labelCaps, marginTop: 24 }]}>
          PROFILE INFO
        </Text>
        <View style={[styles.card, {
          backgroundColor: colors.surfaceContainerLow,
          borderColor: colors.outlineVariant + '33',
          borderRadius: radius.xl,
        }]}>
          <View style={[styles.row, { borderBottomColor: colors.outlineVariant + '1A' }]}>
            <View style={[styles.rowIcon, { backgroundColor: colors.surfaceContainer, borderRadius: radius.lg }]}>
              <Ionicons name="time-outline" size={18} color={colors.onSurfaceVariant} />
            </View>
            <View style={styles.rowText}>
              <Text style={[styles.rowTitle, { color: colors.onSurface, fontSize: fontSize.bodyLg }]}>
                Hide Last Seen
              </Text>
              <Text style={[styles.rowDesc, { color: colors.onSurfaceVariant, fontSize: fontSize.bodyMd }]}>
                Peers cannot see when you were last active on the mesh.
              </Text>
            </View>
            <Switch
              value={hideLastSeen}
              onValueChange={val => { setHideLastSeen(val); }}
              trackColor={{ true: colors.primaryContainer, false: colors.outlineVariant }}
              thumbColor="#fff"
            />
          </View>

          <View style={[styles.row, { borderBottomWidth: 0 }]}>
            <View style={[styles.rowIcon, { backgroundColor: colors.surfaceContainer, borderRadius: radius.lg }]}>
              <Ionicons name="finger-print-outline" size={18} color={colors.onSurfaceVariant} />
            </View>
            <View style={styles.rowText}>
              <Text style={[styles.rowTitle, { color: colors.onSurface, fontSize: fontSize.bodyLg }]}>
                Device ID
              </Text>
              <Text style={[styles.rowDesc, { color: colors.onSurfaceVariant, fontSize: fontSize.bodyMd, fontFamily: 'monospace' }]}>
                {currentUser?.id?.substring(0, 24) ?? 'N/A'}...
              </Text>
            </View>
          </View>
        </View>

        {/* Status indicator */}
        <View style={[styles.statusCard, {
          backgroundColor: isVisible
            ? colors.statusConnected + '0F'
            : colors.surfaceContainer,
          borderColor: isVisible
            ? colors.statusConnected + '33'
            : colors.outlineVariant + '33',
          borderRadius: radius.xl,
          marginTop: 24,
        }]}>
          <Ionicons
            name={isVisible ? 'radio-outline' : 'radio-button-off-outline'}
            size={20}
            color={isVisible ? colors.statusConnected : colors.onSurfaceVariant}
          />
          <View style={{ flex: 1 }}>
            <Text style={[{ fontWeight: '700', fontSize: fontSize.bodyLg, color: isVisible ? colors.statusConnected : colors.onSurface }]}>
              {isVisible ? 'Node Active' : 'Node Hidden'}
            </Text>
            <Text style={[{ fontSize: fontSize.bodyMd, color: colors.onSurfaceVariant, lineHeight: 18, marginTop: 2 }]}>
              {isVisible
                ? `You are ${isBroadcasting ? 'visible and broadcasting' : 'visible but not broadcasting'} on the mesh.`
                : 'Your device is invisible to other mesh nodes.'}
            </Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root:           { flex: 1 },
  header:         { flexDirection: 'row', alignItems: 'center', height: 52, paddingHorizontal: 16, borderBottomWidth: 1, gap: 12 },
  backBtn:        { width: 32, height: 32, justifyContent: 'center' },
  title:          { flex: 1, fontWeight: '700' },
  savedIndicator: { width: 24, height: 24, justifyContent: 'center', alignItems: 'center' },
  content:        { gap: 0 },
  sectionLabel:   { fontWeight: '700', letterSpacing: 1.5, textTransform: 'uppercase', paddingHorizontal: 4, marginBottom: 8 },
  card:           { borderWidth: 1, overflow: 'hidden' },
  row:            { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderBottomWidth: 1 },
  rowIcon:        { width: 36, height: 36, justifyContent: 'center', alignItems: 'center' },
  rowText:        { flex: 1, gap: 3 },
  rowTitle:       { fontWeight: '600' },
  rowDesc:        { lineHeight: 18 },
  statusCard:     { flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 16, borderWidth: 1 },
});
