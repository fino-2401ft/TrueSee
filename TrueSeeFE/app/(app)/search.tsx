import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useDeps } from '../../src/presentation/deps';
import { AvatarCircle } from '../../src/presentation/AvatarCircle';
import { space, type, type Palette } from '../../src/theme/tokens';
import { useColors, useThemedStyles } from '../../src/theme/useTheme';
import type { UserSearchHit } from '../../src/infrastructure/usersSearchApi';
import type { RecommendedUser } from '../../src/domain/recommendation';

export default function SearchUsersScreen(): React.JSX.Element {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const deps = useDeps();
  const router = useRouter();
  const [q, setQ] = useState('');
  const [found, setFound] = useState<{
    query: string;
    items: UserSearchHit[];
    nextCursor: string | null;
    error: boolean;
  } | null>(null);
  const [suggestions, setSuggestions] = useState<RecommendedUser[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(true);
  const [followedMap, setFollowedMap] = useState<Record<string, boolean>>({});
  const [followBusyId, setFollowBusyId] = useState<string | null>(null);

  const query = q.trim();
  const results = found?.query === query ? found : null;
  const loading = query !== '' && !results;

  useEffect(() => {
    let active = true;
    void deps.loadSuggestedUsers(10).then((out) => {
      if (!active) return;
      setLoadingSuggestions(false);
      if (out.kind === 'rejected') {
        router.replace('/login');
        return;
      }
      if (out.kind === 'ok') setSuggestions(out.data.items);
    });
    return () => {
      active = false;
    };
  }, [deps, router]);

  async function toggleFollow(userId: string): Promise<void> {
    if (followBusyId) return;
    const isFollowing = Boolean(followedMap[userId]);
    setFollowBusyId(userId);
    const out = isFollowing
      ? await deps.unfollowUser(userId)
      : await deps.followUser(userId);
    setFollowBusyId(null);
    if (out.kind === 'rejected') {
      router.replace('/login');
      return;
    }
    if (out.kind === 'ok') {
      setFollowedMap((prev) => ({ ...prev, [userId]: !isFollowing }));
    }
  }

  useEffect(() => {
    if (!query) return;
    let active = true;
    const handle = setTimeout(() => {
      void deps.searchUsers(query).then((out) => {
        // A newer search has started: its results are the ones to show.
        if (!active) return;
        if (out.kind === 'rejected') router.replace('/login');
        else if (out.kind === 'ok') {
          setFound({ query, ...out.data, error: false });
        } else setFound({ query, items: [], nextCursor: null, error: true });
      });
    }, 300);
    return () => {
      active = false;
      clearTimeout(handle);
    };
  }, [query, deps, router]);

  async function loadMore(): Promise<void> {
    const cursor = results?.nextCursor;
    if (!cursor) return;
    setFound({ ...results, nextCursor: null });
    const out = await deps.searchUsers(query, cursor);
    if (out.kind !== 'ok') return;
    setFound((prev) =>
      prev?.query === query
        ? {
            ...prev,
            items: [...prev.items, ...out.data.items],
            nextCursor: out.data.nextCursor,
          }
        : prev,
    );
  }

  return (
    <View style={styles.screen}>
      <View style={styles.bar}>
        <Pressable
          onPress={() => router.back()}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <Ionicons name="chevron-back" size={22} color={colors.ink} />
        </Pressable>
        <TextInput
          style={styles.input}
          placeholder="Search users"
          placeholderTextColor={colors.muted}
          value={q}
          onChangeText={setQ}
          autoFocus
          autoCapitalize="none"
          autoCorrect={false}
        />
      </View>
      {query === '' ? (
        <FlatList
          data={suggestions}
          keyboardShouldPersistTaps="handled"
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: space.md }}
          ListHeaderComponent={
            <Text style={styles.sectionTitle}>People You May Know</Text>
          }
          ListEmptyComponent={
            loadingSuggestions ? (
              <ActivityIndicator
                color={colors.authCyanDeep}
                style={{ marginTop: 24 }}
              />
            ) : (
              <Text style={styles.empty}>
                Type a username or display name to search.
              </Text>
            )
          }
          renderItem={({ item }) => {
            const label = item.displayName ?? item.username ?? 'User';
            const isFollowing = Boolean(followedMap[item.id]);
            return (
              <View style={styles.row}>
                <Pressable
                  style={styles.rowBody}
                  onPress={() => router.push(`/users/${item.id}`)}
                  accessibilityRole="button"
                >
                  <AvatarCircle url={item.avatarUrl} label={label} size={44} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.name}>{label}</Text>
                    {item.username ? (
                      <Text style={styles.username}>@{item.username}</Text>
                    ) : null}
                    <Text style={styles.reason}>{item.reason}</Text>
                  </View>
                </Pressable>
                <Pressable
                  style={[
                    styles.followBtn,
                    isFollowing && styles.followBtnActive,
                  ]}
                  disabled={followBusyId === item.id}
                  onPress={() => void toggleFollow(item.id)}
                  accessibilityRole="button"
                  accessibilityLabel={
                    isFollowing ? `Unfollow ${label}` : `Follow ${label}`
                  }
                >
                  <Text
                    style={[
                      styles.followBtnText,
                      isFollowing && styles.followBtnTextActive,
                    ]}
                  >
                    {isFollowing ? 'Following' : 'Follow'}
                  </Text>
                </Pressable>
              </View>
            );
          }}
        />
      ) : (
        <>
          {loading ? (
            <ActivityIndicator
              color={colors.authCyanDeep}
              style={{ marginTop: 24 }}
            />
          ) : null}
          <FlatList
            data={results?.items ?? []}
            keyboardShouldPersistTaps="handled"
            onEndReachedThreshold={0.3}
            onEndReached={() => void loadMore()}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ padding: space.md }}
            ListEmptyComponent={
              loading ? undefined : (
                <Text style={styles.empty}>
                  {results?.error
                    ? 'Could not search. Check your connection and try again.'
                    : results
                      ? 'No users found.'
                      : 'Type a username or display name.'}
                </Text>
              )
            }
            renderItem={({ item }) => {
              const label = item.displayName ?? item.username ?? 'User';
              return (
                <Pressable
                  style={styles.row}
                  onPress={() => router.push(`/users/${item.id}`)}
                  accessibilityRole="button"
                >
                  <AvatarCircle url={item.avatarUrl} label={label} size={44} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.name}>{label}</Text>
                    {item.username ? (
                      <Text style={styles.username}>@{item.username}</Text>
                    ) : null}
                    {item.bio ? (
                      <Text style={styles.bio} numberOfLines={2}>
                        {item.bio}
                      </Text>
                    ) : null}
                  </View>
                </Pressable>
              );
            }}
          />
        </>
      )}
    </View>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.frost },
    bar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      paddingHorizontal: space.md,
      paddingTop: 48,
      paddingBottom: space.sm,
    },
    input: {
      flex: 1,
      borderWidth: 1,
      borderColor: colors.line,
      borderRadius: 12,
      paddingHorizontal: space.md,
      paddingVertical: 10,
      color: colors.ink,
      ...type.body,
    },
    sectionTitle: {
      ...type.body,
      fontWeight: '700',
      color: colors.ink,
      marginBottom: space.sm,
    },
    row: {
      flexDirection: 'row',
      gap: space.md,
      alignItems: 'center',
      paddingVertical: space.sm,
    },
    rowBody: {
      flex: 1,
      flexDirection: 'row',
      gap: space.md,
      alignItems: 'center',
    },
    name: { ...type.body, fontWeight: '700', color: colors.ink },
    username: { ...type.caption, color: colors.slate },
    reason: { ...type.caption, color: colors.authCyanDeep, marginTop: 2 },
    bio: { ...type.caption, color: colors.muted, marginTop: 2 },
    followBtn: {
      backgroundColor: colors.messengerBlue,
      borderRadius: 999,
      paddingHorizontal: 14,
      paddingVertical: 6,
    },
    followBtnActive: {
      backgroundColor: colors.hairline,
    },
    followBtnText: {
      ...type.caption,
      color: colors.white,
      fontWeight: '700',
    },
    followBtnTextActive: {
      color: colors.ink,
    },
    empty: {
      ...type.body,
      color: colors.muted,
      textAlign: 'center',
      marginTop: space.xl,
    },
  });
