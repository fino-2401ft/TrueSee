import { useLocalSearchParams } from 'expo-router';
import { PostDetailScreen } from '../../../src/presentation/PostDetailScreen';
import { useDeps } from '../../../src/presentation/deps';

export default function PostDetailRoute(): React.JSX.Element {
  const deps = useDeps();
  const { id } = useLocalSearchParams<{ id: string }>();
  return <PostDetailScreen postId={String(id)} getPost={deps.getPost} />;
}
