import { useState } from 'react';
import {
  ActivityIndicator,
  Image,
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
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import type { PickAvatarOutcome } from '../application/pickAndUploadAvatar';
import type { UpdateProfileOutcome } from '../application/updateProfile';
import type { AuthUser } from '../domain/auth';
import { space, type, type Palette } from '../theme/tokens';
import { useColors, useThemedStyles } from '../theme/useTheme';
import { AvatarCircle } from './AvatarCircle';
import { goBack } from './goBack';

interface EditProfileScreenProps {
  user: AuthUser | null;
  updateProfile: (input: {
    username?: string;
    displayName?: string;
    bio?: string | null;
    avatarUrl?: string | null;
    coverUrl?: string | null;
    category?: string | null;
    location?: string | null;
    website?: string | null;
    work?: string | null;
  }) => Promise<UpdateProfileOutcome>;
  pickAndUploadAvatar: () => Promise<PickAvatarOutcome>;
  pickAndUploadPostImage: () => Promise<
    | { kind: 'ok'; data: string }
    | { kind: 'rejected' }
    | { kind: 'offline' }
    | { kind: 'error'; message: string }
  >;
}

const COVER_FALLBACK =
  'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=1200&h=600&fit=crop';
const BIO_MAX = 160;

export function EditProfileScreen({
  user,
  updateProfile,
  pickAndUploadAvatar,
  pickAndUploadPostImage,
}: EditProfileScreenProps): React.JSX.Element {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [username, setUsername] = useState(user?.username ?? '');
  const [bio, setBio] = useState(user?.bio ?? '');
  const [category, setCategory] = useState(user?.category ?? '');
  const [location, setLocation] = useState(user?.location ?? '');
  const [website, setWebsite] = useState(user?.website ?? '');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(
    user?.avatarUrl ?? null,
  );
  const [coverUrl, setCoverUrl] = useState<string | null>(
    user?.coverUrl ?? null,
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [uploading, setUploading] = useState(false);

  const onSave = async (): Promise<void> => {
    setPending(true);
    setError(null);
    const result = await updateProfile({
      displayName,
      username,
      bio: bio.trim().length === 0 ? null : bio,
      avatarUrl,
      coverUrl,
      category: category.trim() || null,
      location: location.trim() || null,
      website: website.trim() || null,
      work: user?.work ?? null,
    });
    setPending(false);
    if (result.kind === 'ok') {
      goBack(router, '/profile');
      return;
    }
    if (result.kind === 'sessionExpired') {
      router.replace('/login');
      return;
    }
    setError(result.message);
  };

  const onPickAvatar = async (): Promise<void> => {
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
    setAvatarUrl(result.secureUrl);
  };

  const onPickCover = async (): Promise<void> => {
    setUploading(true);
    setError(null);
    const result = await pickAndUploadPostImage();
    setUploading(false);
    if (result.kind === 'rejected') {
      router.replace('/login');
      return;
    }
    if (result.kind !== 'ok') {
      setError(
        result.kind === 'error' ? result.message : 'Cover upload failed.',
      );
      return;
    }
    setCoverUrl(result.data);
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.topBar}>
        <Pressable
          style={styles.cancelRow}
          onPress={() => goBack(router, '/profile')}
          accessibilityRole="button"
        >
          <Ionicons
            name="chevron-back"
            size={22}
            color={colors.brandNavyText}
          />
          <Text style={styles.cancelText}>Cancel</Text>
        </Pressable>
        <Pressable
          style={[
            styles.saveBtn,
            (pending || uploading) && styles.saveDisabled,
          ]}
          disabled={pending || uploading}
          onPress={() => {
            void onSave();
          }}
          accessibilityRole="button"
        >
          {pending ? (
            <ActivityIndicator color={colors.white} size="small" />
          ) : (
            <Text style={styles.saveText}>SAVE</Text>
          )}
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.coverWrap}>
          <Image
            source={{ uri: coverUrl ?? COVER_FALLBACK }}
            style={styles.cover}
          />
          <Pressable
            style={styles.changeCover}
            onPress={() => {
              void onPickCover();
            }}
            accessibilityRole="button"
          >
            <Ionicons name="camera" size={14} color={colors.white} />
            <Text style={styles.changeCoverText}>Change Cover</Text>
          </Pressable>
        </View>

        <View style={styles.avatarBlock}>
          <AvatarCircle
            url={avatarUrl}
            label={displayName || username || 'U'}
            size={96}
          />
          <Pressable
            style={styles.changePhoto}
            onPress={() => {
              void onPickAvatar();
            }}
            accessibilityRole="button"
          >
            <Ionicons
              name="camera-outline"
              size={14}
              color={colors.brandNavyText}
            />
            <Text style={styles.changePhotoText}>Change Photo</Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>PUBLIC DETAILS</Text>

          <FieldLabel text="Full Name" required />
          <View style={styles.field}>
            <TextInput
              style={styles.input}
              value={displayName}
              onChangeText={setDisplayName}
              placeholder="Full name"
              placeholderTextColor={colors.muted}
            />
            <Ionicons name="card-outline" size={18} color={colors.muted} />
          </View>

          <FieldLabel text="Username" required />
          <View style={styles.field}>
            <Text style={styles.at}>@</Text>
            <TextInput
              style={styles.input}
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="username"
              placeholderTextColor={colors.muted}
            />
          </View>

          <View style={styles.bioHeader}>
            <Text style={styles.label}>Bio</Text>
            <Text style={styles.counter}>
              {bio.length}/{BIO_MAX}
            </Text>
          </View>
          <View style={[styles.field, styles.bioField]}>
            <TextInput
              style={[styles.input, styles.bioInput]}
              value={bio}
              onChangeText={(v) => setBio(v.slice(0, BIO_MAX))}
              multiline
              maxLength={BIO_MAX}
              placeholder="Tell people who you are"
              placeholderTextColor={colors.muted}
              textAlignVertical="top"
            />
          </View>

          <FieldLabel text="Category" />
          <View style={styles.field}>
            <TextInput
              style={styles.input}
              value={category}
              onChangeText={setCategory}
              placeholder="Digital Creator"
              placeholderTextColor={colors.muted}
            />
            <MaterialCommunityIcons
              name="shape-outline"
              size={18}
              color={colors.muted}
            />
          </View>

          <FieldLabel text="Location" />
          <View style={styles.field}>
            <Ionicons name="location-outline" size={18} color={colors.muted} />
            <TextInput
              style={styles.input}
              value={location}
              onChangeText={setLocation}
              placeholder="City, Country"
              placeholderTextColor={colors.muted}
            />
          </View>

          <FieldLabel text="Website / Credential URL" />
          <View style={styles.field}>
            <Ionicons name="link-outline" size={18} color={colors.muted} />
            <TextInput
              style={styles.input}
              value={website}
              onChangeText={setWebsite}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              placeholder="https://"
              placeholderTextColor={colors.muted}
            />
          </View>
        </View>

        {uploading ? (
          <ActivityIndicator color={colors.signal} style={{ marginTop: 12 }} />
        ) : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function FieldLabel({
  text,
  required,
}: {
  text: string;
  required?: boolean;
}): React.JSX.Element {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.labelRow}>
      <Text style={styles.label}>{text}</Text>
      {required ? <View style={styles.dot} /> : null}
    </View>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    flex: { flex: 1, backgroundColor: colors.canvas },
    topBar: {
      paddingTop: 48,
      paddingHorizontal: space.md,
      paddingBottom: 10,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.surface,
    },
    cancelRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
    cancelText: {
      color: colors.brandNavyText,
      fontWeight: '600',
      fontSize: 16,
    },
    saveBtn: {
      backgroundColor: colors.brandNavy,
      borderRadius: 18,
      paddingHorizontal: 18,
      height: 36,
      alignItems: 'center',
      justifyContent: 'center',
      minWidth: 72,
    },
    saveDisabled: { opacity: 0.5 },
    saveText: { color: colors.white, fontWeight: '800', letterSpacing: 0.6 },
    scroll: { paddingBottom: space.xxl },
    coverWrap: {
      height: 150,
      backgroundColor: colors.placeholderFill,
    },
    cover: { width: '100%', height: '100%' },
    changeCover: {
      position: 'absolute',
      top: 12,
      right: 12,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: 'rgba(15,23,42,0.55)',
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 6,
    },
    changeCoverText: { color: colors.white, fontSize: 12, fontWeight: '700' },
    avatarBlock: {
      marginTop: -42,
      marginLeft: space.lg,
      alignItems: 'flex-start',
    },
    changePhoto: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      marginTop: 8,
    },
    changePhotoText: {
      color: colors.brandNavyText,
      fontWeight: '700',
      fontSize: 13,
    },
    card: {
      marginHorizontal: space.md,
      marginTop: space.md,
      backgroundColor: colors.surface,
      borderRadius: 18,
      padding: space.md,
    },
    sectionTitle: {
      ...type.label,
      color: colors.muted,
      letterSpacing: 1.2,
      marginBottom: space.md,
    },
    labelRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginBottom: 6,
      marginTop: 10,
    },
    label: { ...type.label, color: colors.slate, fontWeight: '600' },
    dot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.messengerBlue,
    },
    field: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: colors.surfaceInput,
      borderRadius: 14,
      paddingHorizontal: 12,
      minHeight: 48,
    },
    input: {
      flex: 1,
      ...type.body,
      color: colors.ink,
      paddingVertical: 12,
    },
    at: { color: colors.muted, fontWeight: '700' },
    bioHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginTop: 10,
      marginBottom: 6,
    },
    counter: { ...type.caption, color: colors.muted },
    bioField: { alignItems: 'flex-start', minHeight: 96, paddingVertical: 8 },
    bioInput: { minHeight: 80 },
    error: {
      ...type.caption,
      color: colors.fault,
      backgroundColor: colors.faultSoft,
      marginHorizontal: space.md,
      marginTop: space.md,
      padding: space.md,
      borderRadius: 12,
    },
  });
