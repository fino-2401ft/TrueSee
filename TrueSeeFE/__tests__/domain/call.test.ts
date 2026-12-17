import {
  callEndedLabel,
  callNote,
  formatCallDuration,
  type CallRecord,
} from '../../src/domain/call';

describe('callEndedLabel', () => {
  it.each([
    ['REJECTED', 'caller', 'Call declined'],
    ['MISSED', 'caller', 'No answer'],
    ['MISSED', 'callee', 'Missed call'],
    ['FAILED', 'callee', 'Call cancelled'],
    ['ENDED', 'callee', 'Call ended'],
  ] as const)('%s for the %s is "%s"', (status, role, label) => {
    expect(callEndedLabel(status, role)).toBe(label);
  });
});

describe('formatCallDuration', () => {
  it.each([
    [0, '0:00'],
    [65, '1:05'],
    [3725, '1:02:05'],
    [-3, '0:00'],
  ])('%d s is %s', (seconds, text) => {
    expect(formatCallDuration(seconds)).toBe(text);
  });
});

describe('callNote', () => {
  const base: CallRecord = {
    id: 'x',
    conversationId: 'c1',
    callerId: 'maya',
    calleeId: 'kenji',
    mediaType: 'VIDEO',
    status: 'ENDED',
    livekitRoomName: 'x',
    startedAt: '2026-12-18T09:00:00.000Z',
    endedAt: '2026-12-18T09:02:05.000Z',
    createdAt: '2026-12-18T08:59:50.000Z',
  };

  it.each([
    ['ENDED', 'maya', 'Video call', 'Ended · 2:05', false],
    ['MISSED', 'kenji', 'Missed video call', 'Tap to call back', true],
    ['FAILED', 'kenji', 'Missed video call', 'Tap to call back', true],
    ['MISSED', 'maya', 'Video call', 'No answer', false],
    ['FAILED', 'maya', 'Video call', 'Not connected', false],
    ['REJECTED', 'maya', 'Video call', 'Declined', false],
    ['REJECTED', 'kenji', 'Video call', 'You declined', false],
  ] as const)('%s for %s', (status, viewer, title, detail, missed) => {
    expect(callNote({ ...base, status }, viewer)).toEqual({
      title,
      detail,
      missed,
    });
  });

  it('has no duration for a call that never connected', () => {
    expect(callNote({ ...base, startedAt: null }, 'maya').detail).toBe('Ended');
  });
});
