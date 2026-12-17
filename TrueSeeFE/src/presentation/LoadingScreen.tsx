import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { space, type, type Palette } from '../theme/tokens';
import { useColors, useThemedStyles } from '../theme/useTheme';
import { AuthAtmosphere } from './AuthAtmosphere';
import { AuthBrandMark } from './AuthBrandMark';

export function LoadingScreen(): React.JSX.Element {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const [opacity] = useState(() => new Animated.Value(0));
  const [rise] = useState(() => new Animated.Value(10));

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 420,
        useNativeDriver: true,
      }),
      Animated.timing(rise, {
        toValue: 0,
        duration: 420,
        useNativeDriver: true,
      }),
    ]).start();
  }, [opacity, rise]);

  return (
    <AuthAtmosphere>
      <View testID="loading-screen" style={styles.center}>
        <Animated.View style={{ opacity, transform: [{ translateY: rise }] }}>
          <AuthBrandMark size="page" />
          <Text style={styles.tag}>Seeing what is real</Text>
        </Animated.View>
        <ActivityIndicator
          style={styles.spinner}
          color={colors.signal}
          size="large"
        />
      </View>
    </AuthAtmosphere>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    center: {
      flex: 1,
      alignItems: 'flex-start',
      justifyContent: 'center',
      paddingHorizontal: space.lg,
    },
    tag: {
      ...type.caption,
      color: colors.slate,
      textAlign: 'center',
      marginTop: space.sm,
    },
    spinner: {
      marginTop: space.xl,
    },
  });
