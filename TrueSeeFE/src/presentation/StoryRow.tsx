import { useCallback, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import type { AuthUser } from '../domain/auth';
import { hasUnseen, storyCoverUrl, type StoryGroup } from '../domain/story';
import { space, type Palette } from '../theme/tokens';
import { useColors, useThemedStyles } from '../theme/useTheme';
import { AvatarCircle } from './AvatarCircle';
import { useDeps } from './deps';
import { storyLabel } from './feedFormat';

/** "Add Story" and one card per person with active stories. */
export function StoryRow({
  user,
}: {
  user: AuthUser | null;
}): React.JSX.Element {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const deps = useDeps();
  const router = useRouter();
  const [groups, setGroups] = useState<StoryGroup[]>(() =>
    deps.stories.cached(),
  );

  // Also runs after sharing or watching, when this screen shows again.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      const load = async (): Promise<void> => {
        // At once, as the server can take long to answer, or not answer.
        setGroups(deps.stories.cached());
        const result = await deps.stories.list();
        if (active && result.kind === 'ok') setGroups(result.data);
      };
      void load();
      const stop = deps.stories.onQueueChanged(() => void load());
      return () => {
        active = false;
        stop();
      };
    }, [deps]),
  );

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.stories}
    >
      <Pressable
        style={styles.storyCard}
        accessibilityRole="button"
        accessibilityLabel="Add Story"
        onPress={() => router.push('/stories/new')}
      >
        {user?.avatarUrl ? (
          <Image source={{ uri: user.avatarUrl }} style={styles.storyCover} />
        ) : (
          <View style={[styles.storyCover, styles.storyCoverEmpty]} />
        )}
        <View style={styles.storyScrim} />
        <View style={styles.addBadge}>
          <Ionicons name="add" size={18} color={colors.white} />
        </View>
        <Text style={styles.storyName}>Add Story</Text>
      </Pressable>
      {groups.map((group) => {
        const { author, stories } = group;
        const latest = stories[stories.length - 1];
        const cover = latest ? storyCoverUrl(latest) : null;
        const failed = stories.some((s) => s.syncStatus === 'failed');
        const waiting = failed || stories.some((s) => s.syncStatus);
        const name =
          author.id === user?.id
            ? 'Your Story'
            : storyLabel(author.displayName, author.username);
        return (
          <Pressable
            key={author.id}
            style={styles.storyCard}
            accessibilityRole="button"
            accessibilityLabel={`Open story: ${name}${
              failed ? ', not shared' : waiting ? ', waiting for network' : ''
            }`}
            onPress={() => router.push(`/stories/${author.id}`)}
          >
            {cover ? (
              <Image source={{ uri: cover }} style={styles.storyCover} />
            ) : (
              <View style={[styles.storyCover, styles.storyCoverEmpty]} />
            )}
            <View style={styles.storyScrim} />
            <View
              style={[
                styles.storyAvatarRing,
                hasUnseen(group) && styles.storyAvatarUnseen,
              ]}
            >
              <AvatarCircle url={author.avatarUrl} label={name} size={28} />
            </View>
            {waiting ? (
              <View style={[styles.syncBadge, failed && styles.syncFailed]}>
                <Ionicons
                  name={failed ? 'alert' : 'time-outline'}
                  size={15}
                  color="#fff"
                />
              </View>
            ) : null}
            <Text style={styles.storyName} numberOfLines={1}>
              {name}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    stories: { paddingBottom: space.md, gap: 10 },
    storyCard: {
      width: 110,
      height: 168,
      borderRadius: 16,
      overflow: 'hidden',
      backgroundColor: colors.placeholderFill,
      marginRight: 2,
    },
    storyCover: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      width: '100%',
      height: '100%',
    },
    storyCoverEmpty: { backgroundColor: colors.placeholderFillStrong },
    storyScrim: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0,0,0,0.18)',
    },
    addBadge: {
      position: 'absolute',
      bottom: 36,
      alignSelf: 'center',
      left: '50%',
      marginLeft: -14,
      width: 28,
      height: 28,
      borderRadius: 14,
      backgroundColor: colors.brandDeep,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 2,
      borderColor: colors.surface,
    },
    storyAvatarRing: {
      position: 'absolute',
      top: 10,
      left: 10,
      borderRadius: 16,
      borderWidth: 2,
      borderColor: colors.surface,
    },
    storyAvatarUnseen: { borderColor: colors.messengerBlue },
    syncBadge: {
      position: 'absolute',
      top: 10,
      right: 10,
      width: 24,
      height: 24,
      borderRadius: 12,
      backgroundColor: 'rgba(0,0,0,0.6)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    syncFailed: { backgroundColor: colors.red },
    storyName: {
      position: 'absolute',
      left: 8,
      right: 8,
      bottom: 10,
      color: colors.white,
      fontWeight: '700',
      fontSize: 12,
      textShadowColor: 'rgba(0,0,0,0.45)',
      textShadowOffset: { width: 0, height: 1 },
      textShadowRadius: 3,
    },
  });
