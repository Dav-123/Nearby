import { useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, TextInput,
  KeyboardAvoidingView, Platform, ScrollView,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../constants/Theme';

export default function SignInScreen() {
  const router = useRouter();
  const { colors, radius, fontSize, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const [name,       setName]       = useState('');
  const [key,        setKey]        = useState('');
  const [confirm,    setConfirm]    = useState('');
  const [showKey,    setShowKey]    = useState(false);
  const [error,      setError]      = useState('');
  const [isSignUp,   setIsSignUp]   = useState(true);

  function handleSubmit() {
    if (!name.trim())              { setError('Operator name is required.'); return; }
    if (!key.trim())               { setError('Access key is required.');    return; }
    if (isSignUp && key !== confirm){ setError('Keys do not match.');         return; }
    setError('');
    router.push('/auth/profile-setup');
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.surface }}
        contentContainerStyle={[styles.container, {
          paddingTop: insets.top + 64,
          paddingBottom: insets.bottom + 32,
          paddingHorizontal: spacing.gutter,
        }]}
        keyboardShouldPersistTaps="handled"
      >
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={22} color={colors.onSurface} />
          </TouchableOpacity>
          <View style={[styles.secureBadge, { backgroundColor: colors.surfaceContainer, borderRadius: radius.full }]}>
            <Ionicons name="lock-closed" size={12} color={colors.onSurfaceVariant} />
            <Text style={[styles.secureText, { color: colors.onSurfaceVariant, fontSize: fontSize.statusLabel }]}>
              SECURE NODE
            </Text>
          </View>
        </View>

        <View style={styles.titleBlock}>
          <Text style={[styles.title, { color: colors.secondary, fontSize: fontSize.headlineLg }]}>
            {isSignUp ? 'Initialize Node' : 'Sign In'}
          </Text>
          <Text style={[styles.subtitle, { color: colors.onSurfaceVariant, fontSize: fontSize.bodyMd }]}>
            {isSignUp
              ? 'Create your decentralized identifier and secure your comms.'
              : 'Access your existing mesh identity.'}
          </Text>
        </View>

        {/* Form card */}
        <View style={[styles.formCard, {
          backgroundColor: colors.surfaceContainerLowest,
          borderColor: colors.outlineVariant + '33',
          borderRadius: radius.xl,
        }]}>
          {/* Operator name */}
          <View style={styles.field}>
            <Text style={[styles.fieldLabel, { color: colors.onSurfaceVariant, fontSize: fontSize.labelCaps }]}>
              OPERATOR NAME
            </Text>
            <TextInput
              style={[styles.input, {
                backgroundColor: colors.surfaceContainer,
                color: colors.onSurface,
                borderColor: colors.outlineVariant + '4D',
                borderRadius: radius.lg,
                fontSize: fontSize.bodyLg,
              }]}
              placeholder="Your mesh handle"
              placeholderTextColor={colors.onSurfaceVariant + '88'}
              value={name}
              onChangeText={setName}
              autoCorrect={false}
            />
          </View>

          {/* Access key */}
          <View style={styles.field}>
            <Text style={[styles.fieldLabel, { color: colors.onSurfaceVariant, fontSize: fontSize.labelCaps }]}>
              ACCESS KEY
            </Text>
            <View style={[styles.inputRow, {
              backgroundColor: colors.surfaceContainer,
              borderColor: colors.outlineVariant + '4D',
              borderRadius: radius.lg,
            }]}>
              <TextInput
                style={[styles.inputFlex, { color: colors.onSurface, fontSize: fontSize.bodyLg }]}
                placeholder=""
                value={key}
                onChangeText={setKey}
                secureTextEntry={!showKey}
              />
              <TouchableOpacity onPress={() => setShowKey(!showKey)} style={styles.eyeBtn}>
                <Ionicons name={showKey ? 'eye-outline' : 'eye-off-outline'} size={18} color={colors.onSurfaceVariant + '99'} />
              </TouchableOpacity>
            </View>
          </View>

          {isSignUp && (
            <View style={styles.field}>
              <Text style={[styles.fieldLabel, { color: colors.onSurfaceVariant, fontSize: fontSize.labelCaps }]}>
                CONFIRM KEY
              </Text>
              <TextInput
                style={[styles.input, {
                  backgroundColor: colors.surfaceContainer,
                  color: colors.onSurface,
                  borderColor: colors.outlineVariant + '4D',
                  borderRadius: radius.lg,
                  fontSize: fontSize.bodyLg,
                }]}
                placeholder=""
                value={confirm}
                onChangeText={setConfirm}
                secureTextEntry
              />
            </View>
          )}

          {/* Encryption notice */}
          <View style={[styles.encryptRow, {
            backgroundColor: colors.surfaceContainerHigh,
            borderColor: colors.outlineVariant + '1A',
            borderRadius: radius.lg,
          }]}>
            <Ionicons name="shield-checkmark" size={18} color={colors.secondary} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.encryptTitle, { color: colors.secondary, fontSize: fontSize.statusLabel }]}>
                ENCRYPTION ACTIVE
              </Text>
              <Text style={[styles.encryptBody, { color: colors.onSurfaceVariant, fontSize: fontSize.statusLabel }]}>
                Keys are generated locally and never leave this device. Mesh connectivity secured by prototype crypto layer.
              </Text>
            </View>
          </View>

          {error !== '' && (
            <View style={[styles.errorRow, { backgroundColor: colors.errorContainer, borderRadius: radius.md }]}>
              <Ionicons name="alert-circle-outline" size={14} color={colors.onErrorContainer} />
              <Text style={[styles.errorText, { color: colors.onErrorContainer, fontSize: fontSize.bodyMd }]}>
                {error}
              </Text>
            </View>
          )}
        </View>

        {/* CTA */}
        <TouchableOpacity
          style={[styles.ctaBtn, { backgroundColor: colors.primary, borderRadius: radius.lg }]}
          onPress={handleSubmit}
          activeOpacity={0.85}
        >
          <Ionicons name="flash" size={18} color={colors.onPrimary} />
          <Text style={[styles.ctaBtnText, { color: colors.onPrimary, fontSize: fontSize.headlineSm }]}>
            Establish Identity
          </Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={() => setIsSignUp(!isSignUp)} style={styles.toggleLink}>
          <Text style={[styles.toggleText, { color: colors.secondary, fontSize: fontSize.bodyMd }]}>
            {isSignUp ? 'Already have an account?  ' : 'New here?  '}
            <Text style={{ fontWeight: '700' }}>{isSignUp ? 'Sign In' : 'Create Account'}</Text>
          </Text>
        </TouchableOpacity>

        <Text style={[styles.versionLabel, { color: colors.onSurfaceVariant + '55', fontSize: fontSize.statusLabel }]}>
          B-CHAT PROTOCOL v.1.0.0  //  P2P ENABLED
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container:     { flexGrow: 1, gap: 20 },
  header:        { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  backBtn:       { width: 32, height: 32, justifyContent: 'center' },
  secureBadge:   { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 4 },
  secureText:    { fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
  titleBlock:    { gap: 6 },
  title:         { fontWeight: '700', letterSpacing: -0.5 },
  subtitle:      { lineHeight: 20 },
  formCard:      { padding: 20, borderWidth: 1, gap: 16 },
  field:         { gap: 5 },
  fieldLabel:    { fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
  input:         { height: 48, paddingHorizontal: 14, borderWidth: 1 },
  inputRow:      { flexDirection: 'row', alignItems: 'center', height: 48, borderWidth: 1, paddingLeft: 14 },
  inputFlex:     { flex: 1 },
  eyeBtn:        { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
  encryptRow:    { flexDirection: 'row', gap: 10, padding: 12, borderWidth: 1, alignItems: 'flex-start' },
  encryptTitle:  { fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', marginBottom: 3 },
  encryptBody:   { lineHeight: 15 },
  errorRow:      { flexDirection: 'row', gap: 8, padding: 10, alignItems: 'flex-start' },
  errorText:     { flex: 1, lineHeight: 18 },
  ctaBtn:        { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 16 },
  ctaBtnText:    { fontWeight: '700' },
  toggleLink:    { alignItems: 'center' },
  toggleText:    {},
  versionLabel:  { textAlign: 'center', letterSpacing: 1, textTransform: 'uppercase', marginTop: 4 },
});