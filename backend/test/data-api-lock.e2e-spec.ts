import type { NestExpressApplication } from '@nestjs/platform-express';
import type pg from 'pg';
import { createTestApp } from './e2e-env.js';

// Supabase serves the public schema over its own REST API. Migration 0010
// locks it; a table added later must turn RLS on in its own migration.
describe('Data API lock (e2e)', () => {
  let app: NestExpressApplication;
  let db: pg.Client;

  beforeAll(async () => {
    ({ app, db } = await createTestApp());
  });

  afterAll(async () => {
    await db.end();
    await app.close();
  });

  it('has row level security on every table', async () => {
    const { rows } = await db.query<{ relname: string }>(`
      SELECT relname FROM pg_class
      WHERE relnamespace = 'public'::regnamespace
        AND relkind IN ('r', 'p')
        AND NOT relrowsecurity
      ORDER BY relname`);
    expect(rows.map((r) => r.relname)).toEqual([]);
  });
});
