import { assertCents, type Cents } from './money.js';

export type MemberId = string;

export type Split =
  | { kind: 'equal'; members: MemberId[] }
  | { kind: 'shares'; shares: Record<MemberId, number> }
  | { kind: 'exact'; amounts: Record<MemberId, Cents> };

/**
 * Divides an amount between members according to a split.
 *
 * Remainder cents are handed out one at a time in a stable order (largest fractional part
 * first, then member id), so the parts always add up to the total exactly and the result
 * does not depend on the order the members were listed in.
 */
export function splitAmount(total: Cents, split: Split): Map<MemberId, Cents> {
  assertCents(total, 'total');
  if (total <= 0) throw new RangeError('total must be positive');

  if (split.kind === 'exact') {
    const entries = Object.entries(split.amounts);
    if (entries.length === 0) throw new RangeError('split needs at least one member');
    let sum = 0;
    for (const [id, amount] of entries) {
      assertCents(amount, `amount for ${id}`);
      if (amount < 0) throw new RangeError(`amount for ${id} must not be negative`);
      sum += amount;
    }
    if (sum !== total) throw new RangeError(`exact amounts add up to ${sum}, expected ${total}`);
    return new Map(entries);
  }

  const weights: [MemberId, number][] =
    split.kind === 'equal'
      ? [...new Set(split.members)].map((id) => [id, 1])
      : Object.entries(split.shares);

  if (weights.length === 0) throw new RangeError('split needs at least one member');
  for (const [id, weight] of weights) {
    if (!Number.isSafeInteger(weight) || weight < 0) {
      throw new RangeError(`share for ${id} must be a non-negative whole number`);
    }
  }
  const totalWeight = weights.reduce((sum, [, w]) => sum + w, 0);
  if (totalWeight === 0) throw new RangeError('at least one share must be positive');

  const parts = weights.map(([id, weight]) => {
    const exact = (total * weight) / totalWeight;
    const floor = Math.floor(exact);
    return { id, cents: floor, fraction: exact - floor };
  });

  let remainder = total - parts.reduce((sum, p) => sum + p.cents, 0);
  const order = [...parts].sort((a, b) => b.fraction - a.fraction || a.id.localeCompare(b.id));
  for (const part of order) {
    if (remainder === 0) break;
    part.cents += 1;
    remainder -= 1;
  }

  return new Map(parts.map((p) => [p.id, p.cents]));
}
