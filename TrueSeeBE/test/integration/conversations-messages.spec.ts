import { describe, expect, it } from '@jest/globals';
import { ErrorCode } from '../../src/common/error-codes.js';

/**
 * Smoke assertions for messenger error contracts used by Conversations/Messages.
 * Full HTTP walkthroughs live in specs/006-messenger-group-chat/quickstart.md.
 */
describe('messenger error codes', () => {
  it('exposes follow-gate, group min, membership, owner transfer, and video duration codes', () => {
    expect(ErrorCode.DIRECT_REQUIRES_FOLLOW).toBe('DIRECT_REQUIRES_FOLLOW');
    expect(ErrorCode.GROUP_MIN_MEMBERS).toBe('GROUP_MIN_MEMBERS');
    expect(ErrorCode.NOT_CONVERSATION_MEMBER).toBe('NOT_CONVERSATION_MEMBER');
    expect(ErrorCode.OWNER_TRANSFER_REQUIRED).toBe('OWNER_TRANSFER_REQUIRED');
    expect(ErrorCode.VIDEO_DURATION_EXCEEDED).toBe('VIDEO_DURATION_EXCEEDED');
  });
});
