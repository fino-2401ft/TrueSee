import { useLocalSearchParams } from 'expo-router';
import { FollowListScreen } from '../../../../src/presentation/FollowListScreen';
import { useDeps } from '../../../../src/presentation/deps';

export default function FollowersRoute(): React.JSX.Element {
  const { id } = useLocalSearchParams<{ id: string | string[] }>();
  const deps = useDeps();
  const userId = Array.isArray(id) ? id[0] : id;
  return (
    <FollowListScreen
      title="Followers"
      userId={userId ?? ''}
      loadPage={deps.listFollowers}
    />
  );
}
