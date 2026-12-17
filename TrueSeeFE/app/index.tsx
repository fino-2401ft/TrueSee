import { Redirect } from 'expo-router';
import { isProfileComplete } from '../src/domain/profile';
import { useDeps } from '../src/presentation/deps';
import { useAuthStore } from '../src/presentation/useAuthStore';

export default function Index(): React.JSX.Element {
  const { authStore } = useDeps();
  const status = useAuthStore(authStore, (s) => s.status);
  const user = useAuthStore(authStore, (s) => s.user);
  if (status === 'signedIn') {
    if (user && isProfileComplete(user)) {
      return <Redirect href="/home" />;
    }
    return <Redirect href="/profile-complete" />;
  }
  return <Redirect href="/login" />;
}
