import { useDeps } from '../../src/presentation/deps';
import { EditProfileScreen } from '../../src/presentation/EditProfileScreen';
import { useAuthStore } from '../../src/presentation/useAuthStore';

export default function EditProfileRoute(): React.JSX.Element {
  const deps = useDeps();
  const user = useAuthStore(deps.authStore, (s) => s.user);
  return (
    <EditProfileScreen
      user={user}
      updateProfile={deps.updateProfile}
      pickAndUploadAvatar={deps.pickAndUploadAvatar}
      pickAndUploadPostImage={deps.pickAndUploadPostImage}
    />
  );
}
