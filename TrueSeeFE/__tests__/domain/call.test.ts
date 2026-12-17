import { callEndedLabel } from '../../src/domain/call';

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
