import { describe, expect, it } from '@jest/globals';
import { parseEnv } from '../../../src/config/env.schema.js';

const key = JSON.stringify({
  type: 'service_account',
  project_id: 'truesee-test',
  client_email: 'push@truesee-test.example',
  private_key: '-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----\n',
});

function parse(value: string): ReturnType<typeof parseEnv> {
  return parseEnv({
    NODE_ENV: 'test',
    DATABASE_URL: 'postgresql://user:pw@localhost:5432/truesee',
    FIREBASE_SERVICE_ACCOUNT: value,
  });
}

describe('FIREBASE_SERVICE_ACCOUNT', () => {
  it.each([
    ['JSON text', key],
    ['base64', Buffer.from(key).toString('base64')],
  ])('accepts the key file as %s', (_name, value) => {
    expect(parse(value)).toMatchObject({
      ok: true,
      env: {
        FIREBASE_SERVICE_ACCOUNT: {
          projectId: 'truesee-test',
          clientEmail: 'push@truesee-test.example',
        },
      },
    });
  });

  it.each(['nonsense', '{}', '{"project_id":"only"}'])(
    'refuses %s without repeating it in the error',
    (value) => {
      const result = parse(value);
      expect(result).toEqual({
        ok: false,
        errors: [
          {
            variable: 'FIREBASE_SERVICE_ACCOUNT',
            message: 'must be a Firebase service account key (JSON or base64)',
          },
        ],
      });
    },
  );
});
