import { Directory, File, Paths } from 'expo-file-system';

/** The app's own copies of files, in one folder of its document directory. */
export function createExpoKeptFiles(folderName: string) {
  const folder = () => new Directory(Paths.document, folderName);
  return {
    async keep(uri: string, name: string): Promise<string> {
      const directory = folder();
      directory.create({ intermediates: true, idempotent: true });
      const source = new File(uri);
      const copy = new File(directory, `${name}${source.extension}`);
      await source.copy(copy, { overwrite: true });
      return copy.uri;
    },
    exists(uri: string): boolean {
      return new File(uri).exists;
    },
    open(uri: string): Promise<string | null> {
      return Promise.resolve(new File(uri).exists ? uri : null);
    },
    discard(uri: string): void {
      if (!uri.startsWith(folder().uri)) return;
      try {
        const file = new File(uri);
        if (file.exists) file.delete();
      } catch {
        // A leftover copy must not undo the work it belonged to.
      }
    },
  };
}
