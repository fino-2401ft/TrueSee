import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import type { INestApplication } from '@nestjs/common';
import { io, type Socket } from 'socket.io-client';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { SessionService } from '../../src/auth/session.service.js';
import { CallRooms } from '../../src/calls/call-rooms.js';
import type { CallTokenDto } from '../../src/calls/calls.dto.js';
import { PrismaService } from '../../src/database/prisma.service.js';
import { FcmClient } from '../../src/notifications/fcm.client.js';
import { createTestApp } from './create-test-app.js';

interface Person {
  id: string;
  token: string;
}

/** Real HTTP, sockets and database; only Firebase and LiveKit are replaced. */
describe('push notifications', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let sessions: SessionService;
  let baseUrl: string;
  let conversationId: string;
  let maya: Person;
  let kenji: Person;
  let socket: Socket | undefined;
  const pushed: { device: string; data: Record<string, string> }[] = [];

  beforeAll(async () => {
    ({ app } = await createTestApp({
      env: {
        LIVEKIT_URL: 'ws://localhost:7880',
        LIVEKIT_API_KEY: 'devkey',
        LIVEKIT_API_SECRET: 'secret-secret-secret-secret-secret',
      },
    }));
    const fcm = app.get(FcmClient);
    jest.spyOn(fcm, 'isConfigured', 'get').mockReturnValue(true);
    jest.spyOn(fcm, 'send').mockImplementation((device, data) => {
      pushed.push({ device, data });
      return Promise.resolve('sent');
    });
    jest.spyOn(app.get(CallRooms), 'close').mockResolvedValue();
    prisma = app.get(PrismaService);
    sessions = app.get(SessionService);
    await app.listen(0);
    const { port } = (app.getHttpServer() as Server).address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${port}`;
  });

  afterAll(async () => {
    await app.close();
  });

  async function createPerson(): Promise<Person> {
    const { user, tokens } = await sessions.createUserWithSession(
      `${randomUUID()}@example.test`,
      'unused',
    );
    return { id: user.id, token: tokens.accessToken };
  }

  function post(token: string, path: string, body: object): request.Test {
    return request(app.getHttpServer() as App)
      .post(`/api/v1${path}`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);
  }

  const registerPhone = (person: Person, device: string): request.Test =>
    post(person.token, '/devices/push-tokens', {
      token: device,
      platform: 'ANDROID',
    });

  beforeEach(async () => {
    pushed.length = 0;
    [maya, kenji] = [await createPerson(), await createPerson()];
    await prisma.user.update({
      where: { id: maya.id },
      data: { displayName: 'Maya Lin' },
    });
    const conversation = await prisma.conversation.create({
      data: {
        type: 'DIRECT',
        createdById: maya.id,
        members: { create: [{ userId: maya.id }, { userId: kenji.id }] },
      },
    });
    conversationId = conversation.id;
  });

  afterEach(async () => {
    socket?.disconnect();
    socket = undefined;
    await prisma.user.deleteMany({
      where: { id: { in: [maya.id, kenji.id] } },
    });
  });

  const sendText = (body: string): request.Test =>
    post(maya.token, `/conversations/${conversationId}/messages`, {
      clientMessageId: randomUUID(),
      kind: 'TEXT',
      body,
    });

  it('names the sender but never repeats the message', async () => {
    const device = randomUUID();
    await registerPhone(kenji, device).expect(201);
    await sendText('our secret').expect(201);

    // The push is not awaited by the request.
    for (let i = 0; i < 40 && pushed.length === 0; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    expect(pushed).toEqual([
      {
        device,
        data: {
          kind: 'MESSAGE',
          recipientId: kenji.id,
          conversationId,
          title: 'Maya Lin',
          body: 'Sent you a message',
        },
      },
    ]);
  });

  it('delivers a message sent over HTTP to a connected phone at once', async () => {
    const opened = io(`${baseUrl}/chat`, {
      auth: { token: kenji.token },
      transports: ['websocket'],
      reconnection: false,
      forceNew: true,
    });
    socket = opened;
    await new Promise<void>((resolve) => opened.once('connect', resolve));
    const received: { body: string }[] = [];
    const first = new Promise<void>((resolve) =>
      opened.on('message:new', (message: { body: string }) => {
        received.push(message);
        resolve();
      }),
    );
    await sendText('hello').expect(201);
    await first;
    expect(received.map((m) => m.body)).toEqual(['hello']);
  });

  it('rings a closed app, which can decline without a session', async () => {
    await registerPhone(kenji, randomUUID()).expect(201);
    const started = await post(maya.token, '/calls', {
      conversationId,
      mediaType: 'VIDEO',
    }).expect(201);
    const { id } = (started.body as CallTokenDto).call;
    const data = pushed[0]?.data;
    expect(data).toMatchObject({
      kind: 'CALL',
      callId: id,
      callerName: 'Maya Lin',
      mediaType: 'VIDEO',
    });

    const decline = (token: string | undefined): request.Test =>
      request(app.getHttpServer() as App)
        .post(`/api/v1/calls/${id}/decline`)
        .send({ token });
    await decline('guess').expect(404);
    await decline(data?.declineToken).expect(204);
    const row = await prisma.call.findUniqueOrThrow({ where: { id } });
    expect(row.status).toBe('REJECTED');
  });

  it('stops pushing to a phone that signed out or was replaced', async () => {
    const devices = (): Promise<number> =>
      prisma.devicePushToken.count({ where: { userId: kenji.id } });

    await registerPhone(kenji, randomUUID()).expect(201);
    const replaced = await sessions.startSession(kenji.id);
    expect(await devices()).toBe(0);

    const { accessToken } = replaced;
    await registerPhone({ ...kenji, token: accessToken }, randomUUID()).expect(
      201,
    );
    expect(await devices()).toBe(1);
    const { sessionId } = await sessions.authenticate(accessToken);
    await sessions.revoke(sessionId);
    expect(await devices()).toBe(0);
  });
});
