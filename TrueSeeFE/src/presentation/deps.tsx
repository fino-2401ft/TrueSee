import { createContext, useContext } from 'react';
import type { PushBridge } from '../application/pushPorts';
import type { AuthStore } from '../application/authStore';
import type { createRegister } from '../application/register';
import type { createSignIn } from '../application/signIn';
import type { createSignOut } from '../application/signOut';
import type { createLoadCurrentUser } from '../application/loadCurrentUser';
import type { createRestoreSession } from '../application/restoreSession';
import type { createUpdateProfile } from '../application/updateProfile';
import type { createPickAndUploadAvatar } from '../application/pickAndUploadAvatar';
import type { createLoadUserProfileById } from '../application/loadUserProfileById';
import type { createFollowUser } from '../application/followUser';
import type { createUnfollowUser } from '../application/unfollowUser';
import type { createListFollowers } from '../application/listFollowers';
import type { createListFollowing } from '../application/listFollowing';
import type { createPostsUseCases } from '../application/posts';
import type { createMessengerListUseCases } from '../application/messengerList';
import type { createMessengerThreadUseCases } from '../application/messengerThread';
import type { createMessengerMediaUseCases } from '../application/messengerMedia';
import type {
  createMessengerSync,
  QueuedMessageEvent,
} from '../application/messengerSync';
import type { QueuedPostEvent } from '../application/postsSync';
import type { createCallsUseCases } from '../application/calls';
import type { createStoriesUseCases } from '../application/stories';
import type { createDeepfakeDetection } from '../application/deepfakeDetection';
import type { createDeepfakeHistory } from '../application/deepfakeHistory';
import type { createPostDeepfakeChecks } from '../application/postDeepfakeChecks';
import type { createRecommendationsUseCases } from '../application/recommendations';
import type { ChatSocketHandlers } from '../infrastructure/chatSocket';
import type { ReachabilityState } from '../domain/connectionState';
import type { SendMessageInput } from '../domain/message';
import type { CallMediaType } from '../domain/call';

