import { useEffect, useMemo } from 'react';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { registerGlobals } from '@livekit/react-native';
import { createAuthStore } from '../src/application/authStore';
import { createRegister } from '../src/application/register';
import { createSignIn } from '../src/application/signIn';
import { createSignOut } from '../src/application/signOut';
import { createLoadCurrentUser } from '../src/application/loadCurrentUser';
import { createRestoreSession } from '../src/application/restoreSession';
import { createCheckBackendStatus } from '../src/application/checkBackendStatus';
import { createUpdateProfile } from '../src/application/updateProfile';
import { createPickAndUploadAvatar } from '../src/application/pickAndUploadAvatar';
import { createLoadUserProfileById } from '../src/application/loadUserProfileById';
import { createFollowUser } from '../src/application/followUser';
import { createUnfollowUser } from '../src/application/unfollowUser';
import { createListFollowers } from '../src/application/listFollowers';
import { createListFollowing } from '../src/application/listFollowing';
import { createPostsUseCases } from '../src/application/posts';
import { createRecommendationsUseCases } from '../src/application/recommendations';
import { createPostsSync } from '../src/application/postsSync';
import { createAuthApi } from '../src/infrastructure/authApi';
import {
  createAccessTokenProvider,
  createAuthorizedFetch,
} from '../src/infrastructure/authorizedFetch';
import { createSecureSessionStore } from '../src/infrastructure/secureSessionStore';
import { createHealthClient } from '../src/infrastructure/healthClient';
import { createFollowsApi } from '../src/infrastructure/followsApi';
import { createPostsApi } from '../src/infrastructure/postsApi';
import { createRecommendationsApi } from '../src/infrastructure/recommendationsApi';
import { createUsersApi } from '../src/infrastructure/usersApi';
import { createUsersSearchApi } from '../src/infrastructure/usersSearchApi';
import { createDevicesApi } from '../src/infrastructure/devicesApi';
import { createUploadsApi } from '../src/infrastructure/uploadsApi';
import { createNotificationsApi } from '../src/infrastructure/notificationsApi';
import { createNotificationsUseCases } from '../src/application/notifications';
import { createConversationsApi } from '../src/infrastructure/conversationsApi';
import { createMessagesApi } from '../src/infrastructure/messagesApi';
import { createChatSocket } from '../src/infrastructure/chatSocket';
import { createSqliteMessengerStore } from '../src/infrastructure/sqliteMessengerStore';
import { createNetInfoConnectivity } from '../src/infrastructure/netInfoConnectivity';
import { createExpoMediaPicker } from '../src/infrastructure/expoMediaPicker';
import { createCloudinaryUploader } from '../src/infrastructure/cloudinaryUpload';
import { createDeepfakeDetection } from '../src/application/deepfakeDetection';
import { createDeepfakeHistory } from '../src/application/deepfakeHistory';
import { createPostDeepfakeChecks } from '../src/application/postDeepfakeChecks';
import { createExpoKeptFiles } from '../src/infrastructure/expoKeptFiles';
import { createExpoPostMediaFiles } from '../src/infrastructure/expoPostMediaFiles';
import { createExpoTempFiles } from '../src/infrastructure/expoTempFiles';
import { createExpoVideoFrames } from '../src/infrastructure/expoVideoFrames';
import { createMlKitFaceCropper } from '../src/infrastructure/mlKitFaceCropper';
import { createOnnxFakeScorer } from '../src/infrastructure/onnxFakeScorer';
import { createPostMediaUpload } from '../src/application/postMediaUpload';
import { createMessengerListUseCases } from '../src/application/messengerList';
import { createMessengerThreadUseCases } from '../src/application/messengerThread';
import { createMessengerMediaUseCases } from '../src/application/messengerMedia';
import { createMessengerSync } from '../src/application/messengerSync';
import { createStoriesUseCases } from '../src/application/stories';
import { createStoryQueue } from '../src/application/storyQueue';
import { createExpoStoryFiles } from '../src/infrastructure/expoStoryFiles';
import { createStoriesApi } from '../src/infrastructure/storiesApi';
import { createCallsApi } from '../src/infrastructure/callsApi';
import { createCallsUseCases } from '../src/application/calls';
import { createNativePushBridge } from '../src/infrastructure/nativePushBridge';
import { createPushRegistration } from '../src/application/pushRegistration';
import { readConfig } from '../src/infrastructure/config';
import { DepsProvider, type AppDeps } from '../src/presentation/deps';
import { IncomingCallHost } from '../src/presentation/IncomingCallHost';
import type { ProfileSharePage } from '../src/domain/notification';
import { LoadingScreen } from '../src/presentation/LoadingScreen';
import { useAuthStore } from '../src/presentation/useAuthStore';
import { AppState, Text, View, StyleSheet } from 'react-native';
import { space, type, type Palette } from '../src/theme/tokens';
import {
  useColors,
  useIsDarkMode,
  useThemedStyles,
} from '../src/theme/useTheme';

