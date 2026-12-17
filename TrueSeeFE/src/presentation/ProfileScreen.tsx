import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Feather, Ionicons } from '@expo/vector-icons';
import type { AuthUser } from '../domain/auth';
import type {
  ProfileShareItem,
  ProfileSharePage,
} from '../domain/notification';
import type { FeedPage, PostItem } from '../domain/post';
import type { PublicProfile } from '../domain/profile';
import { space, type, type Palette } from '../theme/tokens';
import { useColors, useThemedStyles } from '../theme/useTheme';
import { AvatarCircle } from './AvatarCircle';
import { BottomNav } from './BottomNav';
import { formatCount, formatRelativeTime } from './feedFormat';

type Outcome<T> =
  | { kind: 'ok'; data: T }
  | { kind: 'rejected' }
  | { kind: 'offline' }
  | { kind: 'error'; message: string };

interface ProfileScreenProps {
  user: AuthUser | null;
  loadFeed: (cursor?: string) => Promise<Outcome<FeedPage>>;
  loadProfileById?: (id: string) => Promise<Outcome<PublicProfile>>;
  listShares?: (userId: string) => Promise<Outcome<ProfileSharePage>>;
  like: (postId: string) => Promise<Outcome<void>>;
  unlike: (postId: string) => Promise<Outcome<void>>;
  onOpenComments?: (post: PostItem) => void;
}

const COVER_FALLBACK =
  'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=1200&h=600&fit=crop';

function formatJoined(iso?: string): string {
  if (!iso) return 'Joined recently';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Joined recently';
  return `Joined ${d.toLocaleString('en-US', { month: 'long', year: 'numeric' })}`;
}

