import { parseEnv } from '../../../src/config/env.schema.js';
import { isOriginAllowed } from '../../../src/web/origins.js';

const LISTED = ['https://app.truesee.test'];

describe('isOriginAllowed', () => {
  it.each([
    ['no origin', undefined, 'api.truesee.test', true],
    ['a listed origin', 'https://app.truesee.test', 'api.truesee.test', true],
    ['the server itself', 'http://10.0.2.2:3000', '10.0.2.2:3000', true],
    ['another site', 'https://evil.test', 'api.truesee.test', false],
    ['another port', 'http://10.0.2.2:8081', '10.0.2.2:3000', false],
    ['a longer name', 'https://app.truesee.test.evil.test', 'x', false],
    ['an opaque origin', 'null', 'api.truesee.test', false],
    ['no host to compare', 'https://evil.test', undefined, false],
  ])('%s', (_name, origin, host, expected) => {
    expect(isOriginAllowed(origin, host, LISTED)).toBe(expected);
  });
});

describe('WEB_ORIGINS', () => {
  const parse = (value: string): ReturnType<typeof parseEnv> =>
    parseEnv({
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://user:pw@localhost:5432/truesee',
      WEB_ORIGINS: value,
    });

  it('reads a comma-separated list', () => {
    const result = parse('https://a.test, http://localhost:8081');
    expect(result.ok && result.env.WEB_ORIGINS).toEqual([
      'https://a.test',
      'http://localhost:8081',
    ]);
  });

  it.each(['*', 'a.test', 'https://a.test/', 'https://*.test'])(
    'refuses %s',
    (value) => {
      expect(parse(value).ok).toBe(false);
    },
  );
});
