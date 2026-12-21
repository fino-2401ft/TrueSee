import type { StoryFiles } from '../application/storyQueue';
import type { WebDatabase } from './webDatabase';

/** Files behind the `blob:` addresses of this page. */
export interface BrowserFiles {
  read(url: string): Promise<Blob>;
  url(file: Blob): string;
  release(url: string): void;
}

export const browserFiles: BrowserFiles = {
  async read(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Could not read ${url}.`);
    return response.blob();
  },
  url: (file) => URL.createObjectURL(file),
  release: (url) => URL.revokeObjectURL(url),
};

/** The app's own copies of files, kept across page loads. */
export function createWebKeptFiles(
  db: WebDatabase,
  files: BrowserFiles,
): StoryFiles {
  const urls = new Map<string, string>();
  return {
    async keep(source, name) {
      const uri = `kept:${name}`;
      const file = await files.read(source);
      await db.run('files', 'readwrite', (tx) => {
        tx.objectStore('files').put({ uri, file });
      });
      return uri;
    },
    async open(uri) {
      const known = urls.get(uri);
      if (known) return known;
      const row = await db.run<{ file: Blob } | undefined>(
        'files',
        'readonly',
        (tx) => tx.objectStore('files').get(uri),
      );
      if (!row) return null;
      // Another call may have opened it meanwhile.
      const url = urls.get(uri) ?? files.url(row.file);
      urls.set(uri, url);
      return url;
    },
    discard(uri) {
      // The address stays valid: a screen may still show the story just sent.
      urls.delete(uri);
      db.run('files', 'readwrite', (tx) => {
        tx.objectStore('files').delete(uri);
      }).catch(() => undefined);
    },
  };
}
