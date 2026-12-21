import type { DeepfakeVerdict } from '../domain/deepfake';
import type { DeepfakeResult } from './deepfakeDetection';
import type { PickedMedia } from './mediaPorts';

/** How many checked videos the history keeps. */
export const DEEPFAKE_HISTORY_SIZE = 5;
const HISTORY_KEY = 'deepfake_history';

export interface DeepfakeHistoryEntry {
  id: string;
  fileName: string | null;
  /** The app's own copy of the first frame. */
  thumbnailUri: string | null;
  verdict: DeepfakeVerdict;
  score: number;
  checkedAt: string;
}

/** Small values stored on this phone, per account. */
export interface HistoryStore {
  getSyncState(userId: string, key: string): Promise<string | null>;
  setSyncState(userId: string, key: string, value: string): Promise<void>;
}

export interface KeptFiles {
  /** Copies a file into the app's own folder and returns the copy. */
  keep(uri: string, name: string): Promise<string>;
  /** An address to show the copy; null when it is gone. */
  open(uri: string): Promise<string | null>;
  discard(uri: string): void;
}

function isEntry(value: unknown): value is DeepfakeHistoryEntry {
  if (typeof value !== 'object' || value === null) return false;
  const e = value as Partial<DeepfakeHistoryEntry>;
  return (
    typeof e.id === 'string' &&
    typeof e.score === 'number' &&
    typeof e.checkedAt === 'string' &&
    (e.verdict === 'real' || e.verdict === 'uncertain' || e.verdict === 'fake')
  );
}

function parse(json: string | null): DeepfakeHistoryEntry[] {
  if (!json) return [];
  try {
    const value: unknown = JSON.parse(json);
    return Array.isArray(value) ? value.filter(isEntry) : [];
  } catch {
    return [];
  }
}

/** The last videos checked by the signed-in account, newest first. */
export function createDeepfakeHistory(deps: {
  store: HistoryStore;
  files: KeptFiles;
  getUserId: () => string | null;
  now?: () => number;
}) {
  const now = deps.now ?? (() => Date.now());

  async function read(userId: string): Promise<DeepfakeHistoryEntry[]> {
    return parse(await deps.store.getSyncState(userId, HISTORY_KEY));
  }

  function withPictures(
    entries: DeepfakeHistoryEntry[],
  ): Promise<DeepfakeHistoryEntry[]> {
    return Promise.all(
      entries.map(async (e) => ({
        ...e,
        thumbnailUri: e.thumbnailUri
          ? await deps.files.open(e.thumbnailUri).catch(() => null)
          : null,
      })),
    );
  }

  async function list(): Promise<DeepfakeHistoryEntry[]> {
    const userId = deps.getUserId();
    return userId ? withPictures(await read(userId)) : [];
  }

  /** Adds a check and returns the new history. */
  async function add(
    media: PickedMedia,
    result: DeepfakeResult,
  ): Promise<DeepfakeHistoryEntry[]> {
    const userId = deps.getUserId();
    if (!userId) return [];
    const checkedAt = now();
    const id = `check-${checkedAt}`;
    let thumbnailUri: string | null = null;
    if (result.previewUri) {
      try {
        thumbnailUri = await deps.files.keep(result.previewUri, id);
      } catch {
        // The entry is still useful without its picture.
      }
    }
    const entry: DeepfakeHistoryEntry = {
      id,
      fileName: media.fileName ?? null,
      thumbnailUri,
      verdict: result.verdict,
      score: result.score,
      checkedAt: new Date(checkedAt).toISOString(),
    };
    const all = [entry, ...(await read(userId))];
    const kept = all.slice(0, DEEPFAKE_HISTORY_SIZE);
    await deps.store.setSyncState(userId, HISTORY_KEY, JSON.stringify(kept));
    for (const dropped of all.slice(DEEPFAKE_HISTORY_SIZE)) {
      if (dropped.thumbnailUri) deps.files.discard(dropped.thumbnailUri);
    }
    return withPictures(kept);
  }

  return { list, add };
}
