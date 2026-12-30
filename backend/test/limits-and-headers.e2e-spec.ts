import type { NestExpressApplication } from '@nestjs/platform-express';
import type pg from 'pg';
import request from 'supertest';
import { APP_ORIGIN, as, cookie, createTestApp, loginAs } from './e2e-env.js';

let app: NestExpressApplication;
let db: pg.Client;
let eng: ReturnType<typeof as>;
let med: ReturnType<typeof as>;

beforeAll(async () => {
  ({ app, db } = await createTestApp());
  eng = as(app, await loginAs(app, 'eng-2567'));
  med = as(app, await loginAs(app, 'med-2566'));
});

afterAll(async () => {
  await app?.close();
  await db?.end();
});

/** Sends `limit` requests that must pass, then one that must be refused. */
async function expectLimit(limit: number, send: () => request.Test) {
  for (let i = 0; i < limit; i++) expect((await send()).status).not.toBe(429);
  const res = await send();
  expect(res.status).toBe(429);
  expect(res.body.code).toBe('RATE_LIMITED');
  expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
}

describe('rate limits per user', () => {
  const missing = `/polls/${crypto.randomUUID()}`;

  it('creates at most 10 polls a minute; others are not affected', async () => {
    await expectLimit(10, () => eng.post('/polls').send({ title: 'ร่าง' }));
    const other = await med.post('/polls').send({ title: 'ร่าง' });
    expect(other.status).toBe(201);
  });

  it('saves a draft at most 30 times a minute', () =>
    expectLimit(30, () =>
      eng.put(missing).set('If-Match', '1').send({ title: 'ร่าง' }),
    ));

  it('submits at most 10 times a minute', () =>
    expectLimit(10, () => eng.post(`${missing}/submit`)));

  it('exports CSV at most 10 times a minute', () =>
    expectLimit(10, () => eng.get(`${missing}/results/responses.csv`)));

  it('logs in at most 10 times in 5 minutes per account', async () => {
    const login = (user: string) =>
      request(app.getHttpServer()).get(
        `/api/v1/auth/cunex/callback?token=mock_${user}`,
      );
    for (let i = 0; i < 10; i++) {
      expect(cookie(await login('eng-2567'), 'sid')).toBeDefined();
    }
    const refused = await login('eng-2567');
    expect(refused.status).toBe(302);
    expect(refused.headers.location).toBe(
      `${APP_ORIGIN}/login?error=too_many_logins`,
    );
    expect(cookie(refused, 'sid')).toBeUndefined();
    // Same IP, different account.
    expect(cookie(await login('med-2566'), 'sid')).toBeDefined();
  });
});

describe('security headers', () => {
  it.each(['/healthz', '/api/v1/faculties', '/api/v1/me', '/api/v1/nope'])(
    '%s',
    async (path) => {
      const { headers } = await request(app.getHttpServer()).get(path);
      expect(headers['content-security-policy']).toContain(
        "frame-ancestors 'none'",
      );
      expect(headers['x-frame-options']).toBe('DENY');
      expect(headers['x-content-type-options']).toBe('nosniff');
      expect(headers['referrer-policy']).toBe('no-referrer');
      expect(headers['x-powered-by']).toBeUndefined();
    },
  );
});
