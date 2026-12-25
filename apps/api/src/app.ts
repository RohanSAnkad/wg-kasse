import path from 'node:path';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import websocket from '@fastify/websocket';
import Fastify, { type FastifyServerOptions } from 'fastify';
import { ZodError } from 'zod';
import { SESSION_COOKIE, userForToken } from './auth.js';
import type { Db } from './db/client.js';
import { HttpError } from './errors.js';
import { WgEventHub } from './realtime.js';
import { authRoutes } from './routes/auth.js';
import { choreRoutes } from './routes/chores.js';
import { liveRoutes } from './routes/live.js';
import { moneyRoutes } from './routes/money.js';
import { wgRoutes } from './routes/wgs.js';

export interface AppOptions {
  db: Db;
  /** Extra origin allowed through CORS; leave unset when the web app is served same-origin. */
  webOrigin?: string;
  secureCookies?: boolean;
  /** Folder with the built web app; when set, the API also serves it (single-container deploy). */
  webDist?: string;
  logger?: FastifyServerOptions['logger'];
  hub?: WgEventHub;
}

export async function buildApp({
  db,
  webOrigin,
  secureCookies = false,
  webDist,
  logger = false,
  hub = new WgEventHub(),
}: AppOptions) {
  const app = Fastify({ logger });

  await app.register(cookie);
  await app.register(websocket);
  if (webOrigin) await app.register(cors, { origin: webOrigin, credentials: true });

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
  await app.register(wgRoutes, { db, hub });
  await app.register(moneyRoutes, { db, hub });
  await app.register(choreRoutes, { db, onChange: (wgId) => hub.publish(wgId, ['chores']) });
  await app.register(liveRoutes, { db, hub });

  if (webDist) {
    await app.register(fastifyStatic, { root: path.resolve(webDist), wildcard: false });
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
