import { incomingCallFrom } from '../../src/application/pushPorts';
import { pushHref } from '../../src/application/pushRouting';

describe('pushHref', () => {
  it.each([
    [{ kind: 'MESSAGE', conversationId: 'c1' }, '/messenger/c1'],
    [{ kind: 'CALL_MISSED', conversationId: 'c1' }, '/messenger/c1'],
    [{ kind: 'LIKE', postId: 'p1' }, '/posts/p1'],
    [{ kind: 'COMMENT', postId: 'p1' }, '/posts/p1'],
    [{ kind: 'MESSAGE' }, null],
    [{ kind: 'OTHER', conversationId: 'c1' }, null],
  ])('%j opens %s', (data, href) => {
    expect(pushHref(data)).toBe(href);
  });
});

describe('incomingCallFrom', () => {
  it('reads a call push', () => {
    expect(
      incomingCallFrom({
        kind: 'CALL',
        callId: 'x',
        mediaType: 'VIDEO',
        callerName: 'Maya Lin',
      }),
    ).toEqual({ id: 'x', mediaType: 'VIDEO', callerName: 'Maya Lin' });
  });

  it('refuses anything else', () => {
    expect(incomingCallFrom(null)).toBeNull();
    expect(incomingCallFrom({ kind: 'CALL' })).toBeNull();
    expect(incomingCallFrom({ kind: 'CALL_MISSED', callId: 'x' })).toBeNull();
  });
});
