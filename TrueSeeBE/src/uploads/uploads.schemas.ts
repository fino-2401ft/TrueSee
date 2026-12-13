import { z } from 'zod';
import type { ErrorCode } from '../common/error-codes.js';
import { ErrorCode as Codes } from '../common/error-codes.js';

export const signatureRequestSchema = z
  .object({
    purpose: z.enum([
      'avatar',
      'post_media',
      'post_video',
      'chat_image',
      'chat_video',
    ]),
  })
  .strict();

export type SignatureRequestInput = z.infer<typeof signatureRequestSchema>;

export function mapSignatureIssues(): ErrorCode {
  return Codes.UPLOAD_PURPOSE_UNSUPPORTED;
}
