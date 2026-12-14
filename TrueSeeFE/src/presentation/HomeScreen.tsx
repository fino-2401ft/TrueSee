import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import type { AuthUser } from '../domain/auth';
import type { LoadCurrentUserOutcome } from '../application/loadCurrentUser';
import type { SignOutOutcome } from '../application/signOut';
import { space, type, type Palette } from '../theme/tokens';
import { useColors, useThemedStyles } from '../theme/useTheme';
import { AuthAtmosphere } from './AuthAtmosphere';
import { AuthBrandMark } from './AuthBrandMark';

interface HomeScreenProps {
  user: AuthUser | null;
  loadCurrentUser: () => Promise<LoadCurrentUserOutcome>;
  signOut: () => Promise<SignOutOutcome>;
}

export function HomeScreen({
  user,
  loadCurrentUser,
  signOut,
}: HomeScreenProps): React.JSX.Element {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const [offline, setOffline] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const [logoutPending, setLogoutPending] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [targetId, setTargetId] = useState('');
  const confirmed = useRef(false);

  useEffect(() => {
    if (confirmed.current) return;
    confirmed.current = true;
    void (async () => {
      const outcome = await loadCurrentUser();
      if (outcome === 'rejected') {
        router.replace('/login');
        return;
      }
      if (outcome === 'offline') {
        setOffline(true);
      }
    })();
  }, [loadCurrentUser, router]);

  const onRetry = async (): Promise<void> => {
    setRetrying(true);
    const outcome = await loadCurrentUser();
    setRetrying(false);
    if (outcome === 'rejected') {
      router.replace('/login');
      return;
    }
    if (outcome === 'offline') {
      setOffline(true);
      return;
    }
    setOffline(false);
  };

  const onLogout = async (): Promise<void> => {
    setLogoutPending(true);
    setLogoutError(null);
    const outcome = await signOut();
    setLogoutPending(false);
    if (outcome === 'signedOut') {
      router.replace('/login');
      return;
    }
    setLogoutError('Something went wrong. Please try again.');
  };

  return (
    <AuthAtmosphere>
      <View style={styles.container}>
        <View style={styles.brandWrap}>
          <AuthBrandMark size="page" />
        </View>
        <Text style={styles.headline}>You are signed in</Text>
        <Text style={styles.support}>
          This device holds one active session for your account.
        </Text>

        <View style={styles.identity}>
          <Text style={styles.metaLabel}>Email</Text>
          <Text testID="home-user-email" style={styles.metaValue}>
            {user?.email ?? '—'}
          </Text>
          {user?.displayName ? (
            <>
              <Text style={[styles.metaLabel, styles.metaGap]}>Name</Text>
              <Text style={styles.metaValue}>{user.displayName}</Text>
            </>
          ) : null}
          {user?.username ? (
            <>
              <Text style={[styles.metaLabel, styles.metaGap]}>Username</Text>
              <Text style={styles.metaValue}>@{user.username}</Text>
            </>
          ) : null}
          <Text style={[styles.metaLabel, styles.metaGap]}>User id</Text>
          <Text testID="home-user-id" style={styles.metaValueMono}>
            {user?.id ?? '—'}
          </Text>
        </View>

        <View style={styles.navRow}>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/profile')}
            style={styles.navButton}
          >
            <Text style={styles.navText}>Profile</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/settings')}
            style={styles.navButton}
          >
            <Text style={styles.navText}>Settings</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/posts')}
            style={styles.navButton}
          >
            <Text style={styles.navText}>Posts</Text>
          </Pressable>
        </View>

        <View style={styles.demoCard}>
          <Text style={styles.metaLabel}>Open user profile by id</Text>
          <TextInput
            placeholder="Paste user UUID"
            value={targetId}
            onChangeText={setTargetId}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.demoInput}
          />
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              const id = targetId.trim();
              if (id.length > 0) router.push(`/users/${id}`);
            }}
            style={styles.demoButton}
          >
            <Text style={styles.demoButtonText}>Open profile</Text>
          </Pressable>
        </View>

        {offline ? (
          <View testID="home-offline-notice" style={styles.offline}>
            <Text style={styles.offlineText}>
              Offline — can&apos;t reach server
            </Text>
            <Pressable
              testID="home-retry"
              accessibilityRole="button"
              onPress={() => {
                void onRetry();
              }}
              style={styles.retry}
            >
              {retrying ? (
                <ActivityIndicator color={colors.signal} />
              ) : (
                <Text style={styles.retryText}>Retry</Text>
              )}
            </Pressable>
          </View>
        ) : null}

        {logoutError ? (
          <Text testID="home-logout-error" style={styles.error}>
            {logoutError}
          </Text>
        ) : null}

        <Pressable
          testID="home-logout"
          accessibilityRole="button"
          disabled={logoutPending}
          onPress={() => {
            void onLogout();
          }}
          style={[styles.logout, logoutPending && styles.logoutDisabled]}
        >
          {logoutPending ? (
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
      paddingTop: space.xxl,
      paddingBottom: space.xl,
    },
    brandWrap: {
      alignItems: 'flex-start',
      marginBottom: space.md,
    },
    headline: {
      ...type.headline,
      color: colors.ink,
    },
    support: {
      ...type.body,
      color: colors.slate,
      marginTop: space.sm,
      marginBottom: space.xl,
      maxWidth: 320,
    },
    identity: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: colors.line,
      paddingVertical: space.lg,
    },
    navRow: {
      flexDirection: 'row',
      gap: space.md,
      marginTop: space.lg,
    },
    navButton: {
      flex: 1,
      borderBottomWidth: 1.5,
      borderBottomColor: colors.signal,
      paddingVertical: space.sm,
    },
    navText: {
      ...type.button,
      color: colors.signal,
    },
    metaLabel: {
      ...type.label,
      color: colors.muted,
    },
    metaGap: {
      marginTop: space.md,
    },
    metaValue: {
      ...type.body,
      color: colors.ink,
      marginTop: space.xs,
    },
    metaValueMono: {
      ...type.caption,
      color: colors.slate,
      marginTop: space.xs,
    },
    offline: {
      marginTop: space.lg,
      backgroundColor: colors.frost,
      borderLeftWidth: 3,
      borderLeftColor: colors.signal,
      padding: space.md,
    },
    demoCard: {
      marginTop: space.lg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.line,
      padding: space.md,
    },
    demoInput: {
      marginTop: space.sm,
      borderBottomWidth: 1,
      borderBottomColor: colors.line,
      paddingVertical: space.sm,
      ...type.body,
      color: colors.ink,
    },
    demoButton: {
      marginTop: space.md,
      alignSelf: 'flex-start',
      backgroundColor: colors.inkFill,
      paddingHorizontal: space.md,
      paddingVertical: space.sm,
    },
    demoButtonText: {
      ...type.button,
      color: colors.white,
    },
    offlineText: {
      ...type.body,
      color: colors.ink,
    },
    retry: {
      marginTop: space.sm,
      alignSelf: 'flex-start',
      paddingVertical: space.sm,
    },
    retryText: {
      ...type.button,
      color: colors.signal,
    },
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
      justifyContent: 'center',
      minHeight: 52,
    },
    logoutDisabled: {
      opacity: 0.45,
    },
    logoutText: {
      ...type.button,
      color: colors.ink,
    },
  });
