import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import type { SignOutOutcome } from '../application/signOut';
import type { UpdateProfileOutcome } from '../application/updateProfile';
import type { PickAvatarOutcome } from '../application/pickAndUploadAvatar';
import type { AuthUser } from '../domain/auth';
import { space, type, type Palette } from '../theme/tokens';
import { useColors, useThemedStyles } from '../theme/useTheme';
import { AuthAtmosphere } from './AuthAtmosphere';
import { AuthBrandMark } from './AuthBrandMark';
import { AvatarPicker } from './AvatarPicker';

interface ProfileCompleteScreenProps {
  user: AuthUser | null;
  updateProfile: (input: {
    username?: string;
    displayName?: string;
    bio?: string | null;
    avatarUrl?: string | null;
  }) => Promise<UpdateProfileOutcome>;
  pickAndUploadAvatar: () => Promise<PickAvatarOutcome>;
  signOut: () => Promise<SignOutOutcome>;
}

export function ProfileCompleteScreen({
  user,
  updateProfile,
  pickAndUploadAvatar,
  signOut,
}: ProfileCompleteScreenProps): React.JSX.Element {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const [username, setUsername] = useState(user?.username ?? '');
  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [bio, setBio] = useState(user?.bio ?? '');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(
    user?.avatarUrl ?? null,
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [logoutPending, setLogoutPending] = useState(false);

  const onSave = async (): Promise<void> => {
    setPending(true);
    setError(null);
    const result = await updateProfile({
      username,
      displayName,
      bio: bio.trim().length === 0 ? null : bio,
      avatarUrl,
    });
    setPending(false);
    if (result.kind === 'ok') {
      router.replace('/home');
      return;
    }
    if (result.kind === 'sessionExpired') {
      router.replace('/login');
      return;
    }
    setError(result.message);
  };

  const onPick = async (): Promise<void> => {
    setUploading(true);
    setError(null);
    const result = await pickAndUploadAvatar();
    setUploading(false);
    if (result.kind === 'cancelled') return;
    if (result.kind === 'sessionExpired') {
      router.replace('/login');
      return;
    }
    if (result.kind === 'error') {
      setError(result.message);
      return;
    }
    // Keep local preview; gate save still requires username + display name.
    setAvatarUrl(result.secureUrl);
  };

  const onLogout = async (): Promise<void> => {
    setLogoutPending(true);
    setError(null);
    const outcome = await signOut();
    setLogoutPending(false);
    if (outcome === 'signedOut') {
      router.replace('/login');
      return;
    }
    setError('Something went wrong. Please try again.');
  };

  return (
    <AuthAtmosphere>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.brandWrap}>
            <AuthBrandMark size="page" />
          </View>
          <Text style={styles.headline}>Complete your profile</Text>
          <Text style={styles.support}>
            Choose a username and display name so others can find the real you.
          </Text>

          <AvatarPicker
            uri={avatarUrl}
            uploading={uploading}
            onChangePhoto={() => {
              void onPick();
            }}
            onClear={() => setAvatarUrl(null)}
          />

          <Text style={styles.label}>Username</Text>
          <TextInput
            style={styles.input}
            value={username}
            onChangeText={(v) => {
              setUsername(v);
              setError(null);
            }}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="trueseeker"
            placeholderTextColor={colors.muted}
          />

          <Text style={[styles.label, styles.labelGap]}>Display name</Text>
          <TextInput
            style={styles.input}
            value={displayName}
            onChangeText={(v) => {
              setDisplayName(v);
              setError(null);
            }}
            placeholder="Your name"
            placeholderTextColor={colors.muted}
          />

          <Text style={[styles.label, styles.labelGap]}>Bio (optional)</Text>
          <TextInput
            style={[styles.input, styles.bio]}
            value={bio}
            onChangeText={(v) => {
              setBio(v);
              setError(null);
            }}
            multiline
            maxLength={160}
            placeholder="A short line about you"
            placeholderTextColor={colors.muted}
          />

          {user?.id ? (
            <Text style={styles.meta}>Account · {user.id.slice(0, 8)}…</Text>
          ) : null}

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <Pressable
            accessibilityRole="button"
            disabled={pending || uploading}
            onPress={() => {
              void onSave();
            }}
            style={[styles.primary, (pending || uploading) && styles.disabled]}
          >
            {pending ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <Text style={styles.primaryText}>Continue</Text>
            )}
          </Pressable>

          <Pressable
            accessibilityRole="button"
            disabled={logoutPending}
            onPress={() => {
              void onLogout();
            }}
            style={styles.logout}
          >
            {logoutPending ? (
              <ActivityIndicator color={colors.ink} />
            ) : (
              <Text style={styles.logoutText}>Log out</Text>
            )}
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </AuthAtmosphere>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    flex: { flex: 1 },
    scroll: {
      paddingHorizontal: space.lg,
      paddingTop: space.xxl,
      paddingBottom: space.xxl,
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
      maxWidth: 340,
    },
    label: {
      ...type.label,
      color: colors.muted,
    },
    labelGap: { marginTop: space.md },
    input: {
      marginTop: space.xs,
      borderBottomWidth: 1.5,
      borderBottomColor: colors.line,
      paddingVertical: 12,
      ...type.body,
      color: colors.ink,
    },
    bio: {
      minHeight: 72,
      textAlignVertical: 'top',
    },
    meta: {
      ...type.caption,
      color: colors.muted,
      marginTop: space.lg,
    },
    error: {
      ...type.caption,
      color: colors.fault,
      backgroundColor: colors.faultSoft,
      marginTop: space.md,
      paddingHorizontal: space.md,
      paddingVertical: space.sm,
    },
    primary: {
      marginTop: space.xl,
      backgroundColor: colors.signal,
      paddingVertical: 16,
      alignItems: 'center',
      minHeight: 52,
      justifyContent: 'center',
    },
    primaryText: {
      ...type.button,
      color: colors.white,
    },
    disabled: { opacity: 0.45 },
    logout: {
      marginTop: space.lg,
      borderWidth: 1.5,
      borderColor: colors.ink,
      paddingVertical: 14,
      alignItems: 'center',
      minHeight: 48,
      justifyContent: 'center',
    },
    logoutText: {
      ...type.button,
      color: colors.ink,
    },
  });
