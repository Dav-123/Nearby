/**
 * app/chat/[id].tsx
 *
 * FIXES applied:
 *  1. Real-time updates: subscribes to messagesByChat[id] directly from the
 *     Zustand store so new messages appear instantly when gossipEngine calls
 *     onMeshMessageReceived() — no polling needed.
 *  2. Peer info: also subscribes to peers[] in meshStore so the header
 *     online indicator updates in real-time when a peer connects/disconnects.
 *  3. Auto-scroll: triggers on message array length change, not a fixed timer.
 *  4. ThemeContext import fixed to match the correct path used by this screen.
 *  5. markRead is called when the chat becomes active AND when new messages
 *     arrive while the screen is open.
 *  6. sendPacket correctly routes by peer.connection_type.
 */

import { useEffect, useRef, useState, useCallback } from 'react';
import {
  View, Text, FlatList, StyleSheet, TouchableOpacity,
  KeyboardAvoidingView, Platform, Modal, ActivityIndicator,
  Alert,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as DocumentPicker from 'expo-document-picker';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../constants/Theme';        // FIX: consistent import
import { useChatStore } from '../../stores/chatStore';
import { useMeshStore } from '../../stores/meshStore';
import { useAuthStore } from '../../stores/authStore';
import { Message } from '../../types';
import ChatBubble from '../../components/chat/ChatBubble';
import InputBar from '../../components/ui/InputBar';
import StatusBadge from '../../components/ui/StatusBadge';
import Avatar from '../../components/ui/Avatar';
import { generateUUID, signMessage } from '../../lib/crypto';
import { buildMessagePacket } from '../../lib/gossipEngine';
import { flagNode, FlagReason } from '../../lib/flagNode';

const FLAG_REASONS: { key: FlagReason; label: string; icon: any }[] = [
  { key: 'spam',                  label: 'Spam',                  icon: 'ban-outline' },
  { key: 'inappropriate_content', label: 'Inappropriate Content', icon: 'warning-outline' },
  { key: 'malicious_relay',       label: 'Malicious Relay',       icon: 'bug-outline' },
  { key: 'fake_identity',         label: 'Fake Identity',         icon: 'person-remove-outline' },
  { key: 'harassment',            label: 'Harassment',            icon: 'megaphone-outline' },
];

export default function ChatScreen() {
  const { id }  = useLocalSearchParams<{ id: string }>();
  const router  = useRouter();
  const { colors, spacing, fontSize, radius } = useTheme();
  const insets  = useSafeAreaInsets();

  // ── FIX: subscribe directly to the slice we need so re-renders are automatic ─
  const messages: Message[] = useChatStore(s => s.messagesByChat[id] ?? []);
  const chats      = useChatStore(s => s.chats);
  const loadMessages      = useChatStore(s => s.loadMessages);
  const insertOutgoing    = useChatStore(s => s.insertOutgoingMessage);
  const markRead          = useChatStore(s => s.markRead);
  const getPeerForChat    = useChatStore(s => s.getPeerForChat);

  const broadcastPacket   = useMeshStore(s => s.broadcastPacket);
  const sendPacket        = useMeshStore(s => s.sendPacket);
  // FIX: subscribe to peers so header online dot updates in real-time
  const peers             = useMeshStore(s => s.peers);

  const currentUser = useAuthStore(s => s.currentUser);

  const chat    = chats.find(c => c.id === id);
  const flatRef = useRef<FlatList>(null);

  const [peer,         setPeer]        = useState<any>(null);
  const [text,         setText]        = useState('');
  const [autoRelay,    setAutoRelay]   = useState(false);
  const [loading,      setLoading]     = useState(true);
  const [menuVisible,  setMenuVisible] = useState(false);
  const [flagVisible,  setFlagVisible] = useState(false);
  const [flagging,     setFlagging]    = useState(false);

  // ── Init ──────────────────────────────────────────────────────────────────────
  useEffect(() => {
    async function init() {
      await loadMessages(id);
      if (chat) {
        const p = await getPeerForChat(chat);
        setPeer(p);
      }
      await markRead(id);
      setLoading(false);
    }
    init();
  }, [id]);

  // FIX: mark read whenever new messages arrive while screen is open
  useEffect(() => {
    if (!loading && messages.length > 0) {
      markRead(id).catch(() => {});
    }
  }, [messages.length]);

  // FIX: auto-scroll on message count change (reliable; avoids 80ms hack)
  useEffect(() => {
    if (messages.length > 0) {
      // requestAnimationFrame gives the FlatList time to render the new item
      requestAnimationFrame(() => {
        flatRef.current?.scrollToEnd({ animated: true });
      });
    }
  }, [messages.length]);

  // ── Derived ───────────────────────────────────────────────────────────────────

  // FIX: check live peers list, not just cached peer object
  const peerConnected = chat?.peer_device_id
    ? peers.some(p => p.device_id === chat.peer_device_id && p.is_connected)
    : false;

  // FIX: prefer the live mesh peer's username/avatar over the DB cached device
  const livePeer = chat?.peer_device_id
    ? peers.find(p => p.device_id === chat.peer_device_id)
    : null;

  const displayName =
    chat?.chat_type === 'channel'
      ? (chat.channel_name ?? 'Channel')
      : (livePeer?.username ?? peer?.username ?? chat?.peer_device_id ?? 'Chat');

  const displayAvatar = livePeer?.avatar_uri ?? peer?.avatar_uri ?? null;

  // ── Back navigation ───────────────────────────────────────────────────────────
  function handleBack() {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)');
  }

  // ── Send text ─────────────────────────────────────────────────────────────────
  const handleSend = useCallback(async () => {
    if (!text.trim() || !currentUser) return;
    const content = text.trim();
    setText('');

    const msgId = generateUUID();
    const now   = Date.now();
    const sig   = await signMessage(msgId + content, currentUser.device_secret);

    const msg: Message = {
      id:                  msgId,
      chat_id:             id,
      sender_device_id:    currentUser.id,
      origin_device_id:    currentUser.id,
      recipient_device_id: chat?.peer_device_id ?? null,
      content,
      content_type:        'text',
      file_uri:            null,
      file_name:           null,
      file_size:           null,
      timestamp:           now,
      received_at:         now,
      status:              'pending',
      ttl:                 autoRelay ? 5 : 7,
      hop_count:           0,
      is_duplicate_flag:   false,
      auto_relay:          autoRelay,
      signature:           sig,
    };

    await insertOutgoing(msg);

    const packet = buildMessagePacket({
      id: msgId, content, contentType: 'text',
      recipientDeviceId: chat?.peer_device_id ?? null,
      channelName:       chat?.channel_name   ?? null,
      autoRelay,
      signature: sig,
    });

    if (autoRelay) {
      await broadcastPacket(packet);
    } else if (chat?.peer_device_id) {
      const ok = await sendPacket(packet, chat.peer_device_id);
      if (!ok) {
        // Message queued in outbox — will be flushed when peer reconnects
        console.log('[Chat] peer offline — message queued');
      }
    }
  }, [text, currentUser, chat, id, autoRelay, insertOutgoing, broadcastPacket, sendPacket]);

  // ── Attach file ───────────────────────────────────────────────────────────────
  const handleAttach = useCallback(async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
      if (result.canceled || !result.assets[0] || !currentUser) return;

      const asset = result.assets[0];
      const msgId = generateUUID();
      const now   = Date.now();
      const sig   = await signMessage(msgId + asset.name, currentUser.device_secret);

      const msg: Message = {
        id: msgId, chat_id: id,
        sender_device_id:    currentUser.id,
        origin_device_id:    currentUser.id,
        recipient_device_id: chat?.peer_device_id ?? null,
        content: '', content_type: 'file',
        file_uri: asset.uri, file_name: asset.name, file_size: asset.size ?? null,
        timestamp: now, received_at: now, status: 'pending',
        ttl: autoRelay ? 5 : 7, hop_count: 0,
        is_duplicate_flag: false, auto_relay: autoRelay, signature: sig,
      };

      await insertOutgoing(msg);

      const packet = buildMessagePacket({
        id: msgId, content: '', contentType: 'file',
        recipientDeviceId: chat?.peer_device_id ?? null,
        channelName: chat?.channel_name ?? null,
        autoRelay, fileName: asset.name, fileSize: asset.size ?? null, signature: sig,
      });

      if (autoRelay)                await broadcastPacket(packet);
      else if (chat?.peer_device_id) await sendPacket(packet, chat.peer_device_id);
    } catch {}
  }, [currentUser, chat, id, autoRelay, insertOutgoing, broadcastPacket, sendPacket]);

  // ── Flag node ─────────────────────────────────────────────────────────────────
  async function handleFlag(reason: FlagReason) {
    if (!currentUser || !chat?.peer_device_id) return;
    setFlagging(true);
    try {
      await flagNode({
        flaggedDeviceId:   chat.peer_device_id,
        flaggedByDeviceId: currentUser.id,
        reason,
        description:       `Flagged from chat by ${currentUser.username}`,
      });
      setFlagVisible(false);
      Alert.alert(
        'Node Flagged',
        "This node's trust score has been reduced. If enough users flag it, it will be deprioritised in the mesh relay.",
        [{ text: 'OK' }]
      );
    } finally { setFlagging(false); }
  }

  // ── Loading ───────────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.surface }]}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  // ── Render ────────────────────────────────────────────────────────────────────
  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={0}
    >
      <View style={[styles.container, { backgroundColor: colors.surface }]}>

        {/* ── Header ─────────────────────────────────────────────────────────── */}
        <View style={[styles.header, {
          paddingTop: insets.top + 8,
          backgroundColor: colors.surfaceContainerLow,
          borderBottomColor: colors.outlineVariant + '33',
        }]}>
          <TouchableOpacity
            onPress={handleBack}
            style={styles.headerBtn}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons name="arrow-back" size={24} color={colors.onSurface} />
          </TouchableOpacity>

          {/* FIX: use livePeer avatar so it updates when device_info arrives */}
          <Avatar uri={displayAvatar} name={displayName} size={36} online={peerConnected} />

          <View style={styles.headerMid}>
            <Text style={[styles.headerName, { color: colors.onSurface, fontSize: fontSize.bodyLg }]} numberOfLines={1}>
              {displayName}
            </Text>
            <StatusBadge status={peerConnected ? 'connected' : 'offline'} small />
          </View>

          <TouchableOpacity
            style={styles.headerBtn}
            onPress={() => setMenuVisible(true)}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons name="ellipsis-vertical" size={20} color={colors.onSurfaceVariant} />
          </TouchableOpacity>
        </View>

        {/* ── Messages ───────────────────────────────────────────────────────── */}
        <FlatList
          ref={flatRef}
          data={messages}
          keyExtractor={m => m.id}
          renderItem={({ item }) => (
            <ChatBubble
              message={item}
              isMine={item.sender_device_id === currentUser?.id}
              showRelayInfo
            />
          )}
          contentContainerStyle={[styles.messageList, { paddingBottom: 8 }]}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={styles.emptyMessages}>
              <Ionicons name="lock-closed-outline" size={28} color={colors.outlineVariant} />
              <Text style={[styles.emptyText, { color: colors.onSurfaceVariant, fontSize: fontSize.bodyMd }]}>
                Messages are relayed through the mesh and stored locally on your device.
              </Text>
            </View>
          }
        />

        {/* ── Input bar ──────────────────────────────────────────────────────── */}
        <InputBar
          value={text}
          onChangeText={setText}
          onSend={handleSend}
          onAttach={handleAttach}
          placeholder="Message..."
          autoRelay={autoRelay}
          onToggleAutoRelay={() => setAutoRelay(v => !v)}
          extraBottomPad={insets.bottom}
        />
      </View>

      {/* ── Three-dot dropdown ─────────────────────────────────────────────── */}
      <Modal visible={menuVisible} transparent animationType="fade" onRequestClose={() => setMenuVisible(false)}>
        <TouchableOpacity style={styles.menuOverlay} activeOpacity={1} onPress={() => setMenuVisible(false)}>
          <View style={[styles.menuCard, {
            backgroundColor: colors.surfaceContainerLow,
            borderColor: colors.outlineVariant + '44',
            borderRadius: radius.xl,
            top: insets.top + 64,
          }]}>
            {chat?.peer_device_id && (
              <TouchableOpacity
                style={[styles.menuItem, { borderBottomColor: colors.outlineVariant + '22' }]}
                onPress={() => {
                  setMenuVisible(false);
                  router.push({ pathname: '/profile/[deviceId]', params: { deviceId: chat.peer_device_id! } });
                }}
              >
                <Ionicons name="person-outline" size={18} color={colors.onSurface} />
                <Text style={[styles.menuItemText, { color: colors.onSurface, fontSize: fontSize.bodyLg }]}>
                  View Profile
                </Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={[styles.menuItem, { borderBottomColor: colors.outlineVariant + '22' }]}
              onPress={() => setMenuVisible(false)}
            >
              <Ionicons name="search-outline" size={18} color={colors.onSurface} />
              <Text style={[styles.menuItemText, { color: colors.onSurface, fontSize: fontSize.bodyLg }]}>
                Search Messages
              </Text>
            </TouchableOpacity>
            {chat?.peer_device_id && (
              <TouchableOpacity
                style={[styles.menuItem, { borderBottomWidth: 0 }]}
                onPress={() => { setMenuVisible(false); setFlagVisible(true); }}
              >
                <Ionicons name="flag-outline" size={18} color={colors.error} />
                <Text style={[styles.menuItemText, { color: colors.error, fontSize: fontSize.bodyLg }]}>
                  Flag Node
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </TouchableOpacity>
      </Modal>

      {/* ── Flag bottom sheet ──────────────────────────────────────────────── */}
      <Modal visible={flagVisible} transparent animationType="slide" onRequestClose={() => setFlagVisible(false)}>
        <View style={styles.flagOverlay}>
          <View style={[styles.flagSheet, {
            backgroundColor: colors.surfaceContainerLow,
            borderTopLeftRadius: radius.xxl, borderTopRightRadius: radius.xxl,
            paddingBottom: insets.bottom + 16,
          }]}>
            <View style={[styles.flagHandle, { backgroundColor: colors.outlineVariant }]} />
            <Text style={[styles.flagTitle, { color: colors.onSurface, fontSize: fontSize.headlineSm }]}>
              Flag Node
            </Text>
            <Text style={[styles.flagSubtitle, { color: colors.onSurfaceVariant, fontSize: fontSize.bodyMd }]}>
              Flag this device for harmful content. Their trust score will decrease and they will be deprioritised in the mesh.
            </Text>
            {FLAG_REASONS.map((r, i) => (
              <TouchableOpacity
                key={r.key}
                style={[styles.flagReason, {
                  borderBottomColor: colors.outlineVariant + '22',
                  borderBottomWidth: i < FLAG_REASONS.length - 1 ? 1 : 0,
                }]}
                onPress={() => handleFlag(r.key)}
                disabled={flagging}
              >
                <View style={[styles.flagReasonIcon, { backgroundColor: colors.errorContainer + '44', borderRadius: radius.lg }]}>
                  <Ionicons name={r.icon} size={18} color={colors.error} />
                </View>
                <Text style={[styles.flagReasonText, { color: colors.onSurface, fontSize: fontSize.bodyLg }]}>
                  {r.label}
                </Text>
                {flagging
                  ? <ActivityIndicator size="small" color={colors.error} />
                  : <Ionicons name="chevron-forward" size={16} color={colors.onSurfaceVariant} />
                }
              </TouchableOpacity>
            ))}
            <TouchableOpacity
              style={[styles.flagCancel, { backgroundColor: colors.surfaceContainer, borderRadius: radius.lg }]}
              onPress={() => setFlagVisible(false)}
            >
              <Text style={{ color: colors.onSurface, fontSize: fontSize.bodyLg, fontWeight: '600' }}>
                Cancel
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container:      { flex: 1 },
  centered:       { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header:         { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingBottom: 12, gap: 10, borderBottomWidth: 1 },
  headerBtn:      { width: 32, height: 32, justifyContent: 'center', alignItems: 'center' },
  headerMid:      { flex: 1, gap: 3 },
  headerName:     { fontWeight: '600' },
  messageList:    { paddingTop: 12, flexGrow: 1 },
  emptyMessages:  { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, paddingTop: 64, gap: 12 },
  emptyText:      { textAlign: 'center', lineHeight: 22 },
  menuOverlay:    { flex: 1 },
  menuCard:       { position: 'absolute', right: 12, minWidth: 220, borderWidth: 1, overflow: 'hidden', elevation: 8, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 8 },
  menuItem:       { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1 },
  menuItemText:   { fontWeight: '500', flex: 1 },
  flagOverlay:    { flex: 1, justifyContent: 'flex-end', backgroundColor: '#00000055' },
  flagSheet:      { paddingTop: 16, paddingHorizontal: 16, gap: 0 },
  flagHandle:     { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 16 },
  flagTitle:      { fontWeight: '700', marginBottom: 6 },
  flagSubtitle:   { lineHeight: 20, marginBottom: 16 },
  flagReason:     { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  flagReasonIcon: { width: 36, height: 36, justifyContent: 'center', alignItems: 'center' },
  flagReasonText: { flex: 1, fontWeight: '500' },
  flagCancel:     { alignItems: 'center', paddingVertical: 14, marginTop: 8 },
});
