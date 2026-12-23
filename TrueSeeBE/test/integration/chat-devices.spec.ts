import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from '@jest/globals';
import type { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { SessionService } from '../../src/auth/session.service.js';
import type { ConversationSummaryDto } from '../../src/conversations/conversations.dto.js';
import { PrismaService } from '../../src/database/prisma.service.js';
import { createTestApp } from './create-test-app.js';

/** One member on a phone and in a browser, and a friend who writes to them. */
describe('chat on two devices of one member', () => {
  let app: INestApplication;
  let baseUrl: string;
  let conversationId: string;
  let phone: Socket;
  let web: Socket;
  let friendSocket: Socket;
  let member: { id: string; phone: string; web: string };
  let friend: { id: string; token: string };
  let events: string[];

  beforeAll(async () => {
    ({ app } = await createTestApp());
    await app.listen(0);
    const { port } = (app.getHttpServer() as Server).address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${port}`;
  });

  afterAll(async () => {
    await app.close();
  });

  async function connect(name: string, token: string): Promise<Socket> {
    const socket = io(`${baseUrl}/chat`, {
      auth: { token },
      transports: ['websocket'],
      forceNew: true,
    });
    socket.onAny((event: string, payload: { conversationId: string }) => {
      expect(payload.conversationId).toBe(conversationId);
      events.push(`${name} ${event}`);
    });
    await new Promise<void>((resolve, reject) => {
      socket.on('connect', resolve);
      socket.on('connect_error', reject);
    });
    return socket;
  }

  beforeEach(async () => {
    events = [];
    const sessions = app.get(SessionService);
    const newUser = (): ReturnType<SessionService['createUserWithSession']> =>
      sessions.createUserWithSession(`${randomUUID()}@example.test`, 'unused');
    const [me, other] = [await newUser(), await newUser()];
    const browser = await sessions.startSession(me.user.id, 'WEB');
    member = {
      id: me.user.id,
      phone: me.tokens.accessToken,
      web: browser.accessToken,
    };
    friend = { id: other.user.id, token: other.tokens.accessToken };
    const conversation = await app.get(PrismaService).conversation.create({
      data: {
        type: 'DIRECT',
        createdById: member.id,
        members: { create: [{ userId: member.id }, { userId: friend.id }] },
      },
    });
    conversationId = conversation.id;
    phone = await connect('phone', member.phone);
    web = await connect('web', member.web);
    friendSocket = await connect('friend', friend.token);
  });

  afterEach(() => {
    for (const socket of [phone, web, friendSocket]) socket.disconnect();
  });

  const http = (): ReturnType<typeof request> =>
    request(app.getHttpServer() as App);

  async function send(token: string): Promise<void> {
    const res = await http()
      .post(`/api/v1/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${token}`)
      .send({ clientMessageId: randomUUID(), kind: 'TEXT', body: 'hi' });
    expect([200, 201]).toContain(res.status);
  }

  async function read(token: string): Promise<void> {
    const res = await http()
      .post(`/api/v1/conversations/${conversationId}/read`)
      .set('Authorization', `Bearer ${token}`)
      .send({});
    expect(res.status).toBeLessThan(300);
  }

  async function unread(): Promise<number> {
    const res = await http()
      .get(`/api/v1/conversations/${conversationId}`)
      .set('Authorization', `Bearer ${member.phone}`);
    return (res.body as ConversationSummaryDto).unreadCount;
  }

  /** Time for an event that must not come. */
  const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 150));

  async function received(event: string): Promise<void> {
    for (let i = 0; i < 100 && !events.includes(event); i += 1) {
      await new Promise((r) => setTimeout(r, 20));
    }
    expect(events).toContain(event);
  }

  it('shows a message sent on one device on the other', async () => {
    await send(member.web);
    await received('phone message:new');
    await received('friend message:new');
  });

  it('tells both devices, and nobody else, that a chat was read', async () => {
    await send(friend.token);
    await received('phone message:new');
    expect(await unread()).toBe(1);

    await read(member.web);
    await received('phone conversation:read');
    await received('web conversation:read');
    await settle();
    expect(events).not.toContain('friend conversation:read');
    expect(await unread()).toBe(0);
  });

  it('stays quiet when there was nothing new to read', async () => {
    await send(friend.token);
    await read(member.web);
    await received('phone conversation:read');
    events = [];
    await read(member.phone);
    await settle();
    expect(events).toEqual([]);
  });

  it('tells the sender in the open chat that the message arrived and was read', async () => {
    const receipts: { type: string; userId: string; messageId: string }[] = [];
    friendSocket.on('message:receipt', (r: (typeof receipts)[number]) => {
      receipts.push(r);
    });
    await friendSocket.emitWithAck('conversation:join', { conversationId });
    const sent = await http()
      .post(`/api/v1/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${friend.token}`)
      .send({ clientMessageId: randomUUID(), kind: 'TEXT', body: 'hi' });
    const messageId = (sent.body as { id: string }).id;

    // The app acknowledges over HTTP, not over the socket.
    const delivered = await http()
      .post(`/api/v1/messages/${messageId}/delivered`)
      .set('Authorization', `Bearer ${member.phone}`);
    expect(delivered.status).toBe(204);
    await received('friend message:receipt');
    await read(member.phone);
    for (let i = 0; i < 100 && receipts.length < 2; i += 1) {
      await new Promise((r) => setTimeout(r, 20));
    }
    expect(receipts).toEqual([
      expect.objectContaining({
        type: 'delivered',
        userId: member.id,
        messageId,
      }),
      expect.objectContaining({ type: 'read', userId: member.id, messageId }),
    ]);
  });

  it('does not mark a chat read when a socket joins again', async () => {
    await send(friend.token);
    const joined = (await web.emitWithAck('conversation:join', {
      conversationId,
    })) as { ok: boolean };
    expect(joined.ok).toBe(true);
    expect(await unread()).toBe(1);
  });
});
