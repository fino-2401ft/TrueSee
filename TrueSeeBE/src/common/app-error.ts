import type { ErrorCode } from './error-codes.js';

/** Domain error carrying a stable code, HTTP status and optional response headers. */
export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly status: number,
    message: string,
    readonly headers: Readonly<Record<string, string>> = {},
  ) {
    super(message);
    this.name = 'AppError';
  }
}
