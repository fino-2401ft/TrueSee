import type {
  AuthorizedFetch,
  AuthorizedOutcome,
} from '../infrastructure/authorizedFetch';
import type { SqliteMessengerStore } from '../infrastructure/sqliteMessengerStore';
import type { StoriesApi } from '../infrastructure/storiesApi';
import {
  STORY_LIFETIME_MS,
  type Story,
  type StoryDraft,
  type StoryMediaType,
} from '../domain/story';
import type { SyncQueueItem } from '../domain/syncQueue';
import type { Connectivity } from './connectivity';
import type { UploadPostMedia } from './postMediaUpload';
import { createSyncRunner } from './syncRunner';
import { singleTab, type Tabs } from './tabs';

export type StoryQueueStore = Pick<
  SqliteMessengerStore,
  | 'enqueue'
  | 'listActiveQueue'
  | 'listQueueByType'
  | 'updateQueueItem'
  | 'updateQueuePayload'
  | 'removeQueueItem'
>;

/** Keeps files safe from the system clearing the picker's cache. */
export interface StoryFiles {
  /** Copies a file into the app's own storage and returns its new URI. */
  keep(uri: string, name: string): Promise<string>;
  /** An address to show or upload the kept file; null when it is gone. */
  open(uri: string): Promise<string | null>;
  discard(uri: string): void;
}

export interface StoryQueueDeps {
  authorizedFetch: AuthorizedFetch;
  storiesApi: StoriesApi;
  uploadMedia: UploadPostMedia;
  store: StoryQueueStore;
  files: StoryFiles;
  connectivity: Connectivity;
  getUserId: () => string | null;
  tabs?: Tabs;
}

/** A waiting story was sent (`serverId` is set) or could not be sent. */
interface StoryQueueChange {
  id: string;
  serverId?: string;
}

interface QueuedStory {
  mediaType: StoryMediaType;
  localUri: string;
  /** Set once uploaded, so a later attempt does not upload again. */
  remoteUrl?: string;
  durationSeconds?: number;
  caption?: string;
  location?: string;
}

const MEDIA_MISSING: AuthorizedOutcome<never> = {
  kind: 'failed',
  code: 'MEDIA_MISSING',
  status: 400,
};

function parse(item: SyncQueueItem): QueuedStory {
  return JSON.parse(item.payloadJson) as QueuedStory;
}

function toStory(item: SyncQueueItem, mediaUrl: string): Story {
  const queued = parse(item);
  return {
    id: item.id,
    mediaType: queued.mediaType,
    mediaUrl,
    durationSeconds: queued.durationSeconds ?? null,
    caption: queued.caption ?? null,
    location: queued.location ?? null,
    createdAt: item.createdAt,
    // The 24 hours only start once it is on the server.
    expiresAt: new Date(Date.now() + STORY_LIFETIME_MS).toISOString(),
    isSeen: true,
    myReaction: null,
    viewsCount: 0,
    reactionsCount: 0,
    syncStatus: item.status === 'failed' ? 'failed' : 'queued',
  };
}

/**
 * Stories shared without a connection. The queue item id is the story's
 * client id, which the server uses to ignore a story it already has.
 */
export function createStoryQueue(deps: StoryQueueDeps) {
  const { authorizedFetch, storiesApi, uploadMedia, store, files } = deps;
  const tabs = deps.tabs ?? singleTab;
  const changes = tabs.emitter<StoryQueueChange>('stories');
  /** Screens may still show a story under its client id after it was sent. */
  const serverIds = new Map<string, string>();
  changes.subscribe(({ id, serverId }) => {
    if (serverId) serverIds.set(id, serverId);
  });

  const runner = createSyncRunner({
    store,
    connectivity: deps.connectivity,
    getUserId: deps.getUserId,
    tabs,
    handler: {
      opTypes: ['STORY_CREATE'],
      async send(_userId, item): Promise<AuthorizedOutcome<unknown>> {
        const queued = parse(item);
        let mediaUrl = queued.remoteUrl;
        if (!mediaUrl) {
          const uri = await files.open(queued.localUri);
          if (!uri) return MEDIA_MISSING;
          const uploaded = await uploadMedia({
            mediaType: queued.mediaType,
            uri,
          });
          if (uploaded.kind !== 'ok') return uploaded;
          mediaUrl = uploaded.data;
          const payload: QueuedStory = { ...queued, remoteUrl: mediaUrl };
          await store.updateQueuePayload(item.id, JSON.stringify(payload));
        }
        const body = {
          clientStoryId: item.id,
          mediaType: queued.mediaType,
          mediaUrl,
          durationSeconds: queued.durationSeconds,
          caption: queued.caption,
          location: queued.location,
        };
        return authorizedFetch((token) => storiesApi.create(token, body));
      },
      async onSent(userId, item, data) {
        const { id } = data as Story;
        // Deleted while it was being sent, maybe in another tab.
        const deleted = !(await find(userId, item.id));
        if (deleted) {
          await authorizedFetch((token) => storiesApi.remove(token, id));
        }
        // Before telling the screens, or they would list the story twice.
        await store.removeQueueItem(item.id);
        files.discard(parse(item).localUri);
        changes.emit({ id: item.id, serverId: deleted ? undefined : id });
      },
      onGaveUp(_userId, item) {
        changes.emit({ id: item.id });
        return Promise.resolve();
      },
    },
  });

  async function show(item: SyncQueueItem): Promise<Story> {
    const { localUri } = parse(item);
    return toStory(item, (await files.open(localUri)) ?? localUri);
  }

  function find(userId: string, id: string): Promise<SyncQueueItem | null> {
    return store
      .listQueueByType(userId, 'STORY_CREATE')
      .then((items) => items.find((i) => i.id === id) ?? null);
  }

  return {
    start: runner.start,
    flush: runner.flush,
    subscribe: changes.subscribe,

    async add(
      userId: string,
      draft: StoryDraft,
      details: { caption?: string; location?: string; remoteUrl?: string },
    ): Promise<Story> {
      const payload: QueuedStory = {
        mediaType: draft.mediaType,
        localUri: await files.keep(draft.previewUri, draft.clientStoryId),
        durationSeconds: draft.durationSeconds,
        ...details,
      };
      const item: SyncQueueItem = {
        id: draft.clientStoryId,
        userId,
        opType: 'STORY_CREATE',
        payloadJson: JSON.stringify(payload),
        status: 'pending',
        attempts: 0,
        nextAttemptAt: null,
        createdAt: new Date().toISOString(),
      };
      await store.enqueue(item);
      return show(item);
    },

    /** Stories not on the server yet, oldest first. */
    async list(userId: string): Promise<Story[]> {
      const items = await store.listQueueByType(userId, 'STORY_CREATE');
      return Promise.all(items.map(show));
    },

    /** False when the story is not waiting (any more). */
    async remove(userId: string, id: string): Promise<boolean> {
      const item = await find(userId, id);
      if (!item) return false;
      await store.removeQueueItem(id);
      files.discard(parse(item).localUri);
      return true;
    },

    async retry(id: string): Promise<void> {
      await store.updateQueueItem(id, {
        status: 'pending',
        attempts: 0,
        nextAttemptAt: null,
      });
      await runner.flush();
    },

    serverId: (id: string): string => serverIds.get(id) ?? id,
  };
}

export type StoryQueue = ReturnType<typeof createStoryQueue>;
