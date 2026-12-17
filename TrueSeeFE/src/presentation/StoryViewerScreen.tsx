import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import {
  STORY_LIKE,
  STORY_QUICK_REACTIONS,
  firstStoryIndex,
  nextPosition,
  previousPosition,
  storyCoverUrl,
  type Story,
  type StoryGroup,
  type StoryPosition,
} from '../domain/story';
// Always on top of a photo, so it looks the same in light and dark mode.
import { lightColors as colors, type } from '../theme/tokens';
import { AvatarCircle } from './AvatarCircle';
import { StoryMedia } from './StoryMedia';
import { useDeps } from './deps';
import { formatCount, formatRelativeTime } from './feedFormat';
import { useAuthStore } from './useAuthStore';

const NOTICE_MS = 1_800;

function startPosition(
  groups: StoryGroup[],
  userId: string,
): StoryPosition | null {
  const index = groups.findIndex((g) => g.author.id === userId);
  const group = groups[index];
  return group ? { group: index, story: firstStoryIndex(group) } : null;
}

function ProgressBars({
  count,
  current,
  progress,
}: {
  count: number;
  current: number;
  progress: Animated.Value;
}): React.JSX.Element {
  return (
    <View style={styles.bars}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={styles.bar}>
          {i < current ? <View style={styles.barDone} /> : null}
          {i === current ? (
            <Animated.View
              style={[
                styles.barDone,
                {
                  width: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: ['0%', '100%'],
                  }),
                },
              ]}
            />
          ) : null}
        </View>
      ))}
    </View>
  );
}

function RoundButton({
  icon,
  label,
  onPress,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  onPress: () => void;
}): React.JSX.Element {
  return (
    <Pressable
      style={styles.roundBtn}
      onPress={onPress}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Ionicons name={icon} size={18} color="#fff" />
    </Pressable>
  );
}

