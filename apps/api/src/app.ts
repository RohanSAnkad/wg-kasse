import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyServerOptions } from 'fastify';
import { ZodError } from 'zod';
import { SESSION_COOKIE, userForToken } from './auth.js';
import type { Db } from './db/client.js';
import { HttpError } from './errors.js';
import { authRoutes } from './routes/auth.js';
import { moneyRoutes } from './routes/money.js';
import { wgRoutes } from './routes/wgs.js';

export interface AppOptions {
  db: Db;
  webOrigin: string;
  secureCookies?: boolean;
  /** Folder with the built web app; when set, the API also serves it (single-container deploy). */
  webDist?: string;
  logger?: FastifyServerOptions['logger'];
}

export async function buildApp({
  db,
  webOrigin,
  secureCookies = false,
  webDist,
  logger = false,
}: AppOptions) {
  const app = Fastify({ logger });

  await app.register(cookie);
  await app.register(cors, { origin: webOrigin, credentials: true });

  app.decorateRequest('user', null);
  app.addHook('onRequest', async (request) => {
    const token = request.cookies[SESSION_COOKIE];
    request.user = token ? await userForToken(db, token) : null;
  });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof HttpError) {
      return reply.code(error.statusCode).send({ error: error.code, message: error.message });
    }
    if (error instanceof ZodError) {
      return reply
        .code(400)
        .send({ error: 'validation', message: 'Invalid input', issues: error.issues });
    }
    const status = (error as { statusCode?: number }).statusCode;
    if (status && status < 500) {
      return reply.code(status).send({ error: 'bad_request', message: (error as Error).message });
    }
    request.log.error(error);
    return reply.code(500).send({ error: 'internal', message: 'Something went wrong' });
  });

  app.get('/health', async () => ({ status: 'ok' }));
  await app.register(authRoutes, { db, secureCookies });
  await app.register(wgRoutes, { db });
  await app.register(moneyRoutes, { db });

  if (webDist) {
    await app.register(fastifyStatic, { root: webDist, wildcard: false });
    // Client-side routes such as /wg/:id fall back to index.html; unknown /api paths stay 404.
    app.setNotFoundHandler((request, reply) => {
      if (request.method !== 'GET' || request.url.startsWith('/api/')) {
        return reply.code(404).send({ error: 'not_found', message: 'Not found' });
      }
      return reply.sendFile('index.html');
    });
  }

  return app;
}
