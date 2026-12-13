import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors, space } from '../theme/tokens';

type NavKey = 'home' | 'messenger' | 'create' | 'notifications' | 'profile';

interface BottomNavProps {
  active: NavKey;
}

export function BottomNav({ active }: BottomNavProps): React.JSX.Element {
  const router = useRouter();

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
          color={active === 'home' ? colors.ink : '#94a3b8'}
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
          color={active === 'messenger' ? colors.messengerBlue : '#94a3b8'}
        />
        {active === 'messenger' ? <View style={styles.activeDot} /> : null}
      </Pressable>

      <Pressable
        onPress={() => router.push('/home')}
        style={styles.centerWrap}
        accessibilityRole="button"
        accessibilityLabel="Create post"
      >
        <View style={styles.centerBtn}>
          <Ionicons name="add" size={28} color={colors.white} />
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
          color={active === 'notifications' ? colors.ink : '#94a3b8'}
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
          color={active === 'profile' ? colors.ink : '#94a3b8'}
        />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: '#e2e8f0',
    backgroundColor: colors.white,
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
    backgroundColor: '#0B5F9E',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0B5F9E',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 6,
    borderWidth: 3,
    borderColor: colors.white,
  },
});
