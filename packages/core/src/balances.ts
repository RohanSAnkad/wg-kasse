import { assertCents, type Cents } from './money.js';
import { splitAmount, type MemberId, type Split } from './split.js';

export interface Expense {
  paidBy: MemberId;
  amount: Cents;
  split: Split;
}

export interface Settlement {
  from: MemberId;
  to: MemberId;
  amount: Cents;
}

/**
 * Net balance per member: positive means the WG owes them money, negative means they owe.
 * The balances of a WG always add up to zero.
 */
export function computeBalances(
  expenses: readonly Expense[],
  settlements: readonly Settlement[] = [],
): Map<MemberId, Cents> {
  const balances = new Map<MemberId, Cents>();
  const add = (id: MemberId, delta: Cents) => balances.set(id, (balances.get(id) ?? 0) + delta);

  for (const expense of expenses) {
    add(expense.paidBy, expense.amount);
    for (const [id, share] of splitAmount(expense.amount, expense.split)) add(id, -share);
  }
  for (const s of settlements) {
    assertCents(s.amount, 'settlement amount');
    if (s.amount <= 0) throw new RangeError('settlement amount must be positive');
    if (s.from === s.to) throw new RangeError('a member cannot settle with themselves');
    add(s.from, s.amount);
    add(s.to, -s.amount);
  }
  return balances;
}

/**
 * Turns balances into a short list of transfers that settles everyone up.
 *
 * Greedy matching of the largest debtor with the largest creditor needs at most n − 1
 * transfers for n members with a non-zero balance. Finding the true minimum is NP-hard
 * (it is a subset-sum problem), and for a flatshare of 2–10 people greedy is what Splitwise-
 * style apps use in practice. Ties are broken by member id so the output is deterministic.
 */
export function simplifyDebts(balances: ReadonlyMap<MemberId, Cents>): Settlement[] {
  const total = [...balances.values()].reduce((a, b) => a + b, 0);
  if (total !== 0) throw new RangeError(`balances must add up to zero, got ${total}`);

  const byAmount = (a: [MemberId, Cents], b: [MemberId, Cents]) =>
    b[1] - a[1] || a[0].localeCompare(b[0]);
  const creditors = [...balances].filter(([, c]) => c > 0).sort(byAmount);
  const debtors = [...balances]
    .filter(([, c]) => c < 0)
    .map(([id, c]): [MemberId, Cents] => [id, -c])
    .sort(byAmount);

  const transfers: Settlement[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i]!;
    const creditor = creditors[j]!;
    const amount = Math.min(debtor[1], creditor[1]);
    transfers.push({ from: debtor[0], to: creditor[0], amount });
    debtor[1] -= amount;
    creditor[1] -= amount;
    if (debtor[1] === 0) i += 1;
    if (creditor[1] === 0) j += 1;
  }
  return transfers;
}
