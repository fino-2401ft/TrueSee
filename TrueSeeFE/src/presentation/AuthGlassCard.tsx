import { Platform, StyleSheet, View, type ViewProps } from 'react-native';
import { BlurView } from 'expo-blur';
import { radius, space, type Palette } from '../theme/tokens';
import { useIsDarkMode, useThemedStyles } from '../theme/useTheme';
import { useAuthBlurTarget } from './AuthBlurContext';

interface AuthGlassCardProps extends ViewProps {
  children: React.ReactNode;
}

/** Frosted glass panel matching the auth mockup transparency. */
export function AuthGlassCard({
  children,
  style,
  ...rest
}: AuthGlassCardProps): React.JSX.Element {
  const styles = useThemedStyles(createStyles);
  const blurTarget = useAuthBlurTarget();
  const dark = useIsDarkMode();

  return (
    <View style={[styles.shell, style]} {...rest}>
      <BlurView
        intensity={Platform.OS === 'ios' ? 42 : 55}
        tint={dark ? 'dark' : 'light'}
        blurMethod={Platform.OS === 'android' ? 'dimezisBlurView' : undefined}
        blurTarget={blurTarget ?? undefined}
        style={styles.blur}
      />
      <View style={styles.frost} pointerEvents="none" />
      <View style={styles.content}>{children}</View>
    </View>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    shell: {
      borderRadius: radius.card,
      overflow: 'hidden',
      borderWidth: 1.5,
      borderColor: colors.authGlassBorder,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 14 },
      shadowOpacity: 0.14,
      shadowRadius: 28,
      elevation: 8,
    },
    blur: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
    },
    frost: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: colors.authGlass,
    },
    content: {
      paddingHorizontal: space.lg,
      paddingVertical: space.lg,
    },
  });
