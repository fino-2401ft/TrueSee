import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import type { PublicProfile } from '../domain/profile';
import type { AuthUser } from '../domain/auth';
import type { LoadUserProfileByIdOutcome } from '../application/loadUserProfileById';
import { colors, space, type } from '../theme/tokens';

interface UserProfileScreenProps {
  id: string;
  me: AuthUser | null;
  loadUserProfileById: (id: string) => Promise<LoadUserProfileByIdOutcome>;
  followUser: (
    id: string,
  ) => Promise<
    | { kind: 'ok'; profile: PublicProfile; isFollowing: boolean }
    | { kind: 'rejected' }
    | { kind: 'offline' }
    | { kind: 'error'; message: string }
  >;
  unfollowUser: (
    id: string,
  ) => Promise<
    | { kind: 'ok'; profile: PublicProfile; isFollowing: boolean }
    | { kind: 'rejected' }
    | { kind: 'offline' }
    | { kind: 'error'; message: string }
  >;
}

export function UserProfileScreen({
  id,
  me,
  loadUserProfileById,
  followUser,
  unfollowUser,
}: UserProfileScreenProps): React.JSX.Element {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const isOwnProfile = useMemo(() => me?.id === id, [id, me?.id]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      setError(null);
      const result = await loadUserProfileById(id);
      if (cancelled) return;
      setLoading(false);
      if (result.kind === 'ok') {
        setProfile(result.profile);
        return;
      }
      if (result.kind === 'rejected') {
        router.replace('/login');
        return;
      }
      if (result.kind === 'offline') {
        setError('Cannot reach the server.');
        return;
      }
      setError('Failed to load profile.');
    })();
    return () => {
      cancelled = true;
    };
  }, [id, loadUserProfileById, router]);

  const onToggleFollow = async (): Promise<void> => {
    if (!profile || pending || isOwnProfile) return;
    setPending(true);
    setError(null);
    const next = profile.isFollowedByMe
      ? await unfollowUser(id)
      : await followUser(id);
    setPending(false);
    if (next.kind === 'ok') {
      setProfile(next.profile);
      return;
    }
    if (next.kind === 'rejected') {
      router.replace('/login');
      return;
    }
    if (next.kind === 'offline') {
      setError('Cannot reach the server.');
      return;
    }
    setError('Could not update follow state.');
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.signal} />
      </View>
    );
  }

  if (!profile) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Profile not found</Text>
        <Pressable onPress={() => router.back()}>
          <Text style={styles.link}>Back</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <Pressable onPress={() => router.back()} style={styles.back}>
        <Text style={styles.link}>Back</Text>
      </Pressable>

      <View style={styles.header}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>
            {(profile.displayName ?? profile.username ?? '?')
              .slice(0, 1)
              .toUpperCase()}
          </Text>
        </View>
        <View style={styles.meta}>
          <Text style={styles.name}>{profile.displayName ?? 'Unnamed'}</Text>
          <Text style={styles.handle}>
            @{profile.username ?? 'no-username'}
          </Text>
          {profile.bio ? <Text style={styles.bio}>{profile.bio}</Text> : null}
        </View>
      </View>

      <View style={styles.statsRow}>
        <Pressable onPress={() => router.push(`/users/${id}/followers`)}>
          <Text style={styles.statValue}>{profile.followerCount ?? 0}</Text>
          <Text style={styles.statLabel}>Followers</Text>
        </Pressable>
        <Pressable onPress={() => router.push(`/users/${id}/following`)}>
          <Text style={styles.statValue}>{profile.followingCount ?? 0}</Text>
          <Text style={styles.statLabel}>Following</Text>
        </Pressable>
      </View>

      {!isOwnProfile ? (
        <Pressable
          onPress={() => {
            void onToggleFollow();
          }}
          disabled={pending}
          style={[
            styles.followBtn,
            profile.isFollowedByMe ? styles.followingBtn : styles.followCta,
          ]}
        >
          <Text
            style={[
              styles.followText,
              profile.isFollowedByMe
                ? styles.followingText
                : styles.followCtaText,
            ]}
          >
            {pending
              ? 'Please wait...'
              : profile.isFollowedByMe
                ? 'Following'
                : 'Follow'}
          </Text>
        </Pressable>
      ) : (
        <Text style={styles.ownHint}>This is your profile.</Text>
      )}

      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#fff',
    padding: space.lg,
    paddingTop: space.xl,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  back: { marginBottom: space.lg, alignSelf: 'flex-start' },
  link: { ...type.button, color: colors.signal },
  title: { ...type.headline, color: colors.ink, marginBottom: space.sm },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  avatar: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: '#111',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#fff', fontSize: 28, fontWeight: '700' },
  meta: { flex: 1 },
  name: { ...type.headline, color: '#111' },
  handle: { ...type.caption, color: '#666', marginTop: 4 },
  bio: { ...type.body, color: '#222', marginTop: 8 },
  statsRow: {
    flexDirection: 'row',
    gap: 32,
    marginTop: space.xl,
    marginBottom: space.lg,
  },
  statValue: { fontSize: 20, fontWeight: '700', color: '#111' },
  statLabel: { ...type.caption, color: '#666' },
  followBtn: {
    borderRadius: 10,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  followCta: { backgroundColor: '#111', borderColor: '#111' },
  followingBtn: { backgroundColor: '#fff', borderColor: '#ddd' },
  followText: { ...type.button },
  followCtaText: { color: '#fff' },
  followingText: { color: '#111' },
  ownHint: { ...type.caption, color: '#666' },
  error: { ...type.caption, color: colors.fault, marginTop: space.md },
});
