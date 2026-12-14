import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  ScrollView,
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
import type { AuthUser } from '../domain/auth';
import type { QueuedPostEvent } from '../application/postsSync';
import { space, type, type Palette } from '../theme/tokens';
import { useColors, useThemedStyles } from '../theme/useTheme';
import { AuthBrandMark } from './AuthBrandMark';
import { AvatarCircle } from './AvatarCircle';
import { BottomNav } from './BottomNav';
import { CommentsSheet } from './CommentsSheet';
import { CreatePostDialog } from './CreatePostDialog';
import { formatCount, formatRelativeTime, storyLabel } from './feedFormat';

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
  pickAndUploadPostVideo?: () => Promise<
    Outcome<{ url: string; durationSeconds: number }>
  >;
  /** Reports posts written offline once background sync settles them. */
  onQueuedPostSettled?: (
    listener: (event: QueuedPostEvent) => void,
  ) => () => void;
}

interface StoryCard {
  key: string;
  kind: 'add' | 'story';
  name: string;
  avatarUrl: string | null;
  coverUrl: string | null;
}

function FeedPostCard({
  item,
  onLikeToggle,
  onComment,
  onShare,
}: {
  item: PostItem;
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
        <Ionicons name="ellipsis-horizontal" size={18} color={colors.muted} />
      </View>

      <Text style={styles.postBody}>{item.text}</Text>

      {media?.url ? (
        <View style={styles.mediaWrap}>
          <Image source={{ uri: media.url }} style={styles.media} />
          {media.mediaType === 'VIDEO' ? (
            <View style={styles.playHint} pointerEvents="none">
              <Ionicons
                name="play-circle"
                size={48}
                color="rgba(255,255,255,0.9)"
              />
            </View>
          ) : null}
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
  like,
  unlike,
  listComments,
  comment,
  updateComment,
  deleteComment,
  share,
  pickPostImage,
  onQueuedPostSettled,
}: PostsScreenProps): React.JSX.Element {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const [items, setItems] = useState<PostItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [commentsPost, setCommentsPost] = useState<PostItem | null>(null);
  const [draftText, setDraftText] = useState('');
  const [draftVisibility, setDraftVisibility] =
    useState<PostVisibility>('PUBLIC');
  const [draftMediaUrls, setDraftMediaUrls] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const myAvatarUrl = user?.avatarUrl ?? null;
  const myLabel = user?.displayName ?? user?.username ?? 'You';

  const stories = useMemo((): StoryCard[] => {
    const add: StoryCard = {
      key: 'add',
      kind: 'add',
      name: 'Add Story',
      avatarUrl: myAvatarUrl,
      coverUrl: myAvatarUrl,
    };
    const seen = new Set<string>();
    const fromFeed: StoryCard[] = [];
    for (const post of items) {
      if (seen.has(post.author.id)) continue;
      if (!post.media[0]?.url) continue;
      seen.add(post.author.id);
      fromFeed.push({
        key: post.author.id,
        kind: 'story',
        name: storyLabel(post.author.displayName, post.author.username),
        avatarUrl: post.author.avatarUrl,
        coverUrl: post.media[0].url,
      });
      if (fromFeed.length >= 8) break;
    }
    return [add, ...fromFeed];
  }, [items, myAvatarUrl]);

  const refresh = useCallback(async (): Promise<void> => {
    const out = await loadFeed();
    setLoading(false);
    if (out.kind === 'ok') {
      setItems(out.data.items);
      setCursor(out.data.nextCursor);
      return;
    }
    if (out.kind === 'rejected') {
      router.replace('/login');
      return;
    }
    setError('Cannot load feed.');
  }, [loadFeed, router]);

  useEffect(() => {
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
    if (!draftText.trim() && draftMediaUrls.length === 0) return;
    setPosting(true);
    const out = await createPost(
      draftText.trim(),
      draftVisibility,
      draftMediaUrls.map((url) => ({ mediaType: 'IMAGE' as const, url })),
    );
    setPosting(false);
    if (out.kind === 'ok') {
      setDraftText('');
      setDraftMediaUrls([]);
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

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.stories}
      >
        {stories.map((story) =>
          story.kind === 'add' ? (
            <Pressable
              key={story.key}
              style={styles.storyCard}
              accessibilityRole="button"
            >
              {story.coverUrl ? (
                <Image
                  source={{ uri: story.coverUrl }}
                  style={styles.storyCover}
                />
              ) : (
                <View style={[styles.storyCover, styles.storyCoverEmpty]} />
              )}
              <View style={styles.storyScrim} />
              <View style={styles.addBadge}>
                <Ionicons name="add" size={18} color={colors.white} />
              </View>
              <Text style={styles.storyName}>Add Story</Text>
            </Pressable>
          ) : (
            <Pressable
              key={story.key}
              style={styles.storyCard}
              accessibilityRole="button"
            >
              {story.coverUrl ? (
                <Image
                  source={{ uri: story.coverUrl }}
                  style={styles.storyCover}
                />
              ) : (
                <View style={[styles.storyCover, styles.storyCoverEmpty]} />
              )}
              <View style={styles.storyScrim} />
              <View style={styles.storyAvatarRing}>
                <AvatarCircle
                  url={story.avatarUrl}
                  label={story.name}
                  size={28}
                />
              </View>
              <Text style={styles.storyName} numberOfLines={1}>
                {story.name}
              </Text>
            </Pressable>
          ),
        )}
      </ScrollView>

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
        onEndReachedThreshold={0.3}
        onEndReached={() => {
          if (!cursor) return;
          void (async () => {
            const next = await loadFeed(cursor);
            if (next.kind === 'ok') {
              setItems((prev) => [...prev, ...next.data.items]);
              setCursor(next.data.nextCursor);
            }
          })();
        }}
        renderItem={({ item }) => (
          <FeedPostCard
            item={item}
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
            if (up.kind === 'ok')
              setDraftMediaUrls((prev) => [...prev, up.data]);
            else if (up.kind !== 'rejected') setError('Image upload failed.');
          })();
        }}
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
    stories: { paddingBottom: space.md, gap: 10 },
    storyCard: {
      width: 110,
      height: 168,
      borderRadius: 16,
      overflow: 'hidden',
      backgroundColor: colors.placeholderFill,
      marginRight: 2,
    },
    storyCover: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      width: '100%',
      height: '100%',
    },
    storyCoverEmpty: { backgroundColor: colors.placeholderFillStrong },
    storyScrim: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0,0,0,0.18)',
    },
    addBadge: {
      position: 'absolute',
      bottom: 36,
      alignSelf: 'center',
      left: '50%',
      marginLeft: -14,
      width: 28,
      height: 28,
      borderRadius: 14,
      backgroundColor: colors.brandDeep,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 2,
      borderColor: colors.surface,
    },
    storyAvatarRing: {
      position: 'absolute',
      top: 10,
      left: 10,
      borderRadius: 16,
      borderWidth: 2,
      borderColor: colors.surface,
    },
    storyName: {
      position: 'absolute',
      left: 8,
      right: 8,
      bottom: 10,
      color: colors.white,
      fontWeight: '700',
      fontSize: 12,
      textShadowColor: 'rgba(0,0,0,0.45)',
      textShadowOffset: { width: 0, height: 1 },
      textShadowRadius: 3,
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
    playHint: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      alignItems: 'center',
      justifyContent: 'center',
    },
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
  });
