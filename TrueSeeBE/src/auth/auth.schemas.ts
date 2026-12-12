import { z } from 'zod';
import type { ErrorCode } from '../common/error-codes.js';
import { ErrorCode as Codes } from '../common/error-codes.js';
import { EMAIL_MAX_LENGTH } from './email.js';
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  hasLetterAndDigit,
} from './password-policy.js';

export const registerSchema = z
  .object({
    email: z
      .string()
      .trim()
      .toLowerCase()
      .max(EMAIL_MAX_LENGTH)
      .pipe(z.email()),
    password: z
      .string()
      .min(PASSWORD_MIN_LENGTH)
      .max(PASSWORD_MAX_LENGTH)
      .refine(hasLetterAndDigit),
  })
  .strict();

export const loginSchema = z
  .object({
    email: z.string().min(1).max(EMAIL_MAX_LENGTH),
    password: z.string().min(1).max(PASSWORD_MAX_LENGTH),
  })
  .strict();

export const refreshSchema = z
  .object({
    refreshToken: z.string().min(1).max(128),
  })
  .strict();

export type RegisterInput = z.output<typeof registerSchema>;
export type LoginInput = z.output<typeof loginSchema>;
export type RefreshInput = z.output<typeof refreshSchema>;

/** Maps register validation issues to the specific API error codes. */
export function resolveRegisterErrorCode(
  issues: readonly z.core.$ZodIssue[],
): ErrorCode {
  const structural = issues.some(
    (i) => i.code === 'invalid_type' || i.code === 'unrecognized_keys',
  );
  if (structural) {
    return Codes.VALIDATION_FAILED;
  }
  if (issues.some((i) => i.path[0] === 'email')) {
    return Codes.EMAIL_INVALID;
  }
  if (issues.some((i) => i.path[0] === 'password')) {
    return Codes.PASSWORD_POLICY_VIOLATION;
  }
  return Codes.VALIDATION_FAILED;
}
