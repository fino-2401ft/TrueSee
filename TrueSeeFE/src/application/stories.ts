import type { AuthorizedFetch } from '../infrastructure/authorizedFetch';
import type { StoriesApi } from '../infrastructure/storiesApi';
import { guessMimeType } from '../domain/media';
import {
  STORY_MAX_VIDEO_SECONDS,
  activeGroups,
  withQueuedStories,
  type Story,
  type StoryAuthor,
  type StoryDraft,
  type StoryGroup,
  type StoryMediaType,
} from '../domain/story';
import type { MediaPicker } from './mediaPorts';
import type { UploadPostMedia } from './postMediaUpload';
import { newClientId } from './posts';
import type { StoryQueue } from './storyQueue';

export type StoryOutcome<T> =
  | { kind: 'ok'; data: T }
  | { kind: 'rejected' }
  | { kind: 'offline' }
  | { kind: 'error'; message: string };

export interface StoriesUseCaseDeps {
  authorizedFetch: AuthorizedFetch;
  storiesApi: StoriesApi;
  picker: MediaPicker;
  uploadMedia: UploadPostMedia;
  getUserId: () => string | null;
  queue: StoryQueue;
  /** The signed-in user, shown as the author of waiting stories. */
  getAuthor: () => StoryAuthor | null;
}

function mapFailure(
  result: { kind: 'rejected' } | { kind: 'offline' } | { kind: 'failed' },
  message: string,
): Exclude<StoryOutcome<never>, { kind: 'ok' }> {
  return result.kind === 'failed' ? { kind: 'error', message } : result;
}