registerGlobals();

function buildDeps(): AppDeps | { misconfigured: string } {
  const config = readConfig();
  if (!config.ok) {
    return { misconfigured: config.variable };
  }
  const authStore = createAuthStore();
  const sessionStore = createSecureSessionStore();
  const authApi = createAuthApi(config.config.apiBaseUrl);
  const usersApi = createUsersApi(config.config.apiBaseUrl);
  const followsApi = createFollowsApi(config.config.apiBaseUrl);
  const postsApi = createPostsApi(config.config.apiBaseUrl);
  const recommendationsApi = createRecommendationsApi(config.config.apiBaseUrl);
  const uploadsApi = createUploadsApi(config.config.apiBaseUrl);
  const usersSearchApi = createUsersSearchApi(config.config.apiBaseUrl);
  const devicesApi = createDevicesApi(config.config.apiBaseUrl);
  const notificationsApi = createNotificationsApi(config.config.apiBaseUrl);
  const conversationsApi = createConversationsApi(config.config.apiBaseUrl);
  const messagesApi = createMessagesApi(config.config.apiBaseUrl);
  const callsApi = createCallsApi(config.config.apiBaseUrl);
  const chatSocket = createChatSocket(
    config.config.apiBaseUrl,
    createAccessTokenProvider({ authApi, sessionStore }),
  );
  const sqliteMessenger = createSqliteMessengerStore();
  const authorizedFetch = createAuthorizedFetch({ authApi, sessionStore });
  const healthClient = createHealthClient(config.config.apiBaseUrl);
  const checkBackendStatus = createCheckBackendStatus(healthClient);
  const calls = createCallsUseCases(authorizedFetch, callsApi);

  const getUserId = () => {
    const s = authStore.getState();
    return s.status === 'signedIn' ? (s.user?.id ?? null) : null;
  };
  const connectivity = createNetInfoConnectivity();
  const mediaPicker = createExpoMediaPicker();
  const mediaUploader = createCloudinaryUploader();
  const tempFiles = createExpoTempFiles();
  const deepfake = createDeepfakeDetection({
    picker: mediaPicker,
    frames: createExpoVideoFrames(),
    faces: createMlKitFaceCropper(tempFiles),
    scorer: createOnnxFakeScorer(),
    tempFiles,
    postFiles: createExpoPostMediaFiles(),
  });
  const deepfakeHistory = createDeepfakeHistory({
    store: sqliteMessenger,
    files: createExpoKeptFiles('deepfake-history'),
    getUserId,
  });
  const getAuthor = () => {
    const s = authStore.getState();
    const u = s.status === 'signedIn' ? s.user : null;
    return u
      ? {
          id: u.id,
          username: u.username ?? null,
          displayName: u.displayName ?? null,
          avatarUrl: u.avatarUrl ?? null,
          isVerified: u.isVerified,
        }
      : null;
  };
  const postsUseCases = createPostsUseCases({
    authorizedFetch,
    postsApi,
    uploadsApi,
    picker: mediaPicker,
    uploader: mediaUploader,
    store: sqliteMessenger,
    getUserId,
    getAuthor,
  });
  const recommendations = createRecommendationsUseCases(
    authorizedFetch,
    recommendationsApi,
  );
  const uploadPostMedia = createPostMediaUpload(
    authorizedFetch,
    uploadsApi,
    mediaUploader,
  );
  const storiesApi = createStoriesApi(config.config.apiBaseUrl);
  const stories = createStoriesUseCases({
    authorizedFetch,
    storiesApi,
    picker: mediaPicker,
    uploadMedia: uploadPostMedia,
    getUserId,
    getAuthor,
    queue: createStoryQueue({
      authorizedFetch,
      storiesApi,
      uploadMedia: uploadPostMedia,
      store: sqliteMessenger,
      files: createExpoStoryFiles(),
      connectivity,
      getUserId,
    }),
  });
  const postsSync = createPostsSync(
    authorizedFetch,
    postsApi,
    sqliteMessenger,
    getUserId,
    connectivity,
    uploadPostMedia,
  );
  const pushReg = createPushRegistration(authorizedFetch, devicesApi);
  const notificationsUseCases = createNotificationsUseCases(
    authorizedFetch,
    notificationsApi,
  );
  const messengerList = createMessengerListUseCases(
    authorizedFetch,
    conversationsApi,
  );
  const messengerThread = createMessengerThreadUseCases(
    authorizedFetch,
    messagesApi,
    chatSocket,
    sqliteMessenger,
    getUserId,
    connectivity,
  );
  const messengerMedia = createMessengerMediaUseCases(
    authorizedFetch,
    uploadsApi,
    mediaPicker,
    mediaUploader,
  );
  const messengerSync = createMessengerSync(
    authorizedFetch,
    messagesApi,
    sqliteMessenger,
    getUserId,
    connectivity,
  );

  async function listUserShares(
    userId: string,
    cursor?: string,
  ): Promise<
    | { kind: 'ok'; data: ProfileSharePage }
    | { kind: 'rejected' }
    | { kind: 'offline' }
    | { kind: 'error'; message: string }
  > {
    const result = await authorizedFetch((token) =>
      usersApi.listShares(token, userId, cursor),
    );
    if (result.kind === 'ok') return { kind: 'ok', data: result.data };
    if (result.kind === 'rejected') return { kind: 'rejected' };
    if (result.kind === 'offline') return { kind: 'offline' };
    return { kind: 'error', message: result.code ?? 'Could not load shares.' };
  }

  return {
    authStore,
    restoreSession: createRestoreSession(sessionStore, authStore),
    register: createRegister(authApi, sessionStore, authStore),
    signIn: createSignIn(authApi, sessionStore, authStore),
    signOut: createSignOut(authorizedFetch, sessionStore, authStore, (token) =>
      authApi.logout(token),
    ),
    loadCurrentUser: createLoadCurrentUser(
      authorizedFetch,
      authApi,
      sessionStore,
      authStore,
    ),
    updateProfile: createUpdateProfile(
      authorizedFetch,
      usersApi,
      sessionStore,
      authStore,
    ),
    pickAndUploadAvatar: createPickAndUploadAvatar(
      authorizedFetch,
      uploadsApi,
      mediaPicker,
      mediaUploader,
      authStore,
    ),
    loadUserProfileById: createLoadUserProfileById(authorizedFetch, usersApi),
    followUser: createFollowUser(authorizedFetch, followsApi),
    unfollowUser: createUnfollowUser(authorizedFetch, followsApi),
    listFollowers: createListFollowers(authorizedFetch, followsApi),
    listFollowing: createListFollowing(authorizedFetch, followsApi),
    createPost: postsUseCases.createPost,
    updatePost: postsUseCases.updatePost,
    deletePost: postsUseCases.deletePost,
    loadFeed: postsUseCases.loadFeed,
    loadRecommendedFeed: (opts) => recommendations.loadFeed(opts),
    loadSuggestedUsers: (limit) => recommendations.loadSuggestedUsers(limit),
    loadUserPosts: postsUseCases.loadUserPosts,
    likePost: postsUseCases.like,
    unlikePost: postsUseCases.unlike,
    listComments: postsUseCases.listComments,
    commentPost: postsUseCases.comment,
    updateComment: postsUseCases.updateComment,
    deleteComment: postsUseCases.deleteComment,
    sharePost: postsUseCases.share,
    getPost: postsUseCases.getPost,
    pickPostImage: postsUseCases.pickPostImage,
    pickAndUploadPostImage: postsUseCases.pickAndUploadPostImage,
    pickPostVideo: postsUseCases.pickPostVideo,
    searchUsers: async (q, cursor) => {
      const result = await authorizedFetch((token) =>
        usersSearchApi.search(token, q, cursor),
      );
      if (result.kind === 'ok') return { kind: 'ok', data: result.data };
      if (result.kind === 'rejected') return { kind: 'rejected' };
      if (result.kind === 'offline') return { kind: 'offline' };
      return { kind: 'error', message: result.code ?? 'Search failed' };
    },
    startPostsSync: () => postsSync.start(),
    onQueuedPostSettled: (listener) => postsSync.subscribe(listener),
    registerPush: () => pushReg.register(),
    push: createNativePushBridge(config.config.apiBaseUrl),
    listNotifications: (opts) => notificationsUseCases.list(opts),
    markNotificationRead: (id) => notificationsUseCases.markRead(id),
    markAllNotificationsRead: () => notificationsUseCases.markAllRead(),
    listUserShares,
    checkBackendStatus,
    listConversations: (opts) => messengerList.list(opts),
    getConversation: (id) => messengerList.get(id),
    markConversationRead: (id) => messengerList.markRead(id),
    createDirectChat: (peerUserId) => messengerList.createDirect(peerUserId),
    createGroupChat: (title, memberIds) =>
      messengerList.createGroup(title, memberIds),
    listEligibleChatPeers: () => messengerList.eligiblePeers(),
    loadMessages: (id) => messengerThread.loadHistory(id),
    sendChatText: (id, body) => messengerThread.sendText(id, body),
    sendChatMedia: (id, input) => messengerThread.sendMedia(id, input),
    retryChatMessage: (message) => messengerThread.retry(message),
    onQueuedMessageSettled: (listener) => messengerSync.subscribe(listener),
    ackMessageDelivered: (id) => messengerThread.ackDelivered(id),
    connectChatSocket: () => messengerThread.connectSocket(),
    disconnectChatSocket: () => messengerThread.disconnectSocket(),
    joinChatConversation: (id) => messengerThread.join(id),
    leaveChatConversation: (id) => messengerThread.leave(id),
    subscribeChatSocket: (handlers) =>
      messengerThread.subscribeSocket(handlers),
    pickChatImage: () => messengerMedia.pickAndBuildImageInput(),
    pickChatVideo: () => messengerMedia.pickAndBuildVideoInput(),
    startMessengerSync: () => messengerSync.start(),
    pickDeepfakeVideo: deepfake.pickVideo,
    analyzeDeepfakeVideo: deepfake.analyzeVideo,
    listDeepfakeHistory: deepfakeHistory.list,
    addDeepfakeHistory: deepfakeHistory.add,
    postDeepfakeChecks: createPostDeepfakeChecks(deepfake.analyzePostMedia),
    startCall: (conversationId, mediaType) =>
      calls.start(conversationId, mediaType),
    acceptCall: (callId) => calls.accept(callId),
    rejectCall: (callId) => calls.reject(callId),
    endCall: (callId) => calls.end(callId),
    markCallConnected: (callId) => calls.markConnected(callId),
    listCalls: (opts) => calls.list(opts),
    stories,
  };
}

