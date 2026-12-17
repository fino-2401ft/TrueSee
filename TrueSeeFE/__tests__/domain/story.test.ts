import {
  activeGroups,
  firstStoryIndex,
  nextPosition,
  previousPosition,
  storyCoverUrl,
  type Story,
  type StoryGroup,
} from '../../src/domain/story';

function story(id: string, extra: Partial<Story> = {}): Story {
  return {
    id,
    mediaType: 'IMAGE',
    mediaUrl: `https://res.cloudinary.com/x/image/upload/${id}.png`,
    durationSeconds: null,
    caption: null,
    location: null,
    createdAt: '2026-12-17T00:00:00.000Z',
    expiresAt: '2026-12-18T00:00:00.000Z',
    isSeen: false,
    myReaction: null,
    viewsCount: null,
    reactionsCount: null,
    ...extra,
  };
}

function group(id: string, stories: Story[]): StoryGroup {
  return {
    author: { id, username: id, displayName: null, avatarUrl: null },
    stories,
  };
}

const a = group('a', [story('a1'), story('a2')]);
const b = group('b', [story('b1', { isSeen: true }), story('b2')]);

describe('moving between stories', () => {
  it('goes through one person, then the next from the first unseen', () => {
    const groups = [a, b];
    const second = nextPosition(groups, { group: 0, story: 0 });
    expect(second).toEqual({ group: 0, story: 1 });
    expect(nextPosition(groups, second!)).toEqual({ group: 1, story: 1 });
    expect(nextPosition(groups, { group: 1, story: 1 })).toBeNull();
  });

  it('goes back and stays at the very first story', () => {
    const groups = [a, b];
    expect(previousPosition(groups, { group: 1, story: 1 })).toEqual({
      group: 1,
      story: 0,
    });
    expect(previousPosition(groups, { group: 1, story: 0 })).toEqual({
      group: 0,
      story: 0,
    });
    expect(previousPosition(groups, { group: 0, story: 0 })).toEqual({
      group: 0,
      story: 0,
    });
  });

  it('starts from the beginning when everything was seen', () => {
    const seen = [story('1', { isSeen: true }), story('2', { isSeen: true })];
    expect(firstStoryIndex(group('c', seen))).toBe(0);
  });
});

it('drops expired stories and people left without any', () => {
  const now = Date.parse('2026-12-18T00:00:00.000Z');
  const fresh = story('new', { expiresAt: '2026-12-18T00:00:01.000Z' });
  const left = activeGroups([a, group('c', [story('old'), fresh])], now);
  expect(left.map((g) => g.stories.map((s) => s.id))).toEqual([['new']]);
});

it('uses a still frame as the cover of a video', () => {
  const video = story('v', {
    mediaType: 'VIDEO',
    mediaUrl: 'https://res.cloudinary.com/x/video/upload/v1/a.b/clip.mp4',
  });
  expect(storyCoverUrl(video)).toBe(
    'https://res.cloudinary.com/x/video/upload/v1/a.b/clip.jpg',
  );
  expect(storyCoverUrl(story('p'))).toContain('p.png');
  expect(storyCoverUrl({ ...video, syncStatus: 'queued' })).toBeNull();
});
