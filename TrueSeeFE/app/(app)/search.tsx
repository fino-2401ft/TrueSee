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

export default function SearchUsersScreen(): React.JSX.Element {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const deps = useDeps();
  const router = useRouter();
  const [q, setQ] = useState('');
  const [items, setItems] = useState<UserSearchHit[]>([]);
  const [loading, setLoading] = useState(false);

  const trimmedQuery = q.trim();
  // An empty query shows no results; derive it instead of resetting state.
  const visibleItems = trimmedQuery ? items : [];

  useEffect(() => {
    const trimmed = q.trim();
    if (!trimmed) return;
    const handle = setTimeout(() => {
      void (async () => {
        setLoading(true);
        const out = await deps.searchUsers(trimmed);
        setLoading(false);
        if (out.kind === 'ok') setItems(out.data.items);
        else if (out.kind === 'rejected') router.replace('/login');
      })();
    }, 300);
    return () => clearTimeout(handle);
  }, [q, deps, router]);

  return (
    <View style={styles.screen}>
      <View style={styles.bar}>
        <Pressable onPress={() => router.back()} accessibilityRole="button">
          <Ionicons name="chevron-back" size={22} color={colors.ink} />
        </Pressable>
        <TextInput
          style={styles.input}
          placeholder="Search users"
          placeholderTextColor={colors.muted}
          value={q}
          onChangeText={setQ}
          autoCapitalize="none"
          autoCorrect={false}
        />
      </View>
      {loading ? (
        <ActivityIndicator
          color={colors.authCyanDeep}
          style={{ marginTop: 24 }}
        />
      ) : null}
      <FlatList
        data={visibleItems}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ padding: space.md }}
        ListEmptyComponent={
          !loading && trimmedQuery ? (
            <Text style={styles.empty}>No users found.</Text>
          ) : (
            <Text style={styles.empty}>Type a username or display name.</Text>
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
      paddingTop: space.lg,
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
    row: {
      flexDirection: 'row',
      gap: space.md,
      alignItems: 'center',
      paddingVertical: space.sm,
    },
    name: { ...type.body, fontWeight: '700', color: colors.ink },
    username: { ...type.caption, color: colors.slate },
    bio: { ...type.caption, color: colors.muted, marginTop: 2 },
    empty: {
      ...type.body,
      color: colors.muted,
      textAlign: 'center',
      marginTop: space.xl,
    },
  });
