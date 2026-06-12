import { useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, TextInput,
  KeyboardAvoidingView, Platform, ScrollView, Image, ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../constants/Theme';
import { useAuthStore, createNewUser } from '../../stores/authStore';

const STEPS = ['IDENTITY', 'NETWORK', 'SECURITY'];

export default function ProfileSetupScreen() {
  const router = useRouter();
  const { colors, radius, fontSize, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const { saveUser } = useAuthStore();

  const [step,      setStep]      = useState(0);
  const [username,  setUsername]  = useState('');
  const [bio,       setBio]       = useState('');
  const [avatarUri, setAvatarUri] = useState<string | null>(null);
  const [loading,   setLoading]   = useState(false);
  const [error,     setError]     = useState('');

  async function pickAvatar() {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') { setError('Photo library permission required.'); return; }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });
    if (!result.canceled && result.assets[0]) setAvatarUri(result.assets[0].uri);
  }

  async function handleFinish() {
    if (!username.trim())         { setError('Operator name is required.'); return; }
    if (username.trim().length < 3){ setError('Name must be at least 3 characters.'); return; }
    setError('');
    setLoading(true);
    try {
      const user = await createNewUser({ username: username.trim(), email: '', bio: bio.trim(), avatar_uri: avatarUri });
      await saveUser(user);
      router.replace('/auth/journey');
    } catch {
      setError('Setup failed. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.surface }}
        contentContainerStyle={[styles.container, {
          paddingTop: insets.top + spacing.md,
          paddingBottom: insets.bottom + 48,
          paddingHorizontal: spacing.gutter,
        }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Header bar */}
        <View style={[styles.headerBar, { backgroundColor: colors.surface, height: 56 }]}>
          <View style={styles.headerLeft}>
            <Ionicons name="lock-closed" size={16} color={colors.secondary} />
            <Text style={[styles.headerTitle, { color: colors.secondary, fontSize: fontSize.headlineMd }]}>
              B-CHAT
            </Text>
          </View>
          <Ionicons name="radio-outline" size={20} color={colors.onSurfaceVariant} />
        </View>

        {/* Progress bar */}
        <View style={styles.progressRow}>
          {STEPS.map((s, i) => (
            <View key={s} style={[styles.progressBar, { backgroundColor: i <= step ? colors.secondary : colors.surfaceContainerHighest, borderRadius: radius.full }]} />
          ))}
        </View>
        <View style={styles.stepLabels}>
          {STEPS.map((s, i) => (
            <Text key={s} style={[styles.stepLabel, { color: i <= step ? colors.secondary : colors.onSurfaceVariant, fontSize: fontSize.labelCaps }]}>
              {s}
            </Text>
          ))}
        </View>

        <Text style={[styles.title, { color: colors.onSurface, fontSize: fontSize.headlineLg }]}>
          Establish Identity
        </Text>
        <Text style={[styles.subtitle, { color: colors.onSurfaceVariant, fontSize: fontSize.bodyMd }]}>
          Configure your operator profile and cryptographic representation on the network.
        </Text>

        {/* Avatar section */}
        <View style={[styles.avatarSection, { backgroundColor: colors.surfaceContainer, borderColor: colors.outlineVariant + '33', borderRadius: radius.xl }]}>
          <TouchableOpacity onPress={pickAvatar} style={styles.avatarWrap} activeOpacity={0.8}>
            <View style={[styles.avatarBox, { backgroundColor: colors.surfaceContainerHighest, borderColor: colors.outlineVariant + '33', borderRadius: radius.xl }]}>
              {avatarUri ? (
                <Image source={{ uri: avatarUri }} style={[styles.avatarImg, { borderRadius: radius.xl }]} />
              ) : (
                <Ionicons name="person" size={40} color={colors.onSurfaceVariant} />
              )}
              {/* Corner brackets - technical aesthetic */}
              <View style={[styles.cornerTL, { borderColor: colors.statusSearching }]} />
              <View style={[styles.cornerTR, { borderColor: colors.statusSearching }]} />
              <View style={[styles.cornerBL, { borderColor: colors.statusSearching }]} />
              <View style={[styles.cornerBR, { borderColor: colors.statusSearching }]} />
            </View>
            <Text style={[styles.scanLabel, { color: colors.secondary, fontSize: fontSize.labelCaps }]}>
              SCAN PHOTO
            </Text>
            <Text style={[styles.biometricLabel, { color: colors.onSurfaceVariant, fontSize: fontSize.statusLabel }]}>
              Biometric Mapping Required
            </Text>
          </TouchableOpacity>
        </View>

        {/* Operator name */}
        <View style={styles.field}>
          <Text style={[styles.fieldLabel, { color: colors.onSurfaceVariant, fontSize: fontSize.labelCaps }]}>
            OPERATOR NAME
          </Text>
          <TextInput
            style={[styles.input, {
              backgroundColor: colors.surfaceContainer,
              color: colors.onSurface,
              borderRadius: radius.default,
              fontSize: fontSize.bodyLg,
            }]}
            placeholder="Your mesh handle"
            placeholderTextColor={colors.onSurfaceVariant + '88'}
            value={username}
            onChangeText={setUsername}
            autoCorrect={false}
            maxLength={30}
          />
        </View>

        {/* Bio */}
        <View style={styles.field}>
          <Text style={[styles.fieldLabel, { color: colors.onSurfaceVariant, fontSize: fontSize.labelCaps }]}>
            SHORT BIO
          </Text>
          <TextInput
            style={[styles.textarea, {
              backgroundColor: colors.surfaceContainer,
              color: colors.onSurface,
              borderRadius: radius.default,
              fontSize: fontSize.bodyMd,
            }]}
            placeholder="Tell the mesh who you are..."
            placeholderTextColor={colors.onSurfaceVariant + '88'}
            value={bio}
            onChangeText={setBio}
            multiline
            numberOfLines={3}
            maxLength={120}
            textAlignVertical="top"
          />
        </View>

        {/* Privacy block */}
        <View style={[styles.privacyRow, { backgroundColor: colors.surfaceContainer, borderColor: colors.outlineVariant + '33', borderRadius: radius.xl }]}>
          <View style={styles.privacyLeft}>
            <Ionicons name="eye-outline" size={18} color={colors.onSurface} />
            <Text style={[styles.privacyTitle, { color: colors.onSurface, fontSize: fontSize.headlineSm }]}>
              Privacy Level
            </Text>
          </View>
          <View style={styles.privacyRight}>
            <View style={[styles.activeDot, { backgroundColor: colors.statusSearching }]} />
            <Text style={[styles.activeLabel, { color: colors.statusSearching, fontSize: fontSize.statusLabel }]}>
              ACTIVE PROTECTION
            </Text>
          </View>
        </View>

        {error !== '' && (
          <View style={[styles.errorRow, { backgroundColor: colors.errorContainer, borderRadius: radius.md }]}>
            <Ionicons name="alert-circle-outline" size={14} color={colors.onErrorContainer} />
            <Text style={[styles.errorText, { color: colors.onErrorContainer, fontSize: fontSize.bodyMd }]}>{error}</Text>
          </View>
        )}

        <TouchableOpacity
          style={[styles.joinBtn, { backgroundColor: loading ? colors.outlineVariant : colors.primaryContainer, borderRadius: radius.lg }]}
          onPress={handleFinish}
          disabled={loading}
          activeOpacity={0.85}
        >
          {loading
            ? <ActivityIndicator color={colors.onPrimary} />
            : <>
                <Ionicons name="checkmark-circle-outline" size={20} color={colors.onPrimary} />
                <Text style={[styles.joinBtnText, { color: colors.onPrimary, fontSize: fontSize.headlineSm }]}>
                  Join the Mesh
                </Text>
              </>
          }
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container:      { flexGrow: 1, gap: 18 },
  headerBar:      { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  headerLeft:     { flexDirection: 'row', alignItems: 'center', gap: 6 },
  headerTitle:    { fontWeight: '700', letterSpacing: -0.5 },
  progressRow:    { flexDirection: 'row', gap: 6 },
  progressBar:    { flex: 1, height: 4 },
  stepLabels:     { flexDirection: 'row', justifyContent: 'space-between' },
  stepLabel:      { fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase' },
  title:          { fontWeight: '700', letterSpacing: -0.5 },
  subtitle:       { lineHeight: 20 },
  avatarSection:  { padding: 20, borderWidth: 1, alignItems: 'center' },
  avatarWrap:     { alignItems: 'center', gap: 8 },
  avatarBox:      { width: 128, height: 128, justifyContent: 'center', alignItems: 'center', borderWidth: 1, overflow: 'hidden', position: 'relative' },
  avatarImg:      { width: '100%', height: '100%', resizeMode: 'cover' },
  cornerTL:       { position: 'absolute', top: -1,  left: -1,  width: 16, height: 16, borderTopWidth: 2, borderLeftWidth: 2 },
  cornerTR:       { position: 'absolute', top: -1,  right: -1, width: 16, height: 16, borderTopWidth: 2, borderRightWidth: 2 },
  cornerBL:       { position: 'absolute', bottom: -1, left: -1, width: 16, height: 16, borderBottomWidth: 2, borderLeftWidth: 2 },
  cornerBR:       { position: 'absolute', bottom: -1, right: -1, width: 16, height: 16, borderBottomWidth: 2, borderRightWidth: 2 },
  scanLabel:      { fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase' },
  biometricLabel: { fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
  field:          { gap: 5 },
  fieldLabel:     { fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
  input:          { height: 48, paddingHorizontal: 14 },
  textarea:       { minHeight: 72, paddingHorizontal: 14, paddingTop: 12 },
  privacyRow:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderWidth: 1 },
  privacyLeft:    { flexDirection: 'row', alignItems: 'center', gap: 8 },
  privacyTitle:   { fontWeight: '600' },
  privacyRight:   { flexDirection: 'row', alignItems: 'center', gap: 5 },
  activeDot:      { width: 7, height: 7, borderRadius: 3.5 },
  activeLabel:    { fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase' },
  errorRow:       { flexDirection: 'row', gap: 8, padding: 10, alignItems: 'flex-start' },
  errorText:      { flex: 1 },
  joinBtn:        { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 16 },
  joinBtnText:    { fontWeight: '700' },
});
