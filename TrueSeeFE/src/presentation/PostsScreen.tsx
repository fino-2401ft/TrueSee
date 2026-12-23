import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Feather, Ionicons } from '@expo/vector-icons';
import type {
  CommentList,
  FeedPage,
  PostComment,
  PostItem,
  PostVisibility,
} from '../domain/post';
import type { RecommendedFeedPage } from '../domain/recommendation';
import type { AuthUser } from '../domain/auth';
import type { PickedPostVideo } from '../application/posts';
import type { QueuedPostEvent } from '../application/postsSync';
import { space, type, type Palette } from '../theme/tokens';
import { useColors, useThemedStyles } from '../theme/useTheme';
import { AuthBrandMark } from './AuthBrandMark';
import { AvatarCircle } from './AvatarCircle';
import { BottomNav } from './BottomNav';
import { showNotice } from './dialogs';
import { CommentsSheet } from './CommentsSheet';
import { CreatePostDialog } from './CreatePostDialog';
import { PostDeepfakeCheck } from './PostDeepfakeCheck';
import { PostMediaView } from './PostMediaView';
import { StoryRow } from './StoryRow';
import { formatCount, formatRelativeTime } from './feedFormat';

type Outcome<T> =
  | { kind: 'ok'; data: T }
  | { kind: 'rejected' }
  | { kind: 'offline' }
  | { kind: 'error'; message: string };

interface PostsScreenProps {
  user: AuthUser | null;
  createPost: (
    text: string,
    visibility: PostVisibility,
    media: Array<{
      mediaType: 'IMAGE' | 'VIDEO';
      url: string;
      durationSeconds?: number;
    }>,
  ) => Promise<Outcome<PostItem>>;
  loadFeed: (cursor?: string) => Promise<Outcome<FeedPage>>;
  loadRecommendedFeed?: (opts?: {
    limit?: number;
    offset?: number;
  }) => Promise<Outcome<RecommendedFeedPage>>;
  like: (postId: string) => Promise<Outcome<void>>;
  unlike: (postId: string) => Promise<Outcome<void>>;
  listComments: (postId: string) => Promise<Outcome<CommentList>>;
  comment: (
    postId: string,
    content: string,
    parentId?: string,
  ) => Promise<Outcome<PostComment>>;
  updateComment?: (
    commentId: string,
    content: string,
  ) => Promise<Outcome<PostComment>>;
  deleteComment?: (commentId: string) => Promise<Outcome<void>>;
  share: (postId: string) => Promise<Outcome<void>>;
  /** Picks a photo for the composer; it is uploaded when the post is sent. */
  pickPostImage: () => Promise<Outcome<string>>;
  pickPostVideo: () => Promise<PickedPostVideo>;
  /** Reports posts written offline once background sync settles them. */
  onQueuedPostSettled?: (
    listener: (event: QueuedPostEvent) => void,
  ) => () => void;
}

