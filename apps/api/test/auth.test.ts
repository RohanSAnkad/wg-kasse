import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { as, register, setup } from './helpers.js';

let app: FastifyInstance;
let close: () => Promise<void>;

beforeAll(async () => {
  ({ app, close } = await setup());
});
afterAll(() => close());

describe('auth', () => {
  it('registers, reads /me, logs out and logs back in', async () => {
    const anna = await register(app, 'Anna');

    const me = await app.inject({ url: '/api/me', headers: as(anna) });
    expect(me.statusCode).toBe(200);
    expect(me.json().user).toMatchObject({ name: 'Anna', email: 'anna@example.com', locale: 'en' });

    const logout = await app.inject({ method: 'POST', url: '/api/auth/logout', headers: as(anna) });
    expect(logout.statusCode).toBe(204);
    expect((await app.inject({ url: '/api/me', headers: as(anna) })).statusCode).toBe(401);

    const login = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'ANNA@example.com', password: 'correct horse battery' },
    });
    expect(login.statusCode).toBe(200);
  });

  it('rejects duplicate emails, short passwords and wrong passwords', async () => {
    await register(app, 'Ben');
    const dup = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: { email: 'ben@example.com', name: 'Ben 2', password: 'another long one' },
    });
    expect(dup.statusCode).toBe(409);

    const short = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: { email: 'x@example.com', name: 'X', password: 'short' },
    });
    expect(short.statusCode).toBe(400);

    const wrong = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'ben@example.com', password: 'wrong password!' },
    });
    expect(wrong.statusCode).toBe(401);
    expect(wrong.json().error).toBe('invalid_credentials');
  });

  it('switches the locale to German', async () => {
    const cem = await register(app, 'Cem');
    const res = await app.inject({
      method: 'PATCH',
      url: '/api/me',
      headers: as(cem),
      payload: { locale: 'de' },
    });
    expect(res.json().user.locale).toBe('de');
  });

  it('sets an httpOnly session cookie', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: { email: 'dana@example.com', name: 'Dana', password: 'correct horse battery' },
    });
    const cookie = res.cookies.find((c) => c.name === 'wg_session');
    expect(cookie?.httpOnly).toBe(true);
    expect(cookie?.sameSite).toBe('Lax');
  });
});

describe('health', () => {
  it('answers on /health and 404s unknown API routes as JSON', async () => {
    expect((await app.inject({ url: '/health' })).json()).toEqual({ status: 'ok' });
    const missing = await app.inject({ url: '/api/nope' });
    expect(missing.statusCode).toBe(404);
  });
});

describe('cors', () => {
  it('sends no CORS headers when no extra origin is configured', async () => {
    const { buildApp } = await import('../src/app.js');
    const { createDb } = await import('../src/db/client.js');
    const { db, pool } = createDb(
      process.env.DATABASE_URL ?? 'postgres://wg:wg@localhost:5432/wg_kasse_test',
    );
    const sameOrigin = await buildApp({ db });
    const res = await sameOrigin.inject({
      url: '/health',
      headers: { origin: 'http://localhost:5173' },
    });
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
    await sameOrigin.close();
    await pool.end();
  });
});
