import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import type { PostItem, PostVisibility } from '../domain/post';
import { space, type, type Palette } from '../theme/tokens';
import { useColors, useThemedStyles } from '../theme/useTheme';
import { AvatarCircle } from './AvatarCircle';
import { formatCount, formatRelativeTime } from './feedFormat';
import { PostDeepfakeCheck } from './PostDeepfakeCheck';
import { PostMediaView } from './PostMediaView';
import { useDeps } from './deps';
import { useAuthStore } from './useAuthStore';

type Outcome<T> =
  | { kind: 'ok'; data: T }
  | { kind: 'rejected' }
  | { kind: 'offline' }
  | { kind: 'error'; message: string };

interface PostDetailScreenProps {
  postId: string;
  getPost: (postId: string) => Promise<Outcome<PostItem>>;
}

export function PostDetailScreen({
  postId,
  getPost,
}: PostDetailScreenProps): React.JSX.Element {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const deps = useDeps();
  const userId = useAuthStore(deps.authStore, (s) =>
    s.status === 'signedIn' ? (s.user?.id ?? null) : null,
  );
  const [post, setPost] = useState<PostItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState('');
  const [editVisibility, setEditVisibility] =
    useState<PostVisibility>('PUBLIC');

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      const outcome = await getPost(postId);
      if (cancelled) return;
      setLoading(false);
      if (outcome.kind === 'rejected') {
        router.replace('/login');
        return;
      }
      if (outcome.kind !== 'ok') {
        setError(
          outcome.kind === 'offline'
            ? 'You appear offline.'
            : 'Could not load this post.',
        );
        return;
      }
      setPost(outcome.data);
      setEditText(outcome.data.text);
      setEditVisibility(outcome.data.visibility);
    })();
    return () => {
      cancelled = true;
    };
  }, [getPost, postId, router]);

  const author = post?.author.displayName ?? post?.author.username ?? 'Unknown';
  const isOwner = post != null && userId != null && post.author.id === userId;

  return (
    <View style={styles.screen}>
      <View style={styles.topBar}>
        <Pressable
          onPress={() => router.back()}
          style={styles.back}
          accessibilityRole="button"
        >
          <Ionicons name="chevron-back" size={22} color={colors.ink} />
          <Text style={styles.backText}>Back</Text>
        </Pressable>
        {isOwner ? (
          <View style={styles.ownerActions}>
            <Pressable
              onPress={() => setEditing((v) => !v)}
              accessibilityRole="button"
              accessibilityLabel="Edit post"
            >
              <Ionicons name="create-outline" size={22} color={colors.ink} />
            </Pressable>
            <Pressable
              onPress={() => {
                Alert.alert('Delete post', 'Delete this post permanently?', [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: () => {
                      void (async () => {
                        const out = await deps.deletePost(postId);
                        if (out.kind === 'ok') router.back();
                        else if (out.kind === 'rejected')
                          router.replace('/login');
                        else setError('Could not delete post.');
                      })();
                    },
                  },
                ]);
              }}
              accessibilityRole="button"
              accessibilityLabel="Delete post"
            >
              <Ionicons
                name="trash-outline"
                size={22}
                color={colors.errorText}
              />
            </Pressable>
          </View>
        ) : null}
      </View>

      {loading ? (
        <ActivityIndicator
          color={colors.authCyanDeep}
          style={{ marginTop: 40 }}
        />
      ) : error ? (
        <Text style={styles.error}>{error}</Text>
      ) : post ? (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.header}>
            <AvatarCircle
              url={post.author.avatarUrl}
              label={author}
              size={44}
            />
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{author}</Text>
              <Text style={styles.time}>
                {formatRelativeTime(post.createdAt)}
              </Text>
            </View>
          </View>
          {editing ? (
            <View style={styles.editBox}>
              <TextInput
                style={styles.editInput}
                value={editText}
                onChangeText={setEditText}
                multiline
              />
              <Pressable
                onPress={() =>
                  setEditVisibility((v) =>
                    v === 'PUBLIC' ? 'FOLLOWERS' : 'PUBLIC',
                  )
                }
              >
                <Text style={styles.meta}>
                  Visibility: {editVisibility} (tap to toggle)
                </Text>
              </Pressable>
              <Text style={styles.meta}>
                Media cannot be changed when editing.
              </Text>
              <Pressable
                style={styles.saveBtn}
                onPress={() => {
                  void (async () => {
                    const out = await deps.updatePost(
                      postId,
                      { text: editText, visibility: editVisibility },
                      post,
                    );
                    if (out.kind === 'ok') {
                      setPost(out.data);
                      setEditing(false);
                    } else if (out.kind === 'rejected')
                      router.replace('/login');
                    else setError('Could not update post.');
                  })();
                }}
              >
                <Text style={styles.saveText}>Save</Text>
              </Pressable>
            </View>
          ) : (
            <Text style={styles.body}>{post.text}</Text>
          )}
          {post.media[0] ? (
            <View>
              <PostMediaView media={post.media[0]} style={styles.media} />
              <PostDeepfakeCheck media={post.media[0]} />
            </View>
          ) : null}
          <Text style={styles.meta}>
            {formatCount(post.likesCount)} likes ·{' '}
            {formatCount(post.commentsCount)} comments ·{' '}
            {formatCount(post.sharesCount)} shares
          </Text>
        </ScrollView>
      ) : null}
    </View>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.frost },
    topBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: space.md,
      paddingTop: space.lg,
    },
    back: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    backText: { ...type.body, color: colors.ink },
    ownerActions: { flexDirection: 'row', gap: space.md },
    content: { padding: space.md, gap: space.md },
    header: { flexDirection: 'row', gap: space.sm, alignItems: 'center' },
    name: { ...type.body, fontWeight: '700', color: colors.ink },
    time: { ...type.caption, color: colors.muted },
    body: { ...type.body, color: colors.ink },
    media: {
      width: '100%',
      height: 280,
      borderRadius: 12,
      backgroundColor: colors.line,
    },
    meta: { ...type.caption, color: colors.slate },
    error: { ...type.body, color: colors.errorText, margin: space.md },
    editBox: { gap: space.sm },
    editInput: {
      borderWidth: 1,
      borderColor: colors.line,
      borderRadius: 12,
      padding: space.md,
      minHeight: 100,
      color: colors.ink,
      textAlignVertical: 'top',
    },
    saveBtn: {
      alignSelf: 'flex-start',
      backgroundColor: colors.authCyanDeep,
      paddingHorizontal: space.md,
      paddingVertical: 8,
      borderRadius: 10,
    },
    saveText: { ...type.body, fontWeight: '700', color: colors.white },
  });
