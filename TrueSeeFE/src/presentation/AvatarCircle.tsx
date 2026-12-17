import { Image, StyleSheet, Text, View } from 'react-native';
import { type Palette } from '../theme/tokens';
import { useColors, useThemedStyles } from '../theme/useTheme';

export function AvatarCircle({
  url,
  label,
  size,
}: {
  url: string | null | undefined;
  label: string;
  size: number;
}): React.JSX.Element {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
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

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    fallback: {
      backgroundColor: colors.inkFill,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
