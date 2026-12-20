import { useDeps } from '../../src/presentation/deps';
import { PostsScreen } from '../../src/presentation/PostsScreen';
import { useAuthStore } from '../../src/presentation/useAuthStore';

export default function HomeRoute(): React.JSX.Element {
  const deps = useDeps();
  const user = useAuthStore(deps.authStore, (s) => s.user);
  return (
    <PostsScreen
      user={user}
      createPost={deps.createPost}
      loadFeed={deps.loadFeed}
      loadRecommendedFeed={deps.loadRecommendedFeed}
      like={deps.likePost}
      unlike={deps.unlikePost}
      listComments={deps.listComments}
      comment={deps.commentPost}
      share={deps.sharePost}
      pickPostImage={deps.pickPostImage}
      pickPostVideo={deps.pickPostVideo}
      onQueuedPostSettled={deps.onQueuedPostSettled}
    />
  );
}
