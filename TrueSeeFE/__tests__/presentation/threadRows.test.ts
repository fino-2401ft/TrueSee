import type { CallRecord } from '../../src/domain/call';
import { THREAD_PAGE_SIZE, type ChatMessage } from '../../src/domain/message';
import {
  buildThreadRows,
  mergeLoadedHistory,
} from '../../src/presentation/threadRows';

const at = (minute: number): string =>
  new Date(2026, 11, 18, 9, minute).toISOString();

function message(id: string, minute: number, senderId = 'maya'): ChatMessage {
  return {
    id,
    conversationId: 'c1',
    senderId,
    clientMessageId: id,
    kind: 'TEXT',
    body: id,
    media: [],
    createdAt: at(minute),
  };
}

function call(
  id: string,
  minute: number,
  status: CallRecord['status'] = 'MISSED',
): CallRecord {
  return {
    id,
    conversationId: 'c1',
    callerId: 'maya',
    calleeId: 'kenji',
    mediaType: 'VIDEO',
    status,
    livekitRoomName: id,
    startedAt: null,
    endedAt: null,
    createdAt: at(minute),
  };
}

const ids = (rows: ReturnType<typeof buildThreadRows>): string[] =>
  rows.filter((row) => row.kind !== 'day').map((row) => row.id);

describe('buildThreadRows', () => {
  it('puts calls between the messages they happened between', () => {
    const rows = buildThreadRows(
      [message('a', 1), message('b', 5)],
      [call('late', 9), call('mid', 3), call('early', 0)],
    );
    expect(ids(rows)).toEqual([
      'call-early',
      'a',
      'call-mid',
      'b',
      'call-late',
    ]);
    expect(rows.filter((row) => row.kind === 'day')).toHaveLength(1);
  });

  it('shows the sender again after a call', () => {
    const rows = buildThreadRows(
      [message('a', 1), message('b', 2), message('c', 4)],
      [call('x', 3)],
    );
    expect(
      rows.flatMap((row) => (row.kind === 'message' ? [row.showAvatar] : [])),
    ).toEqual([true, false, true]);
  });

  it('leaves out calls that are still going on', () => {
    expect(
      ids(
        buildThreadRows(
          [],
          [call('r', 1, 'RINGING'), call('c', 2, 'CONNECTED')],
        ),
      ),
    ).toEqual([]);
  });

  it('hides calls older than a full page of messages', () => {
    const page = Array.from({ length: THREAD_PAGE_SIZE }, (_, i) =>
      message(`m${i}`, 10 + i),
    );
    const rows = ids(buildThreadRows(page, [call('old', 1), call('new', 12)]));
    expect(rows).not.toContain('call-old');
    expect(rows).toContain('call-new');
  });
});

describe('mergeLoadedHistory', () => {
  it('keeps a message that arrived while the history loaded', () => {
    const merged = mergeLoadedHistory(
      [message('hello', 1)],
      [message('second', 2)],
    );
    expect(merged.map((m) => m.id)).toEqual(['hello', 'second']);
  });

  it('takes the loaded copy of a message the screen already had', () => {
    const sending: ChatMessage = {
      ...message('mine', 1),
      id: 'local-1',
      localStatus: 'sending',
    };
    expect(mergeLoadedHistory([message('mine', 1)], [sending])).toEqual([
      message('mine', 1),
    ]);
  });
});
