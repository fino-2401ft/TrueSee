import { useRef, type ComponentRef } from 'react';
import { ImageBackground, StyleSheet, View } from 'react-native';
import { BlurTargetView } from 'expo-blur';
import { type Palette } from '../theme/tokens';
import { useThemedStyles } from '../theme/useTheme';
import authBackground from '../../assets/auth_background.jpg';
import { AuthBlurProvider } from './AuthBlurContext';

type AtmosphereVariant = 'default' | 'auth';

/** Soft cool wash behind surfaces — auth uses the provided background image. */
export function AuthAtmosphere({
  children,
  variant = 'default',
}: {
  children: React.ReactNode;
  variant?: AtmosphereVariant;
}): React.JSX.Element {
  const styles = useThemedStyles(createStyles);
  const blurTargetRef = useRef<ComponentRef<typeof View> | null>(null);

  if (variant === 'auth') {
    return (
      <View style={styles.authRoot}>
        <BlurTargetView ref={blurTargetRef} style={styles.blurTarget}>
          <ImageBackground
            source={authBackground}
            style={styles.bg}
            resizeMode="cover"
          />
          <View style={styles.imageScrim} pointerEvents="none" />
        </BlurTargetView>
        <AuthBlurProvider targetRef={blurTargetRef}>
          <View style={styles.authContent}>{children}</View>
        </AuthBlurProvider>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <View style={styles.bandTop} pointerEvents="none" />
      <View style={styles.bandLens} pointerEvents="none" />
      <View style={styles.content}>{children}</View>
    </View>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    imageScrim: {
      ...StyleSheet.absoluteFill,
      backgroundColor: colors.authImageScrim,
    },
    root: {
      flex: 1,
      backgroundColor: colors.mist,
    },
    bandTop: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      height: '42%',
      backgroundColor: colors.mistDeep,
      opacity: 0.55,
    },
    bandLens: {
      position: 'absolute',
      top: -80,
      right: -60,
      width: 260,
      height: 260,
      borderRadius: 130,
      backgroundColor: colors.signalSoft,
      opacity: 0.7,
    },
    authRoot: {
      flex: 1,
      backgroundColor: colors.authSky,
    },
    blurTarget: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
    },
    bg: {
      flex: 1,
      width: '100%',
      height: '100%',
    },
    content: {
      flex: 1,
    },
    // Keeps the form readable in a wide browser window.
    authContent: {
      flex: 1,
      width: '100%',
      maxWidth: 480,
      alignSelf: 'center',
    },
  });
