import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../constants/Theme';
import { Message, MessageStatus } from '../../types';

interface Props {
  message: Message;
  isMine: boolean;
  showRelayInfo?: boolean;
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function StatusIcon({ status, color }: { status: MessageStatus; color: string }) {
  if (status === 'pending')
    return <Ionicons name="time-outline" size={12} color={color} />;
  if (status === 'sent')
    return <Ionicons name="checkmark-outline" size={12} color={color} />;
  if (status === 'delivered')
    return <Ionicons name="checkmark-done-outline" size={12} color={color} />;
  if (status === 'relayed')
    return <Ionicons name="sync-outline" size={12} color={color} />;
  if (status === 'seen')
    return <Ionicons name="checkmark-done" size={12} color={color} />;
  if (status === 'failed')
    return <Ionicons name="alert-circle-outline" size={12} color={color} />;
  return null;
}

export default function ChatBubble({ message, isMine, showRelayInfo }: Props) {
  const { colors, radius, spacing, fontSize } = useTheme();

  const bg    = isMine ? colors.messageSent    : colors.messageReceived;
  const fg    = isMine ? colors.onMessageSent  : colors.onMessageReceived;
  const subFg = isMine ? fg + 'BB'             : colors.onSurfaceVariant;

  const bubbleRadius = isMine
    ? { borderTopLeftRadius: 12, borderTopRightRadius: 12, borderBottomLeftRadius: 12, borderBottomRightRadius: 2 }
    : { borderTopLeftRadius: 2, borderTopRightRadius: 12, borderBottomLeftRadius: 12, borderBottomRightRadius: 12 };

  const isFile  = message.content_type === 'file' || message.content_type === 'image';
  const isRelay = message.hop_count > 0;

  return (
    <View style={[styles.wrapper, isMine ? styles.wrapperRight : styles.wrapperLeft]}>
      {/* relay path badge */}
      {isRelay && showRelayInfo && (
        <View style={[styles.relayBadge, { backgroundColor: colors.surfaceContainer, borderRadius: radius.full }]}>
          <Ionicons name="git-merge-outline" size={9} color={colors.onSurfaceVariant} />
          <Text style={[styles.relayText, { color: colors.onSurfaceVariant }]}>
            {message.hop_count} hop{message.hop_count !== 1 ? 's' : ''}
          </Text>
        </View>
      )}

      <View
        style={[
          styles.bubble,
          bubbleRadius,
          { backgroundColor: bg, maxWidth: '78%' },
        ]}
      >
        {/* auto-relay badge inside bubble */}
        {message.auto_relay && (
          <View style={[styles.broadcastBadge, { backgroundColor: fg + '22', borderRadius: radius.sm }]}>
            <Ionicons name="megaphone-outline" size={10} color={fg + 'BB'} />
            <Text style={[styles.broadcastText, { color: fg + 'BB', fontSize: fontSize.statusLabel }]}>
              BROADCAST
            </Text>
          </View>
        )}

        {/* file attachment */}
        {isFile && (
          <View style={[styles.fileRow, { backgroundColor: fg + '18', borderRadius: radius.md }]}>
            <Ionicons
              name={message.content_type === 'image' ? 'image-outline' : 'document-outline'}
              size={18}
              color={fg}
            />
            <View style={styles.fileInfo}>
              <Text style={[styles.fileName, { color: fg, fontSize: fontSize.bodyMd }]} numberOfLines={1}>
                {message.file_name ?? 'Attachment'}
              </Text>
              {message.file_size ? (
                <Text style={[styles.fileSize, { color: subFg, fontSize: fontSize.statusLabel }]}>
                  {(message.file_size / 1024).toFixed(1)} KB
                </Text>
              ) : null}
            </View>
          </View>
        )}

        {/* text content */}
        {message.content_type === 'text' && message.content.length > 0 && (
          <Text style={[styles.contentText, { color: fg, fontSize: fontSize.bodyLg, lineHeight: 22 }]}>
            {message.content}
          </Text>
        )}

        {/* footer */}
        <View style={[styles.footer, isMine ? styles.footerRight : styles.footerLeft]}>
          {isRelay && (
            <Ionicons name="git-merge-outline" size={10} color={subFg} style={{ marginRight: 2 }} />
          )}
          <Text style={[styles.timeText, { color: subFg, fontSize: fontSize.statusLabel }]}>
            {formatTime(message.timestamp)}
          </Text>
          {isMine && (
            <StatusIcon status={message.status} color={subFg} />
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    paddingHorizontal: 16,
    paddingVertical: 2,
    gap: 2,
  },
  wrapperRight: {
    alignItems: 'flex-end',
  },
  wrapperLeft: {
    alignItems: 'flex-start',
  },
  bubble: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 4,
  },
  broadcastBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 5,
    paddingVertical: 2,
    alignSelf: 'flex-start',
  },
  broadcastText: {
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  fileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 8,
  },
  fileInfo: {
    flex: 1,
    gap: 2,
  },
  fileName: {
    fontWeight: '500',
  },
  fileSize: {
    fontWeight: '400',
  },
  contentText: {
    fontWeight: '400',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginTop: 2,
  },
  footerRight: {
    justifyContent: 'flex-end',
  },
  footerLeft: {
    justifyContent: 'flex-start',
  },
  timeText: {
    fontWeight: '500',
    letterSpacing: 0.3,
  },
  relayBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    alignSelf: 'flex-start',
    marginHorizontal: 4,
    marginBottom: 1,
  },
  relayText: {
    fontSize: 9,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
});