import { Image, StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme/tokens';

export function AvatarCircle({
  url,
  label,
  size,
}: {
  url: string | null | undefined;
  label: string;
  size: number;
}): React.JSX.Element {
  const letter = label.slice(0, 1).toUpperCase() || '?';
  if (url) {
    return (
      <Image
        source={{ uri: url }}
        style={{ width: size, height: size, borderRadius: size / 2 }}
      />
    );
  }
  return (
    <View
      style={[
        styles.fallback,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
        },
      ]}
    >
      <Text
        style={{
          color: colors.white,
          fontWeight: '700',
          fontSize: size * 0.38,
        }}
      >
        {letter}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fallback: {
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
