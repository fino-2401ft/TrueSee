import type { AuthorizedOutcome } from '../infrastructure/authorizedFetch';
import type {
  SyncOpType,
  SyncQueueItem,
  SyncQueueStatus,
} from '../domain/syncQueue';
import {
  classifySyncFailure,
  retryDelayMs,
  SYNC_MAX_SERVER_ATTEMPTS,
} from '../domain/syncPolicy';
import type { Connectivity } from './connectivity';
import { singleTab, type Tabs } from './tabs';

/** Safety net: re-check the queue this often while sync is running. */
export const SYNC_HEARTBEAT_MS = 30_000;

export interface SyncQueueStore {
  /** Items with status pending or in_flight, oldest first. */
  listActiveQueue(userId: string): Promise<SyncQueueItem[]>;
  updateQueueItem(
    id: string,
    patch: {
      status: SyncQueueStatus;
      attempts: number;
      nextAttemptAt: string | null;
    },
  ): Promise<void>;
  removeQueueItem(id: string): Promise<void>;
}

export interface SyncHandler {
  opTypes: readonly SyncOpType[];
  send(
    userId: string,
    item: SyncQueueItem,
  ): Promise<AuthorizedOutcome<unknown>>;
  onSent(userId: string, item: SyncQueueItem, data: unknown): Promise<void>;
  /** The item will not be retried automatically; reflect that in local state. */
  onGaveUp(userId: string, item: SyncQueueItem, reason: string): Promise<void>;
}

export interface SyncRunnerDeps {
  store: SyncQueueStore;
  connectivity: Connectivity;
  getUserId: () => string | null;
  handler: SyncHandler;
  /** Pull server changes after a reconnect (not on every heartbeat). */
  catchUp?: (userId: string) => Promise<void>;
  now?: () => number;
  /** Browser tabs share one queue; only one of them may drain it. */
  tabs?: Pick<Tabs, 'exclusive'>;
}

export interface FlushReport {
  sent: number;
  failed: number;
  /** Items left in the queue for a later attempt. */
  deferred: number;
  /** Epoch ms of the earliest scheduled retry, if any. */
  nextAttemptAt: number | null;
}

export interface FlushOptions {
  catchUp?: boolean;
}

const EMPTY_REPORT: FlushReport = {
  sent: 0,
  failed: 0,
  deferred: 0,
  nextAttemptAt: null,
};

function failureReason(outcome: AuthorizedOutcome<unknown> | null): string {
  if (!outcome) return 'INVALID_PAYLOAD';
  if (outcome.kind === 'failed') {
    return outcome.code ?? `HTTP_${outcome.status ?? 'ERROR'}`;
  }
  return outcome.kind.toUpperCase();
}

/**
 * Drains the offline queue for one group of op types, strictly in order:
 * processing stops at the first item that must wait, so a later message is
 * never delivered before an earlier one. Items left `in_flight` by a killed
 * app are picked up again; the server dedupes them by client id.
 */
