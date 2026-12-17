import { z } from 'zod';
import type { ErrorCode } from '../common/error-codes.js';
import { ErrorCode as Codes } from '../common/error-codes.js';

export const STORY_MAX_VIDEO_SECONDS = 30;

/** The thumbs-up button plus the quick reactions under the message field. */
export const STORY_EMOJIS = ['👍', '🔥', '❤️', '😍', '👏', '😮'] as const;

/** Trims, and turns an empty string into null. */
const optionalText = (
  max: number,
): z.ZodType<string | null, string | null | undefined> =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => v || null);

export const createStorySchema = z
  .object({
    clientStoryId: z.uuid(),
    mediaType: z.enum(['IMAGE', 'VIDEO']),
    mediaUrl: z.url({ protocol: /^https$/ }),
    durationSeconds: z.number().positive().optional(),
    caption: optionalText(150),
    location: optionalText(60),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.mediaType !== 'VIDEO') return;
    if (val.durationSeconds == null) {
      ctx.addIssue({ code: 'custom', message: Codes.VIDEO_DURATION_MISSING });
    } else if (val.durationSeconds > STORY_MAX_VIDEO_SECONDS) {
      ctx.addIssue({ code: 'custom', message: Codes.VIDEO_DURATION_EXCEEDED });
    }
  });

export const storyReactionSchema = z
  .object({ emoji: z.enum(STORY_EMOJIS) })
  .strict();

export type CreateStoryInput = z.infer<typeof createStorySchema>;
export type StoryReactionInput = z.infer<typeof storyReactionSchema>;

export function mapStoryIssues(
  issues: readonly { message?: string }[],
): ErrorCode {
  for (const code of [
    Codes.VIDEO_DURATION_MISSING,
    Codes.VIDEO_DURATION_EXCEEDED,
  ]) {
    if (issues.some((i) => i.message === code)) return code;
  }
  return Codes.VALIDATION_FAILED;
}
