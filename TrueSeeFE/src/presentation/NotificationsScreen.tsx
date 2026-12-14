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
import { Ionicons } from '@expo/vector-icons';
import type { NotificationItem } from '../domain/notification';
import type { AuthUser } from '../domain/auth';
import { space, type, type Palette } from '../theme/tokens';
import { useColors, useThemedStyles } from '../theme/useTheme';
import { AuthBrandMark } from './AuthBrandMark';
import { AvatarCircle } from './AvatarCircle';
import { BottomNav } from './BottomNav';
import { formatRelativeTime } from './feedFormat';

type Outcome<T> =
  | { kind: 'ok'; data: T }
  | { kind: 'rejected' }
  | { kind: 'offline' }
  | { kind: 'error'; message: string };

interface NotificationsScreenProps {
  user: AuthUser | null;
  listNotifications: (opts?: {
    cursor?: string;
    unreadOnly?: boolean;
  }) => Promise<
    Outcome<{
      items: NotificationItem[];
      nextCursor: string | null;
      unreadCount: number;
    }>
  >;
  markRead: (id: string) => Promise<Outcome<void>>;
  markAllRead: () => Promise<Outcome<void>>;
  followUser: (
    id: string,
  ) => Promise<
    | { kind: 'ok'; profile?: unknown; isFollowing?: boolean }
    | { kind: 'rejected' }
    | { kind: 'offline' }
    | { kind: 'error'; message: string }
  >;
}

type FilterKey = 'all' | 'unread';

function actorLabel(item: NotificationItem): string {
  return (
    item.actor.displayName?.trim() || item.actor.username?.trim() || 'Someone'
  );
}

function actionCopy(item: NotificationItem): string {
  const name = actorLabel(item);
  switch (item.type) {
    case 'LIKE':
      return `${name} liked your post.`;
    case 'COMMENT':
      return item.previewText
        ? `${name} commented: “${item.previewText}”`
        : `${name} commented on your post.`;
    case 'SHARE':
      return `${name} shared your post.`;
    case 'FOLLOW':
      return `${name} started following you.`;
    default:
      return `${name} interacted with you.`;
  }
}

function badgeFor(
  type: NotificationItem['type'],
  colors: Palette,
): {
  name: keyof typeof Ionicons.glyphMap;
  bg: string;
  color: string;
} {
  switch (type) {
    case 'LIKE':
      return { name: 'heart', bg: colors.red, color: colors.white };
    case 'COMMENT':
      return {
        name: 'chatbubble',
        bg: colors.messengerBlue,
        color: colors.white,
      };
    case 'SHARE':
      return { name: 'share-outline', bg: colors.sky, color: colors.white };
    case 'FOLLOW':
      return {
        name: 'person-add',
        bg: colors.messengerBlue,
        color: colors.white,
      };
    default:
      return {
        name: 'notifications',
        bg: colors.iconInactive,
        color: colors.white,
      };
  }
}

function NotificationCard({
  item,
  onPress,
  onFollow,
}: {
  item: NotificationItem;
  onPress: () => void;
  onFollow: () => void;
}): React.JSX.Element {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const badge = badgeFor(item.type, colors);
  const unread = item.readAt == null;
  const showFollow =
    item.type === 'FOLLOW' && item.actor.isFollowedByMe === false;

  return (
    <Pressable onPress={onPress} style={styles.card} accessibilityRole="button">
      <View style={styles.avatarWrap}>
        <AvatarCircle
          url={item.actor.avatarUrl}
          label={actorLabel(item)}
          size={48}
        />
        <View style={[styles.badge, { backgroundColor: badge.bg }]}>
          <Ionicons name={badge.name} size={11} color={badge.color} />
        </View>
      </View>

      <View style={styles.cardBody}>
        <Text style={styles.cardText}>{actionCopy(item)}</Text>
        <Text style={styles.cardTime}>
          {formatRelativeTime(item.createdAt)}
        </Text>
      </View>

      {item.postThumbnailUrl ? (
        <Image source={{ uri: item.postThumbnailUrl }} style={styles.thumb} />
      ) : null}

      {showFollow ? (
        <Pressable
          onPress={(e) => {
            e.stopPropagation?.();
            onFollow();
          }}
          style={styles.followBtn}
          accessibilityRole="button"
        >
          <Text style={styles.followBtnText}>+ Follow</Text>
        </Pressable>
      ) : item.type !== 'FOLLOW' ? (
        <Ionicons
          name="chevron-forward"
          size={18}
          color={colors.iconInactive}
        />
      ) : null}

      {unread ? <View style={styles.unreadDot} /> : null}
    </Pressable>
  );
}

