import { Image, Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import truseeEye from '../../assets/truesee_eye.png';
import { space, type Palette } from '../theme/tokens';
import { useColors, useThemedStyles } from '../theme/useTheme';
import { useSideNav } from './AppFrame';

type NavKey = 'home' | 'messenger' | 'deepfake' | 'notifications' | 'profile';

interface BottomNavProps {
  active: NavKey;
}

export function BottomNav({
  active,
}: BottomNavProps): React.JSX.Element | null {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  if (useSideNav()) return null;

  return (
    <View style={styles.wrap}>
      <Pressable
        onPress={() => router.push('/home')}
        style={styles.item}
        accessibilityRole="button"
        accessibilityLabel="Home"
      >
        <Ionicons
          name={active === 'home' ? 'home' : 'home-outline'}
          size={22}
          color={active === 'home' ? colors.ink : colors.iconInactive}
        />
      </Pressable>

      <Pressable
        onPress={() => router.push('/messenger')}
        style={styles.item}
        accessibilityRole="button"
        accessibilityLabel="Messenger"
      >
        <Ionicons
          name={active === 'messenger' ? 'chatbubbles' : 'chatbubbles-outline'}
          size={22}
          color={
            active === 'messenger' ? colors.messengerBlue : colors.iconInactive
          }
        />
        {active === 'messenger' ? <View style={styles.activeDot} /> : null}
      </Pressable>

      <Pressable
        onPress={() => router.push('/deepfake')}
        style={styles.centerWrap}
        accessibilityRole="button"
        accessibilityLabel="Deepfake check"
        accessibilityState={{ selected: active === 'deepfake' }}
      >
        <View style={styles.centerBtn}>
          <Image source={truseeEye} style={styles.eye} resizeMode="contain" />
        </View>
      </Pressable>

      <Pressable
        onPress={() => router.push('/notifications')}
        style={styles.item}
        accessibilityRole="button"
        accessibilityLabel="Notifications"
      >
        <Ionicons
          name={
            active === 'notifications'
              ? 'notifications'
              : 'notifications-outline'
          }
          size={22}
          color={active === 'notifications' ? colors.ink : colors.iconInactive}
        />
      </Pressable>

      <Pressable
        onPress={() => router.push('/profile')}
        style={styles.item}
        accessibilityRole="button"
        accessibilityLabel="Profile"
      >
        <Ionicons
          name={active === 'profile' ? 'person' : 'person-outline'}
          size={22}
          color={active === 'profile' ? colors.ink : colors.iconInactive}
        />
      </Pressable>
    </View>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    wrap: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      borderTopWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
      backgroundColor: colors.surface,
      paddingBottom: 10,
      paddingTop: 8,
      paddingHorizontal: space.sm,
    },
    item: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: 40,
      gap: 3,
    },
    activeDot: {
      width: 5,
      height: 5,
      borderRadius: 3,
      backgroundColor: colors.messengerBlue,
    },
    centerWrap: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: -22,
    },
    centerBtn: {
      width: 56,
      height: 56,
      borderRadius: 28,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: colors.brandDeep,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.35,
      shadowRadius: 10,
      elevation: 6,
      borderWidth: 2,
      borderColor: colors.brandDeep,
    },
    eye: { width: 42, height: 42 },
  });
