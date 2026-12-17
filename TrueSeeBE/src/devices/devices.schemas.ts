import { z } from 'zod';
import type { ErrorCode } from '../common/error-codes.js';
import { ErrorCode as Codes } from '../common/error-codes.js';

export const registerPushTokenSchema = z
  .object({
    token: z.string().min(8),
    platform: z.enum(['ANDROID', 'IOS']),
  })
  .strict();

export type RegisterPushTokenInput = z.infer<typeof registerPushTokenSchema>;

export function mapDeviceIssues(): ErrorCode {
  return Codes.VALIDATION_FAILED;
}
