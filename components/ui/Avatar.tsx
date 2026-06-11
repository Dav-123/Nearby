import { View, Text, Image, StyleSheet } from 'react-native';
import { useTheme } from '../../constants/Theme';

interface Props {
  uri: string | null;
  name: string;
  size?: number;
  online?: boolean;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.substring(0, 2).toUpperCase();
}

function nameToColor(name: string): string {
  const colors = [
    '#0A086A', '#0060A9', '#1A1CB8', '#004881',
    '#3D3FD9', '#5155AC', '#393C93', '#003663',
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return colors[Math.abs(hash) % colors.length];
}

export default function Avatar({ uri, name, size = 44, online }: Props) {
  const { colors, radius } = useTheme();
  const bg = nameToColor(name);

  return (
    <View style={{ width: size, height: size }}>
      {uri ? (
        <Image
          source={{ uri }}
          style={[styles.img, { width: size, height: size, borderRadius: radius.full }]}
        />
      ) : (
        <View
          style={[
            styles.placeholder,
            { width: size, height: size, borderRadius: radius.full, backgroundColor: bg },
          ]}
        >
          <Text style={[styles.initials, { fontSize: size * 0.36, color: '#fff' }]}>
            {getInitials(name)}
          </Text>
        </View>
      )}
      {online !== undefined && (
        <View
          style={[
            styles.onlineDot,
            {
              width: size * 0.27,
              height: size * 0.27,
              borderRadius: (size * 0.27) / 2,
              backgroundColor: online ? colors.statusConnected : colors.statusOffline,
              borderColor: colors.surfaceContainerLow,
              borderWidth: 2,
              bottom: 0,
              right: 0,
            },
          ]}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  img: {
    resizeMode: 'cover',
  },
  placeholder: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  initials: {
    fontWeight: '700',
  },
  onlineDot: {
    position: 'absolute',
  },
});