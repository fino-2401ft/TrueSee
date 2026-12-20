import { z } from 'zod';
import type { ErrorCode } from '../common/error-codes.js';
import { ErrorCode as Codes } from '../common/error-codes.js';

export const recommendedFeedQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(50).default(20),
    offset: z.coerce.number().int().min(0).default(0),
  })
  .strict();

export const recommendedUsersQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(30).default(10),
  })
  .strict();

export type RecommendedFeedQueryInput = z.infer<
  typeof recommendedFeedQuerySchema
>;
export type RecommendedUsersQueryInput = z.infer<
  typeof recommendedUsersQuerySchema
>;

export function mapRecommendationIssues(): ErrorCode {
  return Codes.VALIDATION_FAILED;
}

