import { z } from 'zod';
import type { ErrorCode } from '../common/error-codes.js';
import { ErrorCode as Codes } from '../common/error-codes.js';

export const conversationListQuerySchema = z
  .object({
    cursor: z.string().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(50).default(20),
    q: z.string().max(80).optional(),
  })
  .strict();

export type ConversationListQueryInput = z.infer<
  typeof conversationListQuerySchema
>;

export const createConversationSchema = z.discriminatedUnion('type', [
  z
    .object({
      type: z.literal('DIRECT'),
      peerUserId: z.string().uuid(),
    })
    .strict(),
  z
    .object({
      type: z.literal('GROUP'),
      title: z.string().trim().min(1).max(80),
      memberIds: z.array(z.string().uuid()).min(2),
    })
    .strict(),
]);

export type CreateConversationInput = z.infer<typeof createConversationSchema>;

export const patchConversationSchema = z
  .object({
    title: z.string().trim().min(1).max(80),
  })
  .strict();

export type PatchConversationInput = z.infer<typeof patchConversationSchema>;

export const addMembersSchema = z
  .object({
    userIds: z.array(z.string().uuid()).min(1),
  })
  .strict();

export type AddMembersInput = z.infer<typeof addMembersSchema>;

export const transferOwnershipSchema = z
  .object({
    newOwnerId: z.string().uuid(),
  })
  .strict();

export type TransferOwnershipInput = z.infer<typeof transferOwnershipSchema>;

export const markReadSchema = z.preprocess(
  (v) => v ?? {},
  z
    .object({
      upToMessageId: z.string().uuid().optional(),
    })
    .strict(),
);

export type MarkReadInput = z.infer<typeof markReadSchema>;

export function mapConversationIssues(): ErrorCode {
  return Codes.VALIDATION_FAILED;
}
