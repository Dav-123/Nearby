import { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, TextInput,
  KeyboardAvoidingView, Platform, ScrollView, Image,
  Switch, ActivityIndicator,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { useMarketplaceStore } from '../../stores/marketplaceStore';
import { useAuthStore } from '../../stores/authStore';
import { useMeshStore } from '../../stores/meshStore';
import { MarketplaceListing } from '../../index/types';
import { buildListingPacket } from '../../lib/gossipEngine';
import { upsertMarketplaceListing } from '../../lib/db';

function fmtSize(b: number | null) {
  if (!b) return '';
  if (b < 1048576) return `${(b/1024).toFixed(1)} KB`;
  return `${(b/1048576).toFixed(1)} MB`;
}

export default function EditListingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router  = useRouter();
  const { colors, spacing, radius, fontSize } = useTheme();
  const insets  = useSafeAreaInsets();
  const { currentUser } = useAuthStore();
  const { listings, receiveBroadcastListing } = useMarketplaceStore();
  const { broadcastPacket } = useMeshStore();

  const original = listings.find(l => l.id === id);

  const [title,    setTitle]    = useState(original?.title    ?? '');
  const [desc,     setDesc]     = useState(original?.description ?? '');
  const [price,    setPrice]    = useState(original?.price === 'free' ? '' : (original?.price ?? ''));
  const [contact,  setContact]  = useState(original?.contact_info ?? '');
  const [imageUri, setImageUri] = useState<string|null>(original?.image_uri ?? null);
  const [fileUri,  setFileUri]  = useState<string|null>(original?.file_uri  ?? null);
  const [fileName, setFileName] = useState<string|null>(original?.file_name ?? null);
  const [fileSize, setFileSize] = useState<number|null>(original?.file_size ?? null);
  const [tags,     setTags]     = useState<string[]>(original?.tags ?? []);
  const [tagInput, setTagInput] = useState('');
  const [isFree,   setIsFree]   = useState(original?.price === 'free');
  const [loading,  setLoading]  = useState(false);
  const [errors,   setErrors]   = useState<Record<string,string>>({});

  if (!original || original.seller_device_id !== currentUser?.id) {
    return (
      <View style={[styles.centered, {backgroundColor: colors.surface}]}>
        <Text style={[{color: colors.onSurface, fontSize: fontSize.bodyLg}]}>Listing not found or not yours.</Text>
        <TouchableOpacity onPress={() => router.back()} style={styles.backLinkBtn}>
          <Text style={[{color: colors.secondary, fontSize: fontSize.bodyLg}]}>Go back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  async function pickImage() {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') return;
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, allowsEditing: true, aspect: [4,3], quality: 0.7 });
    if (!r.canceled && r.assets[0]) setImageUri(r.assets[0].uri);
  }

  async function pickFile() {
    const r = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
    if (!r.canceled && r.assets[0]) {
      setFileUri(r.assets[0].uri);
      setFileName(r.assets[0].name);
      setFileSize(r.assets[0].size ?? null);
    }
  }

  function addTag() {
    const t = tagInput.trim().replace(/^#/,'');
    if (t && !tags.includes(t) && tags.length < 5) setTags([...tags,t]);
    setTagInput('');
  }

  function validate() {
    const e: Record<string,string> = {};
    if (!title.trim())   e.title   = 'Title is required.';
    if (!contact.trim()) e.contact = 'Contact info is required.';
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function handleSave() {
    if (!validate() || !currentUser || !original) return;
    setLoading(true);
    try {
      const updated: MarketplaceListing = {
        ...original,
        title:        title.trim(),
        description:  desc.trim(),
        price:        isFree ? 'free' : (price.trim() || 'Negotiable'),
        contact_info: contact.trim(),
        image_uri:    imageUri,
        file_uri:     fileUri,
        file_name:    fileName,
        file_size:    fileSize,
        tags,
        updated_at:   Date.now(),
        version:      (original.version ?? 1) + 1,
      };

      // Save to local DB
      await upsertMarketplaceListing(updated);

      // Update in-memory store
      receiveBroadcastListing(updated);

      // Re-broadcast updated listing through mesh
      const packet = buildListingPacket(updated);
      broadcastPacket(packet);

      router.back();
    } catch (e) {
      setErrors({ submit: 'Failed to save listing.' });
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==='ios'?'padding':'height'}>
      <ScrollView
        style={{flex:1, backgroundColor: colors.surface}}
        contentContainerStyle={[styles.container, {
          paddingTop: insets.top + spacing.sm,
          paddingBottom: insets.bottom + 48,
          paddingHorizontal: spacing.gutter,
        }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.hRow}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={24} color={colors.onSurface}/>
          </TouchableOpacity>
          <Text style={[styles.pageTitle, {color: colors.onSurface, fontSize: fontSize.headlineSm}]}>
            Edit Listing
          </Text>
          <View style={{width:32}}/>
        </View>

        {/* Version badge */}
        <View style={[styles.versionBadge, {backgroundColor: colors.primaryContainer+'22', borderColor: colors.outlineVariant+'44', borderRadius: radius.full}]}>
          <Ionicons name="git-branch-outline" size={12} color={colors.onPrimaryContainer}/>
          <Text style={[{color: colors.onPrimaryContainer, fontSize: fontSize.statusLabel, fontWeight:'700'}]}>
            VERSION {(original.version ?? 1) + 1}  •  Updated listing re-broadcasts to mesh
          </Text>
        </View>

        {/* Cover image */}
        <View style={styles.section}>
          <Text style={[styles.lbl, {color: colors.onSurfaceVariant, fontSize: fontSize.labelCaps}]}>COVER IMAGE</Text>
          <TouchableOpacity style={[styles.imgPicker, {backgroundColor: colors.surfaceContainerLow, borderColor: colors.outlineVariant+'55', borderRadius: radius.xl}]} onPress={pickImage} activeOpacity={0.8}>
            {imageUri
              ? <Image source={{uri: imageUri}} style={[styles.previewImg, {borderRadius: radius.xl}]}/>
              : <View style={styles.imgPlaceholder}>
                  <Ionicons name="image-outline" size={28} color={colors.onSurfaceVariant}/>
                  <Text style={[{color: colors.onSurfaceVariant, fontSize: fontSize.bodyMd}]}>Tap to change photo</Text>
                </View>
            }
          </TouchableOpacity>
        </View>

        {/* File */}
        {(original.item_type === 'file' || fileUri) && (
          <View style={styles.section}>
            <Text style={[styles.lbl, {color: colors.onSurfaceVariant, fontSize: fontSize.labelCaps}]}>ATTACHED FILE</Text>
            {fileUri
              ? <View style={[styles.fileRow, {backgroundColor: colors.surfaceContainerLow, borderColor: colors.statusConnected+'44', borderRadius: radius.xl}]}>
                  <Ionicons name="document-outline" size={22} color={colors.statusConnected}/>
                  <View style={{flex:1}}>
                    <Text style={[{color: colors.onSurface, fontSize: fontSize.bodyMd, fontWeight:'500'}]} numberOfLines={1}>{fileName}</Text>
                    <Text style={[{color: colors.onSurfaceVariant, fontSize: fontSize.statusLabel, fontWeight:'700', textTransform:'uppercase', marginTop:2}]}>{fmtSize(fileSize)}</Text>
                  </View>
                  <TouchableOpacity onPress={pickFile}>
                    <Ionicons name="refresh-outline" size={20} color={colors.onSurfaceVariant}/>
                  </TouchableOpacity>
                </View>
              : <TouchableOpacity style={[styles.fileBtn, {backgroundColor: colors.surfaceContainerLow, borderColor: colors.outlineVariant+'55', borderRadius: radius.xl}]} onPress={pickFile}>
                  <Ionicons name="attach" size={20} color={colors.onSurfaceVariant}/>
                  <Text style={[{color: colors.onSurfaceVariant, fontSize: fontSize.bodyMd}]}>Replace file...</Text>
                </TouchableOpacity>
            }
          </View>
        )}

        {/* Title */}
        <View style={styles.section}>
          <Text style={[styles.lbl, {color: colors.onSurfaceVariant, fontSize: fontSize.labelCaps}]}>TITLE *</Text>
          <View style={[styles.inputWrap, {backgroundColor: colors.surfaceContainerLow, borderColor: errors.title ? colors.error+'66' : colors.outlineVariant+'55', borderRadius: radius.lg}]}>
            <TextInput style={[styles.input, {color: colors.onSurface, fontSize: fontSize.bodyLg}]} placeholder="What are you offering?" placeholderTextColor={colors.onSurfaceVariant+'88'} value={title} onChangeText={setTitle} maxLength={80}/>
          </View>
          {errors.title && <Text style={[{color: colors.error, fontSize: fontSize.bodyMd}]}>{errors.title}</Text>}
        </View>

        {/* Description */}
        <View style={styles.section}>
          <Text style={[styles.lbl, {color: colors.onSurfaceVariant, fontSize: fontSize.labelCaps}]}>DESCRIPTION</Text>
          <View style={[styles.textareaWrap, {backgroundColor: colors.surfaceContainerLow, borderColor: colors.outlineVariant+'55', borderRadius: radius.lg}]}>
            <TextInput style={[styles.textarea, {color: colors.onSurface, fontSize: fontSize.bodyMd}]} placeholder="More details..." placeholderTextColor={colors.onSurfaceVariant+'88'} value={desc} onChangeText={setDesc} multiline numberOfLines={3} maxLength={500} textAlignVertical="top"/>
          </View>
        </View>

        {/* Price */}
        <View style={styles.section}>
          <View style={styles.labelRow}>
            <Text style={[styles.lbl, {color: colors.onSurfaceVariant, fontSize: fontSize.labelCaps}]}>PRICE</Text>
            <View style={styles.switchRow}>
              <Text style={[{color: colors.onSurfaceVariant, fontSize: fontSize.bodyMd}]}>Free</Text>
              <Switch value={isFree} onValueChange={setIsFree} trackColor={{true: colors.primaryContainer, false: colors.outlineVariant}} thumbColor="#fff"/>
            </View>
          </View>
          {!isFree && (
            <View style={[styles.inputWrap, {backgroundColor: colors.surfaceContainerLow, borderColor: colors.outlineVariant+'55', borderRadius: radius.lg}]}>
              <Ionicons name="pricetag-outline" size={16} color={colors.onSurfaceVariant}/>
              <TextInput style={[styles.input, {color: colors.onSurface, fontSize: fontSize.bodyLg}]} placeholder="e.g. 500 NGN..." placeholderTextColor={colors.onSurfaceVariant+'88'} value={price} onChangeText={setPrice} maxLength={40}/>
            </View>
          )}
        </View>

        {/* Contact */}
        <View style={styles.section}>
          <Text style={[styles.lbl, {color: colors.onSurfaceVariant, fontSize: fontSize.labelCaps}]}>CONTACT INFO *</Text>
          <View style={[styles.inputWrap, {backgroundColor: colors.surfaceContainerLow, borderColor: errors.contact ? colors.error+'66' : colors.outlineVariant+'55', borderRadius: radius.lg}]}>
            <Ionicons name="person-outline" size={16} color={colors.onSurfaceVariant}/>
            <TextInput style={[styles.input, {color: colors.onSurface, fontSize: fontSize.bodyLg}]} placeholder="@handle or +234..." placeholderTextColor={colors.onSurfaceVariant+'88'} value={contact} onChangeText={setContact} maxLength={80}/>
          </View>
          {errors.contact && <Text style={[{color: colors.error, fontSize: fontSize.bodyMd}]}>{errors.contact}</Text>}
        </View>

        {/* Tags */}
        <View style={styles.section}>
          <Text style={[styles.lbl, {color: colors.onSurfaceVariant, fontSize: fontSize.labelCaps}]}>TAGS (UP TO 5)</Text>
          <View style={styles.tagInputRow}>
            <View style={[styles.inputWrap, {flex:1, backgroundColor: colors.surfaceContainerLow, borderColor: colors.outlineVariant+'55', borderRadius: radius.lg}]}>
              <TextInput style={[styles.input, {color: colors.onSurface, fontSize: fontSize.bodyMd}]} placeholder="e.g. electronics" placeholderTextColor={colors.onSurfaceVariant+'88'} value={tagInput} onChangeText={setTagInput} onSubmitEditing={addTag} returnKeyType="done" maxLength={20}/>
            </View>
            <TouchableOpacity style={[styles.addBtn, {backgroundColor: colors.surfaceContainerHigh, borderRadius: radius.lg}]} onPress={addTag}>
              <Ionicons name="add" size={20} color={colors.onSurface}/>
            </TouchableOpacity>
          </View>
          {tags.length > 0 && (
            <View style={styles.tagList}>
              {tags.map(t => (
                <TouchableOpacity key={t} style={[styles.tagChip, {backgroundColor: colors.primaryContainer+'22', borderColor: colors.outlineVariant+'55', borderRadius: radius.full}]} onPress={() => setTags(tags.filter(x=>x!==t))}>
                  <Text style={[{color: colors.onPrimaryContainer, fontSize: fontSize.bodyMd, fontWeight:'500'}]}>#{t}</Text>
                  <Ionicons name="close" size={12} color={colors.onPrimaryContainer}/>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>

        {errors.submit && (
          <View style={[styles.errRow, {backgroundColor: colors.errorContainer, borderRadius: radius.md}]}>
            <Ionicons name="alert-circle-outline" size={16} color={colors.onErrorContainer}/>
            <Text style={[{color: colors.onErrorContainer, fontSize: fontSize.bodyMd, flex:1}]}>{errors.submit}</Text>
          </View>
        )}

        <TouchableOpacity
          style={[styles.saveBtn, {backgroundColor: loading ? colors.outlineVariant : colors.primaryContainer, borderRadius: radius.lg}]}
          onPress={handleSave} disabled={loading} activeOpacity={0.85}
        >
          {loading
            ? <ActivityIndicator color={colors.onPrimary}/>
            : <><Ionicons name="checkmark-circle-outline" size={20} color={colors.onPrimary}/>
                <Text style={[{color: colors.onPrimary, fontSize: fontSize.bodyLg, fontWeight:'700'}]}>Save Changes</Text></>
          }
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container:     { flexGrow:1, gap:16 },
  centered:      { flex:1, justifyContent:'center', alignItems:'center', gap:12 },
  backLinkBtn:   { marginTop:8 },
  hRow:          { flexDirection:'row', alignItems:'center', justifyContent:'space-between' },
  backBtn:       { width:36, height:36, justifyContent:'center' },
  pageTitle:     { fontWeight:'700', flex:1, textAlign:'center' },
  versionBadge:  { flexDirection:'row', alignItems:'center', gap:6, paddingHorizontal:10, paddingVertical:5, borderWidth:1, alignSelf:'flex-start' },
  section:       { gap:7 },
  lbl:           { fontWeight:'700', letterSpacing:1, textTransform:'uppercase' },
  labelRow:      { flexDirection:'row', justifyContent:'space-between', alignItems:'center' },
  switchRow:     { flexDirection:'row', alignItems:'center', gap:8 },
  imgPicker:     { height:140, justifyContent:'center', alignItems:'center', borderWidth:1, borderStyle:'dashed', overflow:'hidden' },
  previewImg:    { width:'100%', height:'100%', resizeMode:'cover' },
  imgPlaceholder:{ alignItems:'center', gap:8 },
  fileRow:       { flexDirection:'row', alignItems:'center', gap:10, padding:12, borderWidth:1 },
  fileBtn:       { flexDirection:'row', alignItems:'center', gap:8, paddingHorizontal:14, paddingVertical:14, borderWidth:1, borderStyle:'dashed' },
  inputWrap:     { flexDirection:'row', alignItems:'center', gap:10, paddingHorizontal:12, paddingVertical:13, borderWidth:1 },
  input:         { flex:1, padding:0 },
  textareaWrap:  { paddingHorizontal:12, paddingVertical:12, borderWidth:1 },
  textarea:      { padding:0, minHeight:72 },
  tagInputRow:   { flexDirection:'row', gap:8 },
  addBtn:        { width:48, height:48, justifyContent:'center', alignItems:'center' },
  tagList:       { flexDirection:'row', flexWrap:'wrap', gap:8 },
  tagChip:       { flexDirection:'row', alignItems:'center', gap:5, paddingHorizontal:10, paddingVertical:5, borderWidth:1 },
  errRow:        { flexDirection:'row', gap:8, padding:12 },
  saveBtn:       { flexDirection:'row', alignItems:'center', justifyContent:'center', gap:8, paddingVertical:16 },
});
