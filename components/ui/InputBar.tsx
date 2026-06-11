import {
  View,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Platform,
  Text,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../constants/Theme';

interface Props {
  value: string;
  onChangeText: (t: string) => void;
  onSend: () => void;
  onAttach?: () => void;
  placeholder?: string;
  autoRelay?: boolean;
  onToggleAutoRelay?: () => void;
  /** Extra bottom padding injected by keyboard-aware parent */
  extraBottomPad?: number;
  /** Hide the attach icon (e.g. on setup screens that only need Send) */
  hideAttach?: boolean;
  /** Replace send icon with a check/confirm icon */
  confirmMode?: boolean;
  disabled?: boolean;
}

export default function InputBar({
  value,
  onChangeText,
  onSend,
  onAttach,
  placeholder = 'Message...',
  autoRelay = false,
  onToggleAutoRelay,
  extraBottomPad = 0,
  hideAttach = false,
  confirmMode = false,
  disabled = false,
}: Props) {
  const { colors, radius, spacing, fontSize } = useTheme();

  const canSend = value.trim().length > 0 && !disabled;

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.surfaceContainerLow,
          borderTopColor: colors.outlineVariant + '44',
          paddingBottom: extraBottomPad + (Platform.OS === 'ios' ? 0 : 8),
          paddingHorizontal: spacing.gutter,
          paddingTop: 8,
        },
      ]}
    >
      {/* Auto-relay toggle strip */}
      {onToggleAutoRelay && (
        <TouchableOpacity
          style={[
            styles.relayStrip,
            {
              backgroundColor: autoRelay
                ? colors.primaryContainer + '33'
                : colors.surfaceContainer,
              borderColor: autoRelay ? colors.onPrimaryContainer + '66' : colors.outlineVariant + '44',
              borderRadius: radius.md,
            },
          ]}
          onPress={onToggleAutoRelay}
          activeOpacity={0.75}
        >
          <Ionicons
            name={autoRelay ? 'megaphone' : 'megaphone-outline'}
            size={12}
            color={autoRelay ? colors.onPrimaryContainer : colors.onSurfaceVariant}
          />
          <Text
            style={[
              styles.relayLabel,
              {
                color: autoRelay ? colors.onPrimaryContainer : colors.onSurfaceVariant,
                fontSize: fontSize.statusLabel,
              },
            ]}
          >
            {autoRelay ? 'AUTO-RELAY ON  — broadcasts to all nearby devices' : 'AUTO-RELAY OFF'}
          </Text>
        </TouchableOpacity>
      )}

      {/* Main input row */}
      <View
        style={[
          styles.row,
          {
            backgroundColor: colors.surface,
            borderColor: colors.outlineVariant + '55',
            borderRadius: radius.xl,
          },
        ]}
      >
        {/* Attach button */}
        {!hideAttach && (
          <TouchableOpacity
            style={styles.iconBtn}
            onPress={onAttach}
            disabled={disabled}
            activeOpacity={0.7}
          >
            <Ionicons
              name="attach"
              size={22}
              color={disabled ? colors.outline : colors.onSurfaceVariant}
            />
          </TouchableOpacity>
        )}

        {/* Text input */}
        <TextInput
          style={[
            styles.input,
            {
              color: colors.onSurface,
              fontSize: fontSize.bodyLg,
              maxHeight: 120,
            },
          ]}
          placeholder={placeholder}
          placeholderTextColor={colors.onSurfaceVariant + '88'}
          value={value}
          onChangeText={onChangeText}
          multiline
          textAlignVertical="center"
          editable={!disabled}
        />

        {/* Send / Confirm button */}
        <TouchableOpacity
          style={[
            styles.sendBtn,
            {
              backgroundColor: canSend ? colors.primaryContainer : colors.surfaceContainer,
              borderRadius: radius.lg,
            },
          ]}
          onPress={onSend}
          disabled={!canSend}
          activeOpacity={0.8}
        >
          <Ionicons
            name={confirmMode ? 'checkmark' : 'send'}
            size={18}
            color={canSend ? colors.onPrimary : colors.outline}
          />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderTopWidth: 1,
    gap: 6,
  },
  relayStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderWidth: 1,
  },
  relayLabel: {
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    flex: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 6,
    gap: 4,
  },
  iconBtn: {
    width: 34,
    height: 34,
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  input: {
    flex: 1,
    paddingHorizontal: 6,
    paddingVertical: Platform.OS === 'ios' ? 6 : 4,
    lineHeight: 22,
  },
  sendBtn: {
    width: 34,
    height: 34,
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
});