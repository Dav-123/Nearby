import { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Image,
  Switch,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../constants/Theme';
import { useMarketplaceStore } from '../../stores/marketplaceStore';
import { useAuthStore } from '../../stores/authStore';
import { useMeshStore } from '../../stores/meshStore';
import { MarketplaceListing } from '../../index/types';
import { generateUUID } from '../../lib/crypto';

type ItemType = 'file' | 'service' | 'goods';

const ITEM_TYPES: { key: ItemType; icon: any; label: string }[] = [
  { key: 'goods',   icon: 'cube-outline',      label: 'Goods'   },
  { key: 'service', icon: 'construct-outline',  label: 'Service' },
  { key: 'file',    icon: 'document-outline',   label: 'File'    },
];

function formatSize(bytes: number | null): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1048576).toFixed(1)} MB`;
}

export default function CreateListingScreen() {
  const router  = useRouter();
  const { colors, spacing, radius, fontSize } = useTheme();
  const insets  = useSafeAreaInsets();
  const { currentUser } = useAuthStore();
  const { createListing, loadListings } = useMarketplaceStore();
  const { broadcastPacket } = useMeshStore();

  const [title,       setTitle]       = useState('');
  const [description, setDescription] = useState('');
  const [price,       setPrice]       = useState('');
  const [contactInfo, setContactInfo] = useState('');
  const [itemType,    setItemType]    = useState<ItemType>('goods');
  const [imageUri,    setImageUri]    = useState<string | null>(null);
  const [fileUri,     setFileUri]     = useState<string | null>(null);
  const [fileName,    setFileName]    = useState<string | null>(null);
  const [fileSize,    setFileSize]    = useState<number | null>(null);
  const [tagInput,    setTagInput]    = useState('');
  const [tags,        setTags]        = useState<string[]>([]);
  const [isFree,      setIsFree]      = useState(true);
  const [autoBroadcast, setAutoBroadcast] = useState(true);
  const [loading,     setLoading]     = useState(false);
  const [errors,      setErrors]      = useState<Record<string, string>>({});

  async function pickImage() {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.7,
    });
    if (!result.canceled && result.assets[0]) {
      setImageUri(result.assets[0].uri);
    }
  }

  async function pickFile() {
    const result = await DocumentPicker.getDocumentAsync({
      type: '*/*',
      copyToCacheDirectory: true,
    });
    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      setFileUri(asset.uri);
      setFileName(asset.name);
      setFileSize(asset.size ?? null);
      setItemType('file');
    }
  }

  function addTag() {
    const t = tagInput.trim().replace(/^#/, '');
    if (t && !tags.includes(t) && tags.length < 5) {
      setTags([...tags, t]);
    }
    setTagInput('');
  }

  function removeTag(t: string) {
    setTags(tags.filter((x) => x !== t));
  }

  function validate(): boolean {
    const e: Record<string, string> = {};
    if (!title.trim())       e.title = 'Title is required.';
    if (!contactInfo.trim()) e.contact = 'Contact info is required so buyers can reach you.';
    if (itemType === 'file' && !fileUri) e.file = 'Please attach a file for this listing type.';
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function handleCreate() {
    if (!validate() || !currentUser) return;
    setLoading(true);
    try {
      const listing: MarketplaceListing = {
        id:               generateUUID(),
        seller_device_id: currentUser.id,
        origin_device_id: currentUser.id,
        title:            title.trim(),
        description:      description.trim(),
        price:            isFree ? 'free' : (price.trim() || 'Negotiable'),
        item_type:        itemType,
        file_uri:         fileUri,
        file_name:        fileName,
        file_size:        fileSize,
        image_uri:        imageUri,
        tags,
        created_at:       Date.now(),
        updated_at:       Date.now(),
        expires_at:       Date.now() + 7 * 24 * 60 * 60 * 1000,
        hop_count:        0,
        is_local:         true,
        version:          1,
        contact_info:     contactInfo.trim(),
      };

      await createListing(listing, broadcastPacket);
      await loadListings();
      router.replace(`/marketplace/${listing.id}`);
    } catch (err) {
      setErrors({ submit: 'Failed to create listing. Please try again.' });
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.surface }}
        contentContainerStyle={[
          styles.container,
          {
            paddingTop: insets.top + spacing.sm,
            paddingBottom: insets.bottom + spacing.xl,
            paddingHorizontal: spacing.gutter,
          },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.headerRow}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={24} color={colors.onSurface} />
          </TouchableOpacity>
          <Text style={[styles.pageTitle, { color: colors.onSurface, fontSize: fontSize.headlineMd }]}>
            New Listing
          </Text>
          <View style={{ width: 32 }} />
        </View>

        {/* Item type selector */}
        <View style={styles.section}>
          <Text style={[styles.label, { color: colors.onSurfaceVariant, fontSize: fontSize.bodyMd }]}>
            Item Type
          </Text>
          <View style={styles.typeRow}>
            {ITEM_TYPES.map((t) => {
              const active = itemType === t.key;
              return (
                <TouchableOpacity
                  key={t.key}
                  style={[
                    styles.typeBtn,
                    {
                      backgroundColor: active ? colors.primaryContainer : colors.surfaceContainerLow,
                      borderColor: active ? colors.onPrimaryContainer + '55' : colors.outlineVariant + '55',
                      borderRadius: radius.xl,
                    },
                  ]}
                  onPress={() => setItemType(t.key)}
                  activeOpacity={0.8}
                >
                  <Ionicons name={t.icon} size={20} color={active ? colors.inversePrimary : colors.onSurfaceVariant} />
                  <Text style={[styles.typeTxt, { color: active ? colors.inversePrimary : colors.onSurfaceVariant, fontSize: fontSize.bodyMd }]}>
                    {t.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Cover image picker */}
        <View style={styles.section}>
          <Text style={[styles.label, { color: colors.onSurfaceVariant, fontSize: fontSize.bodyMd }]}>
            Cover Image (optional)
          </Text>
          <TouchableOpacity
            style={[
              styles.imagePicker,
              {
                backgroundColor: colors.surfaceContainerLow,
                borderColor: colors.outlineVariant + '55',
                borderRadius: radius.xl,
              },
            ]}
            onPress={pickImage}
            activeOpacity={0.8}
          >
            {imageUri ? (
              <Image source={{ uri: imageUri }} style={[styles.previewImg, { borderRadius: radius.xl }]} />
            ) : (
              <View style={styles.imagePlaceholder}>
                <Ionicons name="image-outline" size={28} color={colors.onSurfaceVariant} />
                <Text style={[styles.imagePlaceholderText, { color: colors.onSurfaceVariant, fontSize: fontSize.bodyMd }]}>
                  Tap to add photo
                </Text>
              </View>
            )}
            {imageUri && (
              <TouchableOpacity
                style={[styles.removeImg, { backgroundColor: colors.error, borderRadius: radius.full }]}
                onPress={() => setImageUri(null)}
              >
                <Ionicons name="close" size={14} color="#fff" />
              </TouchableOpacity>
            )}
          </TouchableOpacity>
        </View>

        {/* File attachment (shown for file type or any) */}
        <View style={styles.section}>
          <Text style={[styles.label, { color: colors.onSurfaceVariant, fontSize: fontSize.bodyMd }]}>
            Attach File {itemType === 'file' ? '(Required)' : '(Optional)'}
          </Text>
          {fileUri ? (
            <View
              style={[
                styles.fileAttached,
                {
                  backgroundColor: colors.surfaceContainerLow,
                  borderColor: colors.statusConnected + '44',
                  borderRadius: radius.xl,
                },
              ]}
            >
              <Ionicons name="document-outline" size={22} color={colors.statusConnected} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.fileName, { color: colors.onSurface, fontSize: fontSize.bodyMd }]} numberOfLines={1}>
                  {fileName}
                </Text>
                <Text style={[styles.fileSize, { color: colors.onSurfaceVariant, fontSize: fontSize.labelCaps }]}>
                  {formatSize(fileSize)}
                </Text>
              </View>
              <TouchableOpacity onPress={() => { setFileUri(null); setFileName(null); setFileSize(null); }}>
                <Ionicons name="close-circle" size={20} color={colors.onSurfaceVariant} />
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity
              style={[
                styles.fileBtn,
                {
                  backgroundColor: colors.surfaceContainerLow,
                  borderColor: errors.file ? colors.error + '66' : colors.outlineVariant + '55',
                  borderRadius: radius.xl,
                },
              ]}
              onPress={pickFile}
              activeOpacity={0.8}
            >
              <Ionicons name="attach" size={20} color={colors.onSurfaceVariant} />
              <Text style={[styles.fileBtnText, { color: colors.onSurfaceVariant, fontSize: fontSize.bodyMd }]}>
                Choose file...
              </Text>
            </TouchableOpacity>
          )}
          {errors.file && <Text style={[styles.errorText, { color: colors.error }]}>{errors.file}</Text>}
        </View>

        {/* Title */}
        <View style={styles.section}>
          <Text style={[styles.label, { color: colors.onSurfaceVariant, fontSize: fontSize.bodyMd }]}>
            Title *
          </Text>
          <View
            style={[
              styles.inputWrap,
              {
                backgroundColor: colors.surfaceContainerLow,
                borderColor: errors.title ? colors.error + '66' : colors.outlineVariant + '55',
                borderRadius: radius.lg,
              },
            ]}
          >
            <TextInput
              style={[styles.input, { color: colors.onSurface, fontSize: fontSize.bodyLg }]}
              placeholder="What are you offering?"
              placeholderTextColor={colors.onSurfaceVariant + '88'}
              value={title}
              onChangeText={setTitle}
              maxLength={80}
            />
          </View>
          {errors.title && <Text style={[styles.errorText, { color: colors.error }]}>{errors.title}</Text>}
        </View>

        {/* Description */}
        <View style={styles.section}>
          <Text style={[styles.label, { color: colors.onSurfaceVariant, fontSize: fontSize.bodyMd }]}>
            Description
          </Text>
          <View
            style={[
              styles.textareaWrap,
              {
                backgroundColor: colors.surfaceContainerLow,
                borderColor: colors.outlineVariant + '55',
                borderRadius: radius.lg,
              },
            ]}
          >
            <TextInput
              style={[styles.textarea, { color: colors.onSurface, fontSize: fontSize.bodyMd }]}
              placeholder="Add more details about your listing..."
              placeholderTextColor={colors.onSurfaceVariant + '88'}
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={3}
              maxLength={500}
              textAlignVertical="top"
            />
          </View>
        </View>

        {/* Price */}
        <View style={styles.section}>
          <View style={styles.labelRow}>
            <Text style={[styles.label, { color: colors.onSurfaceVariant, fontSize: fontSize.bodyMd }]}>
              Price
            </Text>
            <View style={styles.switchRow}>
              <Text style={[styles.switchLabel, { color: colors.onSurfaceVariant, fontSize: fontSize.bodyMd }]}>
                Free
              </Text>
              <Switch
                value={isFree}
                onValueChange={setIsFree}
                trackColor={{ true: colors.primaryContainer, false: colors.outlineVariant }}
                thumbColor={isFree ? colors.inversePrimary : colors.outline}
              />
            </View>
          </View>
          {!isFree && (
            <View
              style={[
                styles.inputWrap,
                {
                  backgroundColor: colors.surfaceContainerLow,
                  borderColor: colors.outlineVariant + '55',
                  borderRadius: radius.lg,
                },
              ]}
            >
              <Ionicons name="pricetag-outline" size={16} color={colors.onSurfaceVariant} />
              <TextInput
                style={[styles.input, { color: colors.onSurface, fontSize: fontSize.bodyLg }]}
                placeholder="e.g. 500 NGN, 0.001 BTC, Barter..."
                placeholderTextColor={colors.onSurfaceVariant + '88'}
                value={price}
                onChangeText={setPrice}
                maxLength={40}
              />
            </View>
          )}
        </View>

        {/* Contact Info */}
        <View style={styles.section}>
          <Text style={[styles.label, { color: colors.onSurfaceVariant, fontSize: fontSize.bodyMd }]}>
            Contact Info *
          </Text>
          <Text style={[styles.sublabel, { color: colors.outline, fontSize: fontSize.labelCaps }]}>
            How should buyers reach you? (Signal handle, WhatsApp, mesh username, etc.)
          </Text>
          <View
            style={[
              styles.inputWrap,
              {
                backgroundColor: colors.surfaceContainerLow,
                borderColor: errors.contact ? colors.error + '66' : colors.outlineVariant + '55',
                borderRadius: radius.lg,
              },
            ]}
          >
            <Ionicons name="person-outline" size={16} color={colors.onSurfaceVariant} />
            <TextInput
              style={[styles.input, { color: colors.onSurface, fontSize: fontSize.bodyLg }]}
              placeholder="@meshhandle or +234..."
              placeholderTextColor={colors.onSurfaceVariant + '88'}
              value={contactInfo}
              onChangeText={setContactInfo}
              maxLength={80}
            />
          </View>
          {errors.contact && <Text style={[styles.errorText, { color: colors.error }]}>{errors.contact}</Text>}
        </View>

        {/* Tags */}
        <View style={styles.section}>
          <Text style={[styles.label, { color: colors.onSurfaceVariant, fontSize: fontSize.bodyMd }]}>
            Tags (up to 5)
          </Text>
          <View style={styles.tagInput}>
            <View
              style={[
                styles.inputWrap,
                { flex: 1, backgroundColor: colors.surfaceContainerLow, borderColor: colors.outlineVariant + '55', borderRadius: radius.lg },
              ]}
            >
              <Ionicons name="pricetag-outline" size={16} color={colors.onSurfaceVariant} />
              <TextInput
                style={[styles.input, { color: colors.onSurface, fontSize: fontSize.bodyMd }]}
                placeholder="e.g. electronics"
                placeholderTextColor={colors.onSurfaceVariant + '88'}
                value={tagInput}
                onChangeText={setTagInput}
                onSubmitEditing={addTag}
                returnKeyType="done"
                maxLength={20}
              />
            </View>
            <TouchableOpacity
              style={[styles.addTagBtn, { backgroundColor: colors.surfaceContainerHigh, borderRadius: radius.lg }]}
              onPress={addTag}
            >
              <Ionicons name="add" size={20} color={colors.onSurface} />
            </TouchableOpacity>
          </View>
          {tags.length > 0 && (
            <View style={styles.tagList}>
              {tags.map((t) => (
                <TouchableOpacity
                  key={t}
                  style={[
                    styles.tagChip,
                    { backgroundColor: colors.primaryContainer + '33', borderColor: colors.outlineVariant + '55', borderRadius: radius.full },
                  ]}
                  onPress={() => removeTag(t)}
                >
                  <Text style={[styles.tagChipText, { color: colors.onPrimaryContainer, fontSize: fontSize.bodyMd }]}>
                    #{t}
                  </Text>
                  <Ionicons name="close" size={12} color={colors.onPrimaryContainer} />
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>

        {/* Auto-broadcast toggle */}
        <View
          style={[
            styles.broadcastRow,
            {
              backgroundColor: autoBroadcast ? colors.primaryContainer + '22' : colors.surfaceContainerLow,
              borderColor: autoBroadcast ? colors.onPrimaryContainer + '44' : colors.outlineVariant + '44',
              borderRadius: radius.xl,
            },
          ]}
        >
          <View style={styles.broadcastLeft}>
            <Ionicons
              name="megaphone-outline"
              size={22}
              color={autoBroadcast ? colors.onPrimaryContainer : colors.onSurfaceVariant}
            />
            <View style={{ flex: 1 }}>
              <Text style={[styles.broadcastTitle, { color: colors.onSurface, fontSize: fontSize.bodyLg }]}>
                Auto-broadcast via mesh
              </Text>
              <Text style={[styles.broadcastDesc, { color: colors.onSurfaceVariant, fontSize: fontSize.bodyMd }]}>
                Listing propagates automatically to all reachable
                devices through multi-hop relay. Reaches further
                without direct connections.
              </Text>
            </View>
          </View>
          <Switch
            value={autoBroadcast}
            onValueChange={setAutoBroadcast}
            trackColor={{ true: colors.primaryContainer, false: colors.outlineVariant }}
            thumbColor={autoBroadcast ? colors.inversePrimary : colors.outline}
          />
        </View>

        {errors.submit && (
          <View style={[styles.submitError, { backgroundColor: colors.errorContainer, borderRadius: radius.md }]}>
            <Ionicons name="alert-circle-outline" size={16} color={colors.onErrorContainer} />
            <Text style={[{ color: colors.onErrorContainer, fontSize: fontSize.bodyMd }]}>{errors.submit}</Text>
          </View>
        )}

        {/* Create button */}
        <TouchableOpacity
          style={[
            styles.createBtn,
            { backgroundColor: loading ? colors.outlineVariant : colors.primaryContainer, borderRadius: radius.lg },
          ]}
          onPress={handleCreate}
          disabled={loading}
          activeOpacity={0.85}
        >
          {loading ? (
            <ActivityIndicator color={colors.onPrimary} />
          ) : (
            <>
              <Ionicons name="checkmark-circle-outline" size={20} color={colors.onPrimary} />
              <Text style={[styles.createBtnText, { color: colors.onPrimary, fontSize: fontSize.bodyLg }]}>
                Publish Listing
              </Text>
            </>
          )}
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  errorText: { fontSize: 13, fontWeight: '500', marginTop: 4 },
  container: { gap: 20 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  backBtn: { width: 32, height: 32, justifyContent: 'center' },
  pageTitle: { fontWeight: '700', flex: 1, textAlign: 'center' },
  section: { gap: 8 },
  label: { fontWeight: '500' },
  sublabel: { fontWeight: '500', textTransform: 'uppercase', letterSpacing: 0.6 },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  switchLabel: { fontWeight: '400' },
  typeRow: { flexDirection: 'row', gap: 10 },
  typeBtn: {
    flex: 1,
    flexDirection: 'column',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 14,
    borderWidth: 1,
  },
  typeTxt: { fontWeight: '500' },
  imagePicker: {
    height: 160,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderStyle: 'dashed',
    overflow: 'hidden',
    position: 'relative',
  },
  previewImg: { width: '100%', height: '100%', resizeMode: 'cover' },
  imagePlaceholder: { alignItems: 'center', gap: 8 },
  imagePlaceholderText: {},
  removeImg: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 24,
    height: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  fileBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  fileBtnText: {},
  fileAttached: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderWidth: 1,
  },
  fileName: { fontWeight: '500' },
  fileSize: { fontWeight: '500', textTransform: 'uppercase', letterSpacing: 0.5, marginTop: 2 },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderWidth: 1,
  },
  input: { flex: 1, padding: 0 },
  textareaWrap: { paddingHorizontal: 14, paddingVertical: 12, borderWidth: 1 },
  textarea: { padding: 0, minHeight: 80 },
  tagInput: { flexDirection: 'row', gap: 8 },
  addTagBtn: { width: 48, height: 48, justifyContent: 'center', alignItems: 'center' },
  tagList: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tagChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
  },
  tagChipText: { fontWeight: '500' },
  broadcastRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: 14,
    borderWidth: 1,
  },
  broadcastLeft: { flex: 1, flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  broadcastTitle: { fontWeight: '600', marginBottom: 4 },
  broadcastDesc: { lineHeight: 18 },
  submitError: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 12,
  },
  createBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 16,
    marginTop: 4,
  },
  createBtnText: { fontWeight: '600' },
});
