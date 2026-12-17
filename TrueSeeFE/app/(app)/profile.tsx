import { useDeps } from '../../src/presentation/deps';
import { ProfileScreen } from '../../src/presentation/ProfileScreen';
import { useAuthStore } from '../../src/presentation/useAuthStore';

export default function ProfileRoute(): React.JSX.Element {
  const deps = useDeps();
  const userId = useAuthStore(deps.authStore, (s) => s.user?.id ?? '');
  return <ProfileScreen userId={userId} />;
}
