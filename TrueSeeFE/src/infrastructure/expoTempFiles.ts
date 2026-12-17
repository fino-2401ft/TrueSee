import { File, Paths } from 'expo-file-system';
import type { TempFiles } from '../application/deepfakeDetection';

/**
 * Deletes working copies. Only files inside the app's cache folder are
 * touched, so the user's own video can never be removed.
 */
export function createExpoTempFiles(): TempFiles {
  return {
    discard(uri) {
      if (!uri.startsWith(Paths.cache.uri)) return;
      try {
        const file = new File(uri);
        if (file.exists) file.delete();
      } catch {
        // A leftover cache file must not fail the check.
      }
    },
  };
}
