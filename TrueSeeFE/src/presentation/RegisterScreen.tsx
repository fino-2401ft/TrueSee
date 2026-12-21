import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import type { UpdateProfileOutcome } from '../application/updateProfile';
import { radius, space, type, type Palette } from '../theme/tokens';
import { useColors, useThemedStyles } from '../theme/useTheme';
import {
  messageForProfileError,
  validateDisplayName,
  validateUsername,
} from '../domain/profile';
import { AuthAtmosphere } from './AuthAtmosphere';
import { AuthBrandMark } from './AuthBrandMark';
import { AuthField } from './AuthField';
import { AuthGlassCard } from './AuthGlassCard';
import { AuthSocialRow } from './AuthSocialRow';
import { AuthTabSwitch } from './AuthTabSwitch';

interface RegisterScreenProps {
  register: (
    email: string,
    password: string,
  ) => Promise<{ kind: 'ok' } | { kind: 'error'; message: string }>;
  updateProfile?: (input: {
    username?: string;
    displayName?: string;
  }) => Promise<UpdateProfileOutcome>;
}

export function RegisterScreen({
  register,
  updateProfile,
}: RegisterScreenProps): React.JSX.Element {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const canSubmit = !pending;

  const onSubmit = async (): Promise<void> => {
    if (!canSubmit) return;
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    // Checked before the account exists: every account needs both names.
    if (!validateDisplayName(fullName)) {
      setError(messageForProfileError('DISPLAY_NAME_INVALID'));
      return;
    }
    if (!validateUsername(username)) {
      setError(messageForProfileError('USERNAME_INVALID'));
      return;
    }
    setPending(true);
    setError(null);
    const result = await register(email, password);
    if (result.kind !== 'ok') {
      setPending(false);
      setError(result.message);
      return;
    }

    const saved = await updateProfile?.({
      displayName: fullName.trim(),
      username: username.trim(),
    });

    setPending(false);
    router.replace('/home');
    // The account exists but the names were refused (for example the username
    // is taken), so let the user pick again.
    if (saved && saved.kind !== 'ok') router.push('/edit-profile');
  };

  const clearError = (): void => setError(null);

  return (
    <AuthAtmosphere variant="auth">
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.brandWrap}>
            <AuthBrandMark />
          </View>

          <AuthGlassCard>
            <AuthTabSwitch
              active="signUp"
              onChange={(tab) => {
                if (tab === 'signIn') router.replace('/login');
              }}
            />

            <View style={styles.fields}>
              <AuthField
                testID="register-fullname"
                leftIcon={
                  <Ionicons
                    name="person-outline"
                    size={18}
                    color={colors.authCyanDeep}
                  />
                }
                value={fullName}
                onChangeText={(v) => {
                  setFullName(v);
                  clearError();
                }}
                autoCapitalize="words"
                autoComplete="name"
                placeholder="Full Name"
              />

              <AuthField
                testID="register-username"
                leftIcon={
                  <Ionicons name="at" size={20} color={colors.authCyanDeep} />
                }
                value={username}
                onChangeText={(v) => {
                  setUsername(v);
                  clearError();
                }}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="username"
                placeholder="Username"
              />

              <AuthField
                testID="register-email"
                leftIcon={
                  <Ionicons
                    name="mail-outline"
                    size={18}
                    color={colors.authCyanDeep}
                  />
                }
                value={email}
                onChangeText={(v) => {
                  setEmail(v);
                  clearError();
                }}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                autoCorrect={false}
                placeholder="Email Address"
              />

              <AuthField
                testID="register-password"
                leftIcon={
                  <Ionicons
                    name="lock-closed-outline"
                    size={18}
                    color={colors.authCyanDeep}
                  />
                }
                rightIcon={
                  <Ionicons
                    name={showPassword ? 'eye-outline' : 'eye-off-outline'}
                    size={20}
                    color={colors.muted}
                  />
                }
                onRightPress={() => setShowPassword((s) => !s)}
                rightAccessibilityLabel={
                  showPassword ? 'Hide password' : 'Show password'
                }
                value={password}
                onChangeText={(v) => {
                  setPassword(v);
                  clearError();
                }}
                secureTextEntry={!showPassword}
                autoComplete="new-password"
                placeholder="Password"
              />

              <AuthField
                testID="register-confirm-password"
                leftIcon={
                  <Ionicons
                    name="shield-checkmark-outline"
                    size={18}
                    color={colors.authCyanDeep}
                  />
                }
                rightIcon={
                  <Ionicons
                    name={showConfirm ? 'eye-outline' : 'eye-off-outline'}
                    size={20}
                    color={colors.muted}
                  />
                }
                onRightPress={() => setShowConfirm((s) => !s)}
                rightAccessibilityLabel={
                  showConfirm ? 'Hide password' : 'Show password'
                }
                value={confirmPassword}
                onChangeText={(v) => {
                  setConfirmPassword(v);
                  clearError();
                }}
                secureTextEntry={!showConfirm}
                autoComplete="new-password"
                placeholder="Confirm Password"
                onSubmitEditing={() => void onSubmit()}
              />
            </View>

            <Text testID="register-password-hint" style={styles.hint}>
              At least 8 characters, with a letter and a number.
            </Text>

            {error ? (
              <Text testID="register-error" style={styles.error}>
                {error}
              </Text>
            ) : null}

            <Pressable
              testID="register-submit"
              accessibilityRole="button"
              disabled={!canSubmit}
              onPress={() => {
                void onSubmit();
              }}
              style={({ pressed }) => [
                styles.cta,
                !canSubmit && styles.ctaDisabled,
                pressed && canSubmit && styles.ctaPressed,
              ]}
            >
              {pending ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <Text style={styles.ctaText}>Create Account</Text>
              )}
            </Pressable>

            <AuthSocialRow variant="fastSync" third="fingerprint" />
          </AuthGlassCard>

          <Pressable
            testID="register-to-login"
            accessibilityRole="link"
            onPress={() => router.replace('/login')}
            style={styles.footerLink}
          >
            <Text style={styles.footerText}>
              Have an account? <Text style={styles.footerAction}>Sign In</Text>
            </Text>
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
      flexGrow: 1,
      paddingHorizontal: space.lg,
      paddingTop: space.xxl,
      paddingBottom: space.xl,
      justifyContent: 'center',
    },
    brandWrap: {
      marginBottom: space.lg,
      alignItems: 'flex-start',
      alignSelf: 'stretch',
    },
    fields: {
      marginTop: space.lg,
      gap: space.sm + 4,
    },
    hint: {
      ...type.caption,
      color: colors.muted,
      marginTop: space.sm,
    },
    error: {
      ...type.caption,
      color: colors.fault,
      backgroundColor: colors.faultSoft,
      marginTop: space.md,
      paddingHorizontal: space.md,
      paddingVertical: space.sm,
      borderRadius: radius.field,
    },
    cta: {
      marginTop: space.lg,
      backgroundColor: colors.authTeal,
      borderRadius: radius.button,
      paddingVertical: 16,
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: 52,
    },
    ctaPressed: {
      backgroundColor: colors.authTealPressed,
    },
    ctaDisabled: {
      opacity: 0.45,
    },
    ctaText: {
      ...type.button,
      color: colors.white,
    },
    footerLink: {
      marginTop: space.lg,
      alignItems: 'center',
      paddingVertical: space.sm,
    },
    footerText: {
      ...type.body,
      color: colors.slate,
    },
    footerAction: {
      color: colors.authCyanDeep,
      fontWeight: '700',
    },
  });
