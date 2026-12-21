import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { callNote, type CallRecord } from '../domain/call';
import type { ConversationSummary } from '../domain/conversation';
import type { ChatMessage } from '../domain/message';
import type { SendOutcome } from '../application/messengerThread';
import { formatMessageClock } from './feedFormat';
import { buildThreadRows, type ThreadRow } from './threadRows';
import { CALLS_SUPPORTED } from './callSupport';
import { isSendKey } from './enterToSend';
import { AvatarCircle } from './AvatarCircle';
import { useDeps } from './deps';
import { useAuthStore } from './useAuthStore';
import { type Palette } from '../theme/tokens';
import { useColors, useThemedStyles } from '../theme/useTheme';
import { goBack } from './goBack';

function statusLabel(message: ChatMessage): string {
  switch (message.localStatus) {
    case 'sending':
      return 'Sending…';
    case 'failed':
      return 'Failed';
    case 'delivered':
      return 'Delivered';
    case 'read': {
      const n = message.read?.readCount ?? 0;
      const m = message.read?.eligibleMemberCount ?? 0;
      if (m > 1) return `Read by ${n} of ${m}`;
      return 'Read';
    }
    default:
      return 'Sent';
  }
}

export function ChatThreadScreen({
  conversationId,
}: {
  conversationId: string;
}): React.JSX.Element {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const deps = useDeps();
  const router = useRouter();
  const myId = useAuthStore(deps.authStore, (s) =>
    s.status === 'signedIn' ? (s.user?.id ?? null) : null,
  );
  const [conversation, setConversation] = useState<ConversationSummary | null>(
    null,
  );
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [calls, setCalls] = useState<CallRecord[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const peer = useMemo(() => {
    if (!conversation || conversation.type !== 'DIRECT') return null;
    return conversation.members.find((m) => m.userId !== myId)?.user ?? null;
  }, [conversation, myId]);

  const title = useMemo(() => {
    if (!conversation) return 'Chat';
    if (conversation.type === 'GROUP') return conversation.title || 'Group';
    return peer?.displayName || peer?.username || 'Chat';
  }, [conversation, peer]);

  const headerAvatar = peer?.avatarUrl ?? null;
  const rows = useMemo(
    () => buildThreadRows(messages, calls),
    [messages, calls],
  );
  const isDirect = conversation?.type === 'DIRECT';

  // Stay at the newest entry unless the user scrolled up to read older ones.
  const listRef = useRef<FlatList<ThreadRow>>(null);
  const followEnd = useRef(true);
  const scrollToNewest = useCallback(() => {
    if (followEnd.current) listRef.current?.scrollToEnd({ animated: false });
  }, []);
  const onScrollSettled = useCallback(
    ({ nativeEvent: e }: NativeSyntheticEvent<NativeScrollEvent>) => {
      followEnd.current =
        e.contentSize.height - e.layoutMeasurement.height - e.contentOffset.y <
        80;
    },
    [],
  );

  const mergeMessage = useCallback((incoming: ChatMessage) => {
    setMessages((prev) => {
      const byClient = prev.findIndex(
        (m) => m.clientMessageId === incoming.clientMessageId,
      );
      if (byClient >= 0) {
        const next = [...prev];
        next[byClient] = { ...next[byClient], ...incoming };
        return next;
      }
      if (prev.some((m) => m.id === incoming.id)) {
        return prev.map((m) =>
          m.id === incoming.id ? { ...m, ...incoming } : m,
        );
      }
      return [...prev, incoming];
    });
  }, []);

  const mergeCall = useCallback((incoming: CallRecord) => {
    setCalls((prev) => [
      incoming,
      ...prev.filter((call) => call.id !== incoming.id),
    ]);
  }, []);

  // The open chat needs no notifications.
  const { push } = deps;
  useFocusEffect(
    useCallback(() => {
      push.setActiveConversation(conversationId);
      return () => push.setActiveConversation(null);
    }, [conversationId, push]),
  );

  const refreshCalls = useCallback(async () => {
    if (!isDirect) return;
    const result = await deps.listCalls({ conversationId });
    if (result.kind === 'ok') setCalls(result.data.items);
  }, [conversationId, deps, isDirect]);

  useEffect(() => {
    const timer = setTimeout(() => void refreshCalls(), 0);
    return () => clearTimeout(timer);
  }, [refreshCalls]);

  /** A chat in a hidden browser tab is open, but nobody is reading it. */
  const markRead = useCallback(async () => {
    if (AppState.currentState === 'background') return;
    await deps.markConversationRead(conversationId);
  }, [conversationId, deps]);

  // Whatever arrived while the app was in the background or disconnected.
  useEffect(() => {
    const refresh = (): void => {
      void refreshCalls();
      void deps.loadMessages(conversationId).then((result) => {
        if (result.kind !== 'ok') return;
        result.data.forEach(mergeMessage);
        void markRead();
      });
    };
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    const unsubscribe = deps.subscribeChatSocket({ onReconnect: refresh });
    return () => {
      sub.remove();
      unsubscribe();
    };
  }, [conversationId, deps, markRead, mergeMessage, refreshCalls]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      const conv = await deps.getConversation(conversationId);
      if (cancelled) return;
      if (conv.kind === 'ok') setConversation(conv.data);
      await markRead();
      const hist = await deps.loadMessages(conversationId);
      if (cancelled) return;
      if (hist.kind === 'ok' || hist.kind === 'offline') {
        setMessages(hist.data);
      } else if (hist.kind === 'error') {
        setError(hist.message);
      }
      deps.joinChatConversation(conversationId);
      setLoading(false);
    })();
    const unsubscribe = deps.subscribeChatSocket({
      onMessageNew: (message) => {
        if (message.conversationId !== conversationId) return;
        mergeMessage({
          ...message,
          localStatus:
            message.senderId === myId
              ? (message.localStatus ?? 'sent')
              : undefined,
        });
        if (message.senderId !== myId) {
          void deps.ackMessageDelivered(message.id);
          void markRead();
        }
      },
      onMessageSent: (message) => {
        if (message.conversationId === conversationId) {
          mergeMessage({ ...message, localStatus: 'sent' });
        }
      },
      onCallEnded: (call) => {
        if (call.conversationId === conversationId) mergeCall(call);
      },
      onCallRejected: (call) => {
        if (call.conversationId === conversationId) mergeCall(call);
      },
      onReceipt: (payload) => {
        if (payload.conversationId !== conversationId) return;
        setMessages((prev) =>
          prev.map((m) => {
            if (m.id !== payload.messageId) return m;
            if (payload.type === 'delivered') {
              return {
                ...m,
                localStatus: m.localStatus === 'read' ? 'read' : 'delivered',
              };
            }
            return { ...m, localStatus: 'read' };
          }),
        );
      },
    });
    return () => {
      cancelled = true;
      unsubscribe();
      deps.leaveChatConversation(conversationId);
    };
  }, [conversationId, deps, markRead, mergeCall, mergeMessage, myId]);

  // Messages sent or abandoned by background sync while this screen is open.
  useEffect(() => {
    return deps.onQueuedMessageSettled((event) => {
      if (event.kind === 'sent') {
        if (event.message.conversationId === conversationId) {
          mergeMessage(event.message);
        }
        return;
      }
      if (event.conversationId !== conversationId) return;
      setMessages((prev) =>
        prev.map((m) =>
          m.clientMessageId === event.clientMessageId
            ? { ...m, localStatus: 'failed' }
            : m,
        ),
      );
    });
  }, [conversationId, deps, mergeMessage]);

  function showSendResult(result: SendOutcome): void {
    if (result.kind === 'ok' || result.kind === 'queued') {
      followEnd.current = true;
      mergeMessage(result.data);
      return;
    }
    if (result.kind === 'error') {
      if (result.data) mergeMessage(result.data);
      setError(result.message);
      return;
    }
    setError('Send failed');
  }

  async function onRetry(message: ChatMessage): Promise<void> {
    mergeMessage({ ...message, localStatus: 'sending' });
    showSendResult(await deps.retryChatMessage(message));
  }

  async function onSend(): Promise<void> {
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    setDraft('');
    const result = await deps.sendChatText(conversationId, text);
    setSending(false);
    showSendResult(result);
  }

  async function onThumbsUp(): Promise<void> {
    setSending(true);
    const result = await deps.sendChatText(conversationId, '👍');
    setSending(false);
    showSendResult(result);
  }

  async function onAttachImage(): Promise<void> {
    const built = await deps.pickChatImage();
    if (built.kind === 'cancelled') return;
    if (built.kind === 'error') {
      setError(built.message);
      return;
    }
    setSending(true);
    const result = await deps.sendChatMedia(conversationId, built.input);
    setSending(false);
    showSendResult(result);
  }

  async function onAttachVideo(): Promise<void> {
    const built = await deps.pickChatVideo();
    if (built.kind === 'cancelled') return;
    if (built.kind === 'too_long') {
      setError('Videos must be 30 seconds or less.');
      return;
    }
    if (built.kind === 'error') {
      setError(built.message);
      return;
    }
    setSending(true);
    const result = await deps.sendChatMedia(conversationId, built.input);
    setSending(false);
    showSendResult(result);
  }

  const hasDraft = draft.trim().length > 0;
  const lastMine = [...messages].reverse().find((m) => m.senderId === myId);

  async function startCall(mediaType: 'VOICE' | 'VIDEO') {
    if (conversation?.type !== 'DIRECT') return;
    setSending(true);
    setError(null);
    const result = await deps.startCall(conversationId, mediaType);
    setSending(false);
    if (result.kind !== 'ok') {
      setError(
        result.kind === 'error'
          ? result.message
          : result.kind === 'offline'
            ? 'Offline — calling needs a connection.'
            : 'Could not start call',
      );
      return;
    }
    const peerLabel = peer?.displayName?.trim() || peer?.username || 'Peer';
    router.push({
      pathname: '/call/[id]',
      params: {
        id: result.data.call.id,
        token: result.data.token,
        url: result.data.livekitUrl,
        media: mediaType,
        peer: encodeURIComponent(peerLabel),
        role: 'caller',
      },
    });
  }

  function openCallHistory() {
    if (conversation?.type !== 'DIRECT') return;
    router.push({
      pathname: '/calls',
      params: { conversationId },
    });
  }

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable
          onPress={() => goBack(router, '/messenger')}
          hitSlop={12}
          style={styles.backBtn}
        >
          <Ionicons
            name="chevron-back"
            size={28}
            color={colors.messengerBlue}
          />
        </Pressable>
        <View style={styles.headerIdentity}>
          <View style={styles.headerAvatarWrap}>
            <AvatarCircle url={headerAvatar} label={title} size={40} />
            <View style={styles.headerOnline} />
          </View>
          <View style={styles.headerText}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {title}
            </Text>
            <Text style={styles.headerSub}>
              {conversation?.type === 'GROUP'
                ? `${conversation.members.filter((m) => !m.leftAt).length} members`
                : 'Active now'}
            </Text>
          </View>
        </View>
        <View style={styles.headerActions}>
          {conversation?.type === 'DIRECT' ? (
            <>
              <Pressable
                hitSlop={10}
                accessibilityLabel="Call history"
                onPress={openCallHistory}
              >
                <Ionicons
                  name="time-outline"
                  size={22}
                  color={colors.messengerBlue}
                />
              </Pressable>
              <Pressable
                hitSlop={10}
                accessibilityLabel="Voice call"
                disabled={sending || !CALLS_SUPPORTED}
                style={CALLS_SUPPORTED ? null : styles.unavailable}
                onPress={() => void startCall('VOICE')}
              >
                <Ionicons name="call" size={22} color={colors.messengerBlue} />
              </Pressable>
              <Pressable
                hitSlop={10}
                accessibilityLabel="Video call"
                disabled={sending || !CALLS_SUPPORTED}
                style={CALLS_SUPPORTED ? null : styles.unavailable}
                onPress={() => void startCall('VIDEO')}
              >
                <Ionicons
                  name="videocam"
                  size={24}
                  color={colors.messengerBlue}
                />
              </Pressable>
            </>
          ) : null}
        </View>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.messengerBlue} />
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={rows}
          onContentSizeChange={scrollToNewest}
          onLayout={scrollToNewest}
          onScrollBeginDrag={() => {
            followEnd.current = false;
          }}
          onScrollEndDrag={onScrollSettled}
          onMomentumScrollEnd={onScrollSettled}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => {
            if (item.kind === 'day') {
              return (
                <View style={styles.dayWrap}>
                  <View style={styles.dayPill}>
                    <Text style={styles.dayPillText}>{item.label}</Text>
                  </View>
                </View>
              );
            }
            if (item.kind === 'call') {
              const { call } = item;
              const mine = call.callerId === myId;
              const note = callNote(call, myId);
              return (
                <View
                  style={[
                    styles.bubbleRow,
                    mine ? styles.mineRow : styles.theirsRow,
                  ]}
                >
                  {!mine ? (
                    <View style={styles.sideAvatar}>
                      <AvatarCircle
                        url={peer?.avatarUrl}
                        label={title}
                        size={28}
                      />
                    </View>
                  ) : null}
                  <Pressable
                    style={styles.callCard}
                    disabled={sending || !CALLS_SUPPORTED}
                    onPress={() => void startCall(call.mediaType)}
                    accessibilityRole="button"
                    accessibilityLabel={`${note.title}, ${note.detail}`}
                    accessibilityHint={
                      CALLS_SUPPORTED ? 'Calls again' : undefined
                    }
                  >
                    <View
                      style={[
                        styles.callIcon,
                        note.missed && styles.callIconMissed,
                      ]}
                    >
                      <Ionicons
                        name={call.mediaType === 'VIDEO' ? 'videocam' : 'call'}
                        size={18}
                        color={
                          note.missed ? colors.white : colors.messengerBlue
                        }
                      />
                    </View>
                    <View style={styles.callText}>
                      <Text
                        style={[
                          styles.callTitle,
                          note.missed && styles.callTitleMissed,
                        ]}
                      >
                        {note.title}
                      </Text>
                      <Text style={styles.callDetail}>
                        {`${note.detail} · ${formatMessageClock(call.createdAt)}`}
                      </Text>
                    </View>
                  </Pressable>
                </View>
              );
            }
            const { message, showAvatar } = item;
            const mine = message.senderId === myId;
            return (
              <View
                style={[
                  styles.bubbleRow,
                  mine ? styles.mineRow : styles.theirsRow,
                ]}
              >
                {!mine ? (
                  <View style={styles.sideAvatar}>
                    {showAvatar ? (
                      <AvatarCircle
                        url={message.sender?.avatarUrl ?? peer?.avatarUrl}
                        label={
                          message.sender?.displayName ||
                          message.sender?.username ||
                          title
                        }
                        size={28}
                      />
                    ) : (
                      <View style={{ width: 28 }} />
                    )}
                  </View>
                ) : null}
                <Pressable
                  style={styles.bubbleCol}
                  disabled={!(mine && message.localStatus === 'failed')}
                  onPress={() => void onRetry(message)}
                  accessibilityHint={
                    mine && message.localStatus === 'failed'
                      ? 'Sends this message again'
                      : undefined
                  }
                >
                  <View
                    style={[
                      styles.bubble,
                      mine ? styles.mine : styles.theirs,
                      message.kind === 'IMAGE' && styles.mediaBubble,
                    ]}
                  >
                    {message.kind === 'IMAGE' && message.media[0] ? (
                      <Image
                        source={{ uri: message.media[0].secureUrl }}
                        style={styles.media}
                      />
                    ) : null}
                    {message.kind === 'VIDEO' && message.media[0] ? (
                      <Text style={mine ? styles.mineText : styles.theirsText}>
                        Video ·{' '}
                        {Math.round(message.media[0].durationSeconds ?? 0)}s
                      </Text>
                    ) : null}
                    {message.body ? (
                      <Text style={mine ? styles.mineText : styles.theirsText}>
                        {message.body}
                      </Text>
                    ) : null}
                  </View>
                  {mine ? (
                    <Text style={styles.timeMine}>
                      {formatMessageClock(message.createdAt)}
                    </Text>
                  ) : null}
                </Pressable>
              </View>
            );
          }}
          ListFooterComponent={
            lastMine ? (
              <View style={styles.footerStatus}>
                <Ionicons
                  name={
                    lastMine.localStatus === 'read' ||
                    lastMine.localStatus === 'delivered'
                      ? 'checkmark-circle'
                      : 'checkmark-circle-outline'
                  }
                  size={14}
                  color={colors.messengerCheckMuted}
                />
                <Text
                  style={styles.footerStatusText}
                  onPress={
                    lastMine.localStatus === 'failed'
                      ? () => void onRetry(lastMine)
                      : undefined
                  }
                >
                  {statusLabel(lastMine)}
                </Text>
              </View>
            ) : (
              <View />
            )
          }
        />
      )}

      {error ? (
        <Pressable onPress={() => setError(null)}>
          <Text style={styles.error}>{error}</Text>
        </Pressable>
      ) : null}

      <View style={styles.composer}>
        <Pressable onPress={() => void onAttachImage()} hitSlop={8}>
          <Ionicons name="image" size={24} color={colors.messengerBlue} />
        </Pressable>
        <Pressable onPress={() => void onAttachVideo()} hitSlop={8}>
          <Ionicons name="camera" size={24} color={colors.messengerBlue} />
        </Pressable>
        <View style={styles.inputWrap}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Message..."
            placeholderTextColor={colors.textPlaceholder}
            style={styles.input}
            multiline
            onKeyPress={(event) => {
              if (isSendKey(event)) void onSend();
            }}
          />
          <Pressable hitSlop={8} accessibilityLabel="Emoji">
            <Ionicons
              name="happy-outline"
              size={22}
              color={colors.messengerBlue}
            />
          </Pressable>
        </View>
        {hasDraft ? (
          <Pressable
            onPress={() => void onSend()}
            disabled={sending}
            accessibilityRole="button"
            accessibilityLabel="Send message"
            style={[styles.sendBtn, sending && styles.sendDisabled]}
          >
            <Ionicons name="send" size={18} color={colors.white} />
          </Pressable>
        ) : (
          <Pressable
            onPress={() => void onThumbsUp()}
            hitSlop={8}
            disabled={sending}
            accessibilityRole="button"
            accessibilityLabel="Send a thumbs up"
          >
            <Ionicons name="thumbs-up" size={26} color={colors.messengerBlue} />
          </Pressable>
        )}
      </View>
    </View>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.messengerThreadBg,
      paddingTop: 44,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
      paddingBottom: 10,
      backgroundColor: colors.surface,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.dividerAlt,
    },
    backBtn: { padding: 4 },
    headerIdentity: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      minWidth: 0,
    },
    headerAvatarWrap: { position: 'relative' },
    headerOnline: {
      position: 'absolute',
      right: -1,
      bottom: -1,
      width: 12,
      height: 12,
      borderRadius: 6,
      backgroundColor: colors.messengerOnline,
      borderWidth: 2,
      borderColor: colors.surface,
    },
    headerText: { flex: 1, minWidth: 0 },
    headerTitle: { fontSize: 16, fontWeight: '700', color: colors.ink },
    headerSub: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.messengerOnline,
      marginTop: 1,
    },
    headerActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 16,
      paddingRight: 8,
    },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    list: { paddingHorizontal: 12, paddingTop: 12, paddingBottom: 16 },
    dayWrap: { alignItems: 'center', marginVertical: 12 },
    dayPill: {
      backgroundColor: colors.bubbleSoft,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 14,
    },
    dayPillText: {
      color: colors.messengerBlueDeep,
      fontSize: 12,
      fontWeight: '600',
    },
    bubbleRow: {
      flexDirection: 'row',
      marginBottom: 8,
      maxWidth: '100%',
      gap: 8,
    },
    mineRow: { justifyContent: 'flex-end' },
    theirsRow: { justifyContent: 'flex-start' },
    sideAvatar: { width: 28, justifyContent: 'flex-end' },
    bubbleCol: { maxWidth: '78%' },
    bubble: {
      borderRadius: 18,
      paddingHorizontal: 14,
      paddingVertical: 10,
    },
    mediaBubble: {
      padding: 4,
      backgroundColor: colors.surface,
    },
    mine: {
      backgroundColor: colors.messengerBubble,
      borderBottomRightRadius: 6,
      alignSelf: 'flex-end',
    },
    theirs: {
      backgroundColor: colors.surface,
      borderBottomLeftRadius: 6,
      alignSelf: 'flex-start',
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.04,
      shadowRadius: 3,
      elevation: 1,
    },
    mineText: { fontSize: 15, lineHeight: 21, color: colors.white },
    theirsText: { fontSize: 15, lineHeight: 21, color: colors.textPrimary },
    timeMine: {
      alignSelf: 'flex-end',
      marginTop: 4,
      fontSize: 11,
      color: colors.textHint,
    },
    unavailable: { display: 'none' },
    callCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      maxWidth: '78%',
      minHeight: 48,
      borderRadius: 18,
      paddingHorizontal: 12,
      paddingVertical: 10,
      backgroundColor: colors.surface,
    },
    callIcon: {
      width: 34,
      height: 34,
      borderRadius: 17,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.bubbleSoft,
    },
    callIconMissed: { backgroundColor: colors.fault },
    callText: { flexShrink: 1 },
    callTitle: { fontSize: 15, fontWeight: '600', color: colors.textPrimary },
    callTitleMissed: { color: colors.fault },
    callDetail: { fontSize: 12, color: colors.textHint, marginTop: 2 },
    media: { width: 200, height: 150, borderRadius: 14 },
    footerStatus: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-end',
      gap: 4,
      paddingRight: 4,
      marginTop: 4,
    },
    footerStatusText: {
      fontSize: 12,
      color: colors.textHint,
      fontWeight: '500',
    },
    composer: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
      backgroundColor: colors.surface,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.dividerAlt,
    },
    inputWrap: {
      flex: 1,
      minHeight: 42,
      maxHeight: 120,
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: 8,
      backgroundColor: colors.messengerSearch,
      borderRadius: 22,
      paddingHorizontal: 14,
      paddingVertical: 8,
    },
    input: {
      flex: 1,
      fontSize: 15,
      color: colors.ink,
      padding: 0,
      maxHeight: 100,
    },
    sendBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: colors.messengerBlue,
      alignItems: 'center',
      justifyContent: 'center',
    },
    sendDisabled: { opacity: 0.45 },
    error: {
      fontSize: 13,
      color: colors.fault,
      textAlign: 'center',
      padding: 8,
      backgroundColor: colors.faultSoft,
    },
  });
