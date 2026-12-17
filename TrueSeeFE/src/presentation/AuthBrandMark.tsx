import { Image, StyleSheet, View } from 'react-native';
import trueseeLogo from '../../assets/truesee_logo_auth.png';
import trueseeLogoDark from '../../assets/truesee_logo_auth_dark.png';
import { useIsDarkMode } from '../theme/useTheme';

type BrandSize = 'auth' | 'page' | 'header';

/** Width matches cropped logo aspect (~4.69). Header stays compact for the feed bar. */
const SIZE: Record<BrandSize, { width: number; height: number }> = {
  auth: { width: 240, height: 51 },
  page: { width: 200, height: 43 },
  header: { width: 158, height: 34 },
};

/** Shared TrueSee logo; the dark copy only lightens the lettering. */
export function AuthBrandMark({
  size = 'auth',
}: {
  size?: BrandSize;
}): React.JSX.Element {
  const isDark = useIsDarkMode();
  return (
    <View style={styles.wrap} accessibilityRole="header">
      <Image
        source={isDark ? trueseeLogoDark : trueseeLogo}
        style={SIZE[size]}
        resizeMode="contain"
        accessibilityLabel="TrueSee"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'flex-start',
    alignSelf: 'flex-start',
    justifyContent: 'center',
  },
});