export function createSyncRunner(deps: SyncRunnerDeps) {
  const now = deps.now ?? (() => Date.now());
  const tabs = deps.tabs ?? singleTab;
  let running: Promise<FlushReport> | null = null;
  let rerun = false;
  let rerunCatchUp = false;

  function flushOnce(options: FlushOptions): Promise<FlushReport> {
    return tabs.exclusive(`sync.${deps.handler.opTypes[0]}`, () =>
      drain(options),
    );
  }

  async function drain(options: FlushOptions): Promise<FlushReport> {
    const userId = deps.getUserId();
    if (!userId) return EMPTY_REPORT;
    if (!(await deps.connectivity.isOnline())) return EMPTY_REPORT;

    const report: FlushReport = { ...EMPTY_REPORT };
    const items = (await deps.store.listActiveQueue(userId)).filter((i) =>
      deps.handler.opTypes.includes(i.opType),
    );

    for (const [index, item] of items.entries()) {
      const remaining = items.length - index;

      const dueAt = item.nextAttemptAt ? Date.parse(item.nextAttemptAt) : 0;
      if (dueAt > now()) {
        report.deferred += remaining;
        report.nextAttemptAt = dueAt;
        break;
      }

      const attempts = item.attempts + 1;
      await deps.store.updateQueueItem(item.id, {
        status: 'in_flight',
        attempts,
        nextAttemptAt: null,
      });

      let outcome: AuthorizedOutcome<unknown> | null;
      try {
        outcome = await deps.handler.send(userId, item);
      } catch {
        outcome = null;
      }

      if (outcome?.kind === 'ok') {
        await deps.handler.onSent(userId, item, outcome.data);
        await deps.store.removeQueueItem(item.id);
        report.sent += 1;
        continue;
      }

      const failureClass = outcome ? classifySyncFailure(outcome) : 'permanent';
      const exhausted =
        failureClass === 'transient' && attempts >= SYNC_MAX_SERVER_ATTEMPTS;

      if (failureClass === 'permanent' || exhausted) {
        await deps.store.updateQueueItem(item.id, {
          status: 'failed',
          attempts,
          nextAttemptAt: null,
        });
        await deps.handler.onGaveUp(userId, item, failureReason(outcome));
        report.failed += 1;
        continue;
      }

      if (failureClass === 'transient') {
        const retryAt = now() + retryDelayMs(attempts);
        await deps.store.updateQueueItem(item.id, {
          status: 'pending',
          attempts,
          nextAttemptAt: new Date(retryAt).toISOString(),
        });
        report.nextAttemptAt = retryAt;
      } else {
        // offline or auth: not the item's fault, so it does not use up attempts.
        await deps.store.updateQueueItem(item.id, {
          status: 'pending',
          attempts: item.attempts,
          nextAttemptAt: null,
        });
      }
      report.deferred += remaining;
      break;
    }

    if (options.catchUp && deps.catchUp) {
      try {
        await deps.catchUp(userId);
      } catch {
        // Catch-up is best effort; the next reconnect tries again.
      }
    }
    return report;
  }

  /** Runs one pass; calls made during a pass queue exactly one more pass. */
  function flush(options: FlushOptions = {}): Promise<FlushReport> {
    if (running) {
      rerun = true;
      rerunCatchUp = rerunCatchUp || Boolean(options.catchUp);
      return running;
    }
    running = (async () => {
      let report = await flushOnce(options);
      while (rerun) {
        const catchUp = rerunCatchUp;
        rerun = false;
        rerunCatchUp = false;
        report = await flushOnce({ catchUp });
      }
      return report;
    })().finally(() => {
      running = null;
    });
    return running;
  }

  let starts = 0;
  let stopListening: (() => void) | null = null;
  let heartbeat: ReturnType<typeof setInterval> | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;

  function scheduleRetry(report: FlushReport) {
    if (retryTimer) clearTimeout(retryTimer);
    retryTimer = null;
    if (starts === 0 || report.nextAttemptAt === null) return;
    const delay = Math.max(0, report.nextAttemptAt - now());
    retryTimer = setTimeout(() => {
      retryTimer = null;
      trigger({});
    }, delay);
  }

  function trigger(options: FlushOptions) {
    flush(options).then(scheduleRetry, () => undefined);
  }

  /** Starts background flushing; safe to call from several screens. */
  function start(): () => void {
    starts += 1;
    if (starts === 1) {
      stopListening = deps.connectivity.onOnline(() =>
        trigger({ catchUp: true }),
      );
      heartbeat = setInterval(() => trigger({}), SYNC_HEARTBEAT_MS);
    }
    trigger({ catchUp: true });

    let stopped = false;
    return () => {
      if (stopped) return;
      stopped = true;
      starts -= 1;
      if (starts > 0) return;
      stopListening?.();
      stopListening = null;
      if (heartbeat) clearInterval(heartbeat);
      heartbeat = null;
      if (retryTimer) clearTimeout(retryTimer);
      retryTimer = null;
    };
  }

  return { flush, start };
}
