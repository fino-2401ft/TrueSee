import { z } from 'zod';
import type { ErrorCode } from '../common/error-codes.js';
import { ErrorCode as Codes } from '../common/error-codes.js';

export const startCallSchema = z
  .object({
    conversationId: z.string().uuid(),
    mediaType: z.enum(['VOICE', 'VIDEO']),
  })
  .strict();

export type StartCallInput = z.infer<typeof startCallSchema>;

export const declineCallSchema = z
  .object({ token: z.string().min(1).max(200) })
  .strict();

export type DeclineCallInput = z.infer<typeof declineCallSchema>;

export const callListQuerySchema = z
  .object({
    conversationId: z.string().uuid(),
    cursor: z.string().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();

export type CallListQueryInput = z.infer<typeof callListQuerySchema>;

export function mapCallIssues(): ErrorCode {
  return Codes.VALIDATION_FAILED;
}
