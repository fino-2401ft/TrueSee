import { createVerify, generateKeyPairSync } from 'node:crypto';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import { FcmClient } from '../../../src/notifications/fcm.client.js';

const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

function reply(status: number, body: object = {}): Response {
  return new Response(JSON.stringify(body), { status });
}

describe('FcmClient', () => {
  let fetchMock: jest.SpiedFunction<typeof fetch>;
  let client: FcmClient;

  beforeEach(() => {
    fetchMock = jest.spyOn(globalThis, 'fetch');
    client = new FcmClient({
      get: () => ({
        projectId: 'truesee-test',
        clientEmail: 'push@truesee-test.example',
        privateKey,
      }),
    } as never);
  });

  afterEach(() => {
    fetchMock.mockRestore();
  });

  const signedIn = (): Response =>
    reply(200, { access_token: 'google-token', expires_in: 3600 });

  it('signs in to Google once and sends data-only, high-priority messages', async () => {
    fetchMock
      .mockResolvedValueOnce(signedIn())
      .mockResolvedValueOnce(reply(200))
      .mockResolvedValueOnce(reply(200));

    expect(await client.send('device', { kind: 'CALL' }, 30)).toBe('sent');
    expect(await client.send('device', { kind: 'CALL' }, 30)).toBe('sent');
    expect(fetchMock).toHaveBeenCalledTimes(3);

    const form = fetchMock.mock.calls[0]?.[1]?.body as URLSearchParams;
    const [header, claims, signature] = (form.get('assertion') ?? '').split(
      '.',
    );
    expect(
      createVerify('RSA-SHA256')
        .update(`${header}.${claims}`)
        .verify(publicKey, signature ?? '', 'base64url'),
    ).toBe(true);

    const [url, init] = fetchMock.mock.calls[1] ?? [];
    expect(url).toBe(
      'https://fcm.googleapis.com/v1/projects/truesee-test/messages:send',
    );
    expect(init?.headers).toMatchObject({
      Authorization: 'Bearer google-token',
    });
    expect(JSON.parse(init?.body as string)).toEqual({
      message: {
        token: 'device',
        data: { kind: 'CALL' },
        android: { priority: 'HIGH', ttl: '30s' },
      },
    });
  });

  it('reports a device without the app, other errors and a lost network', async () => {
    fetchMock
      .mockResolvedValueOnce(signedIn())
      .mockResolvedValueOnce(reply(404))
      .mockResolvedValueOnce(reply(500))
      .mockRejectedValueOnce(new Error('network'));
    expect(await client.send('d', {}, 30)).toBe('unregistered');
    expect(await client.send('d', {}, 30)).toBe('failed');
    expect(await client.send('d', {}, 30)).toBe('failed');
  });

  it('signs in again after Google refused the access token', async () => {
    fetchMock
      .mockResolvedValueOnce(signedIn())
      .mockResolvedValueOnce(reply(401))
      .mockResolvedValueOnce(signedIn())
      .mockResolvedValueOnce(reply(200));
    expect(await client.send('d', {}, 30)).toBe('failed');
    expect(await client.send('d', {}, 30)).toBe('sent');
  });
});
