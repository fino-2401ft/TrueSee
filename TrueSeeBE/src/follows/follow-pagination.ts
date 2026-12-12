import { AppError } from '../common/app-error.js';
import { ErrorCode } from '../common/error-codes.js';

export interface FollowCursor {
  createdAt: string;
  id: string;
}

export function encodeFollowCursor(value: FollowCursor): string {
  return Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
}

export function decodeFollowCursor(raw: string): FollowCursor {
  try {
    const decoded = JSON.parse(
      Buffer.from(raw, 'base64url').toString('utf8'),
    ) as FollowCursor;
    if (!decoded?.createdAt || !decoded?.id) {
      throw new Error('invalid cursor');
    }
    return decoded;
  } catch {
    throw new AppError(
      ErrorCode.VALIDATION_FAILED,
      400,
      'Cursor is invalid',
    );
  }
}
