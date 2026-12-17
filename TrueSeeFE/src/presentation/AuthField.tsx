import type { ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { radius, space, type, type Palette } from '../theme/tokens';
import { useColors, useThemedStyles } from '../theme/useTheme';

interface AuthFieldProps extends Omit<TextInputProps, 'style'> {
  leftIcon: ReactNode;
  rightIcon?: ReactNode;
  onRightPress?: () => void;
  rightAccessibilityLabel?: string;
  testID?: string;
}

export function AuthField({
  leftIcon,
  rightIcon,
  onRightPress,
  rightAccessibilityLabel,
  testID,
  ...inputProps
}: AuthFieldProps): React.JSX.Element {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.wrap}>
      <View style={styles.left}>{leftIcon}</View>
      <TextInput
        {...inputProps}
        testID={testID}
        style={styles.input}
        placeholderTextColor={colors.muted}
      />
      {rightIcon ? (
        onRightPress ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={rightAccessibilityLabel}
            onPress={onRightPress}
            hitSlop={8}
            style={styles.right}
          >
            {rightIcon}
          </Pressable>
        ) : (
          <View style={styles.right}>{rightIcon}</View>
        )
      ) : null}
    </View>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    wrap: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.authField,
      borderWidth: 1,
      borderColor: colors.authFieldBorder,
      borderRadius: radius.field,
      paddingHorizontal: space.md,
      minHeight: 52,
    },
    left: {
      marginRight: space.sm,
      width: 22,
      alignItems: 'center',
    },
    input: {
      ...type.body,
      flex: 1,
      color: colors.ink,
      paddingVertical: 14,
    },
    right: {
      marginLeft: space.sm,
      width: 28,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
