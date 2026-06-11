import { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, TextInput,
  KeyboardAvoidingView, Platform, ScrollView, Image, ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { useAuthStore } from '../../stores/authStore';
import { updateUserProfile } from '../../lib/db';

export default function ProfileEditScreen() {
  const router = useRouter();
  const { colors, spacing, radius, fontSize } = useTheme();
  const insets = useSafeAreaInsets();
  const { currentUser, updateProfile } = useAuthStore();

  const [username,  setUsername]  = useState(currentUser?.username ?? '');
  const [email,     setEmail]     = useState(currentUser?.email ?? '');
  const [bio,       setBio]       = useState(currentUser?.bio ?? '');
  const [avatarUri, setAvatarUri] = useState<string | null>(currentUser?.avatar_uri ?? null);
  const [loading,   setLoading]   = useState(false);
  const [saved,     setSaved]     = useState(false);
  const [error,     setError]     = useState('');

  async function pickAvatar() {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') { setError('Photo library permission required.'); return; }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.75,
    });
    if (!result.canceled && result.assets[0]) {
      setAvatarUri(result.assets[0].uri);
    }
  }

  async function handleSave() {
    if (!username.trim())         { setError('Username is required.'); return; }
    if (username.trim().length < 2){ setError('Username must be at least 2 characters.'); return; }
    setError('');
    setLoading(true);
    try {
      await updateProfile({
        username:   username.trim(),
        email:      email.trim(),
        bio:        bio.trim(),
        avatar_uri: avatarUri,
      });
      setSaved(true);
      setTimeout(() => router.back(), 800);
    } catch (e) {
      setError('Failed to save. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  const hasChanges =
    username !== (currentUser?.username ?? '') ||
    email    !== (currentUser?.email ?? '')    ||
    bio      !== (currentUser?.bio ?? '')      ||
    avatarUri !== (currentUser?.avatar_uri ?? null);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.surface }}
        contentContainerStyle={[styles.container, {
          paddingTop: insets.top + spacing.sm,
          paddingBottom: insets.bottom + 40,
          paddingHorizontal: spacing.gutter,
        }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.headerRow}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="close" size={24} color={colors.onSurface} />
          </TouchableOpacity>
          <Text style={[styles.pageTitle, { color: colors.onSurface, fontSize: fontSize.headlineSm }]}>
            Edit Profile
          </Text>
          <TouchableOpacity
            style={[styles.saveBtn, {
              backgroundColor: hasChanges && !loading ? colors.primaryContainer : colors.surfaceContainerHigh,
              borderRadius: radius.lg,
            }]}
            onPress={handleSave}
            disabled={!hasChanges || loading}
            activeOpacity={0.85}
          >
            {loading
              ? <ActivityIndicator size="small" color={colors.onPrimary} />
              : saved
              ? <Ionicons name="checkmark" size={18} color={colors.statusConnected} />
              : <Text style={[styles.saveBtnText, { color: hasChanges ? colors.onPrimary : colors.outline, fontSize: fontSize.bodyMd }]}>
                  Save
                </Text>
            }
          </TouchableOpacity>
        </View>

        {/* Avatar */}
        <TouchableOpacity onPress={pickAvatar} style={styles.avatarSection} activeOpacity={0.8}>
          {avatarUri ? (
            <Image source={{ uri: avatarUri }} style={[styles.avatar, { borderRadius: radius.xl }]} />
          ) : (
            <View style={[styles.avatarPlaceholder, { backgroundColor: colors.primaryContainer, borderRadius: radius.xl }]}>
              <Ionicons name="person" size={44} color={colors.inversePrimary} />
            </View>
          )}
          <View style={[styles.editOverlay, { backgroundColor: colors.primary + 'BB', borderRadius: radius.xl }]}>
            <Ionicons name="camera-outline" size={22} color="#fff" />
            <Text style={styles.editOverlayText}>Change Photo</Text>
          </View>
        </TouchableOpacity>

        {/* Device ID (read-only) */}
        <View style={[styles.readonlyCard, { backgroundColor: colors.surfaceContainerLow, borderColor: colors.outlineVariant + '44', borderRadius: radius.lg }]}>
          <Ionicons name="finger-print-outline" size={16} color={colors.onSurfaceVariant} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.readonlyLabel, { color: colors.onSurfaceVariant, fontSize: fontSize.statusLabel }]}>
              DEVICE ID (READ ONLY)
            </Text>
            <Text style={[styles.readonlyValue, { color: colors.onSurface, fontSize: fontSize.labelCaps }]} numberOfLines={1}>
              {currentUser?.id ?? 'N/A'}
            </Text>
          </View>
        </View>

        {/* Username */}
        <View style={styles.field}>
          <Text style={[styles.fieldLabel, { color: colors.onSurfaceVariant, fontSize: fontSize.labelCaps }]}>
            OPERATOR NAME *
          </Text>
          <View style={[styles.inputWrap, {
            backgroundColor: colors.surfaceContainerLow,
            borderColor: username.length > 0 ? colors.secondary + '66' : colors.outlineVariant + '55',
            borderRadius: radius.lg,
          }]}>
            <Ionicons name="person-outline" size={16} color={colors.onSurfaceVariant} />
            <TextInput
              style={[styles.input, { color: colors.onSurface, fontSize: fontSize.bodyLg }]}
              value={username}
              onChangeText={setUsername}
              placeholder="Your mesh handle"
              placeholderTextColor={colors.onSurfaceVariant + '88'}
              autoCorrect={false}
              maxLength={30}
            />
          </View>
        </View>

        {/* Email */}
        <View style={styles.field}>
          <Text style={[styles.fieldLabel, { color: colors.onSurfaceVariant, fontSize: fontSize.labelCaps }]}>
            EMAIL (OPTIONAL)
          </Text>
          <View style={[styles.inputWrap, {
            backgroundColor: colors.surfaceContainerLow,
            borderColor: colors.outlineVariant + '55',
            borderRadius: radius.lg,
          }]}>
            <Ionicons name="at-outline" size={16} color={colors.onSurfaceVariant} />
            <TextInput
              style={[styles.input, { color: colors.onSurface, fontSize: fontSize.bodyLg }]}
              value={email}
              onChangeText={setEmail}
              placeholder="your@email.io"
              placeholderTextColor={colors.onSurfaceVariant + '88'}
              autoCapitalize="none"
              keyboardType="email-address"
            />
          </View>
        </View>

        {/* Bio */}
        <View style={styles.field}>
          <Text style={[styles.fieldLabel, { color: colors.onSurfaceVariant, fontSize: fontSize.labelCaps }]}>
            SHORT BIO
          </Text>
          <View style={[styles.textareaWrap, {
            backgroundColor: colors.surfaceContainerLow,
            borderColor: colors.outlineVariant + '55',
            borderRadius: radius.lg,
          }]}>
            <TextInput
              style={[styles.textarea, { color: colors.onSurface, fontSize: fontSize.bodyMd }]}
              value={bio}
              onChangeText={setBio}
              placeholder="Tell the mesh who you are..."
              placeholderTextColor={colors.onSurfaceVariant + '88'}
              multiline
              numberOfLines={3}
              maxLength={120}
              textAlignVertical="top"
            />
            <Text style={[styles.charCount, { color: colors.outline, fontSize: fontSize.statusLabel }]}>
              {bio.length}/120
            </Text>
          </View>
        </View>

        {error !== '' && (
          <View style={[styles.errorRow, { backgroundColor: colors.errorContainer, borderRadius: radius.md }]}>
            <Ionicons name="alert-circle-outline" size={14} color={colors.onErrorContainer} />
            <Text style={[{ color: colors.onErrorContainer, fontSize: fontSize.bodyMd, flex: 1 }]}>{error}</Text>
          </View>
        )}

        {/* Bottom save button */}
        <TouchableOpacity
          style={[styles.bottomSaveBtn, {
            backgroundColor: hasChanges && !loading ? colors.primaryContainer : colors.surfaceContainerHigh,
            borderRadius: radius.lg,
            marginTop: 8,
          }]}
          onPress={handleSave}
          disabled={!hasChanges || loading}
          activeOpacity={0.85}
        >
          {loading
            ? <ActivityIndicator color={colors.onPrimary} />
            : <><Ionicons name="checkmark-circle-outline" size={20} color={hasChanges ? colors.onPrimary : colors.outline} />
                <Text style={[styles.saveBtnText, { color: hasChanges ? colors.onPrimary : colors.outline, fontSize: fontSize.bodyLg }]}>
                  Save Changes
                </Text></>
          }
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container:        { flexGrow: 1, gap: 16 },
  headerRow:        { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  backBtn:          { width: 36, height: 36, justifyContent: 'center' },
  pageTitle:        { fontWeight: '700', flex: 1, textAlign: 'center' },
  saveBtn:          { paddingHorizontal: 14, paddingVertical: 7, minWidth: 60, alignItems: 'center' },
  saveBtnText:      { fontWeight: '600' },
  avatarSection:    { alignSelf: 'center', position: 'relative', marginVertical: 8 },
  avatar:           { width: 110, height: 110 },
  avatarPlaceholder:{ width: 110, height: 110, justifyContent: 'center', alignItems: 'center' },
  editOverlay:      { position: 'absolute', bottom: 0, left: 0, right: 0, height: 40,
                      justifyContent: 'center', alignItems: 'center', flexDirection: 'row', gap: 5 },
  editOverlayText:  { color: '#fff', fontSize: 12, fontWeight: '600' },
  readonlyCard:     { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderWidth: 1 },
  readonlyLabel:    { fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', marginBottom: 2 },
  readonlyValue:    { fontFamily: 'monospace', fontWeight: '500' },
  field:            { gap: 6 },
  fieldLabel:       { fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
  inputWrap:        { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 13, borderWidth: 1 },
  input:            { flex: 1, padding: 0 },
  textareaWrap:     { paddingHorizontal: 12, paddingTop: 12, paddingBottom: 8, borderWidth: 1 },
  textarea:         { padding: 0, minHeight: 72, lineHeight: 20 },
  charCount:        { textAlign: 'right', marginTop: 4, fontWeight: '500' },
  errorRow:         { flexDirection: 'row', gap: 8, padding: 10, alignItems: 'flex-start' },
  bottomSaveBtn:    { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 15 },
});
