import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import type {
  ChatUserPublic,
  ConversationSummary,
} from '../domain/conversation';
import { formatMessengerTime, storyLabel } from './feedFormat';
import { AvatarCircle } from './AvatarCircle';
import { AuthBrandMark } from './AuthBrandMark';
import { BottomNav } from './BottomNav';
import { useDeps } from './deps';
import { useAuthStore } from './useAuthStore';
import { space, type Palette } from '../theme/tokens';
import { useColors, useThemedStyles } from '../theme/useTheme';

function conversationTitle(
  item: ConversationSummary,
  myId: string | null,
): string {
  if (item.type === 'GROUP') return item.title?.trim() || 'Group';
  const peer = item.members.find((m) => m.userId !== myId)?.user;
  return peer?.displayName?.trim() || peer?.username || 'Chat';
}

function conversationAvatar(
  item: ConversationSummary,
  myId: string | null,
): string | null {
  if (item.type === 'GROUP') return null;
  return item.members.find((m) => m.userId !== myId)?.user.avatarUrl ?? null;
}

function peerFromConversation(
  item: ConversationSummary,
  myId: string | null,
): ChatUserPublic | null {
  if (item.type !== 'DIRECT') return null;
  return item.members.find((m) => m.userId !== myId)?.user ?? null;
}

function previewText(item: ConversationSummary): string {
  const last = item.lastMessage;
  if (!last) return 'No messages yet';
  if (last.kind === 'IMAGE') return 'Photo';
  if (last.kind === 'VIDEO') return 'Video';
  return last.body?.trim() || 'Message';
}

function StatusTick({
  unread,
  lastFromMe,
}: {
  unread: boolean;
  lastFromMe: boolean;
}): React.JSX.Element | null {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  if (unread) {
    return <View style={styles.unreadDot} />;
  }
  if (!lastFromMe) return null;
  return (
    <Ionicons
      name="checkmark-done"
      size={16}
      color={colors.messengerCheck}
      style={{ marginTop: 2 }}
    />
  );
}

