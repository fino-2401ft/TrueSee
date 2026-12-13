import { Logger } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { SessionService } from '../auth/session.service.js';
import { ConversationsService } from '../conversations/conversations.service.js';
import { MessagesService } from '../messages/messages.service.js';
import {
  sendMessageSchema,
  type SendMessageInput,
} from '../messages/messages.schemas.js';

type AuthedSocket = Socket & { userId?: string; sessionId?: string };

@WebSocketGateway({
  namespace: '/chat',
  cors: { origin: true, credentials: true },
})
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(ChatGateway.name);

  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly sessions: SessionService,
    private readonly conversations: ConversationsService,
    private readonly messages: MessagesService,
  ) {}

  async handleConnection(client: AuthedSocket): Promise<void> {
    try {
      const token =
        (client.handshake.auth?.token as string | undefined) ??
        (typeof client.handshake.headers.authorization === 'string'
          ? /^Bearer\s+(\S+)$/i.exec(
              client.handshake.headers.authorization,
            )?.[1]
          : undefined);
      if (!token) {
        client.disconnect(true);
        return;
      }
      const session = await this.sessions.authenticate(token);
      client.userId = session.userId;
      client.sessionId = session.sessionId;
      void client.join(`user:${session.userId}`);
    } catch (err) {
      this.logger.warn({ err }, 'Socket auth failed');
      client.disconnect(true);
    }
  }

  handleDisconnect(_client: AuthedSocket): void {
    // rooms cleaned by socket.io
  }

  @SubscribeMessage('conversation:join')
  async join(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: { conversationId?: string },
  ): Promise<{ ok: boolean }> {
    if (!client.userId || !body.conversationId) return { ok: false };
    try {
      await this.conversations.assertActiveMember(
        body.conversationId,
        client.userId,
      );
      await client.join(`conversation:${body.conversationId}`);
      await this.conversations.markRead(client.userId, body.conversationId, {});
      return { ok: true };
    } catch {
      return { ok: false };
    }
  }

  @SubscribeMessage('conversation:leave')
  async leave(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: { conversationId?: string },
  ): Promise<{ ok: boolean }> {
    if (!body.conversationId) return { ok: false };
    await client.leave(`conversation:${body.conversationId}`);
    return { ok: true };
  }

  @SubscribeMessage('message:send')
  async send(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody()
    body: SendMessageInput & { conversationId?: string },
  ): Promise<{
    ok: boolean;
    message?: unknown;
    error?: { code: string; clientMessageId?: string };
  }> {
    if (!client.userId || !body.conversationId) {
      return { ok: false, error: { code: 'UNAUTHENTICATED' } };
    }
    const parsed = sendMessageSchema.safeParse(body);
    if (!parsed.success) {
      return { ok: false, error: { code: 'VALIDATION_FAILED' } };
    }
    try {
      const result = await this.messages.send(
        client.userId,
        body.conversationId,
        parsed.data,
      );
      client.emit('message:sent', result.body);
      this.server
        .to(`conversation:${body.conversationId}`)
        .emit('message:new', result.body);
      return { ok: true, message: result.body };
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code: string }).code)
          : 'INTERNAL_ERROR';
      return {
        ok: false,
        error: { code, clientMessageId: body.clientMessageId },
      };
    }
  }

  @SubscribeMessage('message:delivered')
  async delivered(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: { messageId?: string },
  ): Promise<{ ok: boolean }> {
    if (!client.userId || !body.messageId) return { ok: false };
    try {
      const dto = await this.messages.ackDelivered(
        client.userId,
        body.messageId,
      );
      if (dto) {
        this.server
          .to(`conversation:${dto.conversationId}`)
          .emit('message:receipt', {
            messageId: dto.id,
            conversationId: dto.conversationId,
            type: 'delivered',
            userId: client.userId,
            at: new Date().toISOString(),
          });
      }
      return { ok: true };
    } catch {
      return { ok: false };
    }
  }

  /** Called from REST path after send so online peers still get realtime. */
  emitNewMessage(conversationId: string, message: unknown): void {
    this.server
      .to(`conversation:${conversationId}`)
      .emit('message:new', message);
  }

  emitReceipt(
    conversationId: string,
    payload: {
      messageId: string;
      type: 'delivered' | 'read';
      userId: string;
      at: string;
      readSummary?: unknown;
    },
  ): void {
    this.server.to(`conversation:${conversationId}`).emit('message:receipt', {
      conversationId,
      ...payload,
    });
  }

  /** Personal room events (incoming calls, list bumps). */
  emitToUser(userId: string, event: string, payload: unknown): void {
    this.server.to(`user:${userId}`).emit(event, payload);
  }

  /** True when at least one socket is in `user:{userId}` (FR-008 peer availability). */
  async isUserConnected(userId: string): Promise<boolean> {
    const sockets = await this.server.in(`user:${userId}`).fetchSockets();
    return sockets.length > 0;
  }
}
