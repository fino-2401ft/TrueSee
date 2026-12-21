import { webConfig } from '../../src/infrastructure/config.web';

const page = {
  protocol: 'https:',
  hostname: 'truesee.example',
  origin: 'https://truesee.example',
};

describe('webConfig', () => {
  it('uses the address of the page for the API and the socket', () => {
    expect(webConfig(page, false, undefined)).toEqual({
      ok: true,
      config: {
        apiBaseUrl: 'https://truesee.example/api/v1',
        socketUrl: 'https://truesee.example',
        appEnv: 'test',
      },
    });
  });

  it('keeps the API on the page address when only the socket is elsewhere', () => {
    expect(webConfig(page, false, 'https://api.example')).toMatchObject({
      config: {
        apiBaseUrl: 'https://truesee.example/api/v1',
        socketUrl: 'https://api.example',
      },
    });
  });

  it('uses port 3000 of the same computer in development', () => {
    const local = {
      protocol: 'http:',
      hostname: 'localhost',
      origin: 'http://localhost:8081',
    };
    expect(webConfig(local, true, '')).toMatchObject({
      config: {
        apiBaseUrl: 'http://localhost:3000/api/v1',
        socketUrl: 'http://localhost:3000',
      },
    });
  });

  it.each(['api.example', 'https://api.example/', 'https://api.example/chat'])(
    'refuses %s as a socket address',
    (value) => {
      expect(webConfig(page, false, value)).toEqual({
        ok: false,
        variable: 'EXPO_PUBLIC_SOCKET_ORIGIN',
      });
    },
  );
});