function RootNavigator({ deps }: { deps: AppDeps }): React.JSX.Element {
  const status = useAuthStore(deps.authStore, (s) => s.status);
  const colors = useColors();
  const dark = useIsDarkMode();
  // Light keeps the default navigation theme; dark paints behind screens.
  const navigationTheme = useMemo(
    () =>
      dark
        ? {
            ...DarkTheme,
            colors: {
              ...DarkTheme.colors,
              background: colors.canvas,
              card: colors.surface,
              border: colors.hairline,
            },
          }
        : DefaultTheme,
    [colors, dark],
  );

  useEffect(() => {
    void deps.restoreSession();
  }, [deps]);

  useEffect(() => {
    if (status !== 'signedIn') return;
    void deps.loadCurrentUser();
    const stopMsg = deps.startMessengerSync();
    const stopPosts = deps.startPostsSync();
    const stopStories = deps.stories.startSync();
    return () => {
      stopMsg();
      stopPosts();
      stopStories();
    };
  }, [deps, status]);

  const userId = useAuthStore(deps.authStore, (s) => s.user?.id ?? null);
  useEffect(() => {
    // "restoring" says nothing yet about who is signed in.
    if (status === 'signedOut') deps.push.setAccount(null);
    if (status !== 'signedIn' || !userId) return;
    deps.push.setAccount(userId);

    let registered = false;
    const register = async (): Promise<void> => {
      if (!registered) registered = await deps.registerPush();
    };
    void register();
    // Offline at start, or the permission was given later in Settings.
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void register();
    });
    return () => sub.remove();
  }, [deps, status, userId]);

  if (status === 'restoring') {
    return <LoadingScreen />;
  }

  return (
    <ThemeProvider value={navigationTheme}>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false, animation: 'fade' }} />
      {status === 'signedIn' ? <IncomingCallHost /> : null}
    </ThemeProvider>
  );
}

export default function RootLayout(): React.JSX.Element {
  const styles = useThemedStyles(createStyles);
  const built = useMemo(() => buildDeps(), []);

  if ('misconfigured' in built) {
    return (
      <View style={styles.misconfigured}>
        <Text style={styles.brand}>TrueSee</Text>
        <Text style={styles.error}>
          Configuration error: {built.misconfigured} is missing or invalid
        </Text>
      </View>
    );
  }

  return (
    <DepsProvider deps={built}>
      <RootNavigator deps={built} />
    </DepsProvider>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    misconfigured: {
      flex: 1,
      backgroundColor: colors.mist,
      alignItems: 'center',
      justifyContent: 'center',
      padding: space.lg,
    },
    brand: {
      ...type.brand,
      color: colors.ink,
      marginBottom: space.md,
    },
    error: {
      ...type.body,
      color: colors.fault,
      textAlign: 'center',
    },
  });
