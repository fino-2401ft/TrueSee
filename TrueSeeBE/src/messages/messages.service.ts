import { HttpStatus, Injectable, Optional } from '@nestjs/common';
import { MessageKind } from '../generated/prisma/client.js';
import { AppError } from '../common/app-error.js';
import { ErrorCode } from '../common/error-codes.js';
import { ConversationsService } from '../conversations/conversations.service.js';
import { PushService } from '../notifications/push.service.js';
import type { MessageDto, MessagePageDto } from './messages.dto.js';
import {
  MessagesRepository,
  type MessageWithRelations,
} from './messages.repository.js';
import type {
  MessageListQueryInput,
  MessageSyncQueryInput,
  SendMessageInput,
} from './messages.schemas.js';

function toPublicUser(user: {
  id: string;
  username: string | null;
  displayName: string | null;
  avatarUrl: string | null;
}): {
  id: string;
  username: string | null;
  displayName: string | null;
  avatarUrl: string | null;
} {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
  };
}

/** Name shown in notifications. */
function nameOf(user: {
  displayName: string | null;
  username: string | null;
}): string {
  return user.displayName?.trim() || user.username || 'Someone';
}

const SENT_WHAT: Record<MessageKind, string> = {
  TEXT: 'a message',
  IMAGE: 'a photo',
  VIDEO: 'a video',
};

type MessageBroadcaster = (message: MessageDto, memberIds: string[]) => void;

export interface DeliveredReceipt {
  conversationId: string;
  messageId: string;
  userId: string;
  at: string;
}
type DeliveredBroadcaster = (receipt: DeliveredReceipt) => void;

@Injectable()
export class MessagesService {
  private broadcast: MessageBroadcaster = () => undefined;
  private broadcastDelivered: DeliveredBroadcaster = () => undefined;

  constructor(
    private readonly repository: MessagesRepository,
    private readonly conversations: ConversationsService,
    @Optional() private readonly push?: PushService,
  ) {}

  /** The realtime gateway sets this; it depends on this service. */
  setBroadcaster(broadcast: MessageBroadcaster): void {
    this.broadcast = broadcast;
  }

  /** The sender sees "Delivered" at once, however the receiver acknowledged it. */
  setDeliveredBroadcaster(broadcast: DeliveredBroadcaster): void {
    this.broadcastDelivered = broadcast;
  }

  toDto(message: MessageWithRelations, viewerId: string): MessageDto {
    const eligible = message.readReceipts.filter(
      (r) => r.userId !== message.senderId,
    );
    // eligibleMemberCount approximated from delivery/read context — refine with active members when mapping group
    const deliveredOthers = message.deliveryReceipts.filter(
      (d) => d.userId !== message.senderId,
    );
    return {
      id: message.id,
      conversationId: message.conversationId,
      senderId: message.senderId,
      clientMessageId: message.clientMessageId,
      kind: message.kind,
      body: message.body,
      media: message.media.map((m) => ({
        id: m.id,
        cloudinaryPublicId: m.cloudinaryPublicId,
        secureUrl: m.secureUrl,
        resourceType: m.resourceType,
        durationSeconds: m.durationSeconds,
        width: m.width,
        height: m.height,
      })),
      createdAt: message.createdAt.toISOString(),
      delivery: {
        deliveredCount: deliveredOthers.length,
        deliveredToMe: message.deliveryReceipts.some(
          (d) => d.userId === viewerId,
        ),
      },
      read: {
        readCount: eligible.length,
        eligibleMemberCount: Math.max(eligible.length, 1),
        readers: eligible.map((r) => toPublicUser(r.user)),
      },
      sender: toPublicUser(message.sender),
    };
  }

  async toDtoWithMembers(
    message: MessageWithRelations,
    viewerId: string,
  ): Promise<MessageDto> {
    const dto = this.toDto(message, viewerId);
    const memberIds = await this.repository.activeMemberUserIds(
      message.conversationId,
    );
    const eligibleCount = memberIds.filter(
      (id) => id !== message.senderId,
    ).length;
    if (dto.read) {
      dto.read.eligibleMemberCount = Math.max(eligibleCount, 0);
    }
    return dto;
  }

