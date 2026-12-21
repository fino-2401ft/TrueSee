import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { space, type, type Palette } from '../theme/tokens';
import { useThemedStyles } from '../theme/useTheme';

/** Calls use the native LiveKit SDK, which has no browser version. */
export function CallScreen(): React.JSX.Element {
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  return (
    <View style={styles.screen}>
      <Text style={styles.text}>
        Calls are not available on the web yet. Use the TrueSee app on your
        phone.
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.replace('/messenger')}
      >
        <Text style={styles.link}>Back to chats</Text>
      </Pressable>
    </View>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: space.md,
      padding: space.lg,
      backgroundColor: colors.mist,
    },
    text: { ...type.body, color: colors.ink, textAlign: 'center' },
    link: { ...type.body, color: colors.messengerBlue },
  });