export function NotificationsScreen({
  user,
  listNotifications,
  markRead,
  markAllRead,
  followUser,
}: NotificationsScreenProps): React.JSX.Element {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const [filter, setFilter] = useState<FilterKey>('all');
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setError(null);
    setLoading(true);
    const outcome = await listNotifications({
      unreadOnly: filter === 'unread',
    });
    setLoading(false);
    if (outcome.kind === 'rejected') {
      router.replace('/login');
      return;
    }
    if (outcome.kind !== 'ok') {
      setError(
        outcome.kind === 'offline'
          ? 'You appear offline. Try again.'
          : outcome.message,
      );
      return;
    }
    setUnreadCount(outcome.data.unreadCount);
    setCursor(outcome.data.nextCursor);
    setItems(outcome.data.items);
  }, [filter, listNotifications, router]);

  const loadMore = useCallback(async () => {
    if (!cursor) return;
    const outcome = await listNotifications({
      unreadOnly: filter === 'unread',
      cursor,
    });
    if (outcome.kind !== 'ok') return;
    setCursor(outcome.data.nextCursor);
    setItems((prev) => [...prev, ...outcome.data.items]);
  }, [cursor, filter, listNotifications]);

  useEffect(() => {
    const t = setTimeout(() => {
      void refresh();
    }, 0);
    return () => clearTimeout(t);
  }, [refresh]);

  const newItems = useMemo(
    () => items.filter((i) => i.readAt == null),
    [items],
  );
  const earlierItems = useMemo(
    () => items.filter((i) => i.readAt != null),
    [items],
  );

  const openItem = async (item: NotificationItem): Promise<void> => {
    if (item.readAt == null) {
      await markRead(item.id);
      setItems((prev) =>
        prev.map((n) =>
          n.id === item.id ? { ...n, readAt: new Date().toISOString() } : n,
        ),
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    }
    if (item.type === 'FOLLOW') {
      router.push(`/users/${item.actor.id}`);
      return;
    }
    if (item.postId) {
      router.push(`/posts/${item.postId}`);
    }
  };

  const sections = useMemo(() => {
    const rows: Array<
      | { kind: 'header'; key: string; title: string; subtitle: string }
      | { kind: 'item'; key: string; item: NotificationItem }
      | { kind: 'empty'; key: string; text: string }
    > = [];
    if (newItems.length > 0) {
      rows.push({
        kind: 'header',
        key: 'h-new',
        title: 'NEW',
        subtitle: `${newItems.length} UPDATE${newItems.length === 1 ? '' : 'S'}`,
      });
      for (const item of newItems) {
        rows.push({ kind: 'item', key: item.id, item });
      }
    }
    if (earlierItems.length > 0) {
      rows.push({
        kind: 'header',
        key: 'h-earlier',
        title: 'EARLIER',
        subtitle: 'PAST ACTIVITY',
      });
      for (const item of earlierItems) {
        rows.push({ kind: 'item', key: item.id, item });
      }
    }
    if (rows.length === 0 && !loading) {
      rows.push({
        kind: 'empty',
        key: 'empty',
        text:
          filter === 'unread'
            ? 'No unread notifications.'
            : 'No notifications yet.',
      });
    }
    return rows;
  }, [earlierItems, filter, loading, newItems]);

  return (
    <View style={styles.screen}>
      <View style={styles.topBar}>
        <AuthBrandMark size="header" />
        <View style={styles.topActions}>
          <Pressable style={styles.iconBtn} accessibilityRole="button">
            <Ionicons name="search" size={18} color={colors.ink} />
          </Pressable>
          <Pressable style={styles.iconBtn} accessibilityRole="button">
            <Ionicons name="options-outline" size={18} color={colors.ink} />
          </Pressable>
          <AvatarCircle
            url={user?.avatarUrl}
            label={user?.displayName ?? user?.username ?? 'You'}
            size={34}
          />
        </View>
      </View>

      <View style={styles.titleRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Notifications</Text>
        </View>
        <Pressable
          style={styles.iconBtn}
          onPress={() => {
            void markAllRead().then((res) => {
              if (res.kind === 'ok') {
                setItems((prev) =>
                  prev.map((n) => ({
                    ...n,
                    readAt: n.readAt ?? new Date().toISOString(),
                  })),
                );
                setUnreadCount(0);
              }
            });
          }}
          accessibilityRole="button"
          accessibilityLabel="Mark all as read"
        >
          <Ionicons name="checkmark-done" size={18} color={colors.ink} />
        </Pressable>
        <Pressable style={styles.iconBtn} accessibilityRole="button">
          <Ionicons name="ellipsis-horizontal" size={18} color={colors.ink} />
        </Pressable>
      </View>

      <View style={styles.filters}>
        <Pressable
          onPress={() => setFilter('all')}
          style={[styles.chip, filter === 'all' && styles.chipActive]}
        >
          <Text
            style={[styles.chipText, filter === 'all' && styles.chipTextActive]}
          >
            All ({items.length || unreadCount})
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setFilter('unread')}
          style={[styles.chip, filter === 'unread' && styles.chipActive]}
        >
          <Text
            style={[
              styles.chipText,
              filter === 'unread' && styles.chipTextActive,
            ]}
          >
            Unread
          </Text>
          {unreadCount > 0 ? <View style={styles.chipDot} /> : null}
        </Pressable>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {loading && items.length === 0 ? (
        <ActivityIndicator
          color={colors.authCyanDeep}
          style={{ marginTop: 24 }}
        />
      ) : (
        <FlatList
          data={sections}
          keyExtractor={(row) => row.key}
          contentContainerStyle={styles.list}
          onEndReachedThreshold={0.35}
          onEndReached={() => {
            void loadMore();
          }}
          renderItem={({ item: row }) => {
            if (row.kind === 'header') {
              return (
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>{row.title}</Text>
                  <Text style={styles.sectionSub}>{row.subtitle}</Text>
                </View>
              );
            }
            if (row.kind === 'empty') {
              return <Text style={styles.empty}>{row.text}</Text>;
            }
            return (
              <NotificationCard
                item={row.item}
                onPress={() => {
                  void openItem(row.item);
                }}
                onFollow={() => {
                  void followUser(row.item.actor.id).then((res) => {
                    if (res.kind === 'ok') {
                      setItems((prev) =>
                        prev.map((n) =>
                          n.id === row.item.id
                            ? {
                                ...n,
                                actor: { ...n.actor, isFollowedByMe: true },
                              }
                            : n,
                        ),
                      );
                    }
                  });
                }}
              />
            );
          }}
        />
      )}

      <BottomNav active="notifications" />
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
      paddingBottom: 8,
    },
    topActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    iconBtn: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: space.md,
      gap: 8,
      marginBottom: 12,
    },
    title: {
      fontSize: 28,
      fontWeight: '800',
      color: colors.ink,
      letterSpacing: -0.4,
    },
    filters: {
      flexDirection: 'row',
      gap: 8,
      paddingHorizontal: space.md,
      marginBottom: 8,
    },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 18,
      backgroundColor: colors.chip,
    },
    chipActive: { backgroundColor: colors.chipActive },
    chipText: { ...type.caption, fontWeight: '700', color: colors.slate },
    chipTextActive: { color: colors.white },
    chipDot: {
      width: 7,
      height: 7,
      borderRadius: 4,
      backgroundColor: colors.messengerBlue,
    },
    list: { paddingHorizontal: space.md, paddingBottom: 120, gap: 10 },
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginTop: 8,
      marginBottom: 2,
    },
    sectionTitle: {
      fontSize: 12,
      fontWeight: '800',
      letterSpacing: 1,
      color: colors.ink,
    },
    sectionSub: { fontSize: 11, fontWeight: '600', color: colors.muted },
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: colors.surface,
      borderRadius: 16,
      padding: 12,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 8,
      elevation: 1,
    },
    avatarWrap: { width: 48, height: 48 },
    badge: {
      position: 'absolute',
      right: -2,
      bottom: -2,
      width: 20,
      height: 20,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 2,
      borderColor: colors.surface,
    },
    cardBody: { flex: 1, gap: 4 },
    cardText: { ...type.body, color: colors.ink, fontSize: 14, lineHeight: 19 },
    cardTime: { ...type.caption, color: colors.muted, fontSize: 12 },
    thumb: {
      width: 44,
      height: 44,
      borderRadius: 8,
      backgroundColor: colors.thumbFill,
    },
    followBtn: {
      backgroundColor: colors.buttonSoftAlt,
      paddingHorizontal: 10,
      paddingVertical: 8,
      borderRadius: 10,
    },
    followBtnText: {
      color: colors.brandNavyText,
      fontWeight: '700',
      fontSize: 12,
    },
    unreadDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: colors.messengerBlue,
      marginLeft: 2,
    },
    empty: {
      ...type.body,
      color: colors.muted,
      textAlign: 'center',
      marginTop: 40,
    },
    error: {
      ...type.caption,
      color: colors.fault,
      backgroundColor: colors.faultSoft,
      marginHorizontal: space.md,
      marginBottom: 8,
      padding: space.sm,
      borderRadius: 8,
    },
  });