function FeedPostCard({
  item,
  onOpenAuthor,
  onLikeToggle,
  onComment,
  onShare,
}: {
  item: PostItem;
  onOpenAuthor: () => void;
  onLikeToggle: () => void;
  onComment: () => void;
  onShare: () => void;
}): React.JSX.Element {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const authorLabel =
    item.author.displayName ?? item.author.username ?? 'Unknown';
  const media = item.media[0];

  return (
    <View style={styles.postCard}>
      <View style={styles.postHeader}>
        <Pressable
          style={styles.postAuthor}
          onPress={onOpenAuthor}
          accessibilityRole="button"
          accessibilityLabel={`Open profile: ${authorLabel}`}
        >
          <AvatarCircle
            url={item.author.avatarUrl}
            label={authorLabel}
            size={40}
          />
          <View style={styles.postHeaderMeta}>
            <View style={styles.nameRow}>
              <Text style={styles.authorName}>{authorLabel}</Text>
              {item.author.isVerified === true ? (
                <Ionicons
                  name="checkmark-circle"
                  size={15}
                  color={colors.messengerBlue}
                />
              ) : null}
            </View>
            <View style={styles.timeRow}>
              <Text style={styles.timeText}>
                {formatRelativeTime(item.createdAt)}
              </Text>
              <Ionicons
                name={
                  item.visibility === 'PUBLIC'
                    ? 'globe-outline'
                    : 'people-outline'
                }
                size={12}
                color={colors.muted}
              />
            </View>
          </View>
        </Pressable>
        <Ionicons name="ellipsis-horizontal" size={18} color={colors.muted} />
      </View>

      <Text style={styles.postBody}>{item.text}</Text>
      {'recommendationReason' in item &&
      typeof item.recommendationReason === 'string' &&
      item.recommendationReason.length > 0 ? (
        <View style={styles.reasonChip}>
          <Ionicons
            name="sparkles-outline"
            size={12}
            color={colors.authCyanDeep}
          />
          <Text style={styles.reasonText}>{item.recommendationReason}</Text>
        </View>
      ) : null}

      {media?.url ? (
        <View style={styles.mediaWrap}>
          <PostMediaView media={media} style={styles.media} />
          <PostDeepfakeCheck media={media} />
        </View>
      ) : null}

      <View style={styles.statsRow}>
        <View style={styles.statCluster}>
          <View
            style={[
              styles.statBubble,
              { backgroundColor: colors.messengerBlue },
            ]}
          >
            <Ionicons name="thumbs-up" size={10} color={colors.white} />
          </View>
          <View
            style={[
              styles.statBubble,
              { backgroundColor: colors.authCyanDeep, marginLeft: -4 },
            ]}
          >
            <Ionicons name="shield-checkmark" size={10} color={colors.white} />
          </View>
          <View
            style={[
              styles.statBubble,
              { backgroundColor: colors.red, marginLeft: -4 },
            ]}
          >
            <Ionicons name="heart" size={10} color={colors.white} />
          </View>
          <Text style={styles.statCount}>{formatCount(item.likesCount)}</Text>
        </View>
        <Text style={styles.statSide}>
          {formatCount(item.commentsCount)} comments ·{' '}
          {formatCount(item.sharesCount)} shares
        </Text>
      </View>

      <View style={styles.actionBar}>
        <Pressable
          onPress={onLikeToggle}
          style={styles.actionBtn}
          accessibilityRole="button"
        >
          <Ionicons
            name={item.isLikedByMe ? 'thumbs-up' : 'thumbs-up-outline'}
            size={18}
            color={item.isLikedByMe ? colors.messengerBlue : colors.slate}
          />
          <Text
            style={[
              styles.actionLabel,
              item.isLikedByMe && styles.actionLabelOn,
            ]}
          >
            Like
          </Text>
        </Pressable>
        <Pressable
          onPress={onComment}
          style={styles.actionBtn}
          accessibilityRole="button"
        >
          <Ionicons name="chatbubble-outline" size={17} color={colors.slate} />
          <Text style={styles.actionLabel}>Comment</Text>
        </Pressable>
        <Pressable
          onPress={onShare}
          style={styles.actionBtn}
          accessibilityRole="button"
        >
          <Feather name="share" size={17} color={colors.slate} />
          <Text style={styles.actionLabel}>Share</Text>
        </Pressable>
      </View>
    </View>
  );
}

