import { z } from 'zod';
import type { ErrorCode } from '../common/error-codes.js';
import { ErrorCode as Codes } from '../common/error-codes.js';

const optionalUrl = z.string().url().nullable().optional();
const optionalText = (
  max: number,
): z.ZodOptional<z.ZodNullable<z.ZodString>> =>
  z.string().max(max).nullable().optional();

export const patchProfileSchema = z
  .object({
    username: z.string().min(1).max(30).optional(),
    displayName: z.string().min(1).max(50).optional(),
    bio: z.string().max(160).nullable().optional(),
    avatarUrl: optionalUrl,
    coverUrl: optionalUrl,
    category: optionalText(80),
    location: optionalText(120),
    website: optionalText(200),
    work: optionalText(160),
  })
  .strict();

export const searchUsersQuerySchema = z
  .object({
    q: z.string().max(100).default(''),
    cursor: z.string().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();

export type PatchProfileInput = z.infer<typeof patchProfileSchema>;
export type SearchUsersQueryInput = z.infer<typeof searchUsersQuerySchema>;

export function mapSearchUsersIssues(): ErrorCode {
  return Codes.VALIDATION_FAILED;
}

export function mapPatchProfileIssues(
  issues: readonly z.ZodIssue[],
): ErrorCode {
  if (issues.some((i) => i.path[0] === 'username')) {
    return Codes.USERNAME_INVALID;
  }
  if (issues.some((i) => i.path[0] === 'displayName')) {
    return Codes.DISPLAY_NAME_INVALID;
  }
  if (issues.some((i) => i.path[0] === 'bio')) {
    return Codes.BIO_INVALID;
  }
  if (issues.some((i) => i.path[0] === 'avatarUrl')) {
    return Codes.AVATAR_URL_INVALID;
  }
  return Codes.VALIDATION_FAILED;
}
