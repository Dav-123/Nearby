import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../constants/Theme';
import { Peer } from '../../types';
import Avatar from '../ui/Avatar';

interface Props {
  peer: Peer;
  onConnect: (peer: Peer) => void;
  onMessage: (peer: Peer) => void;
  connecting?: boolean;
}

function signalLabel(strength: number | null): string {
  if (strength === null) return 'Unknown';
  if (strength > -50)  return 'Excellent';
  if (strength > -65)  return 'Good';
  if (strength > -80)  return 'Fair';
  return 'Weak';
}

function signalColor(strength: number | null, colors: any): string {
  if (strength === null) return colors.outline;
  if (strength > -50)  return colors.statusConnected;
  if (strength > -65)  return colors.statusConnected;
  if (strength > -80)  return colors.statusWeak;
  return colors.error;
}

function signalBars(strength: number | null): number {
  if (strength === null) return 0;
  if (strength > -50) return 4;
  if (strength > -65) return 3;
  if (strength > -80) return 2;
  return 1;
}

export default function DeviceCard({ peer, onConnect, onMessage, connecting }: Props) {
  const { colors, radius, spacing, fontSize } = useTheme();
  const bars    = signalBars(peer.signal_strength);
  const sigColor = signalColor(peer.signal_strength, colors);

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.surfaceContainerLow,
          borderColor: peer.is_connected
            ? colors.statusConnected + '44'
            : colors.outlineVariant + '44',
          borderRadius: radius.xxl,
        },
      ]}
    >
      <View style={styles.top}>
        <Avatar uri={peer.avatar_uri} name={peer.username} size={44} online={peer.is_connected} />

        <View style={styles.info}>
          <Text style={[styles.name, { color: colors.onSurface, fontSize: fontSize.bodyLg }]}>
            {peer.username}
          </Text>
          <View style={styles.metaRow}>
            <View
              style={[
                styles.typeBadge,
                {
                  backgroundColor: colors.surfaceContainer,
                  borderRadius: radius.full,
                },
              ]}
            >
              <Ionicons
                name={peer.connection_type === 'ble' ? 'bluetooth-outline' : 'radio-outline'}
                size={10}
                color={colors.onSurfaceVariant}
              />
              <Text style={[styles.typeTxt, { color: colors.onSurfaceVariant, fontSize: fontSize.statusLabel }]}>
                {peer.connection_type === 'ble' ? 'BLE' : 'NEARBY'}
              </Text>
            </View>
            {peer.hop_distance > 0 && (
              <View
                style={[styles.typeBadge, { backgroundColor: colors.surfaceContainer, borderRadius: radius.full }]}
              >
                <Ionicons name="git-merge-outline" size={10} color={colors.onSurfaceVariant} />
                <Text style={[styles.typeTxt, { color: colors.onSurfaceVariant, fontSize: fontSize.statusLabel }]}>
                  {peer.hop_distance} HOP{peer.hop_distance > 1 ? 'S' : ''}
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* Signal strength bars */}
        <View style={styles.signalCol}>
          <View style={styles.barsRow}>
            {[1, 2, 3, 4].map((b) => (
              <View
                key={b}
                style={[
                  styles.bar,
                  {
                    height: 4 + b * 3,
                    backgroundColor: b <= bars ? sigColor : colors.outlineVariant + '66',
                    borderRadius: 1,
                  },
                ]}
              />
            ))}
          </View>
          <Text style={[styles.sigLabel, { color: sigColor, fontSize: fontSize.statusLabel }]}>
            {signalLabel(peer.signal_strength)}
          </Text>
        </View>
      </View>

      <View style={styles.actions}>
        {peer.is_connected ? (
          <TouchableOpacity
            style={[
              styles.actionBtn,
              styles.msgBtn,
              { backgroundColor: colors.primaryContainer, borderRadius: radius.lg },
            ]}
            onPress={() => onMessage(peer)}
            activeOpacity={0.85}
          >
            <Ionicons name="chatbubble-outline" size={16} color={colors.onPrimary} />
            <Text style={[styles.actionText, { color: colors.onPrimary, fontSize: fontSize.bodyMd }]}>
              Message
            </Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[
              styles.actionBtn,
              styles.connectBtn,
              {
                backgroundColor: connecting ? colors.surfaceContainer : colors.surfaceContainerHigh,
                borderColor: colors.outlineVariant,
                borderRadius: radius.lg,
              },
            ]}
            onPress={() => onConnect(peer)}
            disabled={connecting}
            activeOpacity={0.85}
          >
            {connecting ? (
              <Ionicons name="sync-outline" size={16} color={colors.onSurfaceVariant} />
            ) : (
              <Ionicons name="add-outline" size={16} color={colors.onSurface} />
            )}
            <Text style={[styles.actionText, { color: connecting ? colors.onSurfaceVariant : colors.onSurface, fontSize: fontSize.bodyMd }]}>
              {connecting ? 'Connecting...' : 'Connect'}
            </Text>
          </TouchableOpacity>
        )}
        <View
          style={[
            styles.idChip,
            { backgroundColor: colors.surfaceContainer, borderRadius: radius.full },
          ]}
        >
          <Ionicons name="finger-print-outline" size={10} color={colors.outline} />
          <Text style={[styles.idText, { color: colors.outline, fontSize: fontSize.statusLabel }]}>
            {peer.device_id.substring(0, 14)}...
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 16,
    borderWidth: 1,
    gap: 14,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  info: {
    flex: 1,
    gap: 6,
  },
  name: {
    fontWeight: '600',
  },
  metaRow: {
    flexDirection: 'row',
    gap: 6,
  },
  typeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  typeTxt: {
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  signalCol: {
    alignItems: 'center',
    gap: 3,
  },
  barsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 2,
  },
  bar: {
    width: 5,
  },
  sigLabel: {
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  msgBtn: {},
  connectBtn: {
    borderWidth: 1,
  },
  actionText: {
    fontWeight: '600',
  },
  idChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginLeft: 'auto',
  },
  idText: {
    fontFamily: 'monospace',
    letterSpacing: 0.3,
  },
});