export function PostsScreen({
  user,
  createPost,
  loadFeed,
  loadRecommendedFeed,
  like,
  unlike,
  listComments,
  comment,
  updateComment,
  deleteComment,
  share,
  pickPostImage,
  pickPostVideo,
  onQueuedPostSettled,
}: PostsScreenProps): React.JSX.Element {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const [items, setItems] = useState<PostItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [feedMode, setFeedMode] = useState<'latest' | 'forYou'>('latest');
  const [recOffset, setRecOffset] = useState<number | null>(null);
  const [recHint, setRecHint] = useState<string | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [commentsPost, setCommentsPost] = useState<PostItem | null>(null);
  const [draftText, setDraftText] = useState('');
  const [draftVisibility, setDraftVisibility] =
    useState<PostVisibility>('PUBLIC');
  const [draftMediaUrls, setDraftMediaUrls] = useState<string[]>([]);
  // A post shows one attachment, so a video replaces the photos and back.
  const [draftVideo, setDraftVideo] = useState<{
    url: string;
    durationSeconds: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestSeqRef = useRef(0);
  const loadingMoreRef = useRef(false);
  const skipNextRefreshRef = useRef(false);
  const [pulling, setPulling] = useState(false);
  const myAvatarUrl = user?.avatarUrl ?? null;
  const myLabel = user?.displayName ?? user?.username ?? 'You';

  const refresh = useCallback(async (): Promise<void> => {
    const seq = ++requestSeqRef.current;
    loadingMoreRef.current = false;
    setError(null);
    setRecHint(null);
    if (feedMode === 'forYou' && loadRecommendedFeed) {
      const out = await loadRecommendedFeed({ limit: 20, offset: 0 });
      if (seq !== requestSeqRef.current) return;
      setLoading(false);
      if (out.kind === 'ok') {
        setItems(out.data.items);
        setRecOffset(out.data.nextOffset);
        setCursor(null);
        setRecHint(
          out.data.mode === 'cold_start'
            ? 'Cold-start mode: ranked by recency & engagement'
            : 'Personalized by Hybrid Filtering',
        );
        return;
      }
      if (out.kind === 'rejected') {
        router.replace('/login');
        return;
      }
      // Graceful offline fallback to chronological local/cached feed without
      // triggering a redundant Latest refresh that would wipe the banner.
      setRecHint(null);
      setError('Showing latest feed while offline.');
      skipNextRefreshRef.current = true;
      setFeedMode('latest');
      const fallback = await loadFeed();
      if (seq !== requestSeqRef.current) return;
      if (fallback.kind === 'ok') {
        setItems(fallback.data.items);
        setCursor(fallback.data.nextCursor);
      }
      return;
    }
    const out = await loadFeed();
    if (seq !== requestSeqRef.current) return;
    setLoading(false);
    if (out.kind === 'ok') {
      setItems(out.data.items);
      setCursor(out.data.nextCursor);
      setRecOffset(null);
      return;
    }
    if (out.kind === 'rejected') {
      router.replace('/login');
      return;
    }
    setError('Cannot load feed.');
  }, [feedMode, loadFeed, loadRecommendedFeed, router]);

  useEffect(() => {
    if (skipNextRefreshRef.current) {
      skipNextRefreshRef.current = false;
      return;
    }
    const t = setTimeout(() => {
      void refresh();
    }, 0);
    return () => clearTimeout(t);
  }, [refresh]);

  useEffect(() => {
    if (!onQueuedPostSettled) return;
    return onQueuedPostSettled((event) => {
      setItems((prev) =>
        prev.map((p) => {
          if (p.id !== event.clientPostId) return p;
          return event.kind === 'sent'
            ? { ...event.post, syncStatus: 'sent' }
            : { ...p, syncStatus: 'failed' };
        }),
      );
    });
  }, [onQueuedPostSettled]);

  const onCreate = async (): Promise<void> => {
    if (!draftText.trim() && draftMediaUrls.length === 0 && !draftVideo) return;
    setError(null);
    setPosting(true);
    const out = await createPost(
      draftText.trim(),
      draftVisibility,
      draftVideo
        ? [{ mediaType: 'VIDEO' as const, ...draftVideo }]
        : draftMediaUrls.map((url) => ({ mediaType: 'IMAGE' as const, url })),
    );
    setPosting(false);
    if (out.kind === 'ok') {
      setDraftText('');
      setDraftMediaUrls([]);
      setDraftVideo(null);
      setDraftVisibility('PUBLIC');
      setComposerOpen(false);
      setItems((prev) => [out.data, ...prev]);
      return;
    }
    if (out.kind === 'rejected') {
      router.replace('/login');
      return;
    }
    setError('Could not create post.');
  };

  const header = (
    <View>
      <View style={styles.composerCard}>
        <Pressable
          style={styles.mindRow}
          onPress={() => setComposerOpen(true)}
          accessibilityRole="button"
        >
          <AvatarCircle url={myAvatarUrl} label={myLabel} size={40} />
          <View style={styles.mindField}>
            <Text style={styles.mindText}>What&apos;s on your mind?</Text>
          </View>
        </Pressable>
        <View style={styles.composerActions}>
          <Pressable
            style={styles.composerAction}
            onPress={() => setComposerOpen(true)}
          >
            <Ionicons name="videocam" size={18} color={colors.red} />
            <Text style={styles.composerActionText}>Live</Text>
          </Pressable>
          <Pressable
            style={styles.composerAction}
            onPress={() => {
              void (async () => {
                const up = await pickPostImage();
                if (up.kind === 'ok') {
                  setDraftMediaUrls((prev) => [...prev, up.data]);
                  setDraftVideo(null);
                  setComposerOpen(true);
                } else if (up.kind !== 'rejected') {
                  setError('Image upload failed.');
                }
              })();
            }}
          >
            <Ionicons name="image" size={18} color={colors.green} />
            <Text style={styles.composerActionText}>Photo</Text>
          </Pressable>
        </View>
      </View>

      <StoryRow user={user} />

      {loadRecommendedFeed ? (
        <View style={styles.modeBar}>
          <Pressable
            style={[
              styles.modePill,
              feedMode === 'latest' && styles.modePillActive,
            ]}
            onPress={() => {
              if (feedMode === 'latest') return;
              setLoading(true);
              setFeedMode('latest');
            }}
            accessibilityRole="button"
            accessibilityLabel="Latest feed"
          >
            <Text
              style={[
                styles.modePillText,
                feedMode === 'latest' && styles.modePillTextActive,
              ]}
            >
              Latest
            </Text>
          </Pressable>
          <Pressable
            style={[
              styles.modePill,
              feedMode === 'forYou' && styles.modePillActive,
            ]}
            onPress={() => {
              if (feedMode === 'forYou') return;
              setLoading(true);
              setFeedMode('forYou');
            }}
            accessibilityRole="button"
            accessibilityLabel="For You recommended feed"
          >
            <Text
              style={[
                styles.modePillText,
                feedMode === 'forYou' && styles.modePillTextActive,
              ]}
            >
              For You
            </Text>
          </Pressable>
        </View>
      ) : null}
      {feedMode === 'forYou' && recHint ? (
        <Text style={styles.recHint}>{recHint}</Text>
      ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {loading ? (
        <ActivityIndicator
          color={colors.signal}
          style={{ marginVertical: space.md }}
        />
      ) : null}
    </View>
  );

  return (
    <View style={styles.screen}>
      <View style={styles.topBar}>
        <AuthBrandMark size="header" />
        <View style={styles.topActions}>
          <Pressable
            style={styles.iconBtn}
            accessibilityRole="button"
            accessibilityLabel="Search users"
            onPress={() => router.push('/search')}
          >
            <Ionicons name="search" size={20} color={colors.ink} />
          </Pressable>
          <Pressable
            onPress={() => router.push('/profile')}
            accessibilityRole="button"
          >
            <AvatarCircle url={myAvatarUrl} label={myLabel} size={34} />
          </Pressable>
        </View>
      </View>

      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={header}
        contentContainerStyle={styles.list}
        // Pull down for posts written since, here or on another device.
        refreshing={pulling}
        onRefresh={() => {
          setPulling(true);
          void refresh().finally(() => setPulling(false));
        }}
        onEndReachedThreshold={0.3}
        onEndReached={() => {
          if (loadingMoreRef.current) return;
          const seq = requestSeqRef.current;
          if (feedMode === 'forYou' && loadRecommendedFeed) {
            if (recOffset === null) return;
            loadingMoreRef.current = true;
            void (async () => {
              try {
                const next = await loadRecommendedFeed({
                  limit: 20,
                  offset: recOffset,
                });
                if (seq !== requestSeqRef.current) return;
                if (next.kind === 'ok') {
                  setItems((prev) => {
                    const seen = new Set(prev.map((p) => p.id));
                    const fresh = next.data.items.filter(
                      (p) => !seen.has(p.id),
                    );
                    return fresh.length > 0 ? [...prev, ...fresh] : prev;
                  });
                  setRecOffset(next.data.nextOffset);
                }
              } finally {
                if (seq === requestSeqRef.current) {
                  loadingMoreRef.current = false;
                }
              }
            })();
            return;
          }
          if (!cursor) return;
          loadingMoreRef.current = true;
          void (async () => {
            try {
              const next = await loadFeed(cursor);
              if (seq !== requestSeqRef.current) return;
              if (next.kind === 'ok') {
                setItems((prev) => {
                  const seen = new Set(prev.map((p) => p.id));
                  const fresh = next.data.items.filter((p) => !seen.has(p.id));
                  return fresh.length > 0 ? [...prev, ...fresh] : prev;
                });
                setCursor(next.data.nextCursor);
              }
            } finally {
              if (seq === requestSeqRef.current) {
                loadingMoreRef.current = false;
              }
            }
          })();
        }}
        renderItem={({ item }) => (
          <FeedPostCard
            item={item}
            onOpenAuthor={() => router.push(`/users/${item.author.id}`)}
            onLikeToggle={() => {
              void (item.isLikedByMe ? unlike(item.id) : like(item.id)).then(
                (res) => {
                  if (res.kind !== 'ok') return;
                  setItems((prev) =>
                    prev.map((p) =>
                      p.id === item.id
                        ? {
                            ...p,
                            isLikedByMe: !p.isLikedByMe,
                            likesCount: p.likesCount + (p.isLikedByMe ? -1 : 1),
                          }
                        : p,
                    ),
                  );
                },
              );
            }}
            onComment={() => setCommentsPost(item)}
            onShare={() => {
              void share(item.id).then((res) => {
                if (res.kind !== 'ok') return;
                setItems((prev) =>
                  prev.map((p) =>
                    p.id === item.id
                      ? { ...p, sharesCount: p.sharesCount + 1 }
                      : p,
                  ),
                );
              });
            }}
          />
        )}
      />

      <BottomNav active="home" />

      <CreatePostDialog
        visible={composerOpen}
        user={user}
        draftText={draftText}
        onChangeText={setDraftText}
        visibility={draftVisibility}
        onToggleVisibility={() => {
          setDraftVisibility((v) => (v === 'PUBLIC' ? 'FOLLOWERS' : 'PUBLIC'));
        }}
        mediaUrls={draftMediaUrls}
        onAddImage={() => {
          void (async () => {
            const up = await pickPostImage();
            if (up.kind === 'ok') {
              setDraftMediaUrls((prev) => [...prev, up.data]);
              setDraftVideo(null);
            } else if (up.kind !== 'rejected') setError('Image upload failed.');
          })();
        }}
        video={draftVideo}
        onAddVideo={() => {
          void (async () => {
            const picked = await pickPostVideo();
            if (picked.kind === 'ok') {
              setDraftVideo(picked.data);
              setDraftMediaUrls([]);
            } else if (picked.kind === 'error') {
              showNotice('Video not added', picked.message);
            }
          })();
        }}
        onRemoveVideo={() => setDraftVideo(null)}
        onRemoveImage={(url) => {
          setDraftMediaUrls((prev) => prev.filter((u) => u !== url));
        }}
        posting={posting}
        onClose={() => setComposerOpen(false)}
        onSubmit={() => {
          void onCreate();
        }}
      />

      <CommentsSheet
        key={commentsPost?.id ?? 'comments-closed'}
        visible={commentsPost != null}
        post={commentsPost}
        user={user}
        listComments={listComments}
        comment={comment}
        updateComment={updateComment}
        deleteComment={deleteComment}
        onClose={() => setCommentsPost(null)}
        onCommented={(postId) => {
          setItems((prev) =>
            prev.map((p) =>
              p.id === postId
                ? { ...p, commentsCount: p.commentsCount + 1 }
                : p,
            ),
          );
          setCommentsPost((curr) =>
            curr && curr.id === postId
              ? { ...curr, commentsCount: curr.commentsCount + 1 }
              : curr,
          );
        }}
        onSessionRejected={() => router.replace('/login')}
      />
    </View>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.canvas, paddingTop: 48 },
    topBar: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingLeft: space.md,
      paddingRight: space.md,
      paddingBottom: 10,
    },
    topActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      flexShrink: 0,
    },
    iconBtn: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    list: { paddingBottom: 120, paddingHorizontal: space.md, gap: space.md },
    composerCard: {
      backgroundColor: colors.surface,
      borderRadius: 18,
      padding: space.md,
      marginBottom: space.md,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.06,
      shadowRadius: 12,
      elevation: 2,
    },
    mindRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    mindField: {
      flex: 1,
      backgroundColor: colors.canvas,
      borderRadius: 22,
      paddingHorizontal: 14,
      paddingVertical: 12,
    },
    mindText: { ...type.body, color: colors.muted },
    composerActions: {
      flexDirection: 'row',
      marginTop: space.md,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.divider,
      paddingTop: space.sm,
    },
    composerAction: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 6,
    },
    composerActionText: {
      ...type.caption,
      color: colors.slate,
      fontWeight: '600',
    },
    postCard: {
      backgroundColor: colors.surface,
      borderRadius: 18,
      padding: space.md,
      marginBottom: space.md,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.06,
      shadowRadius: 12,
      elevation: 2,
    },
    postHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    postAuthor: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    postHeaderMeta: { flex: 1 },
    nameRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    authorName: { ...type.button, color: colors.ink, fontSize: 15 },
    timeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      marginTop: 2,
    },
    timeText: { ...type.caption, color: colors.muted },
    postBody: {
      ...type.body,
      color: colors.ink,
      marginTop: space.sm,
      lineHeight: 22,
    },
    mediaWrap: {
      marginTop: space.sm,
      borderRadius: 14,
      overflow: 'hidden',
      backgroundColor: colors.hairline,
    },
    media: { width: '100%', height: 240 },
    statsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: space.sm,
      paddingBottom: space.sm,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.divider,
    },
    statCluster: { flexDirection: 'row', alignItems: 'center' },
    statBubble: {
      width: 18,
      height: 18,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1.5,
      borderColor: colors.surface,
    },
    statCount: { ...type.caption, color: colors.slate, marginLeft: 6 },
    statSide: { ...type.caption, color: colors.muted },
    actionBar: {
      flexDirection: 'row',
      marginTop: 4,
    },
    actionBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 10,
    },
    actionLabel: { ...type.caption, color: colors.slate, fontWeight: '600' },
    actionLabelOn: { color: colors.messengerBlue },
    error: {
      ...type.caption,
      color: colors.fault,
      marginBottom: space.sm,
    },
    modeBar: {
      flexDirection: 'row',
      gap: space.xs,
      backgroundColor: colors.surface,
      borderRadius: 12,
      padding: 4,
      marginBottom: space.sm,
    },
    modePill: {
      flex: 1,
      alignItems: 'center',
      paddingVertical: 8,
      borderRadius: 9,
    },
    modePillActive: {
      backgroundColor: colors.messengerBlue,
    },
    modePillText: {
      ...type.caption,
      color: colors.slate,
      fontWeight: '700',
    },
    modePillTextActive: {
      color: colors.white,
    },
    recHint: {
      ...type.caption,
      color: colors.muted,
      marginBottom: space.sm,
      marginLeft: 4,
    },
    reasonChip: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 4,
      backgroundColor: colors.hairline,
      borderRadius: 999,
      paddingHorizontal: 8,
      paddingVertical: 3,
      marginTop: space.xs,
    },
    reasonText: {
      ...type.caption,
      fontSize: 11,
      color: colors.authCyanDeep,
      fontWeight: '600',
    },
  });
