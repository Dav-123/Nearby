import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../constants/Theme';

type Status = 'connected' | 'scanning' | 'offline' | 'relayed';

interface Props {
  status: Status;
  label?: string;
  small?: boolean;
}

const STATUS_META: Record<Status, { icon: any; label: string }> = {
  connected: { icon: 'radio-button-on',     label: 'CONNECTED'  },
  scanning:  { icon: 'radio-outline',        label: 'SCANNING'   },
  offline:   { icon: 'radio-button-off',     label: 'OFFLINE'    },
  relayed:   { icon: 'git-merge-outline',    label: 'RELAYED'    },
};

export default function StatusBadge({ status, label, small = false }: Props) {
  const { colors, radius, fontSize } = useTheme();

  const meta = STATUS_META[status];
  const displayLabel = label ?? meta.label;

  const dotColor =
    status === 'connected' ? colors.statusConnected :
    status === 'scanning'  ? colors.statusWeak :
    status === 'relayed'   ? colors.onPrimaryContainer :
                             colors.statusOffline;

  return (
    <View
      style={[
        styles.wrap,
        {
          backgroundColor: dotColor + '18',
          borderColor: dotColor + '44',
          borderRadius: radius.full,
          paddingHorizontal: small ? 6 : 8,
          paddingVertical: small ? 2 : 3,
          gap: small ? 3 : 4,
        },
      ]}
    >
      <View style={[styles.dot, { backgroundColor: dotColor, width: small ? 5 : 6, height: small ? 5 : 6 }]} />
      <Text
        style={[
          styles.label,
          {
            color: dotColor,
            fontSize: small ? fontSize.statusLabel : fontSize.labelCaps,
            letterSpacing: 0.8,
          },
        ]}
      >
        {displayLabel}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  dot: {
    borderRadius: 999,
  },
  label: {
    fontWeight: '700',
    textTransform: 'uppercase',
  },
});