import { isCallActive, type CallRecord } from '../domain/call';
import { THREAD_PAGE_SIZE, type ChatMessage } from '../domain/message';
import { formatMessageDayPill } from './feedFormat';

export type ThreadRow =
  | { kind: 'day'; id: string; label: string }
  | { kind: 'message'; id: string; message: ChatMessage; showAvatar: boolean }
  | { kind: 'call'; id: string; call: CallRecord };

type Entry = { at: string; message?: ChatMessage; call?: CallRecord };

/**
 * The loaded history, then what the screen got while it loaded (a socket message, a
 * send) that the history does not have yet: replacing the list would lose those.
 */
export function mergeLoadedHistory(
  history: ChatMessage[],
  current: ChatMessage[],
): ChatMessage[] {
  const ids = new Set(history.map((m) => m.id));
  const clientIds = new Set(history.map((m) => m.clientMessageId));
  const newer = current.filter(
    (m) => !ids.has(m.id) && !clientIds.has(m.clientMessageId),
  );
  return [...history, ...newer];
}

/**
 * Messages and finished calls in one timeline, with a pill for each day.
 * Messages keep their order: a queued one has the phone's own clock.
 */
export function buildThreadRows(
  messages: ChatMessage[],
  calls: CallRecord[],
): ThreadRow[] {
  // Calls from before the loaded page would look newer than they are.
  const oldest =
    messages.length >= THREAD_PAGE_SIZE ? messages[0]?.createdAt : undefined;
  const pending = calls
    .filter(
      (call) =>
        !isCallActive(call.status) &&
        (!oldest || Date.parse(call.createdAt) >= Date.parse(oldest)),
    )
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));

  const entries: Entry[] = [];
  for (const message of messages) {
    while (
      pending[0] &&
      Date.parse(pending[0].createdAt) < Date.parse(message.createdAt)
    ) {
      const call = pending.shift();
      if (call) entries.push({ at: call.createdAt, call });
    }
    entries.push({ at: message.createdAt, message });
  }
  for (const call of pending) entries.push({ at: call.createdAt, call });

  const rows: ThreadRow[] = [];
  let lastDayKey = '';
  let lastSenderId: string | null = null;
  for (const { at, message, call } of entries) {
    const d = new Date(at);
    const dayKey = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    if (dayKey !== lastDayKey) {
      lastDayKey = dayKey;
      rows.push({
        kind: 'day',
        id: `day-${dayKey}`,
        label: formatMessageDayPill(at),
      });
    }
    if (call) {
      rows.push({ kind: 'call', id: `call-${call.id}`, call });
      lastSenderId = null;
    } else if (message) {
      rows.push({
        kind: 'message',
        id: message.clientMessageId || message.id,
        message,
        showAvatar: lastSenderId !== message.senderId,
      });
      lastSenderId = message.senderId;
    }
  }
  return rows;
}