export interface AppDeps {
  authStore: AuthStore;
  restoreSession: ReturnType<typeof createRestoreSession>;
  register: ReturnType<typeof createRegister>;
  signIn: ReturnType<typeof createSignIn>;
  signOut: ReturnType<typeof createSignOut>;
  loadCurrentUser: ReturnType<typeof createLoadCurrentUser>;
  updateProfile: ReturnType<typeof createUpdateProfile>;
  pickAndUploadAvatar: ReturnType<typeof createPickAndUploadAvatar>;
  loadUserProfileById: ReturnType<typeof createLoadUserProfileById>;
  followUser: ReturnType<typeof createFollowUser>;
  unfollowUser: ReturnType<typeof createUnfollowUser>;
  listFollowers: ReturnType<typeof createListFollowers>;
  listFollowing: ReturnType<typeof createListFollowing>;
  createPost: ReturnType<typeof createPostsUseCases>['createPost'];
  updatePost: ReturnType<typeof createPostsUseCases>['updatePost'];
  deletePost: ReturnType<typeof createPostsUseCases>['deletePost'];
  loadFeed: ReturnType<typeof createPostsUseCases>['loadFeed'];
  loadRecommendedFeed: ReturnType<
    typeof createRecommendationsUseCases
  >['loadFeed'];
  loadSuggestedUsers: ReturnType<
    typeof createRecommendationsUseCases
  >['loadSuggestedUsers'];
  loadUserPosts: ReturnType<typeof createPostsUseCases>['loadUserPosts'];
  likePost: ReturnType<typeof createPostsUseCases>['like'];
  unlikePost: ReturnType<typeof createPostsUseCases>['unlike'];
  listComments: ReturnType<typeof createPostsUseCases>['listComments'];
  commentPost: ReturnType<typeof createPostsUseCases>['comment'];
  updateComment: ReturnType<typeof createPostsUseCases>['updateComment'];
  deleteComment: ReturnType<typeof createPostsUseCases>['deleteComment'];
  sharePost: ReturnType<typeof createPostsUseCases>['share'];
  getPost: ReturnType<typeof createPostsUseCases>['getPost'];
  pickPostImage: ReturnType<typeof createPostsUseCases>['pickPostImage'];
  pickAndUploadPostImage: ReturnType<
    typeof createPostsUseCases
  >['pickAndUploadPostImage'];
  pickPostVideo: ReturnType<typeof createPostsUseCases>['pickPostVideo'];
  searchUsers: (
    q: string,
    cursor?: string,
  ) => Promise<
    | {
        kind: 'ok';
        data: import('../infrastructure/usersSearchApi').UserSearchPage;
      }
    | { kind: 'rejected' }
    | { kind: 'offline' }
    | { kind: 'error'; message: string }
  >;
  startPostsSync: () => () => void;
  onQueuedPostSettled: (
    listener: (event: QueuedPostEvent) => void,
  ) => () => void;
  registerPush: () => Promise<boolean>;
  push: PushBridge;
  listNotifications: ReturnType<
    typeof import('../application/notifications').createNotificationsUseCases
  >['list'];
  markNotificationRead: ReturnType<
    typeof import('../application/notifications').createNotificationsUseCases
  >['markRead'];
  markAllNotificationsRead: ReturnType<
    typeof import('../application/notifications').createNotificationsUseCases
  >['markAllRead'];
  listUserShares: (
    userId: string,
    cursor?: string,
  ) => Promise<
    | { kind: 'ok'; data: import('../domain/notification').ProfileSharePage }
    | { kind: 'rejected' }
    | { kind: 'offline' }
    | { kind: 'error'; message: string }
  >;
  checkBackendStatus: () => Promise<ReachabilityState>;
  listConversations: ReturnType<typeof createMessengerListUseCases>['list'];
  getConversation: ReturnType<typeof createMessengerListUseCases>['get'];
  markConversationRead: ReturnType<
    typeof createMessengerListUseCases
  >['markRead'];
  createDirectChat: ReturnType<
    typeof createMessengerListUseCases
  >['createDirect'];
  createGroupChat: ReturnType<
    typeof createMessengerListUseCases
  >['createGroup'];
  listEligibleChatPeers: ReturnType<
    typeof createMessengerListUseCases
  >['eligiblePeers'];
  loadMessages: ReturnType<typeof createMessengerThreadUseCases>['loadHistory'];
  sendChatText: ReturnType<typeof createMessengerThreadUseCases>['sendText'];
  sendChatMedia: ReturnType<typeof createMessengerThreadUseCases>['sendMedia'];
  retryChatMessage: ReturnType<typeof createMessengerThreadUseCases>['retry'];
  onQueuedMessageSettled: (
    listener: (event: QueuedMessageEvent) => void,
  ) => () => void;
  ackMessageDelivered: ReturnType<
    typeof createMessengerThreadUseCases
  >['ackDelivered'];
  connectChatSocket: ReturnType<
    typeof createMessengerThreadUseCases
  >['connectSocket'];
  disconnectChatSocket: ReturnType<
    typeof createMessengerThreadUseCases
  >['disconnectSocket'];
  joinChatConversation: ReturnType<
    typeof createMessengerThreadUseCases
  >['join'];
  leaveChatConversation: ReturnType<
    typeof createMessengerThreadUseCases
  >['leave'];
  subscribeChatSocket: (handlers: ChatSocketHandlers) => () => void;
  pickChatImage: ReturnType<
    typeof createMessengerMediaUseCases
  >['pickAndBuildImageInput'];
  pickChatVideo: ReturnType<
    typeof createMessengerMediaUseCases
  >['pickAndBuildVideoInput'];
  startMessengerSync: ReturnType<typeof createMessengerSync>['start'];
  pickDeepfakeVideo: ReturnType<typeof createDeepfakeDetection>['pickVideo'];
  analyzeDeepfakeVideo: ReturnType<
    typeof createDeepfakeDetection
  >['analyzeVideo'];
  listDeepfakeHistory: ReturnType<typeof createDeepfakeHistory>['list'];
  addDeepfakeHistory: ReturnType<typeof createDeepfakeHistory>['add'];
  postDeepfakeChecks: ReturnType<typeof createPostDeepfakeChecks>;
  startCall: (
    conversationId: string,
    mediaType: CallMediaType,
  ) => ReturnType<ReturnType<typeof createCallsUseCases>['start']>;
  acceptCall: ReturnType<typeof createCallsUseCases>['accept'];
  joinCall: ReturnType<typeof createCallsUseCases>['join'];
  rejectCall: ReturnType<typeof createCallsUseCases>['reject'];
  endCall: ReturnType<typeof createCallsUseCases>['end'];
  markCallConnected: ReturnType<typeof createCallsUseCases>['markConnected'];
  listCalls: ReturnType<typeof createCallsUseCases>['list'];
  stories: ReturnType<typeof createStoriesUseCases>;
}

const DepsContext = createContext<AppDeps | null>(null);

export function DepsProvider({
  deps,
  children,
}: {
  deps: AppDeps;
  children: React.ReactNode;
}): React.JSX.Element {
  return <DepsContext.Provider value={deps}>{children}</DepsContext.Provider>;
}

export function useDeps(): AppDeps {
  const deps = useContext(DepsContext);
  if (!deps) {
    throw new Error('AppDeps not provided');
  }
  return deps;
}

export type { SendMessageInput };
