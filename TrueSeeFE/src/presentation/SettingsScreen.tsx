import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import type { SignOutOutcome } from '../application/signOut';
import type { AuthUser } from '../domain/auth';
import { space, type, type Palette } from '../theme/tokens';
import { useColors, useThemedStyles } from '../theme/useTheme';
import { AuthAtmosphere } from './AuthAtmosphere';
import { AuthBrandMark } from './AuthBrandMark';
import { goBack } from './goBack';

interface SettingsScreenProps {
  user: AuthUser | null;
  signOut: () => Promise<SignOutOutcome>;
}

export function SettingsScreen({
  user,
  signOut,
}: SettingsScreenProps): React.JSX.Element {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const onLogout = async (): Promise<void> => {
    setPending(true);
    setError(null);
    const outcome = await signOut();
    setPending(false);
    if (outcome === 'signedOut') {
      router.replace('/login');
      return;
    }
    setError('Something went wrong. Please try again.');
  };

  return (
    <AuthAtmosphere>
      <View style={styles.container}>
        <Pressable
          accessibilityRole="button"
          onPress={() => goBack(router, '/profile')}
          style={styles.back}
        >
          <Text style={styles.backText}>Back</Text>
        </Pressable>

        <View style={styles.brandWrap}>
          <AuthBrandMark size="page" />
        </View>
        <Text style={styles.headline}>Account settings</Text>
        <Text style={styles.support}>
          Manage the session on this device. Password changes come later.
        </Text>

        <View style={styles.block}>
          <Text style={styles.label}>Signed in as</Text>
          <Text style={styles.value}>{user?.email ?? '—'}</Text>
        </View>

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Pressable
          accessibilityRole="button"
          disabled={pending}
          onPress={() => {
            void onLogout();
          }}
          style={[styles.logout, pending && styles.disabled]}
        >
          {pending ? (
            <ActivityIndicator color={colors.ink} />
          ) : (
            <Text style={styles.logoutText}>Log out</Text>
          )}
        </Pressable>
      </View>
    </AuthAtmosphere>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    container: {
      flex: 1,
      paddingHorizontal: space.lg,
      paddingTop: space.xl,
      paddingBottom: space.xxl,
    },
    back: { marginBottom: space.md, alignSelf: 'flex-start' },
    backText: { ...type.button, color: colors.signal },
    brandWrap: { alignItems: 'flex-start', marginBottom: space.sm },
    headline: { ...type.headline, color: colors.ink },
    support: {
      ...type.body,
      color: colors.slate,
      marginTop: space.sm,
      marginBottom: space.xl,
      maxWidth: 320,
    },
    block: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: colors.line,
      paddingVertical: space.lg,
    },
    label: { ...type.label, color: colors.muted },
    value: { ...type.body, color: colors.ink, marginTop: space.xs },
    error: {
      ...type.caption,
      color: colors.fault,
      backgroundColor: colors.faultSoft,
      marginTop: space.md,
      paddingHorizontal: space.md,
      paddingVertical: space.sm,
    },
    logout: {
      marginTop: space.xxl,
      borderWidth: 1.5,
      borderColor: colors.ink,
      paddingVertical: 16,
      alignItems: 'center',
      minHeight: 52,
      justifyContent: 'center',
    },
    logoutText: { ...type.button, color: colors.ink },
    disabled: { opacity: 0.45 },
  });
