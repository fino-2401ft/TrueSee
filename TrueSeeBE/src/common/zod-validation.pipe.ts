import { HttpStatus, type PipeTransform } from '@nestjs/common';
import type { z } from 'zod';
import { AppError } from './app-error.js';
import { ErrorCode } from './error-codes.js';

export type IssueCodeResolver = (
  issues: readonly z.core.$ZodIssue[],
) => ErrorCode;

const MESSAGES: Partial<Record<ErrorCode, string>> = {
  [ErrorCode.EMAIL_INVALID]: 'Email is not valid',
  [ErrorCode.PASSWORD_POLICY_VIOLATION]: 'Password does not meet the policy',
  [ErrorCode.VALIDATION_FAILED]: 'Request validation failed',
};

/** Validates a request body with a Zod schema; failures become 400 AppErrors. */
export class ZodValidationPipe<T extends z.ZodType> implements PipeTransform {
  constructor(
    private readonly schema: T,
    private readonly resolveCode?: IssueCodeResolver,
  ) {}

  transform(value: unknown): z.output<T> {
    const result = this.schema.safeParse(value);
    if (result.success) {
      return result.data;
    }
    const code =
      this.resolveCode?.(result.error.issues) ?? ErrorCode.VALIDATION_FAILED;
    throw new AppError(
      code,
      HttpStatus.BAD_REQUEST,
      MESSAGES[code] ?? 'Request validation failed',
    );
  }
}
