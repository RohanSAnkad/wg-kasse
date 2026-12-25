import type { FastifyInstance } from 'fastify';
import { sql } from 'drizzle-orm';
import { buildApp } from '../src/app.js';
import { createDb, runMigrations, type Db } from '../src/db/client.js';

const DATABASE_URL = process.env.DATABASE_URL ?? 'postgres://wg:wg@localhost:5432/wg_kasse_test';

export async function setup(): Promise<{
  app: FastifyInstance;
  db: Db;
  close: () => Promise<void>;
}> {
  const { db, pool } = createDb(DATABASE_URL);
  await runMigrations(db);
  await db.execute(
    sql`TRUNCATE chore_completions, chores, settlements, expenses, invites, memberships, wgs, sessions, users CASCADE`,
  );
  const app = await buildApp({ db, webOrigin: 'http://localhost:5173' });
  return {
    app,
    db,
    close: async () => {
      await app.close();
      await pool.end();
    },
  };
}

export interface TestUser {
  id: string;
  cookie: string;
}

export async function register(app: FastifyInstance, name: string): Promise<TestUser> {
  const res = await app.inject({
    method: 'POST',
    url: '/api/auth/register',
    payload: {
      email: `${name.toLowerCase()}@example.com`,
      name,
      password: 'correct horse battery',
    },
  });
  if (res.statusCode !== 201) throw new Error(`register failed: ${res.body}`);
  const cookie = res.cookies.find((c) => c.name === 'wg_session');
  return { id: res.json().user.id, cookie: `wg_session=${cookie!.value}` };
}

export function as(user: TestUser) {
  return { cookie: user.cookie };
}
