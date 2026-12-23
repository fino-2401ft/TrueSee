import { Logger } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Namespace, Socket } from 'socket.io';
import { SessionService } from '../auth/session.service.js';
import { AppConfigService } from '../config/config.module.js';
import { ConversationsService } from '../conversations/conversations.service.js';
import { MessagesService } from '../messages/messages.service.js';
import {
  sendMessageSchema,
  type SendMessageInput,
} from '../messages/messages.schemas.js';
import { isOriginAllowed } from '../web/origins.js';

type AuthedSocket = Socket & { userId?: string; sessionId?: string };

@WebSocketGateway({ namespace: '/chat' })
export class ChatGateway implements OnGatewayInit, OnGatewayConnection {
  private readonly logger = new Logger(ChatGateway.name);

  @WebSocketServer()
  server!: Namespace;

  constructor(
    private readonly sessions: SessionService,
    private readonly conversations: ConversationsService,
    private readonly messages: MessagesService,
    private readonly config: AppConfigService,
  ) {
    // Messages sent over HTTP and over the socket both end up here.
    messages.setBroadcaster((message, memberIds) => {
      this.server
        .to([
          `conversation:${message.conversationId}`,
          ...memberIds.map((id) => `user:${id}`),
        ])
        .emit('message:new', message);
    });
    messages.setDeliveredBroadcaster((receipt) =>
      this.emitReceipt({ ...receipt, type: 'delivered' }),
    );
    conversations.setReadBroadcaster((userId, event) => {
      // The member's other device updates its unread count.
      this.emitToUser(userId, 'conversation:read', event);
      // The senders in the open chat see "Read" without a reload.
      if (event.upToMessageId) {
        this.emitReceipt({
          conversationId: event.conversationId,
          messageId: event.upToMessageId,
          type: 'read',
          userId,
          at: event.readAt,
        });
      }
    });
  }

  /**
   * Authenticates during the handshake, so a client that sees `connect` can
   * join rooms at once and a refused one gets `connect_error`.
   */
  afterInit(server: Namespace): void {
    server.use((client: AuthedSocket, next) => {
      const { origin, host } = client.handshake.headers;
      if (!isOriginAllowed(origin, host, this.config.get('WEB_ORIGINS'))) {
        next(new Error('ORIGIN_NOT_ALLOWED'));
        return;
      }
      this.authenticate(client).then(
        () => next(),
        (err: unknown) => {
          this.logger.warn({ err }, 'Socket auth failed');
          next(new Error('UNAUTHENTICATED'));
        },
      );
    });
  }

  private async authenticate(client: AuthedSocket): Promise<void> {
    const header = client.handshake.headers.authorization;
    const token =
      (client.handshake.auth?.token as string | undefined) ??
      (header ? /^Bearer\s+(\S+)$/i.exec(header)?.[1] : undefined);
    if (!token) throw new Error('Missing access token');
    const session = await this.sessions.authenticate(token);
    client.userId = session.userId;
    client.sessionId = session.sessionId;
  }

  async handleConnection(client: AuthedSocket): Promise<void> {
    await client.join(`user:${client.userId}`);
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
      // Joining is not reading: a socket also joins again after a lost
      // connection, when nobody may be looking at the chat.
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
      // The service announces the receipt, as it does for the HTTP route.
      await this.messages.ackDelivered(client.userId, body.messageId);
      return { ok: true };
    } catch {
      return { ok: false };
    }
  }

  private emitReceipt(receipt: {
    conversationId: string;
    messageId: string;
    type: 'delivered' | 'read';
    userId: string;
    at: string;
  }): void {
    this.server
      .to(`conversation:${receipt.conversationId}`)
      .emit('message:receipt', receipt);
  }

  /** Personal room events (incoming calls, list bumps). */
  emitToUser(userId: string, event: string, payload: unknown): void {
    this.server.to(`user:${userId}`).emit(event, payload);
  }

  /** True when the user has the app open on a phone or in a browser. */
  async canAnswerCalls(userId: string): Promise<boolean> {
    const sockets = await this.server.in(`user:${userId}`).fetchSockets();
    return sockets.length > 0;
  }
}
