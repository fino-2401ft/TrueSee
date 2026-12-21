import { createCallsUseCases } from '../../src/application/calls';
import type { CallTokenPayload } from '../../src/domain/call';
import type { CallsApi } from '../../src/infrastructure/callsApi';

const payload = (id: string, token: string) =>
  ({ call: { id }, token, livekitUrl: 'wss://calls.test' }) as CallTokenPayload;

function setup() {
  const ok = (data: unknown) => Promise.resolve({ ok: true, data });
  const api = {
    start: jest.fn(() => ok(payload('c1', 'from-start'))),
    accept: jest.fn(() => ok(payload('c2', 'from-accept'))),
    token: jest.fn((_access: string, id: string) =>
      ok(payload(id, 'from-server')),
    ),
  };
  const calls = createCallsUseCases(
    (async (request: (token: string) => Promise<{ data: unknown }>) => ({
      kind: 'ok',
      data: (await request('access')).data,
    })) as unknown as Parameters<typeof createCallsUseCases>[0],
    api as unknown as CallsApi,
  );
  return { api, calls };
}

describe('joining a call', () => {
  it('uses the token of the call just started or answered', async () => {
    const { api, calls } = setup();
    await calls.start('chat', 'VOICE');
    await calls.accept('c2');
    expect(await calls.join('c1')).toMatchObject({
      data: { token: 'from-start' },
    });
    expect(await calls.join('c2')).toMatchObject({
      data: { token: 'from-accept' },
    });
    expect(api.token).not.toHaveBeenCalled();
  });

  it('asks the server again after a page reload', async () => {
    const { api, calls } = setup();
    await calls.start('chat', 'VOICE');
    await calls.join('c1');
    expect(await calls.join('c1')).toMatchObject({
      data: { token: 'from-server' },
    });
    expect(api.token).toHaveBeenCalledWith('access', 'c1');
  });
});
