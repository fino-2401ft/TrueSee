import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { AuthUser } from '../domain/auth';
import type { PostVisibility } from '../domain/post';
import { space, type, type Palette } from '../theme/tokens';
import { useColors, useThemedStyles } from '../theme/useTheme';
import { AvatarCircle } from './AvatarCircle';

interface CreatePostDialogProps {
  visible: boolean;
  user: AuthUser | null;
  draftText: string;
  onChangeText: (text: string) => void;
  visibility: PostVisibility;
  onToggleVisibility: () => void;
  mediaUrls: string[];
  onAddImage: () => void;
  onRemoveImage: (url: string) => void;
  video: { url: string; durationSeconds: number } | null;
  onAddVideo: () => void;
  onRemoveVideo: () => void;
  posting: boolean;
  onClose: () => void;
  onSubmit: () => void;
}

export function CreatePostDialog({
  visible,
  user,
  draftText,
  onChangeText,
  visibility,
  onToggleVisibility,
  mediaUrls,
  onAddImage,
  onRemoveImage,
  video,
  onAddVideo,
  onRemoveVideo,
  posting,
  onClose,
  onSubmit,
}: CreatePostDialogProps): React.JSX.Element {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const name = user?.displayName ?? user?.username ?? 'You';
  const canPost =
    (draftText.trim().length > 0 || mediaUrls.length > 0 || video != null) &&
    !posting;
  const primaryMedia = video?.url ?? mediaUrls[0] ?? null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable style={styles.backdropTap} onPress={onClose} />
        <View style={styles.card}>
          <View style={styles.header}>
            <Pressable
              onPress={onClose}
              style={styles.circleBtn}
              accessibilityRole="button"
              accessibilityLabel="Close"
            >
              <Ionicons name="close" size={20} color={colors.ink} />
            </Pressable>
            <Pressable
              onPress={onSubmit}
              disabled={!canPost}
              style={[styles.postBtn, !canPost && styles.postBtnDisabled]}
              accessibilityRole="button"
            >
              {posting ? (
                <ActivityIndicator color={colors.white} size="small" />
              ) : (
                <Text
                  style={[
                    styles.postBtnText,
                    !canPost && styles.postBtnTextDisabled,
                  ]}
                >
                  Post
                </Text>
              )}
            </Pressable>
          </View>

          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.body}
          >
            <View style={styles.authorRow}>
              <AvatarCircle url={user?.avatarUrl} label={name} size={44} />
              <View style={styles.authorMeta}>
                <Text style={styles.authorName}>{name}</Text>
                <View style={styles.badgeRow}>
                  <Pressable
                    onPress={onToggleVisibility}
                    style={styles.privacyPill}
                    accessibilityRole="button"
                  >
                    <Ionicons
                      name={
                        visibility === 'PUBLIC'
                          ? 'globe-outline'
                          : 'people-outline'
                      }
                      size={13}
                      color={colors.slate}
                    />
                    <Text style={styles.privacyText}>
                      {visibility === 'PUBLIC' ? 'Public' : 'Followers'}
                    </Text>
                    <Ionicons
                      name="chevron-down"
                      size={12}
                      color={colors.muted}
                    />
                  </Pressable>
                </View>
              </View>
            </View>

            <TextInput
              style={styles.input}
              placeholder="What's on your mind?"
              placeholderTextColor={colors.muted}
              value={draftText}
              onChangeText={onChangeText}
              multiline
              autoFocus
              textAlignVertical="top"
            />

            {primaryMedia ? (
              <View style={styles.mediaCard}>
                <View style={styles.mediaImageWrap}>
                  <Image
                    source={{ uri: primaryMedia }}
                    style={styles.mediaImage}
                  />
                  {video ? (
                    <View style={styles.videoBadge}>
                      <Ionicons name="videocam" size={14} color="#fff" />
                      <Text style={styles.videoBadgeText}>
                        {video.durationSeconds.toFixed(1)} s
                      </Text>
                    </View>
                  ) : null}
                  <View style={styles.mediaTopRow}>
                    <Pressable
                      onPress={() =>
                        video ? onRemoveVideo() : onRemoveImage(primaryMedia)
                      }
                      style={styles.removeMedia}
                      accessibilityRole="button"
                      accessibilityLabel={
                        video ? 'Remove video' : 'Remove image'
                      }
                    >
                      <Ionicons name="close" size={16} color={colors.ink} />
                    </Pressable>
                  </View>
                </View>
              </View>
            ) : null}
          </ScrollView>

          <View style={styles.toolbar}>
            <Text style={styles.toolbarLabel}>Add to your post</Text>
            <View style={styles.toolbarIcons}>
              <Pressable
                onPress={onAddImage}
                style={[styles.toolIcon, styles.toolIconActive]}
                accessibilityRole="button"
                accessibilityLabel="Add photo"
              >
                <Ionicons name="image" size={18} color={colors.teal} />
              </Pressable>
              <Pressable
                onPress={onAddVideo}
                style={[styles.toolIcon, styles.toolIconActive]}
                accessibilityRole="button"
                accessibilityLabel="Add video"
              >
                <Ionicons name="videocam" size={18} color={colors.teal} />
              </Pressable>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: 'rgba(15, 23, 42, 0.45)',
      justifyContent: 'center',
      paddingHorizontal: 14,
      paddingVertical: 40,
    },
    backdropTap: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
    },
    card: {
      width: '100%',
      maxWidth: 720,
      alignSelf: 'center',
      backgroundColor: colors.surface,
      borderRadius: 28,
      maxHeight: '92%',
      overflow: 'hidden',
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 16 },
      shadowOpacity: 0.2,
      shadowRadius: 28,
      elevation: 12,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: space.md,
      paddingTop: space.md,
      paddingBottom: space.sm,
    },
    circleBtn: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    postBtn: {
      minWidth: 72,
      height: 36,
      borderRadius: 18,
      paddingHorizontal: 18,
      backgroundColor: colors.brandDeep,
      alignItems: 'center',
      justifyContent: 'center',
    },
    postBtnDisabled: {
      backgroundColor: colors.hairline,
    },
    postBtnText: {
      ...type.button,
      color: colors.white,
      fontSize: 14,
    },
    postBtnTextDisabled: {
      color: colors.iconInactive,
    },
    body: {
      paddingHorizontal: space.md,
      paddingBottom: space.md,
    },
    authorRow: {
      flexDirection: 'row',
      gap: 12,
      marginBottom: space.md,
    },
    authorMeta: { flex: 1, justifyContent: 'center' },
    authorName: {
      ...type.button,
      color: colors.ink,
      fontSize: 16,
    },
    badgeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 8,
      marginTop: 6,
    },
    privacyPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.surfaceMuted,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 5,
    },
    privacyText: {
      ...type.caption,
      color: colors.slate,
      fontWeight: '600',
    },
    input: {
      ...type.body,
      color: colors.ink,
      minHeight: 88,
      fontSize: 16,
      lineHeight: 24,
      marginBottom: space.md,
    },
    mediaCard: {
      borderRadius: 16,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: colors.hairline,
      backgroundColor: colors.surfaceSubtle,
    },
    mediaImageWrap: {
      height: 200,
      backgroundColor: colors.placeholderFill,
    },
    mediaImage: {
      width: '100%',
      height: '100%',
    },
    mediaTopRow: {
      position: 'absolute',
      top: 10,
      right: 10,
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'flex-end',
    },
    videoBadge: {
      position: 'absolute',
      left: 10,
      bottom: 10,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 12,
      backgroundColor: 'rgba(15,23,42,0.6)',
    },
    videoBadgeText: { fontSize: 12, fontWeight: '700', color: '#fff' },
    removeMedia: {
      width: 30,
      height: 30,
      borderRadius: 15,
      backgroundColor: colors.overlayLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    toolbar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.hairline,
      paddingHorizontal: space.md,
      paddingVertical: 12,
    },
    toolbarLabel: {
      ...type.caption,
      color: colors.slate,
      fontWeight: '600',
    },
    toolbarIcons: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    toolIcon: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    toolIconActive: {
      backgroundColor: colors.successSoft,
    },
  });
