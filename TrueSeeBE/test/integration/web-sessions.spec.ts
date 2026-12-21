import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import type { INestApplication } from '@nestjs/common';
import { io, type Socket } from 'socket.io-client';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type {
  AuthResponseDto,
  WebAuthResponseDto,
} from '../../src/auth/auth.dto.js';
import { PrismaService } from '../../src/database/prisma.service.js';
import { ChatGateway } from '../../src/realtime/chat.gateway.js';
import { createTestApp } from './create-test-app.js';

const WEB_ORIGIN = 'http://localhost:8081';
const PASSWORD = 'Password1';

describe('web and phone sessions', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let port: number;

  beforeAll(async () => {
    ({ app } = await createTestApp({ env: { WEB_ORIGINS: WEB_ORIGIN } }));
    prisma = app.get(PrismaService);
    await app.listen(0);
    ({ port } = (app.getHttpServer() as Server).address() as AddressInfo);
  });

  afterAll(async () => {
    await app.close();
    delete process.env.WEB_ORIGINS;
  });

  const http = (): ReturnType<typeof request> =>
    request(app.getHttpServer() as App);
  const post = (path: string, body: object = {}): request.Test =>
    http().post(`/api/v1/auth${path}`).send(body);
  const webPost = (
    path: string,
    body: object = {},
    cookie?: string,
  ): request.Test => {
    const req = post(`/web${path}`, body).set('X-TrueSee-Web', '1');
    return cookie ? req.set('Cookie', cookie) : req;
  };
  const me = (token: string): request.Test =>
    http().get('/api/v1/auth/me').set('Authorization', `Bearer ${token}`);

  function setCookie(res: request.Response): string {
    const header = res.headers['set-cookie'] as unknown as string[] | undefined;
    return header?.find((c) => c.startsWith('truesee_refresh=')) ?? '';
  }
  const cookieOf = (res: request.Response): string =>
    setCookie(res).split(';')[0] ?? '';

  async function signUpOnPhone(): Promise<
    AuthResponseDto & { credentials: { email: string; password: string } }
  > {
    const email = `${randomUUID()}@example.test`;
    const res = await post('/register', { email, password: PASSWORD });
    expect(res.status).toBe(201);
    const { user, tokens } = res.body as AuthResponseDto;
    return { credentials: { email, password: PASSWORD }, user, tokens };
  }

  async function signInOnWeb(
    credentials: object,
  ): Promise<{ cookie: string; token: string }> {
    const res = await webPost('/login', credentials);
    expect(res.status).toBe(200);
    const body = res.body as WebAuthResponseDto;
    return { cookie: cookieOf(res), token: body.tokens.accessToken };
  }

  const addPushToken = (userId: string): Promise<unknown> =>
    prisma.devicePushToken.create({
      data: { userId, token: randomUUID(), platform: 'ANDROID' },
    });

  it('keeps the phone signed in, with its push token, when the web signs in', async () => {
    const phone = await signUpOnPhone();
    await addPushToken(phone.user.id);
    const web = await signInOnWeb(phone.credentials);

    expect((await me(phone.tokens.accessToken)).status).toBe(200);
    expect((await me(web.token)).status).toBe(200);
    const refreshed = await post('/refresh', {
      refreshToken: phone.tokens.refreshToken,
    });
    expect(refreshed.status).toBe(200);
    expect((await me(web.token)).status).toBe(200);
    expect(
      await prisma.devicePushToken.count({ where: { userId: phone.user.id } }),
    ).toBe(1);
  });

  it('replaces only the session of the same kind', async () => {
    const phone = await signUpOnPhone();
    const firstBrowser = await signInOnWeb(phone.credentials);
    const secondBrowser = await signInOnWeb(phone.credentials);
    expect((await me(firstBrowser.token)).status).toBe(401);
    expect((await me(phone.tokens.accessToken)).status).toBe(200);

    const secondPhone = await post('/login', phone.credentials);
    expect(secondPhone.status).toBe(200);
    expect((await me(phone.tokens.accessToken)).status).toBe(401);
    expect((await me(secondBrowser.token)).status).toBe(200);
  });

  it('leaves the phone and its push token alone when the web signs out', async () => {
    const phone = await signUpOnPhone();
    await addPushToken(phone.user.id);
    const web = await signInOnWeb(phone.credentials);
    const out = await webPost('/logout').set(
      'Authorization',
      `Bearer ${web.token}`,
    );
    expect(out.status).toBe(204);
    expect(setCookie(out)).toMatch(/^truesee_refresh=;/);

    expect((await me(web.token)).status).toBe(401);
    expect((await webPost('/refresh', {}, web.cookie)).status).toBe(401);
    expect((await me(phone.tokens.accessToken)).status).toBe(200);
    expect(
      await prisma.devicePushToken.count({ where: { userId: phone.user.id } }),
    ).toBe(1);
  });

  it('gives the refresh token to the browser only in a protected cookie', async () => {
    const email = `${randomUUID()}@example.test`;
    const signUp = await webPost('/register', { email, password: PASSWORD });
    expect(signUp.status).toBe(201);
    const cookie = setCookie(signUp);
    for (const flag of [
      'HttpOnly',
      'Secure',
      'SameSite=Strict',
      'Path=/api/v1/auth/web',
    ]) {
      expect(cookie).toContain(flag);
    }
    expect(JSON.stringify(signUp.body)).not.toContain('refreshToken');

    const refreshed = await webPost('/refresh', {}, cookieOf(signUp));
    expect(refreshed.status).toBe(200);
    const body = refreshed.body as WebAuthResponseDto;
    expect(body.user.email).toBe(email);
    expect(JSON.stringify(body)).not.toContain('refreshToken');
    expect((await me(body.tokens.accessToken)).status).toBe(200);
    // The old cookie was replaced and no longer works.
    expect(cookieOf(refreshed)).not.toBe(cookieOf(signUp));
    expect((await webPost('/refresh', {}, cookieOf(signUp))).status).toBe(401);
  });

  it('does not exchange refresh tokens between the two kinds', async () => {
    const phone = await signUpOnPhone();
    const web = await signInOnWeb(phone.credentials);
    const asPhone = await post('/refresh', {
      refreshToken: web.cookie.split('=')[1],
    });
    expect(asPhone.status).toBe(401);
    const asWeb = await webPost(
      '/refresh',
      {},
      `truesee_refresh=${phone.tokens.refreshToken}`,
    );
    expect(asWeb.status).toBe(401);
  });

  it('refuses web requests without the header, a cookie or a session', async () => {
    const phone = await signUpOnPhone();
    const web = await signInOnWeb(phone.credentials);
    // What a form on another site could send.
    const forged = await post('/web/refresh').set('Cookie', web.cookie);
    expect(forged.status).toBe(403);
    expect((await post('/web/login', phone.credentials)).status).toBe(403);
    expect((await webPost('/refresh')).status).toBe(401);
    expect((await webPost('/logout')).status).toBe(401);
    expect((await webPost('/login', { email: 'x' })).status).toBe(400);
  });

  it('allows only listed origins', async () => {
    const preflight = (origin: string): request.Test =>
      http()
        .options('/api/v1/auth/web/refresh')
        .set('Origin', origin)
        .set('Access-Control-Request-Method', 'POST')
        .set('Access-Control-Request-Headers', 'x-truesee-web');
    const allowed = await preflight(WEB_ORIGIN);
    expect(allowed.headers['access-control-allow-origin']).toBe(WEB_ORIGIN);
    expect(allowed.headers['access-control-allow-credentials']).toBe('true');
    const denied = await preflight('https://evil.example');
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
  });

  function connect(token: string, origin?: string): Promise<Socket> {
    return new Promise((resolve, reject) => {
      const socket = io(`http://127.0.0.1:${port}/chat`, {
        auth: { token },
        transports: ['websocket'],
        forceNew: true,
        reconnection: false,
        ...(origin ? { extraHeaders: { Origin: origin } } : {}),
      });
      socket.on('connect', () => resolve(socket));
      socket.on('connect_error', (err) => {
        socket.disconnect();
        reject(err);
      });
    });
  }

  it('checks the origin of sockets and still accepts the phone app', async () => {
    const phone = await signUpOnPhone();
    const token = phone.tokens.accessToken;
    await expect(connect(token, 'https://evil.example')).rejects.toThrow(
      'ORIGIN_NOT_ALLOWED',
    );
    // React Native sends the server's own address as the origin.
    for (const origin of [undefined, WEB_ORIGIN, `http://127.0.0.1:${port}`]) {
      (await connect(token, origin)).disconnect();
    }
  });

  it('counts a phone or a browser as able to answer a call', async () => {
    const phone = await signUpOnPhone();
    const web = await signInOnWeb(phone.credentials);
    const gateway = app.get(ChatGateway);
    for (const token of [web.token, phone.tokens.accessToken]) {
      expect(await gateway.canAnswerCalls(phone.user.id)).toBe(false);
      const socket = await connect(token);
      expect(await gateway.canAnswerCalls(phone.user.id)).toBe(true);
      const left = new Promise<void>((resolve) => {
        gateway.server.sockets
          .get(socket.id ?? '')
          ?.on('disconnect', () => resolve());
      });
      socket.disconnect();
      await left;
    }
  });
});
