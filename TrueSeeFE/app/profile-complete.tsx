import { Redirect } from 'expo-router';
import { isProfileComplete } from '../src/domain/profile';
import { useDeps } from '../src/presentation/deps';
import { ProfileCompleteScreen } from '../src/presentation/ProfileCompleteScreen';
import { useAuthStore } from '../src/presentation/useAuthStore';

export default function ProfileCompleteRoute(): React.JSX.Element {
  const deps = useDeps();
  const status = useAuthStore(deps.authStore, (s) => s.status);
  const user = useAuthStore(deps.authStore, (s) => s.user);

  if (status !== 'signedIn') {
    return <Redirect href="/login" />;
  }
  if (user && isProfileComplete(user)) {
    return <Redirect href="/home" />;
  }

  return (
    <ProfileCompleteScreen
      user={user}
      updateProfile={deps.updateProfile}
      pickAndUploadAvatar={deps.pickAndUploadAvatar}
      signOut={deps.signOut}
    />
  );
}
