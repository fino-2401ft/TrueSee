import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { space, type, type Palette } from '../theme/tokens';
import { useColors, useThemedStyles } from '../theme/useTheme';

interface AvatarPickerProps {
  uri: string | null;
  uploading?: boolean;
  onChangePhoto: () => void;
  onClear?: () => void;
}

export function AvatarPicker({
  uri,
  uploading = false,
  onChangePhoto,
  onClear,
}: AvatarPickerProps): React.JSX.Element {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.wrap}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Change profile photo"
        onPress={onChangePhoto}
        disabled={uploading}
        style={styles.avatarHit}
      >
        {uri ? (
          <Image source={{ uri }} style={styles.avatar} />
        ) : (
          <View style={styles.placeholder}>
            <Text style={styles.placeholderMark}>◇</Text>
          </View>
        )}
        {uploading ? (
          <View style={styles.overlay}>
            <ActivityIndicator color={colors.white} />
          </View>
        ) : null}
      </Pressable>
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          onPress={onChangePhoto}
          disabled={uploading}
        >
          <Text style={styles.actionPrimary}>
            {uri ? 'Change photo' : 'Add photo'}
          </Text>
        </Pressable>
        {uri && onClear ? (
          <Pressable
            accessibilityRole="button"
            onPress={onClear}
            disabled={uploading}
          >
            <Text style={styles.actionMuted}>Remove</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    wrap: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      marginBottom: space.lg,
    },
    avatarHit: {
      width: 88,
      height: 88,
      borderRadius: 44,
      overflow: 'hidden',
      borderWidth: 1.5,
      borderColor: colors.line,
      backgroundColor: colors.frost,
    },
    avatar: {
      width: '100%',
      height: '100%',
    },
    placeholder: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.signalSoft,
    },
    placeholderMark: {
      fontSize: 28,
      color: colors.signal,
    },
    overlay: {
      ...StyleSheet.absoluteFill,
      backgroundColor: 'rgba(11, 31, 42, 0.45)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    actions: {
      flex: 1,
      gap: space.sm,
    },
    actionPrimary: {
      ...type.button,
      color: colors.signal,
    },
    actionMuted: {
      ...type.caption,
      color: colors.muted,
    },
  });
