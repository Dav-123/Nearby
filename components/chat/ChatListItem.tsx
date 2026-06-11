import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../constants/Theme';
import { Chat, Device, MessageStatus } from '../../types';
import Avatar from '../ui/Avatar';

interface Props {
  chat: Chat;
  peer: Device | null;
  onPress: () => void;
}

function formatTime(ts: number | null): string {
  if (!ts) return '';
  const now = Date.now();
  const diff = now - ts;
  const mins = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);
  if (mins < 1) return 'now';
  if (mins < 60) return `${mins}m`;
  if (hours < 24) return `${hours}h`;
  if (days < 7) return `${days}d`;
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function SignalIcon({ strength, colors }: { strength: number | null; colors: any }) {
  if (strength === null) return null;
  const icon =
    strength > -60 ? 'wifi' :
    strength > -80 ? 'wifi-outline' :
    'wifi' ;
  const color =
    strength > -60 ? colors.statusConnected :
    strength > -80 ? colors.statusWeak :
    colors.statusOffline;
  return <Ionicons name={icon} size={12} color={color} />;
}

export default function ChatListItem({ chat, peer, onPress }: Props) {
  const { colors, radius, spacing, fontSize } = useTheme();

  const displayName =
    chat.chat_type === 'channel'
      ? (chat.channel_name ?? 'Channel')
      : (peer?.username ?? chat.peer_device_id ?? 'Unknown');

  const isOnline = peer
    ? Date.now() - peer.last_seen < 120000
    : false;

  return (
    <TouchableOpacity
      style={[
        styles.row,
        { paddingHorizontal: spacing.gutter, paddingVertical: 12 },
      ]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <View style={styles.avatarCol}>
        {chat.chat_type === 'channel' ? (
          <View
            style={[
              styles.channelAvatar,
              { backgroundColor: colors.primaryContainer, borderRadius: radius.full },
            ]}
          >
            <Ionicons name="radio" size={20} color={colors.inversePrimary} />
          </View>
        ) : (
          <Avatar
            uri={peer?.avatar_uri ?? null}
            name={displayName}
            size={44}
            online={isOnline}
          />
        )}
      </View>

      <View style={styles.middle}>
        <View style={styles.topRow}>
          <Text
            style={[styles.name, { color: colors.onSurface, fontSize: fontSize.bodyLg }]}
            numberOfLines={1}
          >
            {displayName}
          </Text>
          <View style={styles.metaRow}>
            <SignalIcon strength={peer?.signal_strength ?? null} colors={colors} />
            <Text style={[styles.time, { color: colors.onSurfaceVariant, fontSize: fontSize.labelCaps }]}>
              {formatTime(chat.last_message_at)}
            </Text>
          </View>
        </View>

        <View style={styles.bottomRow}>
          <Text
            style={[
              styles.preview,
              {
                color: chat.unread_count > 0 ? colors.onSurface : colors.onSurfaceVariant,
                fontSize: fontSize.bodyMd,
                fontWeight: chat.unread_count > 0 ? '500' : '400',
              },
            ]}
            numberOfLines={1}
          >
            {chat.last_message ?? 'No messages yet'}
          </Text>
          <View style={styles.trailingMeta}>
            {peer && peer.hop_distance > 0 && (
              <View style={[styles.hopBadge, { backgroundColor: colors.surfaceContainerHigh, borderRadius: radius.full }]}>
                <Ionicons name="git-merge-outline" size={9} color={colors.onSurfaceVariant} />
                <Text style={[styles.hopText, { color: colors.onSurfaceVariant, fontSize: 9 }]}>
                  {peer.hop_distance}
                </Text>
              </View>
            )}
            {chat.unread_count > 0 && (
              <View
                style={[
                  styles.unreadBadge,
                  { backgroundColor: colors.primaryContainer, borderRadius: radius.full },
                ]}
              >
                <Text style={[styles.unreadText, { color: colors.onPrimary, fontSize: 10 }]}>
                  {chat.unread_count > 99 ? '99+' : chat.unread_count}
                </Text>
              </View>
            )}
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatarCol: {
    flexShrink: 0,
  },
  channelAvatar: {
    width: 44,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  middle: {
    flex: 1,
    gap: 3,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  name: {
    fontWeight: '600',
    flex: 1,
    marginRight: 8,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  time: {
    fontWeight: '500',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  bottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  preview: {
    flex: 1,
    marginRight: 6,
  },
  trailingMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  hopBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 5,
    paddingVertical: 2,
    gap: 2,
  },
  hopText: {
    fontWeight: '600',
  },
  unreadBadge: {
    minWidth: 18,
    height: 18,
    paddingHorizontal: 5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  unreadText: {
    fontWeight: '700',
  },
});