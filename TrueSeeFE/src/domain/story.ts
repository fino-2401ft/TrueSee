export type StoryMediaType = 'IMAGE' | 'VIDEO';

export interface Story {
  id: string;
  mediaType: StoryMediaType;
  mediaUrl: string;
  durationSeconds: number | null;
  caption: string | null;
  location: string | null;
  createdAt: string;
  expiresAt: string;
  isSeen: boolean;
  myReaction: string | null;
  /** Counts are only sent to the author. */
  viewsCount: number | null;
  reactionsCount: number | null;
  /** Only set while the story is on this phone and not on the server. */
  syncStatus?: 'queued' | 'failed';
}

export interface StoryAuthor {
  id: string;
  username: string | null;
  displayName: string | null;
  avatarUrl: string | null;
}

/** All active stories of one person, oldest first. */
export interface StoryGroup {
  author: StoryAuthor;
  stories: Story[];
}

/** A picked photo or video that is not shared yet. */
export interface StoryDraft {
  /** Same for every retry, so a retry cannot share the story twice. */
  clientStoryId: string;
  mediaType: StoryMediaType;
  previewUri: string;
  uploadUri: string;
  durationSeconds?: number;
}

export const STORY_LIFETIME_MS = 24 * 60 * 60 * 1000;
export const STORY_IMAGE_MS = 5_000;
export const STORY_MAX_VIDEO_SECONDS = 30;
export const STORY_CAPTION_MAX = 150;
export const STORY_LOCATION_MAX = 60;
export const STORY_LIKE = '👍';
export const STORY_QUICK_REACTIONS = ['🔥', '❤️', '😍', '👏', '😮'] as const;

/** Drops stories that ran out while the list was on screen. */
export function activeGroups(groups: StoryGroup[], now: number): StoryGroup[] {
  return groups
    .map((g) => ({
      ...g,
      stories: g.stories.filter((s) => Date.parse(s.expiresAt) > now),
    }))
    .filter((g) => g.stories.length > 0);
}

/** Puts the author's waiting stories after those already on the server. */
export function withQueuedStories(
  groups: StoryGroup[],
  author: StoryAuthor | null,
  queued: Story[],
): StoryGroup[] {
  const sent = groups
    .map((g) => ({ ...g, stories: g.stories.filter((s) => !s.syncStatus) }))
    .filter((g) => g.stories.length > 0);
  if (!author || queued.length === 0) return sent;
  const mine = sent.find((g) => g.author.id === author.id);
  return [
    {
      author: mine?.author ?? author,
      stories: [...(mine?.stories ?? []), ...queued],
    },
    ...sent.filter((g) => g !== mine),
  ];
}

export function hasUnseen(group: StoryGroup): boolean {
  return group.stories.some((s) => !s.isSeen);
}

/** Opening a person starts at what is new, or from the beginning. */
export function firstStoryIndex(group: StoryGroup): number {
  return Math.max(
    0,
    group.stories.findIndex((s) => !s.isSeen),
  );
}

/**
 * Still picture for a story; Cloudinary serves a frame of a video as .jpg.
 * A video that is only on this phone has none.
 */
export function storyCoverUrl(story: Story): string | null {
  if (story.mediaType === 'IMAGE') return story.mediaUrl;
  return story.syncStatus
    ? null
    : story.mediaUrl.replace(/\.[a-z0-9]+$/i, '.jpg');
}

export interface StoryPosition {
  group: number;
  story: number;
}

/** The next story, the next person, or null at the very end. */
export function nextPosition(
  groups: StoryGroup[],
  at: StoryPosition,
): StoryPosition | null {
  if (at.story + 1 < (groups[at.group]?.stories.length ?? 0)) {
    return { group: at.group, story: at.story + 1 };
  }
  const next = groups[at.group + 1];
  return next ? { group: at.group + 1, story: firstStoryIndex(next) } : null;
}

/** The previous story or person; stays put at the very beginning. */
export function previousPosition(
  groups: StoryGroup[],
  at: StoryPosition,
): StoryPosition {
  if (at.story > 0) return { group: at.group, story: at.story - 1 };
  const previous = groups[at.group - 1];
  return previous
    ? { group: at.group - 1, story: firstStoryIndex(previous) }
    : at;
}
