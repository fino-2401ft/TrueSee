import { Pressable, StyleSheet, Text, View } from 'react-native';
import { radius, type, type Palette } from '../theme/tokens';
import { useThemedStyles } from '../theme/useTheme';

export type AuthTab = 'signIn' | 'signUp';

interface AuthTabSwitchProps {
  active: AuthTab;
  onChange: (tab: AuthTab) => void;
}

export function AuthTabSwitch({
  active,
  onChange,
}: AuthTabSwitchProps): React.JSX.Element {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.track} accessibilityRole="tablist">
      <Pressable
        testID="auth-tab-signin"
        accessibilityRole="tab"
        accessibilityState={{ selected: active === 'signIn' }}
        onPress={() => onChange('signIn')}
        style={({ pressed }) => [
          styles.tab,
          active === 'signIn' && styles.tabActive,
          pressed && styles.tabPressed,
        ]}
      >
        <Text
          style={[
            styles.tabText,
            active === 'signIn' ? styles.tabTextActive : styles.tabTextIdle,
          ]}
        >
          Sign In
        </Text>
      </Pressable>
      <Pressable
        testID="auth-tab-signup"
        accessibilityRole="tab"
        accessibilityState={{ selected: active === 'signUp' }}
        onPress={() => onChange('signUp')}
        style={({ pressed }) => [
          styles.tab,
          active === 'signUp' && styles.tabActive,
          pressed && styles.tabPressed,
        ]}
      >
        <Text
          style={[
            styles.tabText,
            active === 'signUp' ? styles.tabTextActive : styles.tabTextIdle,
          ]}
        >
          Sign Up
        </Text>
      </Pressable>
    </View>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    track: {
      flexDirection: 'row',
      backgroundColor: colors.authTabTrack,
      borderRadius: radius.tab,
      padding: 4,
      gap: 4,
    },
    tab: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 12,
      borderRadius: radius.tab - 2,
    },
    tabActive: {
      backgroundColor: colors.surface,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.08,
      shadowRadius: 6,
      elevation: 2,
    },
    tabPressed: {
      opacity: 0.88,
    },
    tabText: {
      ...type.tab,
    },
    tabTextActive: {
      color: colors.authTeal,
    },
    tabTextIdle: {
      color: colors.muted,
    },
  });
