import { z } from 'zod';
import type { ErrorCode } from '../common/error-codes.js';
import { ErrorCode as Codes } from '../common/error-codes.js';

const mediaItemSchema = z
  .object({
    mediaType: z.enum(['IMAGE', 'VIDEO']),
    url: z.url(),
    durationSeconds: z.number().positive().optional(),
  })
  .strict();

export const createPostSchema = z
  .object({
    clientPostId: z.string().uuid(),
    text: z.string().max(1000).default(''),
    visibility: z.enum(['PUBLIC', 'FOLLOWERS']).default('PUBLIC'),
    media: z.array(mediaItemSchema).max(4).optional().default([]),
  })
  .strict()
  .superRefine((val, ctx) => {
    const text = val.text.trim();
    if (text.length === 0 && (val.media?.length ?? 0) === 0) {
      ctx.addIssue({
        code: 'custom',
        message: 'Post requires text or media',
        path: ['text'],
      });
    }
  });

export const updatePostSchema = z
  .object({
    text: z.string().max(1000).optional(),
    visibility: z.enum(['PUBLIC', 'FOLLOWERS']).optional(),
  })
  .strict()
  .refine((v) => v.text !== undefined || v.visibility !== undefined, {
    message: 'At least one of text or visibility is required',
  });

export const feedQuerySchema = z
  .object({
    cursor: z.string().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(20).default(10),
  })
  .strict();

export const commentSchema = z
  .object({
    content: z.string().trim().min(1).max(300),
    parentId: z.string().uuid().optional(),
  })
  .strict();

export const updateCommentSchema = z
  .object({
    content: z.string().trim().min(1).max(2000),
  })
  .strict();

export type CreatePostInput = z.infer<typeof createPostSchema>;
export type UpdatePostInput = z.infer<typeof updatePostSchema>;
export type FeedQueryInput = z.infer<typeof feedQuerySchema>;
export type CommentInput = z.infer<typeof commentSchema>;
export type UpdateCommentInput = z.infer<typeof updateCommentSchema>;

export function mapPostIssues(): ErrorCode {
  return Codes.VALIDATION_FAILED;
}
