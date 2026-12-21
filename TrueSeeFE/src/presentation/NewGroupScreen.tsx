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
import type { ChatUserPublic } from '../domain/conversation';
import { AvatarCircle } from './AvatarCircle';
import { useDeps } from './deps';
import { space, type, type Palette } from '../theme/tokens';
import { useColors, useThemedStyles } from '../theme/useTheme';
import { goBack } from './goBack';

export function NewGroupScreen(): React.JSX.Element {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const deps = useDeps();
  const router = useRouter();
  const [peers, setPeers] = useState<ChatUserPublic[]>([]);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [title, setTitle] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const result = await deps.listEligibleChatPeers();
      if (result.kind === 'ok') setPeers(result.data);
      else if (result.kind === 'error') setError(result.message);
      setLoading(false);
    })();
  }, [deps]);

  const selectedIds = Object.keys(selected).filter((id) => selected[id]);
  const canCreate =
    title.trim().length > 0 && selectedIds.length >= 2 && !submitting;

  async function onCreate(): Promise<void> {
    if (!canCreate) return;
    setSubmitting(true);
    const result = await deps.createGroupChat(title.trim(), selectedIds);
    setSubmitting(false);
    if (result.kind === 'ok') {
      router.replace(`/messenger/${result.data.id}`);
      return;
    }
    if (result.kind === 'error') {
      setError(
        result.code === 'GROUP_MIN_MEMBERS'
          ? 'Pick at least two other people (3 total including you).'
          : result.message,
      );
    } else if (result.kind === 'offline') {
      setError('Creating a group requires connectivity.');
    }
  }

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable onPress={() => goBack(router, '/messenger')} hitSlop={12}>
          <Ionicons name="chevron-back" size={26} color={colors.ink} />
        </Pressable>
        <Text style={styles.title}>New group</Text>
        <Pressable disabled={!canCreate} onPress={() => void onCreate()}>
          <Text style={[styles.create, !canCreate && styles.createDisabled]}>
            Create
          </Text>
        </Pressable>
      </View>
      <TextInput
        value={title}
        onChangeText={setTitle}
        placeholder="Group name"
        placeholderTextColor={colors.muted}
        style={styles.nameInput}
      />
      <Text style={styles.hint}>
        Select at least 2 people (3 including you).
      </Text>
      {loading ? (
        <ActivityIndicator color={colors.signal} style={{ marginTop: 24 }} />
      ) : (
        <FlatList
          data={peers}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => {
            const label = item.displayName || item.username || 'User';
            const on = Boolean(selected[item.id]);
            return (
              <Pressable
                style={styles.row}
                onPress={() =>
                  setSelected((prev) => ({
                    ...prev,
                    [item.id]: !prev[item.id],
                  }))
                }
              >
                <AvatarCircle url={item.avatarUrl} label={label} size={44} />
                <Text style={styles.name}>{label}</Text>
                <Ionicons
                  name={on ? 'checkbox' : 'square-outline'}
                  size={22}
                  color={on ? colors.signal : colors.muted}
                />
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
    title: { ...type.headline, color: colors.ink, flex: 1 },
    create: { ...type.body, color: colors.signal, fontWeight: '700' },
    createDisabled: { opacity: 0.4 },
    nameInput: {
      marginHorizontal: space.lg,
      backgroundColor: colors.surface,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.line,
      paddingHorizontal: 12,
      paddingVertical: 10,
      ...type.body,
      color: colors.ink,
    },
    hint: {
      ...type.body,
      color: colors.muted,
      paddingHorizontal: space.lg,
      paddingVertical: 8,
      fontSize: 13,
    },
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
    name: { ...type.body, fontWeight: '600', color: colors.ink, flex: 1 },
    error: {
      ...type.body,
      color: colors.fault,
      textAlign: 'center',
      padding: 12,
    },
  });
