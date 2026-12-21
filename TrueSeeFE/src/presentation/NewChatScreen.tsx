import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import type { ChatUserPublic } from '../domain/conversation';
import { AvatarCircle } from './AvatarCircle';
import { useDeps } from './deps';
import { space, type, type Palette } from '../theme/tokens';
import { useColors, useThemedStyles } from '../theme/useTheme';
import { goBack } from './goBack';

export function NewChatScreen(): React.JSX.Element {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const deps = useDeps();
  const router = useRouter();
  const [peers, setPeers] = useState<ChatUserPublic[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const result = await deps.listEligibleChatPeers();
      if (result.kind === 'ok') setPeers(result.data);
      else if (result.kind === 'error') setError(result.message);
      else if (result.kind === 'offline')
        setError('You need connectivity to start a chat.');
      setLoading(false);
    })();
  }, [deps]);

  async function openPeer(peer: ChatUserPublic): Promise<void> {
    const result = await deps.createDirectChat(peer.id);
    if (result.kind === 'ok') {
      router.replace(`/messenger/${result.data.id}`);
      return;
    }
    if (result.kind === 'error') {
      setError(
        result.code === 'DIRECT_REQUIRES_FOLLOW'
          ? 'You can only message people you follow or who follow you.'
          : result.message,
      );
    }
  }

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable onPress={() => goBack(router, '/messenger')} hitSlop={12}>
          <Ionicons name="chevron-back" size={26} color={colors.ink} />
        </Pressable>
        <Text style={styles.title}>New chat</Text>
      </View>
      {loading ? (
        <ActivityIndicator color={colors.signal} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={peers}
          keyExtractor={(item) => item.id}
          ListEmptyComponent={
            <Text style={styles.empty}>
              No eligible people yet. Follow someone (or get followed) to start
              a DM.
            </Text>
          }
          renderItem={({ item }) => {
            const label = item.displayName || item.username || 'User';
            return (
              <Pressable style={styles.row} onPress={() => void openPeer(item)}>
                <AvatarCircle url={item.avatarUrl} label={label} size={44} />
                <View>
                  <Text style={styles.name}>{label}</Text>
                  {item.username ? (
                    <Text style={styles.username}>@{item.username}</Text>
                  ) : null}
                </View>
              </Pressable>
            );
          }}
        />
      )}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.frost, paddingTop: 48 },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: space.md,
      paddingBottom: 12,
    },
    title: { ...type.headline, color: colors.ink },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: space.lg,
      paddingVertical: 12,
      backgroundColor: colors.surface,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.line,
    },
    name: { ...type.body, fontWeight: '600', color: colors.ink },
    username: { ...type.body, color: colors.muted, fontSize: 13 },
    empty: {
      ...type.body,
      color: colors.muted,
      textAlign: 'center',
      padding: space.xl,
    },
    error: {
      ...type.body,
      color: colors.fault,
      textAlign: 'center',
      padding: 12,
    },
  });
