import { useDeps } from '../../src/presentation/deps';
import { PostsScreen } from '../../src/presentation/PostsScreen';
import { useAuthStore } from '../../src/presentation/useAuthStore';

export default function PostsRoute(): React.JSX.Element {
  const deps = useDeps();
  const user = useAuthStore(deps.authStore, (s) => s.user);
  return (
    <PostsScreen
      user={user}
      createPost={deps.createPost}
      loadFeed={deps.loadFeed}
      like={deps.likePost}
      unlike={deps.unlikePost}
      listComments={deps.listComments}
      comment={deps.commentPost}
      updateComment={deps.updateComment}
      deleteComment={deps.deleteComment}
      share={deps.sharePost}
      pickPostImage={deps.pickPostImage}
      onQueuedPostSettled={deps.onQueuedPostSettled}
      pickAndUploadPostVideo={deps.pickAndUploadPostVideo}
    />
  );
}
