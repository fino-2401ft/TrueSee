import { Redirect, useLocalSearchParams } from 'expo-router';
import { useDeps } from '../../../src/presentation/deps';
import { ProfileScreen } from '../../../src/presentation/ProfileScreen';
import { useAuthStore } from '../../../src/presentation/useAuthStore';

export default function UserProfileRoute(): React.JSX.Element {
  const id = String(useLocalSearchParams<{ id: string }>().id);
  const deps = useDeps();
  const myId = useAuthStore(deps.authStore, (s) => s.user?.id);
  if (id === myId) return <Redirect href="/profile" />;
  return <ProfileScreen key={id} userId={id} />;
}
