import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { createTestApp } from './create-test-app.js';

describe('web files', () => {
  let app: INestApplication;
  let dir: string;

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'truesee-web-'));
    writeFileSync(join(dir, 'index.html'), '<title>TrueSee</title>');
    mkdirSync(join(dir, '_expo/static/js'), { recursive: true });
    writeFileSync(join(dir, '_expo/static/js/entry-1.js'), 'run()');
    ({ app } = await createTestApp({ env: { WEB_DIST_DIR: dir } }));
  });

  afterAll(async () => {
    await app.close();
    delete process.env.WEB_DIST_DIR;
    rmSync(dir, { recursive: true });
  });

  const get = (path: string): request.Test =>
    request(app.getHttpServer() as App)
      .get(path)
      .set('Accept', 'text/html');

  it.each(['/', '/login', '/users/3f0c'])(
    'opens the app at %s',
    async (path) => {
      const res = await get(path);
      expect(res.status).toBe(200);
      expect(res.text).toContain('TrueSee');
      expect(res.headers['cache-control']).toBe('no-cache');
      expect(res.headers['content-security-policy']).toBe(
        "frame-ancestors 'none'",
      );
    },
  );

  it('answers the web app when it checks its connection', async () => {
    const res = await request(app.getHttpServer() as App).head('/');
    expect(res.status).toBe(200);
  });

  it('lets browsers keep files whose name changes with their content', async () => {
    const res = await get('/_expo/static/js/entry-1.js');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toContain('immutable');
  });

  it('keeps API answers and missing files as errors', async () => {
    const api = await get('/api/v1/nothing-here');
    expect(api.status).toBe(404);
    expect((api.body as { error: { code: string } }).error.code).toBe(
      'NOT_FOUND',
    );
    expect((await get('/_expo/static/js/old.js')).status).toBe(404);
    expect((await get('/api/v1/health')).status).toBe(200);
  });
});
