import { useDeps } from '../../src/presentation/deps';
import { SettingsScreen } from '../../src/presentation/SettingsScreen';
import { useAuthStore } from '../../src/presentation/useAuthStore';

export default function SettingsRoute(): React.JSX.Element {
  const deps = useDeps();
  const user = useAuthStore(deps.authStore, (s) => s.user);
  return <SettingsScreen user={user} signOut={deps.signOut} />;
}
