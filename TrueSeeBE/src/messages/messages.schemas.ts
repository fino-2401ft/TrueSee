import { z } from 'zod';
import type { ErrorCode } from '../common/error-codes.js';
import { ErrorCode as Codes } from '../common/error-codes.js';

export const messageListQuerySchema = z
  .object({
    cursor: z.string().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(50).default(30),
  })
  .strict();

export type MessageListQueryInput = z.infer<typeof messageListQuerySchema>;

export const messageSyncQuerySchema = z
  .object({
    since: z.string().datetime().optional(),
    cursor: z.string().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(50).default(50),
  })
  .strict();

export type MessageSyncQueryInput = z.infer<typeof messageSyncQuerySchema>;

const mediaItemSchema = z
  .object({
    cloudinaryPublicId: z.string().min(1),
    secureUrl: z.string().url(),
    resourceType: z.enum(['image', 'video']),
    durationSeconds: z.number().positive().max(30).optional(),
    width: z.number().int().positive().optional(),
    height: z.number().int().positive().optional(),
  })
  .strict();

export const sendMessageSchema = z
  .object({
    clientMessageId: z.string().uuid(),
    kind: z.enum(['TEXT', 'IMAGE', 'VIDEO']),
    body: z.string().max(4000).optional(),
    media: z.array(mediaItemSchema).optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.kind === 'TEXT') {
      if (!val.body || !val.body.trim()) {
        ctx.addIssue({
          code: 'custom',
          message: 'Text body required',
          path: ['body'],
        });
      }
    }
    if (val.kind === 'IMAGE') {
      const images = (val.media ?? []).filter(
        (m) => m.resourceType === 'image',
      );
      if (images.length < 1) {
        ctx.addIssue({
          code: 'custom',
          message: 'Image required',
          path: ['media'],
        });
      }
    }
    if (val.kind === 'VIDEO') {
      const videos = (val.media ?? []).filter(
        (m) => m.resourceType === 'video',
      );
      if (videos.length !== 1) {
        ctx.addIssue({
          code: 'custom',
          message: 'Exactly one video required',
          path: ['media'],
        });
      } else if (
        videos[0] &&
        (videos[0].durationSeconds == null || videos[0].durationSeconds > 30)
      ) {
        ctx.addIssue({
          code: 'custom',
          message: 'VIDEO_DURATION_EXCEEDED',
          path: ['media'],
        });
      }
    }
  });

export type SendMessageInput = z.infer<typeof sendMessageSchema>;

export function mapMessageIssues(
  issues: readonly { message?: string }[],
): ErrorCode {
  if (issues.some((i) => i.message === 'VIDEO_DURATION_EXCEEDED')) {
    return Codes.VIDEO_DURATION_EXCEEDED;
  }
  return Codes.VALIDATION_FAILED;
}
