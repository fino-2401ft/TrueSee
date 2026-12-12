import { useDeps } from '../../src/presentation/deps';
import { ProfileScreen } from '../../src/presentation/ProfileScreen';
import { useAuthStore } from '../../src/presentation/useAuthStore';

export default function ProfileRoute(): React.JSX.Element {
  const deps = useDeps();
  const user = useAuthStore(deps.authStore, (s) => s.user);
  return (
    <ProfileScreen
      user={user}
      loadFeed={deps.loadFeed}
      loadProfileById={async (id) => {
        const out = await deps.loadUserProfileById(id);
        if (out.kind === 'ok') return { kind: 'ok', data: out.profile };
        return out;
      }}
      listShares={deps.listUserShares}
      like={deps.likePost}
      unlike={deps.unlikePost}
    />
  );
}
