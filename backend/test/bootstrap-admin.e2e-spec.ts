import type { NestExpressApplication } from '@nestjs/platform-express';
import type pg from 'pg';
import { as, createTestApp, loginAs } from './e2e-env.js';

let app: NestExpressApplication;
let db: pg.Client;

beforeAll(async () => {
  ({ app, db } = await createTestApp({
    // admin fixture, med-2566
    ADMIN_BOOTSTRAP_CUNEX_IDS: '100000000000000099,100000000000000002',
  }));
});

afterAll(async () => {
  await app?.close();
  await db?.end();
});

const login = async (mockUser: string) => {
  const client = as(app, await loginAs(app, mockUser));
  return { client, me: (await client.get('/me')).body };
};

describe('ADMIN_BOOTSTRAP_CUNEX_IDS', () => {
  it('makes listed users admin once, and logs it', async () => {
    const { me } = await login('admin');
    expect(me.role).toBe('admin');
    await login('admin');
    const { rows } = await db.query(
      "SELECT actor_id, data FROM audit_logs WHERE action = 'user.grant_admin' AND entity_id = $1",
      [me.id],
    );
    expect(rows).toEqual([{ actor_id: null, data: { source: 'bootstrap' } }]);
  });

  it('promotes a listed user who already had an account', async () => {
    const { me } = await login('med-2566');
    await db.query("UPDATE users SET role = 'user' WHERE id = $1", [me.id]);
    expect((await login('med-2566')).me.role).toBe('admin');
  });

  it('does not bring back an admin that another admin removed', async () => {
    const { client: admin } = await login('admin');
    const { me } = await login('med-2566');
    expect((await admin.delete(`/admin/admins/${me.id}`)).status).toBe(204);
    expect((await login('med-2566')).me.role).toBe('user');

    // Another admin can still give it back, and it then survives a login.
    await admin.post('/admin/admins').send({ studentId: me.studentId });
    expect((await login('med-2566')).me.role).toBe('admin');
  });

  it('leaves everyone else alone', async () => {
    expect((await login('eng-2567')).me.role).toBe('user');
  });
});
