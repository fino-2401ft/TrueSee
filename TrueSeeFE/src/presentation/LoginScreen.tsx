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
import type { ReachabilityState } from '../domain/connectionState';
import { isProfileComplete } from '../domain/profile';
import type { AuthUser } from '../domain/auth';
import { radius, space, type, type Palette } from '../theme/tokens';
import { useColors, useThemedStyles } from '../theme/useTheme';
import { AuthAtmosphere } from './AuthAtmosphere';
import { AuthBrandMark } from './AuthBrandMark';
import { AuthField } from './AuthField';
import { AuthGlassCard } from './AuthGlassCard';
import { AuthSocialRow } from './AuthSocialRow';
import { AuthTabSwitch } from './AuthTabSwitch';
import { BackendStatusLine } from './BackendStatusLine';

interface LoginScreenProps {
  signIn: (
    email: string,
    password: string,
  ) => Promise<
    { kind: 'ok'; user?: AuthUser } | { kind: 'error'; message: string }
  >;
  checkBackendStatus: () => Promise<ReachabilityState>;
}

export function LoginScreen({
  signIn,
  checkBackendStatus,
}: LoginScreenProps): React.JSX.Element {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [keepActive, setKeepActive] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const canSubmit = email.trim().length > 0 && password.length > 0 && !pending;

  const onSubmit = async (): Promise<void> => {
    if (!canSubmit) return;
    setPending(true);
    setError(null);
    const result = await signIn(email, password);
    setPending(false);
    if (result.kind === 'ok') {
      router.replace(
        result.user && isProfileComplete(result.user)
          ? '/home'
          : '/profile-complete',
      );
      return;
    }
    setError(result.message);
  };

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
              active="signIn"
              onChange={(tab) => {
                if (tab === 'signUp') router.push('/register');
              }}
            />

            <View style={styles.fields}>
              <AuthField
                testID="login-email"
                leftIcon={
                  <Ionicons name="at" size={20} color={colors.authCyanDeep} />
                }
                rightIcon={
                  <Ionicons
                    name="shield-checkmark-outline"
                    size={18}
                    color={colors.muted}
                  />
                }
                value={email}
                onChangeText={(v) => {
                  setEmail(v);
                  setError(null);
                }}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                autoCorrect={false}
                placeholder="ID or Email"
              />

              <AuthField
                testID="login-password"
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
                  setError(null);
                }}
                secureTextEntry={!showPassword}
                autoComplete="password"
                placeholder="Passkey"
              />
            </View>

            <View style={styles.options}>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: keepActive }}
                onPress={() => setKeepActive((v) => !v)}
                style={styles.keepRow}
              >
                <View
                  style={[styles.checkbox, keepActive && styles.checkboxOn]}
                >
                  {keepActive ? (
                    <Ionicons name="checkmark" size={12} color={colors.white} />
                  ) : null}
                </View>
                <Text style={styles.keepLabel}>Keep active</Text>
              </Pressable>
              <Pressable
                accessibilityRole="link"
                accessibilityLabel="Forgot password"
                hitSlop={8}
              >
                <Text style={styles.forgot}>Forgot?</Text>
              </Pressable>
            </View>

            {error ? (
              <Text testID="login-error" style={styles.error}>
                {error}
              </Text>
            ) : null}

            <Pressable
              testID="login-submit"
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
              <View style={styles.ctaShine} pointerEvents="none" />
              {pending ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <Text style={styles.ctaText}>Sign In</Text>
              )}
            </Pressable>

            <AuthSocialRow variant="or" third="meta" />
          </AuthGlassCard>

          <View style={styles.footer}>
            <BackendStatusLine checkBackendStatus={checkBackendStatus} />
          </View>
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
      marginBottom: space.xl,
      alignItems: 'flex-start',
      alignSelf: 'stretch',
    },
    fields: {
      marginTop: space.lg,
      gap: space.md,
    },
    options: {
      marginTop: space.md,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    keepRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
    },
    checkbox: {
      width: 18,
      height: 18,
      borderRadius: 4,
      borderWidth: 1.5,
      borderColor: colors.line,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkboxOn: {
      backgroundColor: colors.authCyanDeep,
      borderColor: colors.authCyanDeep,
    },
    keepLabel: {
      ...type.caption,
      color: colors.slate,
    },
    forgot: {
      ...type.caption,
      color: colors.authCyanDeep,
      fontWeight: '600',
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
      backgroundColor: colors.authCyanDeep,
      borderRadius: radius.button,
      paddingVertical: 16,
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: 52,
      overflow: 'hidden',
    },
    ctaShine: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: '35%',
      backgroundColor: colors.authCyan,
      opacity: 0.45,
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
    footer: {
      marginTop: space.lg,
    },
  });
