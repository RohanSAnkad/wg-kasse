import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { computeBalances, simplifyDebts, type Expense } from './balances.js';

describe('computeBalances', () => {
  it('credits the payer and debits everyone in the split', () => {
    const balances = computeBalances([
      { paidBy: 'anna', amount: 3000, split: { kind: 'equal', members: ['anna', 'ben', 'cem'] } },
      { paidBy: 'ben', amount: 1200, split: { kind: 'equal', members: ['anna', 'ben'] } },
    ]);
    expect(Object.fromEntries(balances)).toEqual({ anna: 1400, ben: -400, cem: -1000 });
  });

  it('applies settlements', () => {
    const balances = computeBalances(
      [{ paidBy: 'anna', amount: 2000, split: { kind: 'equal', members: ['anna', 'ben'] } }],
      [{ from: 'ben', to: 'anna', amount: 1000 }],
    );
    expect(Object.fromEntries(balances)).toEqual({ anna: 0, ben: 0 });
  });

  it('rejects self-settlements and non-positive amounts', () => {
    expect(() => computeBalances([], [{ from: 'a', to: 'a', amount: 1 }])).toThrow();
    expect(() => computeBalances([], [{ from: 'a', to: 'b', amount: 0 }])).toThrow();
  });
});

describe('simplifyDebts', () => {
  it('settles a three-person WG in two transfers', () => {
    const transfers = simplifyDebts(
      new Map([
        ['anna', 1400],
        ['ben', -400],
        ['cem', -1000],
      ]),
    );
    expect(transfers).toEqual([
      { from: 'cem', to: 'anna', amount: 1000 },
      { from: 'ben', to: 'anna', amount: 400 },
    ]);
  });

  it('returns nothing when everyone is even', () => {
    expect(simplifyDebts(new Map([['a', 0]]))).toEqual([]);
  });

  it('rejects balances that do not add up to zero', () => {
    expect(() => simplifyDebts(new Map([['a', 5]]))).toThrow(RangeError);
  });

  const members = ['a', 'b', 'c', 'd', 'e', 'f'];
  const expenseArb: fc.Arbitrary<Expense> = fc.record({
    paidBy: fc.constantFrom(...members),
    amount: fc.integer({ min: 1, max: 100_000 }),
    split: fc
      .subarray(members, { minLength: 1 })
      .map((m) => ({ kind: 'equal' as const, members: m })),
  });

  it('always settles everyone to zero with at most n - 1 positive transfers', () => {
    fc.assert(
      fc.property(fc.array(expenseArb, { maxLength: 40 }), (expenses) => {
        const balances = computeBalances(expenses);
        const transfers = simplifyDebts(balances);
        const after = computeBalances(expenses, transfers);
        for (const value of after.values()) expect(value).toBe(0);
        const nonZero = [...balances.values()].filter((v) => v !== 0).length;
        expect(transfers.length).toBeLessThanOrEqual(Math.max(0, nonZero - 1));
        for (const t of transfers) expect(t.amount).toBeGreaterThan(0);
      }),
    );
  });
});
