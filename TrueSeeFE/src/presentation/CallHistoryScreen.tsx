import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import type { CallRecord } from '../domain/call';
import { formatMessengerTime } from './feedFormat';
import { useDeps } from './deps';
import { useAuthStore } from './useAuthStore';
import { space, type, type Palette } from '../theme/tokens';
import { useColors, useThemedStyles } from '../theme/useTheme';
import { goBack } from './goBack';

function peerName(call: CallRecord, myId: string | null): string {
  const peer = call.callerId === myId ? call.callee : call.caller;
  return peer?.displayName?.trim() || peer?.username || 'Unknown';
}

function statusLabel(status: CallRecord['status']): string {
  switch (status) {
    case 'MISSED':
      return 'Missed';
    case 'REJECTED':
      return 'Rejected';
    case 'FAILED':
      return 'Failed';
    case 'ENDED':
      return 'Ended';
    case 'CONNECTED':
      return 'Connected';
    default:
      return status.charAt(0) + status.slice(1).toLowerCase();
  }
}

/** Per-DM call history (conversationId required). */
export function CallHistoryScreen(): React.JSX.Element {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const deps = useDeps();
  const router = useRouter();
  const params = useLocalSearchParams<{ conversationId?: string }>();
  const conversationId =
    typeof params.conversationId === 'string' ? params.conversationId : '';
  const me = useAuthStore(deps.authStore, (s) =>
    s.status === 'signedIn' ? s.user : null,
  );
  const [items, setItems] = useState<CallRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  const load = useCallback(
    async (next?: string | null) => {
      if (!conversationId) {
        setError('Missing conversation.');
        setLoading(false);
        return;
      }
      const result = await deps.listCalls({
        conversationId,
        ...(next ? { cursor: next } : {}),
      });
      if (result.kind !== 'ok') {
        setError(
          result.kind === 'error' ? result.message : 'Could not load calls',
        );
        setLoading(false);
        setLoadingMore(false);
        return;
      }
      setItems((prev) =>
        next ? [...prev, ...result.data.items] : result.data.items,
      );
      setCursor(result.data.nextCursor);
      setLoading(false);
      setLoadingMore(false);
      setError(null);
    },
    [conversationId, deps],
  );

  useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(t);
  }, [load]);

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable onPress={() => goBack(router, '/messenger')} hitSlop={12}>
          <Ionicons
            name="chevron-back"
            size={28}
            color={colors.messengerBlue}
          />
        </Pressable>
        <Text style={styles.title}>Call history</Text>
        <View style={{ width: 28 }} />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.messengerBlue} />
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Text style={styles.error}>{error}</Text>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <Text style={styles.empty}>No calls yet in this chat.</Text>
          }
          onEndReached={() => {
            if (!cursor || loadingMore) return;
            setLoadingMore(true);
            void load(cursor);
          }}
          renderItem={({ item }) => {
            const mine = item.callerId === me?.id;
            return (
              <View style={styles.row}>
                <View style={styles.iconWrap}>
                  <Ionicons
                    name={item.mediaType === 'VIDEO' ? 'videocam' : 'call'}
                    size={22}
                    color={colors.messengerBlue}
                  />
                </View>
                <View style={styles.meta}>
                  <Text style={styles.name} numberOfLines={1}>
                    {peerName(item, me?.id ?? null)}
                  </Text>
                  <Text style={styles.sub}>
                    {mine ? 'Outgoing' : 'Incoming'} ·{' '}
                    {statusLabel(item.status)}
                  </Text>
                </View>
                <Text style={styles.time}>
                  {formatMessengerTime(item.createdAt)}
                </Text>
              </View>
            );
          }}
        />
      )}
    </View>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.surface },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingTop: 52,
      paddingHorizontal: space.md,
      paddingBottom: space.sm,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.dividerGray,
    },
    title: { ...type.headline, color: colors.ink },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    list: { paddingVertical: space.sm },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: space.md,
      paddingVertical: space.md,
      gap: space.sm,
    },
    iconWrap: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: colors.infoSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    meta: { flex: 1 },
    name: { ...type.body, color: colors.ink, fontWeight: '600' },
    sub: { ...type.caption, color: colors.textTertiary, marginTop: 2 },
    time: { ...type.caption, color: colors.textFaint },
    empty: {
      ...type.body,
      color: colors.textTertiary,
      textAlign: 'center',
      marginTop: space.xl,
      paddingHorizontal: space.lg,
    },
    error: { ...type.body, color: colors.fault },
  });
