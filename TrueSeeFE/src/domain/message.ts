import type { ChatUserPublic } from './conversation';

/** Messages fetched at once; a full page means older ones exist. */
export const THREAD_PAGE_SIZE = 40;

export type MessageKind = 'TEXT' | 'IMAGE' | 'VIDEO';
export type LocalMessageStatus =
  'sending' | 'sent' | 'delivered' | 'read' | 'failed';

export interface MessageMedia {
  id?: string;
  cloudinaryPublicId: string;
  secureUrl: string;
  resourceType: 'image' | 'video';
  durationSeconds?: number | null;
  width?: number | null;
  height?: number | null;
}

export interface MessageReadSummary {
  readCount: number;
  eligibleMemberCount: number;
  readers: ChatUserPublic[];
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  clientMessageId: string;
  kind: MessageKind;
  body: string | null;
  media: MessageMedia[];
  createdAt: string;
  delivery?: {
    deliveredCount: number;
    deliveredToMe: boolean;
  };
  read?: MessageReadSummary;
  sender?: ChatUserPublic;
  /** Client-only lifecycle for own bubbles */
  localStatus?: LocalMessageStatus;
}

export interface MessagePage {
  items: ChatMessage[];
  nextCursor: string | null;
}

export interface SendMessageInput {
  clientMessageId: string;
  kind: MessageKind;
  body?: string;
  media?: MessageMedia[];
}

/** Delivery state shown on a bubble, derived from server receipts. */
export function deriveLocalStatus(
  message: ChatMessage,
  myUserId: string,
): LocalMessageStatus {
  if (message.senderId !== myUserId) return 'sent';
  if (message.localStatus) return message.localStatus;
  const readCount = message.read?.readCount ?? 0;
  if (readCount > 0) return 'read';
  if ((message.delivery?.deliveredCount ?? 0) > 0) return 'delivered';
  return 'sent';
}
