import type { StoryFiles } from '../application/storyQueue';
import { createExpoKeptFiles } from './expoKeptFiles';

/** Files of stories waiting for a connection, in the app's document folder. */
export function createExpoStoryFiles(): StoryFiles {
  return createExpoKeptFiles('queued-stories');
}
