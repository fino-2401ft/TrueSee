import { StyleSheet, Text, View } from 'react-native';
import { space, type, type Palette } from '../theme/tokens';
import { useThemedStyles } from '../theme/useTheme';
import { BottomNav } from './BottomNav';

/** The model comes to the browser in step 6 of specs/010-web-client. */
export function DeepfakeScreen(): React.JSX.Element {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.screen}>
      <View style={styles.body}>
        <Text style={styles.title}>Deepfake check</Text>
        <Text style={styles.text}>
          This check is not available on the web yet. Use the TrueSee app on
          your phone.
        </Text>
      </View>
      <BottomNav active="deepfake" />
    </View>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.canvas },
    body: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: space.md,
      padding: space.lg,
    },
    title: { fontSize: 20, fontWeight: '700', color: colors.ink },
    text: { ...type.body, color: colors.ink, textAlign: 'center' },
  });