export function MessengerListScreen(): React.JSX.Element {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const deps = useDeps();
  const router = useRouter();
  const me = useAuthStore(deps.authStore, (s) =>
    s.status === 'signedIn' ? s.user : null,
  );
  const myId = me?.id ?? null;
  const [items, setItems] = useState<ConversationSummary[]>([]);
  const [peers, setPeers] = useState<ChatUserPublic[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    const [listResult, peersResult] = await Promise.all([
      deps.listConversations({ q: query.trim() || undefined }),
      deps.listEligibleChatPeers(),
    ]);
    if (listResult.kind === 'ok') {
      setItems(listResult.data.items);
    } else if (listResult.kind === 'offline') {
      setError('Offline — pull to refresh when back online.');
    } else if (listResult.kind === 'rejected') {
      setError('Session expired.');
    } else {
      setError(listResult.message);
    }
    if (peersResult.kind === 'ok') setPeers(peersResult.data);
    setLoading(false);
  }, [deps, query]);

  // Also when coming back from a chat, and for messages that arrive here.
  useFocusEffect(
    useCallback(() => {
      const t = setTimeout(() => {
        void load();
      }, 0);
      const unsubscribe = deps.subscribeChatSocket({
        onMessageNew: () => void load(),
        onConversationRead: () => void load(),
        onReconnect: () => void load(),
      });
      return () => {
        clearTimeout(t);
        unsubscribe();
      };
    }, [deps, load]),
  );

  useEffect(() => {
    return deps.startMessengerSync();
  }, [deps]);

  const empty = !loading && items.length === 0;

  const stories = useMemo(() => {
    const fromPeers = peers.slice(0, 12);
    if (fromPeers.length > 0) return fromPeers;
    return items
      .map((c) => peerFromConversation(c, myId))
      .filter((p): p is ChatUserPublic => Boolean(p))
      .slice(0, 12);
  }, [peers, items, myId]);

  const header = (
    <View style={styles.header}>
      <AuthBrandMark size="header" />
      <View style={styles.searchRow}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search conversation"
          placeholderTextColor={colors.textHint}
          style={styles.search}
          returnKeyType="search"
        />
        <Ionicons name="search" size={20} color={colors.messengerBlue} />
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.stories}
      >
        <Pressable
          style={styles.storyItem}
          onPress={() => router.push('/stories/new')}
        >
          <View style={styles.storyAvatarWrap}>
            <AvatarCircle
              url={me?.avatarUrl}
              label={me?.displayName || me?.username || 'You'}
              size={58}
            />
            <View style={styles.storyPlus}>
              <Ionicons name="add" size={14} color={colors.white} />
            </View>
          </View>
          <Text style={styles.storyName} numberOfLines={1}>
            Your Story
          </Text>
        </Pressable>
        {stories.map((peer) => {
          const label = storyLabel(peer.displayName, peer.username);
          return (
            <Pressable
              key={peer.id}
              style={styles.storyItem}
              onPress={() => {
                void (async () => {
                  const created = await deps.createDirectChat(peer.id);
                  if (created.kind === 'ok') {
                    router.push(`/messenger/${created.data.id}`);
                  }
                })();
              }}
            >
              <View style={styles.storyAvatarWrap}>
                <AvatarCircle url={peer.avatarUrl} label={label} size={58} />
                <View style={styles.onlineDot} />
              </View>
              <Text style={styles.storyName} numberOfLines={1}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={styles.quickActions}>
        <Pressable onPress={() => router.push('/messenger/new')}>
          <Text style={styles.quickLink}>New chat</Text>
        </Pressable>
        <Text style={styles.quickSep}>·</Text>
        <Pressable onPress={() => router.push('/messenger/new-group')}>
          <Text style={styles.quickLink}>New group</Text>
        </Pressable>
      </View>
    </View>
  );

  return (
    <View style={styles.screen}>
      {loading && items.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.messengerBlue} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          ListHeaderComponent={header}
          contentContainerStyle={[styles.listContent, empty && styles.flexGrow]}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>No conversations yet</Text>
              <Text style={styles.emptyBody}>
                Start a chat with someone you follow (or who follows you).
              </Text>
              <Pressable
                style={styles.cta}
                onPress={() => router.push('/messenger/new')}
              >
                <Text style={styles.ctaText}>Start a chat</Text>
              </Pressable>
            </View>
          }
          renderItem={({ item }) => {
            const title = conversationTitle(item, myId);
            const unread = item.unreadCount > 0;
            const lastFromMe = Boolean(
              item.lastMessage && myId && item.lastMessage.senderId === myId,
            );
            return (
              <Pressable
                style={styles.card}
                onPress={() => router.push(`/messenger/${item.id}`)}
              >
                <View style={styles.cardAvatarWrap}>
                  <AvatarCircle
                    url={conversationAvatar(item, myId)}
                    label={title}
                    size={52}
                  />
                  <View style={styles.cardOnline} />
                </View>
                <View style={styles.cardBody}>
                  <View style={styles.cardTop}>
                    <Text
                      style={[
                        styles.cardTitle,
                        unread && styles.cardTitleUnread,
                      ]}
                      numberOfLines={1}
                    >
                      {title}
                    </Text>
                    <Text style={styles.cardTime}>
                      {formatMessengerTime(
                        item.lastMessage?.createdAt ?? item.updatedAt,
                      )}
                    </Text>
                  </View>
                  <View style={styles.cardBottom}>
                    <Text
                      style={[
                        styles.cardPreview,
                        unread && styles.cardPreviewUnread,
                      ]}
                      numberOfLines={1}
                    >
                      {previewText(item)}
                    </Text>
                    <StatusTick unread={unread} lastFromMe={lastFromMe} />
                  </View>
                </View>
              </Pressable>
            );
          }}
          onRefresh={() => {
            setLoading(true);
            void load();
          }}
          refreshing={loading}
        />
      )}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <BottomNav active="messenger" />
    </View>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.surface, paddingTop: 48 },
    flexGrow: { flexGrow: 1 },
    listContent: { paddingBottom: 12 },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    header: { paddingHorizontal: space.lg, paddingBottom: 4 },
    searchRow: {
      marginTop: 14,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: colors.messengerSearch,
      borderRadius: 14,
      paddingHorizontal: 14,
      paddingVertical: 12,
    },
    search: {
      flex: 1,
      fontSize: 15,
      color: colors.ink,
      padding: 0,
    },
    stories: {
      paddingTop: 18,
      paddingBottom: 6,
      gap: 14,
      paddingRight: 8,
    },
    storyItem: { width: 68, alignItems: 'center', gap: 6 },
    storyAvatarWrap: { position: 'relative' },
    storyPlus: {
      position: 'absolute',
      right: -1,
      bottom: -1,
      width: 20,
      height: 20,
      borderRadius: 10,
      backgroundColor: colors.messengerBlue,
      borderWidth: 2,
      borderColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    onlineDot: {
      position: 'absolute',
      right: 2,
      bottom: 2,
      width: 14,
      height: 14,
      borderRadius: 7,
      backgroundColor: colors.messengerOnline,
      borderWidth: 2,
      borderColor: colors.surface,
    },
    storyName: {
      fontSize: 11,
      color: colors.slate,
      textAlign: 'center',
      width: '100%',
    },
    quickActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingVertical: 8,
    },
    quickLink: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.messengerBlue,
    },
    quickSep: { color: colors.muted },
    card: {
      flexDirection: 'row',
      gap: 12,
      marginHorizontal: space.lg,
      marginBottom: 10,
      padding: 14,
      backgroundColor: colors.surface,
      borderRadius: 18,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.06,
      shadowRadius: 12,
      elevation: 2,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.cardBorder,
    },
    cardAvatarWrap: { position: 'relative' },
    cardOnline: {
      position: 'absolute',
      right: 0,
      bottom: 0,
      width: 13,
      height: 13,
      borderRadius: 7,
      backgroundColor: colors.messengerOnline,
      borderWidth: 2,
      borderColor: colors.surface,
    },
    cardBody: { flex: 1, justifyContent: 'center', gap: 4 },
    cardTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
    cardTitle: {
      flex: 1,
      fontSize: 16,
      fontWeight: '700',
      color: colors.ink,
    },
    cardTitleUnread: { fontWeight: '800' },
    cardTime: { fontSize: 12, color: colors.muted, fontWeight: '500' },
    cardBottom: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    cardPreview: {
      flex: 1,
      fontSize: 13,
      color: colors.textPreview,
      lineHeight: 18,
    },
    cardPreviewUnread: { color: colors.ink, fontWeight: '600' },
    unreadDot: {
      width: 10,
      height: 10,
      borderRadius: 5,
      backgroundColor: colors.messengerBlue,
    },
    empty: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: space.xl,
      gap: 8,
    },
    emptyTitle: { fontSize: 20, fontWeight: '700', color: colors.ink },
    emptyBody: {
      fontSize: 15,
      color: colors.muted,
      textAlign: 'center',
      lineHeight: 22,
    },
    cta: {
      marginTop: 12,
      backgroundColor: colors.messengerBlue,
      paddingHorizontal: 20,
      paddingVertical: 12,
      borderRadius: 14,
    },
    ctaText: { color: colors.white, fontWeight: '700', fontSize: 15 },
    error: {
      fontSize: 13,
      color: colors.fault,
      textAlign: 'center',
      padding: 8,
    },
  });