export function ProfileScreen({
  user,
  loadFeed,
  loadProfileById,
  listShares,
  like,
  unlike,
  onOpenComments,
}: ProfileScreenProps): React.JSX.Element {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [shares, setShares] = useState<ProfileShareItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async (): Promise<void> => {
    if (!user?.id) return;
    setLoading(true);
    setError(null);

    const profileOut = loadProfileById ? await loadProfileById(user.id) : null;
    if (profileOut?.kind === 'rejected') {
      router.replace('/login');
      return;
    }
    if (profileOut?.kind === 'ok') {
      setProfile(profileOut.data);
    } else {
      setProfile({
        id: user.id,
        username: user.username ?? null,
        displayName: user.displayName ?? null,
        avatarUrl: user.avatarUrl ?? null,
        coverUrl: user.coverUrl ?? null,
        bio: user.bio ?? null,
        category: user.category ?? null,
        location: user.location ?? null,
        website: user.website ?? null,
        work: user.work ?? null,
        isVerified: user.isVerified,
        createdAt: user.createdAt ?? new Date().toISOString(),
        postsCount: user.postsCount,
        followerCount: user.followerCount,
        followingCount: user.followingCount,
      });
    }

    const feedOut = await loadFeed();
    if (feedOut.kind === 'rejected') {
      setLoading(false);
      router.replace('/login');
      return;
    }
    if (feedOut.kind === 'ok') {
      setPosts(feedOut.data.items.filter((p) => p.author.id === user.id));
    } else {
      setError('Could not load profile posts.');
    }

    if (listShares) {
      const sharesOut = await listShares(user.id);
      if (sharesOut.kind === 'ok') {
        setShares(sharesOut.data.items);
      }
    }
    setLoading(false);
  }, [listShares, loadFeed, loadProfileById, router, user]);

  useEffect(() => {
    const t = setTimeout(() => {
      void refresh();
    }, 0);
    return () => clearTimeout(t);
  }, [refresh]);

  const display = useMemo(() => {
    const name = profile?.displayName ?? user?.displayName ?? 'You';
    const handle = profile?.username ?? user?.username;
    return {
      name,
      handle: handle ? `@${handle}` : null,
      bio: profile?.bio ?? user?.bio ?? null,
      location: profile?.location ?? user?.location ?? null,
      work: profile?.work ?? user?.work ?? null,
      coverUrl: profile?.coverUrl ?? user?.coverUrl ?? COVER_FALLBACK,
      avatarUrl: profile?.avatarUrl ?? user?.avatarUrl ?? null,
      postsCount: profile?.postsCount ?? user?.postsCount ?? posts.length,
      followers: profile?.followerCount ?? user?.followerCount ?? 0,
      following: profile?.followingCount ?? user?.followingCount ?? 0,
      createdAt: profile?.createdAt ?? user?.createdAt,
      isVerified: profile?.isVerified ?? user?.isVerified,
    };
  }, [profile, user, posts.length]);

  const header = (
    <View>
      <View style={styles.coverWrap}>
        <Image source={{ uri: display.coverUrl }} style={styles.cover} />
        <Pressable
          style={styles.coverEdit}
          onPress={() => router.push('/edit-profile')}
          accessibilityRole="button"
        >
          <Ionicons name="camera" size={14} color={colors.white} />
          <Text style={styles.coverEditText}>Edit</Text>
        </Pressable>
      </View>

      <View style={styles.avatarBlock}>
        <View style={styles.avatarRing}>
          <AvatarCircle
            url={display.avatarUrl}
            label={display.name}
            size={108}
          />
          <Pressable
            style={styles.avatarCam}
            onPress={() => router.push('/edit-profile')}
            accessibilityRole="button"
          >
            <Ionicons name="camera" size={14} color={colors.white} />
          </Pressable>
        </View>
      </View>

      <View style={styles.identity}>
        <View style={styles.nameRow}>
          <Text style={styles.name}>{display.name}</Text>
          {display.isVerified ? (
            <Ionicons
              name="checkmark-circle"
              size={18}
              color={colors.messengerBlue}
            />
          ) : null}
        </View>
        {display.handle ? (
          <Text style={styles.handle}>{display.handle}</Text>
        ) : null}
        {display.bio ? <Text style={styles.bio}>{display.bio}</Text> : null}
        {display.location ? (
          <View style={styles.locRow}>
            <Ionicons name="location-outline" size={14} color={colors.slate} />
            <Text style={styles.locText}>{display.location}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.stats}>
        <View style={styles.stat}>
          <Text style={styles.statNum}>{formatCount(display.postsCount)}</Text>
          <Text style={styles.statLabel}>Posts</Text>
        </View>
        <View style={styles.stat}>
          <Text style={styles.statNum}>{formatCount(display.followers)}</Text>
          <Text style={styles.statLabel}>Followers</Text>
        </View>
        <View style={styles.stat}>
          <Text style={styles.statNum}>{formatCount(display.following)}</Text>
          <Text style={styles.statLabel}>Following</Text>
        </View>
      </View>

      <View style={styles.actions}>
        <Pressable
          style={styles.storyBtn}
          accessibilityRole="button"
          onPress={() => router.push('/stories/new')}
        >
          <Ionicons name="add" size={18} color={colors.white} />
          <Text style={styles.storyBtnText}>Story</Text>
        </Pressable>
        <Pressable
          style={styles.editBtn}
          onPress={() => router.push('/edit-profile')}
          accessibilityRole="button"
        >
          <Ionicons name="pencil" size={15} color={colors.brandNavyText} />
          <Text style={styles.editBtnText}>Edit Profile</Text>
        </Pressable>
        <Pressable
          style={styles.moreBtn}
          onPress={() => router.push('/settings')}
          accessibilityRole="button"
          accessibilityLabel="Settings"
        >
          <Ionicons name="ellipsis-horizontal" size={18} color={colors.slate} />
        </Pressable>
      </View>

      <View style={styles.detailsCard}>
        <View style={styles.detailsHeader}>
          <Text style={styles.detailsTitle}>Details</Text>
          <Pressable onPress={() => router.push('/edit-profile')}>
            <Text style={styles.detailsEdit}>Edit details</Text>
          </Pressable>
        </View>
        {display.work ? (
          <View style={styles.detailRow}>
            <Ionicons name="briefcase-outline" size={18} color={colors.slate} />
            <Text style={styles.detailText}>
              {display.work.includes(' at ') ? (
                <>
                  {display.work.split(' at ')[0]} at{' '}
                  <Text style={styles.detailStrong}>
                    {display.work.split(' at ').slice(1).join(' at ')}
                  </Text>
                </>
              ) : (
                display.work
              )}
            </Text>
          </View>
        ) : null}
        {display.location ? (
          <View style={styles.detailRow}>
            <Ionicons name="location-outline" size={18} color={colors.slate} />
            <Text style={styles.detailText}>
              Lives in{' '}
              <Text style={styles.detailStrong}>{display.location}</Text>
            </Text>
          </View>
        ) : null}
        <View style={styles.detailRow}>
          <Ionicons name="time-outline" size={18} color={colors.slate} />
          <Text style={styles.detailText}>
            {formatJoined(display.createdAt)}
          </Text>
        </View>
      </View>

      {shares.length > 0 ? (
        <View style={styles.sharesBlock}>
          <Text style={styles.sharesTitle}>Shares</Text>
          {shares.map((share) => (
            <Pressable
              key={share.shareId}
              style={styles.shareRow}
              onPress={() => {
                if (share.available && share.post) {
                  router.push(`/posts/${share.post.id}`);
                }
              }}
              accessibilityRole="button"
            >
              {share.available && share.post ? (
                <>
                  <Text style={styles.shareLabel}>Shared a post</Text>
                  <Text style={styles.shareBody} numberOfLines={2}>
                    {share.post.author.displayName ??
                      share.post.author.username}
                    : {share.post.text}
                  </Text>
                  <Text style={styles.shareTime}>
                    {formatRelativeTime(share.sharedAt)}
                  </Text>
                </>
              ) : (
                <Text style={styles.shareUnavailable}>
                  Shared post unavailable
                </Text>
              )}
            </Pressable>
          ))}
        </View>
      ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {loading ? (
        <ActivityIndicator
          color={colors.signal}
          style={{ marginVertical: 16 }}
        />
      ) : null}
    </View>
  );

  return (
    <View style={styles.screen}>
      <FlatList
        data={posts}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={header}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <View style={styles.postCard}>
            <View style={styles.postHeader}>
              <AvatarCircle
                url={item.author.avatarUrl}
                label={item.author.displayName ?? item.author.username ?? '?'}
                size={36}
              />
              <View style={{ flex: 1 }}>
                <Text style={styles.postAuthor}>
                  {item.author.displayName ?? item.author.username}
                </Text>
                <View style={styles.postMeta}>
                  <Text style={styles.postTime}>
                    {formatRelativeTime(item.createdAt)}
                  </Text>
                  <Ionicons
                    name="globe-outline"
                    size={12}
                    color={colors.muted}
                  />
                </View>
              </View>
              <Ionicons
                name="ellipsis-horizontal"
                size={18}
                color={colors.muted}
              />
            </View>
            <Text style={styles.postBody}>{item.text}</Text>
            {item.media[0]?.url ? (
              <View style={styles.mediaWrap}>
                <Image
                  source={{ uri: item.media[0].url }}
                  style={styles.media}
                />
                <View style={styles.expandHint}>
                  <Ionicons
                    name="expand-outline"
                    size={16}
                    color={colors.white}
                  />
                </View>
              </View>
            ) : null}
            <View style={styles.statsRow}>
              <Text style={styles.engCount}>
                {formatCount(item.likesCount)}
              </Text>
              <Text style={styles.engSide}>
                {formatCount(item.commentsCount)} comments ·{' '}
                {formatCount(item.sharesCount)} shares
              </Text>
            </View>
            <View style={styles.actionBar}>
              <Pressable
                style={styles.actionBtn}
                onPress={() => {
                  void (
                    item.isLikedByMe ? unlike(item.id) : like(item.id)
                  ).then((res) => {
                    if (res.kind !== 'ok') return;
                    setPosts((prev) =>
                      prev.map((p) =>
                        p.id === item.id
                          ? {
                              ...p,
                              isLikedByMe: !p.isLikedByMe,
                              likesCount:
                                p.likesCount + (p.isLikedByMe ? -1 : 1),
                            }
                          : p,
                      ),
                    );
                  });
                }}
              >
                <Ionicons
                  name={item.isLikedByMe ? 'thumbs-up' : 'thumbs-up-outline'}
                  size={17}
                  color={item.isLikedByMe ? colors.messengerBlue : colors.slate}
                />
                <Text style={styles.actionLabel}>Like</Text>
              </Pressable>
              <Pressable
                style={styles.actionBtn}
                onPress={() => onOpenComments?.(item)}
              >
                <Ionicons
                  name="chatbubble-outline"
                  size={16}
                  color={colors.slate}
                />
                <Text style={styles.actionLabel}>Comment</Text>
              </Pressable>
              <Pressable style={styles.actionBtn}>
                <Feather name="share" size={16} color={colors.slate} />
                <Text style={styles.actionLabel}>Share</Text>
              </Pressable>
            </View>
          </View>
        )}
        ListEmptyComponent={
          !loading ? (
            <Text style={styles.empty}>
              No posts yet. Share something authentic.
            </Text>
          ) : (
            <View />
          )
        }
      />
      <BottomNav active="profile" />
    </View>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.canvas },
    list: { paddingBottom: 120 },
    sharesBlock: {
      marginTop: space.md,
      marginHorizontal: space.md,
      gap: 8,
    },
    sharesTitle: {
      ...type.label,
      color: colors.ink,
      fontWeight: '800',
      letterSpacing: 0.6,
    },
    shareRow: {
      backgroundColor: colors.surface,
      borderRadius: 14,
      padding: 12,
      gap: 4,
    },
    shareLabel: {
      ...type.caption,
      color: colors.authCyanDeep,
      fontWeight: '700',
    },
    shareBody: { ...type.body, color: colors.ink, fontSize: 14 },
    shareTime: { ...type.caption, color: colors.muted },
    shareUnavailable: { ...type.caption, color: colors.muted },
    coverWrap: { height: 180, backgroundColor: colors.placeholderFill },
    cover: { width: '100%', height: '100%' },
    coverEdit: {
      position: 'absolute',
      right: 12,
      bottom: 12,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: 'rgba(15,23,42,0.55)',
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 6,
    },
    coverEditText: { color: colors.white, fontSize: 12, fontWeight: '700' },
    avatarBlock: { alignItems: 'center', marginTop: -54 },
    avatarRing: {
      borderWidth: 4,
      borderColor: colors.surface,
      borderRadius: 60,
      backgroundColor: colors.surface,
    },
    avatarCam: {
      position: 'absolute',
      right: 4,
      bottom: 4,
      width: 28,
      height: 28,
      borderRadius: 14,
      backgroundColor: colors.brandNavy,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 2,
      borderColor: colors.surface,
    },
    identity: {
      alignItems: 'center',
      paddingHorizontal: space.lg,
      marginTop: 10,
    },
    nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    name: { fontSize: 22, fontWeight: '800', color: colors.ink },
    handle: { marginTop: 2, color: colors.messengerBlue, fontWeight: '600' },
    bio: {
      ...type.body,
      color: colors.slate,
      textAlign: 'center',
      marginTop: 8,
      lineHeight: 21,
    },
    locRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      marginTop: 6,
    },
    locText: { ...type.caption, color: colors.slate },
    stats: {
      flexDirection: 'row',
      justifyContent: 'space-evenly',
      marginTop: space.md,
      paddingHorizontal: space.lg,
    },
    stat: { alignItems: 'center', minWidth: 80 },
    statNum: { fontSize: 18, fontWeight: '800', color: colors.ink },
    statLabel: { ...type.caption, color: colors.muted, marginTop: 2 },
    actions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: space.md,
      marginTop: space.md,
    },
    storyBtn: {
      flex: 1,
      height: 42,
      borderRadius: 12,
      backgroundColor: colors.brandNavy,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
    },
    storyBtnText: { color: colors.white, fontWeight: '700' },
    editBtn: {
      flex: 1.2,
      height: 42,
      borderRadius: 12,
      backgroundColor: colors.buttonSoft,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
    },
    editBtnText: { color: colors.brandNavyText, fontWeight: '700' },
    moreBtn: {
      width: 42,
      height: 42,
      borderRadius: 21,
      backgroundColor: colors.buttonSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    detailsCard: {
      marginHorizontal: space.md,
      marginTop: space.md,
      backgroundColor: colors.surface,
      borderRadius: 16,
      padding: space.md,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.05,
      shadowRadius: 10,
      elevation: 2,
    },
    detailsHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginBottom: 10,
    },
    detailsTitle: { fontSize: 16, fontWeight: '800', color: colors.ink },
    detailsEdit: {
      color: colors.messengerBlue,
      fontWeight: '700',
      fontSize: 13,
    },
    detailRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
      marginBottom: 10,
    },
    detailText: { ...type.body, color: colors.slate, flex: 1, fontSize: 14 },
    detailStrong: { color: colors.ink, fontWeight: '700' },
    error: {
      ...type.caption,
      color: colors.fault,
      marginHorizontal: space.md,
      marginTop: space.sm,
    },
    empty: {
      ...type.body,
      color: colors.muted,
      textAlign: 'center',
      marginTop: space.lg,
      paddingHorizontal: space.lg,
    },
    postCard: {
      marginHorizontal: space.md,
      marginTop: space.md,
      backgroundColor: colors.surface,
      borderRadius: 16,
      padding: space.md,
    },
    postHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    postAuthor: { fontWeight: '700', color: colors.ink },
    postMeta: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      marginTop: 2,
    },
    postTime: { ...type.caption, color: colors.muted },
    postBody: { ...type.body, color: colors.ink, marginTop: 8 },
    mediaWrap: {
      marginTop: 10,
      borderRadius: 12,
      overflow: 'hidden',
      backgroundColor: colors.hairline,
    },
    media: { width: '100%', height: 200 },
    expandHint: {
      position: 'absolute',
      right: 10,
      bottom: 10,
      width: 30,
      height: 30,
      borderRadius: 8,
      backgroundColor: 'rgba(15,23,42,0.45)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    statsRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginTop: 10,
      paddingBottom: 8,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.divider,
    },
    engCount: { ...type.caption, color: colors.slate, fontWeight: '600' },
    engSide: { ...type.caption, color: colors.muted },
    actionBar: { flexDirection: 'row', marginTop: 4 },
    actionBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 10,
    },
    actionLabel: { ...type.caption, color: colors.slate, fontWeight: '600' },
  });
