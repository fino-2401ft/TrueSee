import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons, FontAwesome } from '@expo/vector-icons';
import { radius, space, type, type Palette } from '../theme/tokens';
import { useColors, useThemedStyles } from '../theme/useTheme';

type SocialVariant = 'or' | 'fastSync';

interface AuthSocialRowProps {
  variant?: SocialVariant;
  /** Sign-in uses Meta-style; sign-up uses fingerprint. */
  third?: 'meta' | 'fingerprint';
}

export function AuthSocialRow({
  variant = 'or',
  third = 'meta',
}: AuthSocialRowProps): React.JSX.Element {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const label = variant === 'fastSync' ? 'FAST SYNC' : 'OR';

  return (
    <View>
      <View style={styles.dividerRow}>
        <View style={styles.rule} />
        <Text style={styles.dividerText}>{label}</Text>
        <View style={styles.rule} />
      </View>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Continue with Apple"
          style={({ pressed }) => [styles.btn, pressed && styles.btnPressed]}
        >
          <FontAwesome name="apple" size={22} color={colors.ink} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Continue with Google"
          style={({ pressed }) => [styles.btn, pressed && styles.btnPressed]}
        >
          <Text style={styles.googleG}>G</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            third === 'fingerprint'
              ? 'Continue with biometrics'
              : 'Continue with Meta'
          }
          style={({ pressed }) => [styles.btn, pressed && styles.btnPressed]}
        >
          {third === 'fingerprint' ? (
            <Ionicons
              name="finger-print"
              size={22}
              color={colors.authCyanDeep}
            />
          ) : (
            <Ionicons name="infinite" size={22} color={colors.ink} />
          )}
        </Pressable>
      </View>
    </View>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    dividerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      marginTop: space.lg,
      marginBottom: space.md,
    },
    rule: {
      flex: 1,
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.line,
    },
    dividerText: {
      ...type.caption,
      color: colors.muted,
      letterSpacing: 1.2,
      fontWeight: '600',
    },
    row: {
      flexDirection: 'row',
      gap: space.sm,
    },
    btn: {
      flex: 1,
      height: 48,
      borderRadius: radius.social,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.authFieldBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    btnPressed: {
      opacity: 0.75,
    },
    googleG: {
      fontSize: 20,
      fontWeight: '700',
      color: colors.google,
    },
  });
