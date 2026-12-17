import { useLocalSearchParams } from 'expo-router';
import { FollowListScreen } from '../../../../src/presentation/FollowListScreen';
import { useDeps } from '../../../../src/presentation/deps';

export default function FollowingRoute(): React.JSX.Element {
  const { id } = useLocalSearchParams<{ id: string | string[] }>();
  const deps = useDeps();
  const userId = Array.isArray(id) ? id[0] : id;
  return (
    <FollowListScreen
      title="Following"
      userId={userId ?? ''}
      loadPage={deps.listFollowing}
    />
  );
}
