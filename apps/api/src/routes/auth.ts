import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  SESSION_COOKIE,
  createSession,
  deleteSession,
  hashPassword,
  requireUser,
  setSessionCookie,
  verifyPassword,
} from '../auth.js';
import type { Db } from '../db/client.js';
import { users } from '../db/schema.js';
import { HttpError, conflict } from '../errors.js';

const credentials = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(10).max(200),
});
const registerBody = credentials.extend({
  name: z.string().trim().min(1).max(60),
  locale: z.enum(['en', 'de']).default('en'),
});
const updateMeBody = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  locale: z.enum(['en', 'de']).optional(),
});

export async function authRoutes(
  app: FastifyInstance,
  { db, secureCookies }: { db: Db; secureCookies: boolean },
) {
  app.post('/api/auth/register', async (request, reply) => {
    const body = registerBody.parse(request.body);
    const passwordHash = await hashPassword(body.password);
    const [user] = await db
      .insert(users)
      .values({ email: body.email, name: body.name, locale: body.locale, passwordHash })
      .onConflictDoNothing({ target: users.email })
      .returning({ id: users.id, email: users.email, name: users.name, locale: users.locale });
    if (!user) throw conflict('An account with this email already exists');
    setSessionCookie(reply, await createSession(db, user.id), secureCookies);
    return reply.code(201).send({ user });
  });

  app.post('/api/auth/login', async (request, reply) => {
    const body = credentials.parse(request.body);
    const [row] = await db.select().from(users).where(eq(users.email, body.email));
    // Same error for unknown email and wrong password, so accounts can't be enumerated.
    const ok = row ? await verifyPassword(body.password, row.passwordHash) : false;
    if (!row || !ok) throw new HttpError(401, 'invalid_credentials', 'Wrong email or password');
    setSessionCookie(reply, await createSession(db, row.id), secureCookies);
    return { user: { id: row.id, email: row.email, name: row.name, locale: row.locale } };
  });

  app.post('/api/auth/logout', async (request, reply) => {
    const token = request.cookies[SESSION_COOKIE];
    if (token) await deleteSession(db, token);
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
    return reply.code(204).send();
  });

  app.get('/api/me', async (request) => ({ user: requireUser(request) }));

  app.patch('/api/me', async (request) => {
    const me = requireUser(request);
    const body = updateMeBody.parse(request.body);
    const [user] = await db
      .update(users)
      .set(body)
      .where(eq(users.id, me.id))
      .returning({ id: users.id, email: users.email, name: users.name, locale: users.locale });
    return { user };
  });
}
