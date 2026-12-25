import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.js';

const base = { DATABASE_URL: 'postgres://u:p@localhost:5432/db' };

describe('loadConfig', () => {
  it('allows the Vite dev server through CORS in development', () => {
    expect(loadConfig({ ...base, NODE_ENV: 'development' }).WEB_ORIGIN).toBe(
      'http://localhost:5173',
    );
  });

  it('leaves CORS off in production unless an origin is set', () => {
    expect(loadConfig({ ...base, NODE_ENV: 'production' }).WEB_ORIGIN).toBeUndefined();
    expect(
      loadConfig({ ...base, NODE_ENV: 'production', WEB_ORIGIN: 'https://x.example' }).WEB_ORIGIN,
    ).toBe('https://x.example');
  });
});
