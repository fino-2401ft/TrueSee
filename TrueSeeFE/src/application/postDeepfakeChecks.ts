import { createStore } from 'zustand/vanilla';
import type { DeepfakeVerdict } from '../domain/deepfake';
import type { PostMedia } from '../domain/post';
import type { PostMediaOutcome } from './deepfakeDetection';

export type PostCheckProblem = Exclude<PostMediaOutcome['kind'], 'result'>;

export type PostCheck =
  | { kind: 'working' }
  | { kind: 'result'; verdict: DeepfakeVerdict; score: number }
  | { kind: 'problem'; problem: PostCheckProblem };

export interface PostChecksState {
  /** By media URL: ids of posts written offline are not unique. */
  checks: Record<string, PostCheck>;
}

/** Only these can end differently on a second try. */
export function canRetryPostCheck(problem: PostCheckProblem): boolean {
  return problem === 'loadFailed' || problem === 'error';
}

/**
 * Deepfake checks of posts. Kept outside the screens, so a tag stays on its
 * post while scrolling and is the same in the feed, the profile and the post.
 */
export function createPostDeepfakeChecks(
  analyze: (media: PostMedia) => Promise<PostMediaOutcome>,
) {
  const store = createStore<PostChecksState>(() => ({ checks: {} }));

  function set(mediaUrl: string, check: PostCheck): void {
    store.setState((s) => ({ checks: { ...s.checks, [mediaUrl]: check } }));
  }

  async function check(media: PostMedia): Promise<void> {
    const current = store.getState().checks[media.url];
    const retry =
      current?.kind === 'problem' && canRetryPostCheck(current.problem);
    if (current && !retry) return;

    set(media.url, { kind: 'working' });
    let outcome: PostMediaOutcome;
    try {
      outcome = await analyze(media);
    } catch {
      outcome = { kind: 'error', message: 'The check failed.' };
    }
    set(
      media.url,
      outcome.kind === 'result'
        ? {
            kind: 'result',
            verdict: outcome.result.verdict,
            score: outcome.result.score,
          }
        : { kind: 'problem', problem: outcome.kind },
    );
  }

  return { store, check };
}
