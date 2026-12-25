import { describe, expect, it } from 'vitest';
import { reconnectDelay } from './live';

describe('reconnectDelay', () => {
  it('backs off exponentially up to 30 seconds', () => {
    expect([0, 1, 2, 3, 4, 5, 10].map(reconnectDelay)).toEqual([
      1000, 2000, 4000, 8000, 16000, 30000, 30000,
    ]);
  });
});
