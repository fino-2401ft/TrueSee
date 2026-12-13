import { z } from 'zod';
import type { ErrorCode } from '../common/error-codes.js';
import { ErrorCode as Codes } from '../common/error-codes.js';

const LIMIT_MIN = 1;
const LIMIT_MAX = 50;
const LIMIT_DEFAULT = 20;

export const followListQuerySchema = z
  .object({
    cursor: z.string().min(1).optional(),
    limit: z.coerce
      .number()
      .int()
      .min(LIMIT_MIN)
      .max(LIMIT_MAX)
      .default(LIMIT_DEFAULT),
  })
  .strict();

export type FollowListQueryInput = z.infer<typeof followListQuerySchema>;

export function mapFollowListQueryIssues(): ErrorCode {
  return Codes.VALIDATION_FAILED;
}