export function createStoriesUseCases(deps: StoriesUseCaseDeps) {
  const { authorizedFetch, storiesApi, picker, uploadMedia, getUserId, queue } =
    deps;
  // Kept so the viewer opens at once with what the home row already loaded.
  let cache: { userId: string | null; groups: StoryGroup[] } = {
    userId: null,
    groups: [],
  };

  function patch(storyId: string, change: Partial<Story>): void {
    cache = {
      ...cache,
      groups: cache.groups.map((g) => ({
        ...g,
        stories: g.stories.map((s) =>
          s.id === storyId ? { ...s, ...change } : s,
        ),
      })),
    };
  }

  function cached(): StoryGroup[] {
    return cache.userId === getUserId()
      ? activeGroups(cache.groups, Date.now())
      : [];
  }

  /** Saves the story on the phone, to be sent when there is a connection. */
  async function shareLater(
    draft: StoryDraft,
    details: { caption?: string; location?: string; remoteUrl?: string },
  ): Promise<StoryOutcome<Story>> {
    const userId = getUserId();
    if (!userId) return { kind: 'offline' };
    try {
      const story = await queue.add(userId, draft, details);
      const queued = await queue.list(userId);
      const groups = withQueuedStories(cached(), deps.getAuthor(), queued);
      cache = { userId, groups };
      return { kind: 'ok', data: story };
    } catch {
      return {
        kind: 'error',
        message: 'You are offline and the story could not be saved.',
      };
    }
  }

  return {
    cached,
    /** Sends waiting stories in the background until the result is called. */
    startSync: () => queue.start(),
    /** Tells when a waiting story was sent or could not be sent. */
    onQueueChanged: (listener: () => void) => queue.subscribe(listener),
    retry: (storyId: string) => queue.retry(storyId),

    async list(): Promise<StoryOutcome<StoryGroup[]>> {
      const userId = getUserId();
      const result = await authorizedFetch((token) => storiesApi.list(token));
      if (result.kind === 'rejected') return result;
      const queued = userId ? await queue.list(userId) : [];
      const groups = withQueuedStories(
        result.kind === 'ok' ? result.data.items : cached(),
        deps.getAuthor(),
        queued,
      );
      if (result.kind !== 'ok' && groups.length === 0) {
        return mapFailure(result, 'Could not load stories.');
      }
      cache = { userId, groups };
      return { kind: 'ok', data: groups };
    },

    /** Returns null when the person closes the picker. */
    async pick(
      mediaType: StoryMediaType,
    ): Promise<StoryOutcome<StoryDraft | null>> {
      const picked =
        mediaType === 'IMAGE'
          ? await picker.pickImage({ quality: 0.8 })
          : await picker.pickVideo({
              maxDurationSeconds: STORY_MAX_VIDEO_SECONDS,
            });
      if (picked.kind === 'denied') {
        return { kind: 'error', message: 'Photo library permission denied.' };
      }
      if (picked.kind === 'cancelled') return { kind: 'ok', data: null };
      const { uri, base64, mimeType, durationSeconds } = picked.media;
      const clientStoryId = newClientId();
      if (mediaType === 'IMAGE') {
        const mime = guessMimeType(mimeType, uri, 'image/jpeg');
        return {
          kind: 'ok',
          data: {
            clientStoryId,
            mediaType,
            previewUri: uri,
            uploadUri: base64 ? `data:${mime};base64,${base64}` : uri,
          },
        };
      }
      if (!durationSeconds) {
        return { kind: 'error', message: 'This video cannot be read.' };
      }
      if (durationSeconds > STORY_MAX_VIDEO_SECONDS) {
        return {
          kind: 'error',
          message: `Videos can be up to ${STORY_MAX_VIDEO_SECONDS} seconds long.`,
        };
      }
      return {
        kind: 'ok',
        data: {
          clientStoryId,
          mediaType,
          previewUri: uri,
          uploadUri: uri,
          durationSeconds,
        },
      };
    },

    async share(
      draft: StoryDraft,
      details: { caption: string; location: string },
    ): Promise<StoryOutcome<Story>> {
      const text = {
        caption: details.caption.trim() || undefined,
        location: details.location.trim() || undefined,
      };
      const uploaded = await uploadMedia({
        mediaType: draft.mediaType,
        uri: draft.uploadUri,
      });
      if (uploaded.kind === 'offline') return shareLater(draft, text);
      if (uploaded.kind !== 'ok') {
        return mapFailure(uploaded, 'Upload failed. Try another file.');
      }
      const created = await authorizedFetch((token) =>
        storiesApi.create(token, {
          clientStoryId: draft.clientStoryId,
          mediaType: draft.mediaType,
          mediaUrl: uploaded.data,
          durationSeconds: draft.durationSeconds,
          ...text,
        }),
      );
      if (created.kind === 'offline') {
        return shareLater(draft, { ...text, remoteUrl: uploaded.data });
      }
      return created.kind === 'ok'
        ? created
        : mapFailure(created, 'Could not share your story.');
    },

    async remove(storyId: string): Promise<StoryOutcome<void>> {
      const userId = getUserId();
      const wasWaiting = userId ? await queue.remove(userId, storyId) : false;
      if (!wasWaiting) {
        const result = await authorizedFetch((token) =>
          storiesApi.remove(token, queue.serverId(storyId)),
        );
        if (result.kind !== 'ok') {
          return mapFailure(result, 'Could not delete this story.');
        }
      }
      cache = {
        ...cache,
        groups: cache.groups
          .map((g) => ({
            ...g,
            stories: g.stories.filter((s) => s.id !== storyId),
          }))
          .filter((g) => g.stories.length > 0),
      };
      return { kind: 'ok', data: undefined };
    },

    async markViewed(storyId: string): Promise<void> {
      patch(storyId, { isSeen: true });
      await authorizedFetch((token) => storiesApi.view(token, storyId));
    },

    /** `null` removes the reaction. */
    async react(
      storyId: string,
      emoji: string | null,
    ): Promise<StoryOutcome<void>> {
      const result = await authorizedFetch((token) =>
        emoji
          ? storiesApi.react(token, storyId, emoji)
          : storiesApi.removeReaction(token, storyId),
      );
      if (result.kind !== 'ok') {
        return mapFailure(result, 'Could not send your reaction.');
      }
      patch(storyId, { myReaction: emoji });
      return result;
    },
  };
}
