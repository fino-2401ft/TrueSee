import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { AuthUser } from '../domain/auth';
import type { PostComment, PostItem } from '../domain/post';
import { space, type, type Palette } from '../theme/tokens';
import { useColors, useThemedStyles } from '../theme/useTheme';
import { AvatarCircle } from './AvatarCircle';
import { formatCount, formatRelativeTime } from './feedFormat';

type Outcome<T> =
  | { kind: 'ok'; data: T }
  | { kind: 'rejected' }
  | { kind: 'offline' }
  | { kind: 'error'; message: string };

interface CommentsSheetProps {
  visible: boolean;
  post: PostItem | null;
  user: AuthUser | null;
  listComments: (postId: string) => Promise<Outcome<{ items: PostComment[] }>>;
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
  onClose: () => void;
  onCommented: (postId: string) => void;
  onSessionRejected: () => void;
}

interface ThreadNode {
  comment: PostComment;
  replies: PostComment[];
}

function commentName(c: PostComment): string {
  return c.displayName ?? c.username ?? 'User';
}

export function CommentsSheet({
  visible,
  post,
  user,
  listComments,
  comment,
  updateComment,
  deleteComment,
  onClose,
  onCommented,
  onSessionRejected,
}: CommentsSheetProps): React.JSX.Element {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const [items, setItems] = useState<PostComment[]>([]);
  const [loading, setLoading] = useState(false);
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<PostComment | null>(null);
  const [sending, setSending] = useState(false);
  const [liked, setLiked] = useState<Record<string, number>>({});
  const myLabel = user?.displayName ?? user?.username ?? 'You';

  const load = useCallback(async (): Promise<void> => {
    if (!post) return;
    setLoading(true);
    const out = await listComments(post.id);
    setLoading(false);
    if (out.kind === 'rejected') {
      onSessionRejected();
      return;
    }
    if (out.kind === 'ok') {
      setItems(out.data.items);
      const seeds: Record<string, number> = {};
      out.data.items.forEach((c, i) => {
        seeds[c.id] = 18 - (i % 7) * 2;
      });
      setLiked(seeds);
    }
  }, [listComments, onSessionRejected, post]);

  useEffect(() => {
    if (!visible || !post) return;
    const timer = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(timer);
  }, [visible, post, load]);

  const threads = useMemo((): ThreadNode[] => {
    const roots = items.filter((c) => !c.parentId);
    const byParent = new Map<string, PostComment[]>();
    for (const c of items) {
      if (!c.parentId) continue;
      const list = byParent.get(c.parentId) ?? [];
      list.push(c);
      byParent.set(c.parentId, list);
    }
    return roots.map((comment) => ({
      comment,
      replies: byParent.get(comment.id) ?? [],
    }));
  }, [items]);

  const onSend = async (): Promise<void> => {
    if (!post || !draft.trim() || sending) return;
    setSending(true);
    const out = await comment(post.id, draft.trim(), replyTo?.id);
    setSending(false);
    if (out.kind === 'rejected') {
      onSessionRejected();
      return;
    }
    if (out.kind !== 'ok') return;
    setItems((prev) => [...prev, out.data]);
    setLiked((prev) => ({ ...prev, [out.data.id]: 0 }));
    setDraft('');
    setReplyTo(null);
    onCommented(post.id);
  };

  const countLabel = post?.commentsCount ?? items.length;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable style={styles.dim} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <Text style={styles.title}>Comments</Text>
              <View style={styles.countPill}>
                <Text style={styles.countText}>{formatCount(countLabel)}</Text>
              </View>
            </View>
            <Pressable
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Close comments"
            >
              <Ionicons name="close" size={18} color={colors.ink} />
            </Pressable>
          </View>

          {loading ? (
            <ActivityIndicator
              color={colors.signal}
              style={{ marginTop: 24 }}
            />
          ) : (
            <FlatList
              data={threads}
              keyExtractor={(t) => t.comment.id}
              contentContainerStyle={styles.list}
              keyboardShouldPersistTaps="handled"
              ListEmptyComponent={
                <Text style={styles.empty}>Be the first to comment.</Text>
              }
              renderItem={({ item: thread }) => (
                <View style={styles.thread}>
                  <CommentRow
                    comment={thread.comment}
                    isAuthor={thread.comment.userId === post?.author.id}
                    isMine={thread.comment.userId === user?.id}
                    likeCount={liked[thread.comment.id] ?? 0}
                    onLike={() =>
                      setLiked((prev) => ({
                        ...prev,
                        [thread.comment.id]: (prev[thread.comment.id] ?? 0) + 1,
                      }))
                    }
                    onReply={() => {
                      setReplyTo(thread.comment);
                      setDraft(`@${commentName(thread.comment)} `);
                    }}
                    onEdit={
                      updateComment
                        ? () => {
                            const next = draft.trim() || thread.comment.content;
                            void (async () => {
                              const out = await updateComment(
                                thread.comment.id,
                                next,
                              );
                              if (out.kind === 'ok') {
                                setItems((prev) =>
                                  prev.map((c) =>
                                    c.id === out.data.id ? out.data : c,
                                  ),
                                );
                              } else if (out.kind === 'rejected')
                                onSessionRejected();
                            })();
                          }
                        : undefined
                    }
                    onDelete={
                      deleteComment
                        ? () => {
                            void (async () => {
                              const out = await deleteComment(
                                thread.comment.id,
                              );
                              if (out.kind === 'ok') {
                                setItems((prev) =>
                                  prev.filter(
                                    (c) => c.id !== thread.comment.id,
                                  ),
                                );
                              } else if (out.kind === 'rejected')
                                onSessionRejected();
                            })();
                          }
                        : undefined
                    }
                  />
                  {thread.replies.map((reply) => (
                    <View key={reply.id} style={styles.replyWrap}>
                      <CommentRow
                        comment={reply}
                        isAuthor={reply.userId === post?.author.id}
                        isMine={reply.userId === user?.id}
                        nested
                        likeCount={liked[reply.id] ?? 0}
                        onLike={() =>
                          setLiked((prev) => ({
                            ...prev,
                            [reply.id]: (prev[reply.id] ?? 0) + 1,
                          }))
                        }
                        onReply={() => {
                          setReplyTo(reply);
                          setDraft(`@${commentName(reply)} `);
                        }}
                        onEdit={
                          updateComment
                            ? () => {
                                const next = draft.trim() || reply.content;
                                void (async () => {
                                  const out = await updateComment(
                                    reply.id,
                                    next,
                                  );
                                  if (out.kind === 'ok') {
                                    setItems((prev) =>
                                      prev.map((c) =>
                                        c.id === out.data.id ? out.data : c,
                                      ),
                                    );
                                  } else if (out.kind === 'rejected')
                                    onSessionRejected();
                                })();
                              }
                            : undefined
                        }
                        onDelete={
                          deleteComment
                            ? () => {
                                void (async () => {
                                  const out = await deleteComment(reply.id);
                                  if (out.kind === 'ok') {
                                    setItems((prev) =>
                                      prev.filter((c) => c.id !== reply.id),
                                    );
                                  } else if (out.kind === 'rejected')
                                    onSessionRejected();
                                })();
                              }
                            : undefined
                        }
                      />
                    </View>
                  ))}
                </View>
              )}
            />
          )}

          <View style={styles.composer}>
            {replyTo ? (
              <View style={styles.replyBar}>
                <Text style={styles.replyBarText}>
                  Replying to {commentName(replyTo)}
                </Text>
                <Pressable onPress={() => setReplyTo(null)}>
                  <Text style={styles.replyCancel}>Cancel</Text>
                </Pressable>
              </View>
            ) : null}
            <View style={styles.composerRow}>
              <AvatarCircle url={user?.avatarUrl} label={myLabel} size={34} />
              <View style={styles.inputPill}>
                <TextInput
                  style={styles.input}
                  placeholder="Write a comment..."
                  placeholderTextColor={colors.muted}
                  value={draft}
                  onChangeText={setDraft}
                  multiline
                />
                <View style={styles.inputIcons}>
                  <Ionicons
                    name="camera-outline"
                    size={18}
                    color={colors.muted}
                  />
                  <Ionicons
                    name="ellipsis-horizontal"
                    size={16}
                    color={colors.muted}
                  />
                  <View style={styles.gifBox}>
                    <Text style={styles.gifText}>GIF</Text>
                  </View>
                </View>
              </View>
              <Pressable
                onPress={() => {
                  void onSend();
                }}
                disabled={!draft.trim() || sending}
                style={[
                  styles.sendBtn,
                  (!draft.trim() || sending) && styles.sendBtnDisabled,
                ]}
                accessibilityRole="button"
                accessibilityLabel="Send comment"
              >
                {sending ? (
                  <ActivityIndicator color={colors.white} size="small" />
                ) : (
                  <Ionicons name="send" size={16} color={colors.white} />
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function CommentRow({
  comment,
  isAuthor,
  isMine,
  nested,
  likeCount,
  onLike,
  onReply,
  onEdit,
  onDelete,
}: {
  comment: PostComment;
  isAuthor: boolean;
  isMine?: boolean;
  nested?: boolean;
  likeCount: number;
  onLike: () => void;
  onReply: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
}): React.JSX.Element {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const name = commentName(comment);
  return (
    <View style={[styles.commentRow, nested && styles.commentRowNested]}>
      <AvatarCircle
        url={comment.avatarUrl}
        label={name}
        size={nested ? 28 : 36}
      />
      <View style={styles.commentMain}>
        <View style={styles.bubble}>
          <View style={styles.bubbleHeader}>
            <Text style={styles.commentName}>{name}</Text>
            <Text style={styles.commentTime}>
              · {formatRelativeTime(comment.createdAt)}
            </Text>
            {isAuthor ? (
              <View style={styles.authorBadge}>
                <Text style={styles.authorBadgeText}>Author</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.commentBody}>{comment.content}</Text>
        </View>
        <View style={styles.commentActions}>
          <Pressable
            onPress={onLike}
            style={styles.likeBtn}
            accessibilityRole="button"
          >
            <Ionicons name="thumbs-up" size={14} color={colors.messengerBlue} />
            <Text style={styles.likeCount}>{likeCount}</Text>
          </Pressable>
          <Pressable onPress={onReply} accessibilityRole="button">
            <Text style={styles.replyLink}>Reply</Text>
          </Pressable>
          {isMine && onEdit ? (
            <Pressable onPress={onEdit} accessibilityRole="button">
              <Text style={styles.replyLink}>Edit</Text>
            </Pressable>
          ) : null}
          {isMine && onDelete ? (
            <Pressable onPress={onDelete} accessibilityRole="button">
              <Text style={styles.replyLink}>Delete</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      justifyContent: 'flex-end',
    },
    dim: {
      flex: 1,
      backgroundColor: 'rgba(15, 23, 42, 0.35)',
    },
    sheet: {
      width: '100%',
      maxWidth: 720,
      alignSelf: 'center',
      backgroundColor: colors.surface,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      maxHeight: '82%',
      minHeight: '55%',
      paddingBottom: Platform.OS === 'ios' ? 18 : 12,
    },
    handle: {
      alignSelf: 'center',
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.grabber,
      marginTop: 8,
      marginBottom: 4,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: space.md,
      paddingVertical: 10,
    },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    title: {
      fontSize: 20,
      fontWeight: '800',
      color: colors.ink,
    },
    countPill: {
      backgroundColor: colors.surfaceInputAlt,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 3,
    },
    countText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.linkIndigo,
    },
    closeBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: colors.surfaceInput,
      alignItems: 'center',
      justifyContent: 'center',
    },
    list: {
      paddingHorizontal: space.md,
      paddingBottom: 12,
      gap: 14,
    },
    empty: {
      ...type.body,
      color: colors.muted,
      textAlign: 'center',
      marginTop: 32,
    },
    thread: { gap: 10 },
    commentRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
    },
    commentRowNested: {
      marginLeft: 28,
    },
    replyWrap: {
      marginTop: 2,
    },
    commentMain: { flex: 1 },
    bubble: {
      backgroundColor: colors.surfaceInput,
      borderRadius: 16,
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    bubbleHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 6,
      marginBottom: 4,
    },
    commentName: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.ink,
    },
    commentTime: {
      fontSize: 12,
      color: colors.muted,
    },
    authorBadge: {
      backgroundColor: colors.brandMuted,
      borderRadius: 999,
      paddingHorizontal: 8,
      paddingVertical: 2,
    },
    authorBadgeText: {
      fontSize: 10,
      fontWeight: '700',
      color: colors.white,
    },
    commentBody: {
      ...type.body,
      fontSize: 14,
      color: colors.textSecondary,
      lineHeight: 20,
    },
    commentActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
      marginTop: 6,
      paddingLeft: 4,
    },
    likeBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    likeCount: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.messengerBlue,
    },
    replyLink: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.slate,
    },
    composer: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.hairline,
      paddingHorizontal: space.md,
      paddingTop: 10,
    },
    replyBar: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginBottom: 8,
    },
    replyBarText: {
      ...type.caption,
      color: colors.slate,
    },
    replyCancel: {
      ...type.caption,
      color: colors.messengerBlue,
      fontWeight: '700',
    },
    composerRow: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: 8,
    },
    inputPill: {
      flex: 1,
      minHeight: 44,
      borderRadius: 22,
      backgroundColor: colors.surfaceInput,
      paddingLeft: 14,
      paddingRight: 10,
      paddingVertical: 8,
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: 8,
    },
    input: {
      flex: 1,
      ...type.body,
      fontSize: 14,
      color: colors.ink,
      maxHeight: 90,
      paddingTop: 0,
      paddingBottom: 0,
    },
    inputIcons: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingBottom: 2,
    },
    gifBox: {
      borderWidth: 1.5,
      borderColor: colors.muted,
      borderRadius: 4,
      paddingHorizontal: 4,
      paddingVertical: 1,
    },
    gifText: {
      fontSize: 9,
      fontWeight: '800',
      color: colors.muted,
    },
    sendBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: colors.brandNavy,
      alignItems: 'center',
      justifyContent: 'center',
    },
    sendBtnDisabled: {
      opacity: 0.45,
    },
  });
