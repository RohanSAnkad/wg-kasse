import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { createDb, runMigrations } from './db/client.js';

const config = loadConfig();
const { db, pool } = createDb(config.DATABASE_URL);
await runMigrations(db);

const app = await buildApp({
  db,
  webOrigin: config.WEB_ORIGIN,
  secureCookies: config.NODE_ENV === 'production',
  webDist: config.WEB_DIST,
  logger: { level: config.NODE_ENV === 'production' ? 'info' : 'debug' },
});

const shutdown = async () => {
  await app.close();
  await pool.end();
  process.exit(0);
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

await app.listen({ port: config.PORT, host: config.HOST });
