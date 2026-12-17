import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import type { FollowListItem } from '../domain/follow';
import { space, type, type Palette } from '../theme/tokens';
import { useColors, useThemedStyles } from '../theme/useTheme';

type LoadOutcome =
  | { kind: 'ok'; page: { items: FollowListItem[]; nextCursor: string | null } }
  | { kind: 'rejected' }
  | { kind: 'offline' }
  | { kind: 'error'; message: string };

interface FollowListScreenProps {
  title: string;
  userId: string;
  loadPage: (userId: string, cursor?: string) => Promise<LoadOutcome>;
}

export function FollowListScreen({
  title,
  userId,
  loadPage,
}: FollowListScreenProps): React.JSX.Element {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const [items, setItems] = useState<FollowListItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [pendingMore, setPendingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (nextCursor?: string): Promise<void> => {
      if (nextCursor) setPendingMore(true);
      else setLoading(true);
      const result = await loadPage(userId, nextCursor);
      setLoading(false);
      setPendingMore(false);
      if (result.kind === 'ok') {
        setError(null);
        setCursor(result.page.nextCursor);
        setItems((prev) =>
          nextCursor ? [...prev, ...result.page.items] : result.page.items,
        );
        return;
      }
      if (result.kind === 'rejected') {
        router.replace('/login');
        return;
      }
      if (result.kind === 'offline') {
        setError('Cannot reach the server.');
        return;
      }
      setError('Could not load this list.');
    },
    [loadPage, router, userId],
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(timer);
  }, [load]);

  return (
    <View style={styles.screen}>
      <Pressable onPress={() => router.back()} style={styles.back}>
        <Text style={styles.link}>Back</Text>
      </Pressable>
      <Text style={styles.title}>{title}</Text>
      {loading ? <ActivityIndicator color={colors.signal} /> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {!loading && items.length === 0 ? (
        <Text style={styles.empty}>No users yet.</Text>
      ) : null}
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <Pressable
            style={styles.row}
            onPress={() => router.push(`/users/${item.id}`)}
          >
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {(item.displayName ?? item.username ?? '?')
                  .slice(0, 1)
                  .toUpperCase()}
              </Text>
            </View>
            <View style={styles.meta}>
              <Text style={styles.name}>{item.displayName ?? 'Unnamed'}</Text>
              <Text style={styles.handle}>
                @{item.username ?? 'no-username'}
              </Text>
            </View>
          </Pressable>
        )}
      />
      {cursor ? (
        <Pressable
          disabled={pendingMore}
          onPress={() => {
            void load(cursor);
          }}
          style={styles.more}
        >
          <Text style={styles.moreText}>
            {pendingMore ? 'Loading...' : 'Load more'}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.surface,
      padding: space.lg,
      paddingTop: space.xl,
    },
    back: { marginBottom: space.md, alignSelf: 'flex-start' },
    link: { ...type.button, color: colors.signal },
    title: {
      ...type.headline,
      color: colors.textStrong,
      marginBottom: space.md,
    },
    error: { ...type.caption, color: colors.fault, marginBottom: space.sm },
    empty: { ...type.body, color: colors.textMuted, marginTop: space.md },
    list: { paddingBottom: space.xl },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 10,
      borderBottomWidth: 1,
      borderBottomColor: colors.dividerFaint,
    },
    avatar: {
      width: 42,
      height: 42,
      borderRadius: 21,
      backgroundColor: colors.avatarFallback,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarText: { color: colors.white, fontWeight: '700' },
    meta: { marginLeft: space.md },
    name: { ...type.body, color: colors.textStrong },
    handle: { ...type.caption, color: colors.textSubtle },
    more: { marginTop: space.md, alignItems: 'center' },
    moreText: { ...type.button, color: colors.signal },
  });
