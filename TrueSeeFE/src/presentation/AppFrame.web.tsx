import type { ReactNode } from 'react';
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { usePathname, useRouter, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import truseeEye from '../../assets/truesee_eye.png';
import { space, type Palette } from '../theme/tokens';
import { useColors, useThemedStyles } from '../theme/useTheme';

const SIDE_NAV_MIN_WIDTH = 900;
const CONTENT_MAX_WIDTH = 720;

const ITEMS = [
  { href: '/home', label: 'Home', icon: 'home' },
  { href: '/search', label: 'Search', icon: 'search' },
  { href: '/messenger', label: 'Messenger', icon: 'chatbubbles' },
  { href: '/deepfake', label: 'Deepfake check', icon: 'shield-checkmark' },
  { href: '/notifications', label: 'Notifications', icon: 'notifications' },
  { href: '/profile', label: 'Profile', icon: 'person' },
  { href: '/settings', label: 'Settings', icon: 'settings' },
] as const satisfies readonly { href: Href; label: string; icon: string }[];

/** True when the side bar replaces the bar at the bottom. */
export function useSideNav(): boolean {
  return useWindowDimensions().width >= SIDE_NAV_MIN_WIDTH;
}

function SideNav(): React.JSX.Element {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const pathname = usePathname();
  return (
    <View style={styles.nav} role="navigation">
      <View style={styles.brand}>
        <Image source={truseeEye} style={styles.eye} resizeMode="contain" />
        <Text style={styles.brandText}>TrueSee</Text>
      </View>
      {ITEMS.map(({ href, label, icon }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Pressable
            key={href}
            onPress={() => router.navigate(href)}
            style={[styles.item, active && styles.itemActive]}
            accessibilityRole="link"
            aria-current={active ? 'page' : undefined}
          >
            <Ionicons
              name={active ? icon : `${icon}-outline`}
              size={22}
              color={active ? colors.ink : colors.iconInactive}
            />
            <Text style={[styles.label, active && styles.labelActive]}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Keeps screens readable on a wide window, next to a side bar. */
export function AppFrame({
  children,
}: {
  children: ReactNode;
}): React.JSX.Element {
  const styles = useThemedStyles(createStyles);
  // A call takes the whole window; leaving its screen would hang up.
  const inCall = usePathname().startsWith('/call/');
  const sideNav = useSideNav() && !inCall;
  // The same tree at every width: resizing must not restart the screens.
  return (
    <View style={styles.frame}>
      {sideNav ? <SideNav /> : null}
      <View style={styles.main}>
        <View style={[styles.content, inCall && styles.wide]}>{children}</View>
      </View>
    </View>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    frame: { flex: 1, flexDirection: 'row', backgroundColor: colors.canvas },
    nav: {
      width: 240,
      padding: space.md,
      gap: 4,
      borderRightWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
      backgroundColor: colors.surface,
    },
    brand: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 12,
      paddingVertical: space.md,
    },
    eye: { width: 34, height: 34 },
    brandText: { fontSize: 20, fontWeight: '800', color: colors.ink },
    item: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
      minHeight: 46,
      paddingHorizontal: 12,
      borderRadius: 12,
    },
    itemActive: { backgroundColor: colors.surfaceMuted },
    label: { fontSize: 15, fontWeight: '500', color: colors.ink },
    labelActive: { fontWeight: '700' },
    main: { flex: 1, alignItems: 'center' },
    content: { flex: 1, width: '100%', maxWidth: CONTENT_MAX_WIDTH },
    wide: { maxWidth: '100%' },
  });