export function StoryViewerScreen(): React.JSX.Element {
  const deps = useDeps();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const userId = String(useLocalSearchParams<{ userId: string }>().userId);
  const myId = useAuthStore(deps.authStore, (s) => s.user?.id ?? null);

  const [groups, setGroups] = useState<StoryGroup[]>(() =>
    deps.stories.cached(),
  );
  const [position, setPosition] = useState<StoryPosition | null>(() =>
    startPosition(groups, userId),
  );
  // Changes on every move, so going back to the same story plays it again.
  const [turn, setTurn] = useState(0);
  const [progress] = useState(() => new Animated.Value(0));
  const [missing, setMissing] = useState(false);
  const [media, setMedia] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [muted, setMuted] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [holding, setHolding] = useState(false);
  const [typing, setTyping] = useState(false);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState('');
  const [emojiToText, setEmojiToText] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const group = position ? groups[position.group] : undefined;
  const story = position ? group?.stories[position.story] : undefined;
  const mine = group?.author.id === myId;
  const paused = stopped || holding || typing || busy || !focused;

  const close = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/home');
  }, [router]);

  const goTo = useCallback((to: StoryPosition) => {
    setPosition(to);
    setTurn((n) => n + 1);
    setMedia('loading');
    setDraft('');
    setEmojiToText(false);
  }, []);

  // Opened without the home row having loaded the stories first.
  const needsLoad = !position && !missing;
  useEffect(() => {
    if (!needsLoad) return;
    let cancelled = false;
    void deps.stories.list().then((result) => {
      if (cancelled) return;
      const found =
        result.kind === 'ok' ? startPosition(result.data, userId) : null;
      if (result.kind === 'ok' && found) {
        setGroups(result.data);
        goTo(found);
      } else {
        setMissing(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [deps, goTo, needsLoad, userId]);

  useEffect(
    () =>
      deps.stories.onQueueChanged(() => {
        void deps.stories.list().then((result) => {
          if (result.kind !== 'ok') return;
          const waiting = new Map(
            result.data
              .flatMap((g) => g.stories)
              .map((s) => [s.id, s.syncStatus]),
          );
          // Sent stories now have a server id, so they are not in the list.
          setGroups((prev) =>
            prev.map((g) => ({
              ...g,
              stories: g.stories.map((s) =>
                s.syncStatus ? { ...s, syncStatus: waiting.get(s.id) } : s,
              ),
            })),
          );
        });
      }),
    [deps],
  );

  const goNext = useCallback(() => {
    const next = position ? nextPosition(groups, position) : null;
    if (next) goTo(next);
    else close();
  }, [close, goTo, groups, position]);

  const goBack = useCallback(() => {
    if (position) goTo(previousPosition(groups, position));
  }, [goTo, groups, position]);

  const patchStory = useCallback((id: string, change: Partial<Story>) => {
    setGroups((prev) =>
      prev.map((g) => ({
        ...g,
        stories: g.stories.map((s) => (s.id === id ? { ...s, ...change } : s)),
      })),
    );
  }, []);

  const onReady = useCallback(() => {
    setMedia('ready');
    if (!story) return;
    if (!story.isSeen) {
      patchStory(story.id, { isSeen: true });
      void deps.stories.markViewed(story.id);
    }
    const next = position ? nextPosition(groups, position) : null;
    const upcoming = next && groups[next.group]?.stories[next.story];
    const cover = upcoming ? storyCoverUrl(upcoming) : null;
    if (cover?.startsWith('http')) void Image.prefetch(cover);
  }, [deps, groups, patchStory, position, story]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  async function react(emoji: string): Promise<void> {
    if (!story) return;
    const before = story.myReaction;
    const after = before === emoji ? null : emoji;
    patchStory(story.id, { myReaction: after });
    const result = await deps.stories.react(story.id, after);
    if (result.kind !== 'ok') {
      patchStory(story.id, { myReaction: before });
      setNotice('Could not send your reaction.');
    }
  }

  async function sendReply(): Promise<void> {
    const text = draft.trim();
    if (!group || !text || busy) return;
    setBusy(true);
    const chat = await deps.createDirectChat(group.author.id);
    const sent =
      chat.kind === 'ok'
        ? await deps.sendChatText(
            chat.data.id,
            `Replied to your story: ${text}`,
          )
        : null;
    setBusy(false);
    if (sent?.kind !== 'ok' && sent?.kind !== 'queued') {
      setNotice('Could not send your message.');
      return;
    }
    Keyboard.dismiss();
    setDraft('');
    setEmojiToText(false);
    setNotice(sent.kind === 'ok' ? 'Message sent' : 'Will send when online');
  }

  async function deleteStory(id: string): Promise<void> {
    setBusy(true);
    const result = await deps.stories.remove(id);
    setBusy(false);
    setStopped(false);
    if (result.kind !== 'ok') {
      setNotice('Could not delete this story.');
      return;
    }
    const left = group?.stories.filter((s) => s.id !== id) ?? [];
    if (!position || left.length === 0) {
      close();
      return;
    }
    setGroups((prev) =>
      prev.map((g, i) => (i === position.group ? { ...g, stories: left } : g)),
    );
    goTo({
      group: position.group,
      story: Math.min(position.story, left.length - 1),
    });
  }

  function retryUpload(id: string): void {
    patchStory(id, { syncStatus: 'queued' });
    void deps.stories.retry(id);
  }

  function confirmDelete(): void {
    if (!story) return;
    const resume = (): void => setStopped(false);
    setStopped(true);
    Alert.alert(
      'Delete this story?',
      story.syncStatus
        ? 'It has not been shared yet.'
        : 'It will be removed for everyone.',
      [
        { text: 'Cancel', style: 'cancel', onPress: resume },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => void deleteStory(story.id),
        },
      ],
      { cancelable: true, onDismiss: resume },
    );
  }

  if (!story || !group || !position) {
    return (
      <View style={[styles.screen, styles.center]}>
        <StatusBar style="light" />
        {missing ? (
          <>
            <Text style={styles.message}>This story is not available.</Text>
            <Pressable onPress={close} style={styles.messageBtn}>
              <Text style={styles.messageBtnText}>Go back</Text>
            </Pressable>
          </>
        ) : (
          <ActivityIndicator color="#fff" />
        )}
      </View>
    );
  }

  const name = group.author.displayName ?? group.author.username ?? 'User';

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <StoryMedia
        key={`${story.id}:${turn}`}
        mediaType={story.mediaType}
        uri={story.mediaUrl}
        paused={paused}
        muted={muted}
        progress={progress}
        onReady={onReady}
        onEnd={goNext}
        onError={() => setMedia('failed')}
      />
      <LinearGradient
        colors={['rgba(0,0,0,0.6)', 'rgba(0,0,0,0)']}
        style={styles.topShade}
        pointerEvents="none"
      />
      <LinearGradient
        colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.75)']}
        style={styles.bottomShade}
        pointerEvents="none"
      />
      {media === 'ready' ? null : (
        <View
          style={[StyleSheet.absoluteFill, styles.center]}
          pointerEvents="none"
        >
          {media === 'loading' ? (
            <ActivityIndicator color="#fff" size="large" />
          ) : (
            <Text style={styles.message}>Could not load this story.</Text>
          )}
        </View>
      )}

      <View style={styles.tapZones}>
        {(['Previous story', 'Next story'] as const).map((label, i) => (
          <Pressable
            key={label}
            style={i === 0 ? styles.tapBack : styles.tapNext}
            accessibilityLabel={label}
            delayLongPress={180}
            onLongPress={() => setHolding(true)}
            onPressOut={() => setHolding(false)}
            onPress={() => {
              if (typing) Keyboard.dismiss();
              else if (i === 0) goBack();
              else goNext();
            }}
          />
        ))}
      </View>

      <KeyboardAvoidingView
        behavior="padding"
        style={styles.overlay}
        pointerEvents="box-none"
      >
        <View
          style={[styles.top, { paddingTop: insets.top + 8 }]}
          pointerEvents="box-none"
        >
          <ProgressBars
            count={group.stories.length}
            current={position.story}
            progress={progress}
          />
          <View style={styles.header} pointerEvents="box-none">
            <AvatarCircle url={group.author.avatarUrl} label={name} size={36} />
            <View style={styles.headerText} pointerEvents="none">
              <View style={styles.nameRow}>
                <Text style={styles.name} numberOfLines={1}>
                  {name}
                </Text>
                {group.author.username ? (
                  <Text style={styles.username} numberOfLines={1}>
                    @{group.author.username}
                  </Text>
                ) : null}
                <Text style={styles.time}>
                  • {formatRelativeTime(story.createdAt)}
                </Text>
              </View>
              {story.location ? (
                <View style={styles.locationRow}>
                  <Ionicons name="location-outline" size={13} color="#E5E7EB" />
                  <Text style={styles.location} numberOfLines={1}>
                    {story.location}
                  </Text>
                </View>
              ) : null}
            </View>
            <View style={styles.headerBtns}>
              <RoundButton
                icon={muted ? 'volume-mute-outline' : 'volume-high-outline'}
                label={muted ? 'Sound on' : 'Sound off'}
                onPress={() => setMuted((v) => !v)}
              />
              <RoundButton
                icon={stopped ? 'play-outline' : 'pause-outline'}
                label={stopped ? 'Play story' : 'Pause story'}
                onPress={() => setStopped((v) => !v)}
              />
              <RoundButton icon="close" label="Close story" onPress={close} />
            </View>
          </View>
        </View>

        <View
          style={[
            styles.bottom,
            { paddingBottom: typing ? 12 : insets.bottom + 12 },
          ]}
          pointerEvents="box-none"
        >
          {notice ? <Text style={styles.notice}>{notice}</Text> : null}
          {story.caption ? (
            <View style={styles.caption} pointerEvents="none">
              <Text style={styles.captionText}>{story.caption}</Text>
            </View>
          ) : null}

          {mine ? (
            <View style={styles.ownRow}>
              {story.syncStatus === 'failed' ? (
                <Pressable
                  style={styles.ownStats}
                  onPress={() => retryUpload(story.id)}
                  accessibilityRole="button"
                >
                  <Ionicons name="refresh" size={18} color="#fff" />
                  <Text style={styles.ownText}>Not shared. Tap to retry</Text>
                </Pressable>
              ) : story.syncStatus ? (
                <View style={styles.ownStats}>
                  <Ionicons name="time-outline" size={18} color="#fff" />
                  <Text style={styles.ownText}>Waiting for network</Text>
                </View>
              ) : (
                <View style={styles.ownStats}>
                  <Ionicons name="eye-outline" size={18} color="#fff" />
                  <Text style={styles.ownText}>
                    {formatCount(story.viewsCount ?? 0)} views
                  </Text>
                  <Ionicons name="heart-outline" size={17} color="#fff" />
                  <Text style={styles.ownText}>
                    {formatCount(story.reactionsCount ?? 0)} reactions
                  </Text>
                </View>
              )}
              <RoundButton
                icon="trash-outline"
                label="Delete story"
                onPress={confirmDelete}
              />
            </View>
          ) : (
            <>
              <View style={styles.replyRow}>
                <View style={styles.field}>
                  <TextInput
                    style={styles.input}
                    value={draft}
                    onChangeText={setDraft}
                    onFocus={() => setTyping(true)}
                    onBlur={() => setTyping(false)}
                    onSubmitEditing={() => void sendReply()}
                    placeholder="Send message..."
                    placeholderTextColor="rgba(255,255,255,0.7)"
                    returnKeyType="send"
                    maxLength={500}
                  />
                  <Pressable
                    onPress={() => setEmojiToText((v) => !v)}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel="Add an emoji to the message"
                  >
                    <Ionicons
                      name={emojiToText ? 'happy' : 'happy-outline'}
                      size={20}
                      color="#E5E7EB"
                    />
                  </Pressable>
                </View>
                <Pressable
                  style={[styles.actionBtn, styles.likeBtn]}
                  onPress={() => void react(STORY_LIKE)}
                  accessibilityRole="button"
                  accessibilityLabel="Like story"
                  accessibilityState={{
                    selected: story.myReaction === STORY_LIKE,
                  }}
                >
                  <Ionicons
                    name={
                      story.myReaction === STORY_LIKE
                        ? 'thumbs-up'
                        : 'thumbs-up-outline'
                    }
                    size={20}
                    color="#fff"
                  />
                </Pressable>
                <Pressable
                  style={styles.actionBtn}
                  onPress={() => void sendReply()}
                  disabled={busy}
                  accessibilityRole="button"
                  accessibilityLabel="Send message"
                >
                  {busy ? (
                    <ActivityIndicator color="#fff" size="small" />
                  ) : (
                    <MaterialCommunityIcons
                      name="send-outline"
                      size={20}
                      color="#fff"
                    />
                  )}
                </Pressable>
              </View>
              <View style={styles.emojiRow}>
                {STORY_QUICK_REACTIONS.map((emoji) => (
                  <Pressable
                    key={emoji}
                    style={[
                      styles.emojiBtn,
                      story.myReaction === emoji && styles.emojiOn,
                    ]}
                    onPress={() => {
                      if (emojiToText) setDraft((text) => text + emoji);
                      else void react(emoji);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`React ${emoji}`}
                    accessibilityState={{
                      selected: story.myReaction === emoji,
                    }}
                  >
                    <Text style={styles.emoji}>{emoji}</Text>
                  </Pressable>
                ))}
              </View>
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const PANEL = 'rgba(38,38,38,0.72)';
/** Keeps the header readable on a bright photo. */
const SHADOW = {
  textShadowColor: 'rgba(0,0,0,0.6)',
  textShadowRadius: 4,
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  center: { alignItems: 'center', justifyContent: 'center' },
  message: { ...type.body, color: '#E5E7EB' },
  messageBtn: { marginTop: 12, padding: 8 },
  messageBtnText: { ...type.button, color: '#fff' },
  topShade: { position: 'absolute', top: 0, left: 0, right: 0, height: 180 },
  bottomShade: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 300,
  },
  tapZones: { ...StyleSheet.absoluteFill, flexDirection: 'row' },
  tapBack: { flex: 1 },
  tapNext: { flex: 2 },
  overlay: { flex: 1, justifyContent: 'space-between' },
  top: { paddingHorizontal: 18, gap: 14 },
  bars: { flexDirection: 'row', gap: 5 },
  bar: {
    flex: 1,
    height: 3.5,
    borderRadius: 2,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.4)',
  },
  barDone: {
    width: '100%',
    height: '100%',
    borderRadius: 2,
    backgroundColor: '#fff',
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  headerText: { flex: 1, gap: 2 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  name: {
    ...SHADOW,
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
    flexShrink: 1,
  },
  username: { ...SHADOW, color: '#E5E7EB', fontSize: 11, flexShrink: 2 },
  time: { ...SHADOW, color: '#E5E7EB', fontSize: 11, fontWeight: '600' },
  locationRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  location: { ...SHADOW, color: '#E5E7EB', fontSize: 11, flexShrink: 1 },
  headerBtns: { flexDirection: 'row', gap: 6 },
  roundBtn: {
    width: 33,
    height: 33,
    borderRadius: 17,
    backgroundColor: PANEL,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottom: { paddingHorizontal: 18, gap: 12 },
  notice: {
    alignSelf: 'center',
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
    backgroundColor: PANEL,
    borderRadius: 14,
    overflow: 'hidden',
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  caption: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    backgroundColor: 'rgba(90,90,90,0.62)',
    borderRadius: 17,
    paddingHorizontal: 14,
    paddingVertical: 7,
    marginBottom: 8,
    transform: [{ rotate: '-1deg' }],
  },
  captionText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  replyRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  field: {
    flex: 1,
    height: 42,
    borderRadius: 21,
    backgroundColor: PANEL,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 15,
  },
  input: { flex: 1, color: '#fff', fontSize: 14, paddingVertical: 0 },
  actionBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: PANEL,
    alignItems: 'center',
    justifyContent: 'center',
  },
  likeBtn: { backgroundColor: colors.brandDeep },
  emojiRow: { flexDirection: 'row', justifyContent: 'space-around' },
  emojiBtn: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 16 },
  emojiOn: { backgroundColor: 'rgba(255,255,255,0.28)' },
  emoji: { fontSize: 20 },
  ownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  ownStats: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: PANEL,
    borderRadius: 21,
    paddingHorizontal: 15,
    height: 42,
  },
  ownText: { color: '#fff', fontSize: 13, fontWeight: '600', marginRight: 6 },
});