  async send(
    viewerId: string,
    conversationId: string,
    input: SendMessageInput,
  ): Promise<{ status: 200 | 201; body: MessageDto }> {
    await this.conversations.assertActiveMember(conversationId, viewerId);

    const existing = await this.repository.findByClientMessageId(
      viewerId,
      input.clientMessageId,
    );
    if (existing) {
      return {
        status: 200,
        body: await this.toDtoWithMembers(existing, viewerId),
      };
    }

    if (input.kind === 'VIDEO') {
      const video = (input.media ?? []).find((m) => m.resourceType === 'video');
      if (
        !video ||
        video.durationSeconds == null ||
        video.durationSeconds > 30
      ) {
        throw new AppError(
          ErrorCode.VIDEO_DURATION_EXCEEDED,
          HttpStatus.BAD_REQUEST,
          'Video must be 30 seconds or less',
        );
      }
    }

    const created = await this.repository.createMessage({
      conversationId,
      senderId: viewerId,
      clientMessageId: input.clientMessageId,
      kind: MessageKind[input.kind],
      body: input.body?.trim() || null,
      media: input.media,
    });

    const memberIds = await this.repository.activeMemberUserIds(conversationId);
    const body = await this.toDtoWithMembers(created, viewerId);
    this.broadcast(body, memberIds);

    const groupTitle = await this.repository.groupTitle(conversationId);
    const sender = nameOf(created.sender);
    const what = SENT_WHAT[created.kind];
    for (const memberId of memberIds) {
      if (memberId === viewerId) continue;
      void this.push?.notify({
        kind: 'MESSAGE',
        recipientId: memberId,
        actorId: viewerId,
        conversationId,
        title: groupTitle ?? sender,
        body: groupTitle ? `${sender} sent ${what}` : `Sent you ${what}`,
      });
    }

    return { status: 201, body };
  }

  async list(
    viewerId: string,
    conversationId: string,
    query: MessageListQueryInput,
  ): Promise<MessagePageDto> {
    await this.conversations.assertActiveMember(conversationId, viewerId);
    let cursorCreatedAt: Date | undefined;
    let cursorId: string | undefined;
    if (query.cursor) {
      const [ts, id] = query.cursor.split('|');
      if (ts && id) {
        cursorCreatedAt = new Date(ts);
        cursorId = id;
      }
    }
    const rows = await this.repository.listInConversation({
      conversationId,
      limitPlusOne: query.limit + 1,
      cursorCreatedAt,
      cursorId,
    });
    const page = rows.slice(0, query.limit);
    const items = await Promise.all(
      page.map((m) => this.toDtoWithMembers(m, viewerId)),
    );
    const last = page[page.length - 1];
    return {
      items,
      nextCursor:
        rows.length > query.limit && last
          ? `${last.createdAt.toISOString()}|${last.id}`
          : null,
    };
  }

  async sync(
    viewerId: string,
    query: MessageSyncQueryInput,
  ): Promise<MessagePageDto> {
    const conversationIds =
      await this.repository.conversationIdsForUser(viewerId);
    let cursorCreatedAt: Date | undefined;
    let cursorId: string | undefined;
    if (query.cursor) {
      const [ts, id] = query.cursor.split('|');
      if (ts && id) {
        cursorCreatedAt = new Date(ts);
        cursorId = id;
      }
    }
    const rows = await this.repository.syncForUser({
      conversationIds,
      since: query.since ? new Date(query.since) : undefined,
      limitPlusOne: query.limit + 1,
      cursorCreatedAt,
      cursorId,
    });
    const page = rows.slice(0, query.limit);
    const items = await Promise.all(
      page.map((m) => this.toDtoWithMembers(m, viewerId)),
    );
    const last = page[page.length - 1];
    return {
      items,
      nextCursor:
        rows.length > query.limit && last
          ? `${last.createdAt.toISOString()}|${last.id}`
          : null,
    };
  }

  async ackDelivered(
    viewerId: string,
    messageId: string,
  ): Promise<MessageDto | null> {
    const message = await this.repository.findById(messageId);
    if (!message) {
      throw new AppError(
        ErrorCode.NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'Message not found',
      );
    }
    await this.conversations.assertActiveMember(
      message.conversationId,
      viewerId,
    );
    if (message.senderId === viewerId) {
      return this.toDtoWithMembers(message, viewerId);
    }
    await this.repository.ackDelivered(messageId, viewerId);
    this.broadcastDelivered({
      conversationId: message.conversationId,
      messageId,
      userId: viewerId,
      at: new Date().toISOString(),
    });
    const refreshed = await this.repository.findById(messageId);
    return refreshed ? this.toDtoWithMembers(refreshed, viewerId) : null;
  }
}
