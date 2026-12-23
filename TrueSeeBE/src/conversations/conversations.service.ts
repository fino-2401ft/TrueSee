import { HttpStatus, Injectable } from '@nestjs/common';
import {
  ConversationMemberRole,
  ConversationType,
} from '../generated/prisma/client.js';
import { AppError } from '../common/app-error.js';
import { ErrorCode } from '../common/error-codes.js';
import type {
  ConversationPageDto,
  ConversationSummaryDto,
  MemberProjectionDto,
} from './conversations.dto.js';
import {
  ConversationsRepository,
  type ConversationWithMembers,
} from './conversations.repository.js';
import type {
  AddMembersInput,
  ConversationListQueryInput,
  CreateConversationInput,
  MarkReadInput,
  PatchConversationInput,
  TransferOwnershipInput,
} from './conversations.schemas.js';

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

function directKeyFor(a: string, b: string): string {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

export type ReadBroadcaster = (
  userId: string,
  event: {
    conversationId: string;
    readAt: string;
    /** The newest message the reader has now seen, if the chat has any. */
    upToMessageId: string | null;
  },
) => void;

@Injectable()
export class ConversationsService {
  private broadcastRead?: ReadBroadcaster;

  constructor(private readonly repository: ConversationsRepository) {}

  /** The realtime gateway sets this; it depends on this service. */
  setReadBroadcaster(broadcast: ReadBroadcaster): void {
    this.broadcastRead = broadcast;
  }

  private mapMembers(
    conversation: ConversationWithMembers,
  ): MemberProjectionDto[] {
    return conversation.members
      .filter((m) => m.leftAt === null)
      .map((m) => ({
        userId: m.userId,
        role: m.role,
        leftAt: m.leftAt?.toISOString() ?? null,
        user: toPublicUser(m.user),
      }));
  }

  private async toSummary(
    conversation: ConversationWithMembers,
    viewerId: string,
  ): Promise<ConversationSummaryDto> {
    const myMember = conversation.members.find(
      (m) => m.userId === viewerId && m.leftAt === null,
    );
    const last = await this.repository.lastMessage(conversation.id);
    const unreadCount = myMember
      ? await this.repository.unreadCount(
          conversation.id,
          viewerId,
          myMember.lastReadAt,
        )
      : 0;

    return {
      id: conversation.id,
      type: conversation.type,
      title: conversation.title,
      updatedAt: conversation.updatedAt.toISOString(),
      unreadCount,
      lastMessage: last
        ? {
            id: last.id,
            kind: last.kind,
            body: last.body,
            senderId: last.senderId,
            createdAt: last.createdAt.toISOString(),
          }
        : null,
      members: this.mapMembers(conversation),
      createdById: conversation.createdById,
      myRole: myMember?.role,
    };
  }

  async assertActiveMember(
    conversationId: string,
    userId: string,
  ): Promise<{ id: string; role: string }> {
    const membership = await this.repository.findActiveMembership(
      conversationId,
      userId,
    );
    if (!membership) {
      throw new AppError(
        ErrorCode.NOT_CONVERSATION_MEMBER,
        HttpStatus.FORBIDDEN,
        'Not a conversation member',
      );
    }
    return membership;
  }

  async list(
    viewerId: string,
    query: ConversationListQueryInput,
  ): Promise<ConversationPageDto> {
    let cursorUpdatedAt: Date | undefined;
    let cursorId: string | undefined;
    if (query.cursor) {
      const [ts, id] = query.cursor.split('|');
      if (ts && id) {
        cursorUpdatedAt = new Date(ts);
        cursorId = id;
      }
    }
    const rows = await this.repository.listForUser({
      userId: viewerId,
      limitPlusOne: query.limit + 1,
      cursorUpdatedAt,
      cursorId,
      q: query.q?.trim() || undefined,
    });
    const page = rows.slice(0, query.limit);
    const items = await Promise.all(
      page.map((c) => this.toSummary(c, viewerId)),
    );
    const last = page[page.length - 1];
    return {
      items,
      nextCursor:
        rows.length > query.limit && last
          ? `${last.updatedAt.toISOString()}|${last.id}`
          : null,
    };
  }

  async get(
    viewerId: string,
    conversationId: string,
  ): Promise<ConversationSummaryDto> {
    await this.assertActiveMember(conversationId, viewerId);
    const conversation = await this.repository.findById(conversationId);
    if (!conversation) {
      throw new AppError(
        ErrorCode.NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'Conversation not found',
      );
    }
    return this.toSummary(conversation, viewerId);
  }

  async create(
    viewerId: string,
    input: CreateConversationInput,
  ): Promise<{ status: 200 | 201; body: ConversationSummaryDto }> {
    if (input.type === 'DIRECT') {
      if (input.peerUserId === viewerId) {
        throw new AppError(
          ErrorCode.FORBIDDEN,
          HttpStatus.FORBIDDEN,
          'Cannot start a chat with yourself',
        );
      }
      const exists = await this.repository.userExists(input.peerUserId);
      if (!exists) {
        throw new AppError(
          ErrorCode.NOT_FOUND,
          HttpStatus.NOT_FOUND,
          'User not found',
        );
      }
      const followOk = await this.repository.hasFollowEdge(
        viewerId,
        input.peerUserId,
      );
      if (!followOk) {
        throw new AppError(
          ErrorCode.DIRECT_REQUIRES_FOLLOW,
          HttpStatus.FORBIDDEN,
          'Direct chat requires a follow relationship',
        );
      }
      const key = directKeyFor(viewerId, input.peerUserId);
      const existing = await this.repository.findDirectByKey(key);
      if (existing) {
        return { status: 200, body: await this.toSummary(existing, viewerId) };
      }
      const created = await this.repository.createDirect({
        createdById: viewerId,
        peerUserId: input.peerUserId,
        directKey: key,
      });
      return { status: 201, body: await this.toSummary(created, viewerId) };
    }

    const others = [
      ...new Set(input.memberIds.filter((id) => id !== viewerId)),
    ];
    if (others.length + 1 < 3) {
      throw new AppError(
        ErrorCode.GROUP_MIN_MEMBERS,
        HttpStatus.BAD_REQUEST,
        'Group requires at least 3 members including you',
      );
    }
    for (const id of others) {
      if (!(await this.repository.userExists(id))) {
        throw new AppError(
          ErrorCode.NOT_FOUND,
          HttpStatus.NOT_FOUND,
          'Member not found',
        );
      }
    }
    const created = await this.repository.createGroup({
      createdById: viewerId,
      title: input.title,
      memberIds: others,
    });
    return { status: 201, body: await this.toSummary(created, viewerId) };
  }

  async patch(
    viewerId: string,
    conversationId: string,
    input: PatchConversationInput,
  ): Promise<ConversationSummaryDto> {
    const membership = await this.assertActiveMember(conversationId, viewerId);
    const conversation = await this.repository.findById(conversationId);
    if (!conversation || conversation.type !== ConversationType.GROUP) {
      throw new AppError(
        ErrorCode.NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'Group not found',
      );
    }
    if (membership.role !== ConversationMemberRole.OWNER) {
      throw new AppError(
        ErrorCode.FORBIDDEN,
        HttpStatus.FORBIDDEN,
        'Only owner can rename',
      );
    }
    const updated = await this.repository.rename(conversationId, input.title);
    return this.toSummary(updated, viewerId);
  }

  async addMembers(
    viewerId: string,
    conversationId: string,
    input: AddMembersInput,
  ): Promise<ConversationSummaryDto> {
    const membership = await this.assertActiveMember(conversationId, viewerId);
    const conversation = await this.repository.findById(conversationId);
    if (!conversation || conversation.type !== ConversationType.GROUP) {
      throw new AppError(
        ErrorCode.NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'Group not found',
      );
    }
    if (membership.role !== ConversationMemberRole.OWNER) {
      throw new AppError(
        ErrorCode.FORBIDDEN,
        HttpStatus.FORBIDDEN,
        'Only owner can add members',
      );
    }
    for (const id of input.userIds) {
      if (!(await this.repository.userExists(id))) {
        throw new AppError(
          ErrorCode.NOT_FOUND,
          HttpStatus.NOT_FOUND,
          'User not found',
        );
      }
    }
    const updated = await this.repository.addMembers(
      conversationId,
      input.userIds,
    );
    return this.toSummary(updated, viewerId);
  }

  async removeOrLeave(
    viewerId: string,
    conversationId: string,
    targetUserId: string,
  ): Promise<void> {
    const membership = await this.assertActiveMember(conversationId, viewerId);
    const conversation = await this.repository.findById(conversationId);
    if (!conversation) {
      throw new AppError(
        ErrorCode.NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'Conversation not found',
      );
    }
    const isSelf = viewerId === targetUserId;
    if (!isSelf && membership.role !== ConversationMemberRole.OWNER) {
      throw new AppError(
        ErrorCode.FORBIDDEN,
        HttpStatus.FORBIDDEN,
        'Only owner can remove members',
      );
    }
    if (isSelf && membership.role === ConversationMemberRole.OWNER) {
      throw new AppError(
        ErrorCode.OWNER_TRANSFER_REQUIRED,
        HttpStatus.BAD_REQUEST,
        'Transfer ownership before leaving',
      );
    }
    const target = conversation.members.find(
      (m) => m.userId === targetUserId && m.leftAt === null,
    );
    if (!target) {
      throw new AppError(
        ErrorCode.NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'Member not found',
      );
    }
    await this.repository.softLeave(conversationId, targetUserId);
  }

  async transferOwnership(
    viewerId: string,
    conversationId: string,
    input: TransferOwnershipInput,
  ): Promise<ConversationSummaryDto> {
    const membership = await this.assertActiveMember(conversationId, viewerId);
    if (membership.role !== ConversationMemberRole.OWNER) {
      throw new AppError(
        ErrorCode.FORBIDDEN,
        HttpStatus.FORBIDDEN,
        'Only owner can transfer',
      );
    }
    const target = await this.repository.findActiveMembership(
      conversationId,
      input.newOwnerId,
    );
    if (!target) {
      throw new AppError(
        ErrorCode.NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'New owner must be an active member',
      );
    }
    const updated = await this.repository.transferOwnership(
      conversationId,
      viewerId,
      input.newOwnerId,
    );
    return this.toSummary(updated, viewerId);
  }

  async markRead(
    viewerId: string,
    conversationId: string,
    input: MarkReadInput,
  ): Promise<void> {
    await this.assertActiveMember(conversationId, viewerId);
    let upToCreatedAt = new Date();
    let upToMessageId: string | null = null;
    if (input.upToMessageId) {
      const found = await this.repository.findMessage(input.upToMessageId);
      if (found && found.conversationId === conversationId) {
        upToCreatedAt = found.createdAt;
        upToMessageId = found.id;
      }
    } else {
      const last = await this.repository.lastMessage(conversationId);
      if (last) {
        upToCreatedAt = last.createdAt;
        upToMessageId = last.id;
      }
    }
    const readAt = new Date();
    const hadUnread = await this.repository.markRead({
      conversationId,
      userId: viewerId,
      readAt,
      upToCreatedAt,
    });
    if (hadUnread) {
      this.broadcastRead?.(viewerId, {
        conversationId,
        readAt: readAt.toISOString(),
        upToMessageId,
      });
    }
  }

  listEligiblePeers(viewerId: string): Promise<
    {
      id: string;
      username: string | null;
      displayName: string | null;
      avatarUrl: string | null;
    }[]
  > {
    return this.repository
      .listEligibleDmPeers(viewerId)
      .then((users) => users.map(toPublicUser));
  }
}
