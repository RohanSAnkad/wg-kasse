import { z } from 'zod';

const schema = z.object({
  DATABASE_URL: z.string().url(),
  PORT: z.coerce.number().int().default(3000),
  HOST: z.string().default('0.0.0.0'),
  /**
   * Origin of a separately hosted web app, allowed through CORS. Not needed when the API serves
   * the web app itself (WEB_DIST), so production leaves CORS off unless this is set.
   */
  WEB_ORIGIN: z.string().url().optional(),
  WEB_DIST: z.string().optional(),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
});

export type Config = z.infer<typeof schema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const config = schema.parse(env);
  if (!config.WEB_ORIGIN && config.NODE_ENV !== 'production') {
    config.WEB_ORIGIN = 'http://localhost:5173'; // Vite dev server
  }
  return config;
}
