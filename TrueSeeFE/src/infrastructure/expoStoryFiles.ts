import { Directory, File, Paths } from 'expo-file-system';
import type { StoryFiles } from '../application/storyQueue';

/** Files of stories waiting for a connection, in the app's document folder. */
export function createExpoStoryFiles(): StoryFiles {
  const folder = () => new Directory(Paths.document, 'queued-stories');
  return {
    async keep(uri, name) {
      const directory = folder();
      directory.create({ intermediates: true, idempotent: true });
      const source = new File(uri);
      const copy = new File(directory, `${name}${source.extension}`);
      await source.copy(copy, { overwrite: true });
      return copy.uri;
    },
    exists(uri) {
      return new File(uri).exists;
    },
    discard(uri) {
      if (!uri.startsWith(folder().uri)) return;
      try {
        const file = new File(uri);
        if (file.exists) file.delete();
      } catch {
        // A leftover copy must not undo a story that was sent.
      }
    },
  };
}
