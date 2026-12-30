import type { NestExpressApplication } from '@nestjs/platform-express';
import type pg from 'pg';
import request from 'supertest';
import { APP_ORIGIN, cookie, createTestApp } from './e2e-env.js';

let app: NestExpressApplication;
let db: pg.Client;

beforeAll(async () => {
  ({ app, db } = await createTestApp({ APP_ENV: 'staging' }));
});

afterAll(async () => {
  await app?.close();
  await db?.end();
});

// Production is covered too: only development and test open it.
it('the test-account login is closed on a shared environment', async () => {
  const res = await request(app.getHttpServer())
    .post('/api/v1/auth/dev/login')
    .set('Origin', APP_ORIGIN)
    .send({ role: 'admin' });
  expect(res.status).toBe(404);
  expect(cookie(res, 'sid')).toBeUndefined();
});
