import { useLocalSearchParams } from 'expo-router';
import { useDeps } from '../../../src/presentation/deps';
import { useAuthStore } from '../../../src/presentation/useAuthStore';
import { UserProfileScreen } from '../../../src/presentation/UserProfileScreen';

export default function UserProfileRoute(): React.JSX.Element {
  const { id } = useLocalSearchParams<{ id: string | string[] }>();
  const deps = useDeps();
  const me = useAuthStore(deps.authStore, (s) => s.user);
  const userId = Array.isArray(id) ? id[0] : id;
  return (
    <UserProfileScreen
      id={userId ?? ''}
      me={me}
      loadUserProfileById={deps.loadUserProfileById}
      followUser={deps.followUser}
      unfollowUser={deps.unfollowUser}
    />
  );
}
