import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { splitAmount } from './split.js';

const sum = (m: Map<string, number>) => [...m.values()].reduce((a, b) => a + b, 0);

describe('splitAmount', () => {
  it('splits equally and hands out remainder cents deterministically', () => {
    const parts = splitAmount(1000, { kind: 'equal', members: ['c', 'a', 'b'] });
    expect(Object.fromEntries(parts)).toEqual({ a: 334, b: 333, c: 333 });
  });

  it('ignores duplicate members in an equal split', () => {
    const parts = splitAmount(900, { kind: 'equal', members: ['a', 'a', 'b', 'c'] });
    expect(Object.fromEntries(parts)).toEqual({ a: 300, b: 300, c: 300 });
  });

  it('splits by shares', () => {
    const parts = splitAmount(6000, { kind: 'shares', shares: { a: 2, b: 1, c: 0 } });
    expect(Object.fromEntries(parts)).toEqual({ a: 4000, b: 2000, c: 0 });
  });

  it('accepts exact amounts that add up', () => {
    const parts = splitAmount(500, { kind: 'exact', amounts: { a: 200, b: 300 } });
    expect(Object.fromEntries(parts)).toEqual({ a: 200, b: 300 });
  });

  it.each([
    [0, { kind: 'equal', members: ['a'] }],
    [10.5, { kind: 'equal', members: ['a'] }],
    [100, { kind: 'equal', members: [] }],
    [100, { kind: 'shares', shares: { a: 0 } }],
    [100, { kind: 'shares', shares: { a: 1.5 } }],
    [100, { kind: 'exact', amounts: { a: 40, b: 50 } }],
  ] as const)('rejects invalid input %#', (total, split) => {
    expect(() => splitAmount(total, split as never)).toThrow(RangeError);
  });

  it('always adds up to the total and never differs by more than one cent per weight', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 10_000_000 }),
        fc.uniqueArray(fc.string({ minLength: 1, maxLength: 4 }), { minLength: 1, maxLength: 12 }),
        (total, members) => {
          const parts = splitAmount(total, { kind: 'equal', members });
          expect(sum(parts)).toBe(total);
          const values = [...parts.values()];
          expect(Math.max(...values) - Math.min(...values)).toBeLessThanOrEqual(1);
        },
      ),
    );
  });

  it('is independent of member order', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 1_000_000 }),
        fc.uniqueArray(fc.string({ minLength: 1, maxLength: 4 }), { minLength: 1, maxLength: 8 }),
        (total, members) => {
          const a = splitAmount(total, { kind: 'equal', members });
          const b = splitAmount(total, { kind: 'equal', members: [...members].reverse() });
          expect(Object.fromEntries(a)).toEqual(Object.fromEntries(b));
        },
      ),
    );
  });
});
