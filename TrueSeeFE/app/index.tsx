import { Redirect } from 'expo-router';
import { useDeps } from '../src/presentation/deps';
import { useAuthStore } from '../src/presentation/useAuthStore';

export default function Index(): React.JSX.Element {
  const { authStore } = useDeps();
  const status = useAuthStore(authStore, (s) => s.status);
  if (status === 'signedIn') {
    return <Redirect href="/home" />;
  }
  return <Redirect href="/login" />;
}
