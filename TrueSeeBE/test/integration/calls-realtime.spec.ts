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
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { randomUUID } from 'node:crypto';
import { io, type Socket } from 'socket.io-client';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { SessionService } from '../../src/auth/session.service.js';
import type { CallDto, CallTokenDto } from '../../src/calls/calls.dto.js';
import { CallRooms } from '../../src/calls/call-rooms.js';
import { PrismaService } from '../../src/database/prisma.service.js';
import { CallStatus } from '../../src/generated/prisma/client.js';
import { createTestApp } from './create-test-app.js';

interface Person {
  id: string;
  token: string;
  socket?: Socket;
}

/** Real HTTP, sockets and database; only the LiveKit server is replaced. */
describe('calls over HTTP and Socket.IO', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let baseUrl: string;
  let conversationId: string;
  let caller: Person;
  let callee: Person;

  beforeAll(async () => {
    ({ app } = await createTestApp({
      env: {
        LIVEKIT_URL: 'ws://localhost:7880',
        LIVEKIT_API_KEY: 'devkey',
        LIVEKIT_API_SECRET: 'secret-secret-secret-secret-secret',
      },
    }));
    const rooms = app.get(CallRooms);
    jest.spyOn(rooms, 'close').mockResolvedValue();
    jest.spyOn(rooms, 'isEmpty').mockResolvedValue(true);
    prisma = app.get(PrismaService);
    await app.listen(0);
    const { port } = (app.getHttpServer() as Server).address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${port}`;
  });

  afterAll(async () => {
    await app.close();
  });

  async function createPerson(): Promise<Person> {
    const { user, tokens } = await app
      .get(SessionService)
      .createUserWithSession(`${randomUUID()}@example.test`, 'unused');
    return { id: user.id, token: tokens.accessToken };
  }

  beforeEach(async () => {
    [caller, callee] = [await createPerson(), await createPerson()];
    const conversation = await prisma.conversation.create({
      data: {
        type: 'DIRECT',
        createdById: caller.id,
        members: { create: [{ userId: caller.id }, { userId: callee.id }] },
      },
    });
    conversationId = conversation.id;
  });

  afterEach(async () => {
    caller.socket?.disconnect();
    callee.socket?.disconnect();
    await prisma.user.deleteMany({
      where: { id: { in: [caller.id, callee.id] } },
    });
  });

  function openSocket(token: string): Socket {
    return io(`${baseUrl}/chat`, {
      auth: { token },
      transports: ['websocket'],
      reconnection: false,
      forceNew: true,
    });
  }

  async function connect(person: Person): Promise<Socket> {
    const socket = openSocket(person.token);
    person.socket = socket;
    await next(socket, 'connect');
    return socket;
  }

  function next<T>(socket: Socket, event: string): Promise<T> {
    return new Promise((resolve) => {
      socket.once(event, (payload: T) => resolve(payload));
    });
  }

  function post(person: Person, path: string, body: object = {}): request.Test {
    return request(app.getHttpServer() as App)
      .post(`/api/v1/calls${path}`)
      .set('Authorization', `Bearer ${person.token}`)
      .send(body);
  }

  const startBody = (): object => ({ conversationId, mediaType: 'VIDEO' });

  it('carries a call from ringing to ended', async () => {
    const callerSocket = await connect(caller);
    const calleeSocket = await connect(callee);

    const incoming = next<CallDto>(calleeSocket, 'call:incoming');
    const started = await post(caller, '', startBody()).expect(201);
    const { call, token } = started.body as CallTokenDto;
    expect(token).not.toBe('');
    expect((await incoming).id).toBe(call.id);

    // The caller is already in the room while it rings.
    await post(caller, `/${call.id}/connected`).expect(400);

    const accepted = next<CallDto>(callerSocket, 'call:accepted');
    await post(callee, `/${call.id}/accept`).expect(201);
    expect((await accepted).status).toBe(CallStatus.CONNECTING);

    const both = await Promise.all([
      post(caller, `/${call.id}/connected`),
      post(callee, `/${call.id}/connected`),
    ]);
    expect(both.map((r) => (r.body as CallDto).status)).toEqual([
      CallStatus.CONNECTED,
      CallStatus.CONNECTED,
    ]);

    const ended = next<CallDto>(callerSocket, 'call:ended');
    await post(callee, `/${call.id}/end`).expect(201);
    expect((await ended).status).toBe(CallStatus.ENDED);
  });

  it('stops ringing on the other devices once one has answered', async () => {
    const first = await connect(callee);
    const second = openSocket(callee.token);
    await next(second, 'connect');
    const devices = [first, second];
    const ringing = devices.map((s) => next<CallDto>(s, 'call:incoming'));
    const started = await post(caller, '', startBody()).expect(201);
    const { id } = (started.body as CallTokenDto).call;
    await Promise.all(ringing);

    const answered = devices.map((s) => next<CallDto>(s, 'call:accepted'));
    await post(callee, `/${id}/accept`).expect(201);
    expect((await Promise.all(answered)).map((c) => c.id)).toEqual([id, id]);
    await post(callee, `/${id}/accept`).expect(400);
    second.disconnect();
  });

  it('lets only one of accept and cancel win', async () => {
    await connect(callee);
    const started = await post(caller, '', startBody()).expect(201);
    const { id } = (started.body as CallTokenDto).call;
    await Promise.all([
      post(callee, `/${id}/accept`),
      post(caller, `/${id}/end`),
    ]);
    const row = await prisma.call.findUniqueOrThrow({ where: { id } });
    expect([CallStatus.FAILED, CallStatus.ENDED]).toContain(row.status);
  });

  it('refuses a call to someone without a socket and records it', async () => {
    const res = await post(caller, '', startBody()).expect(422);
    expect(res.body).toMatchObject({
      error: { code: 'CALL_PEER_UNAVAILABLE' },
    });
    const rows = await prisma.call.findMany({ where: { conversationId } });
    expect(rows.map((r) => r.status)).toEqual([CallStatus.FAILED]);
  });

  it('refuses a socket with a bad token', async () => {
    const socket = openSocket('not-a-token');
    const error = await next<Error>(socket, 'connect_error');
    expect(error.message).toBe('UNAUTHENTICATED');
    socket.disconnect();
  });
});
