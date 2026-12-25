import { describe, expect, it, vi } from 'vitest';
import { ApiError, type Expense } from './api';
import { Outbox, type OutboxStorage } from './outbox';

const memory = (): OutboxStorage => {
  const data = new Map<string, string>();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
};
const expense = (id: string): Expense => ({
  id,
  description: id,
  amountCents: 100,
  paidBy: 'a',
  category: 'other',
  spentOn: '2026-12-25',
  split: { kind: 'equal', members: ['a'] },
});

describe('Outbox', () => {
  it('queues per WG and replaces an entry with the same id', () => {
    const box = new Outbox(memory());
    box.add({ wgId: 'w1', expense: expense('1'), queuedAt: 't' });
    box.add({ wgId: 'w2', expense: expense('2'), queuedAt: 't' });
    box.add({ wgId: 'w1', expense: { ...expense('1'), description: 'changed' }, queuedAt: 't' });
    expect(box.forWg('w1').map((p) => p.expense.description)).toEqual(['changed']);
    expect(box.all()).toHaveLength(2);
  });

  it('sends in order and keeps the rest when the network drops', async () => {
    const box = new Outbox(memory());
    for (const id of ['1', '2', '3']) box.add({ wgId: 'w', expense: expense(id), queuedAt: 't' });
    const send = vi
      .fn()
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(new TypeError('Failed to fetch'));
    expect(await box.flush(send)).toEqual({ sent: 1, rejected: [] });
    expect(box.all().map((p) => p.expense.id)).toEqual(['2', '3']);
  });

  it('drops entries the server rejects and carries on', async () => {
    const box = new Outbox(memory());
    for (const id of ['1', '2']) box.add({ wgId: 'w', expense: expense(id), queuedAt: 't' });
    const send = vi
      .fn()
      .mockRejectedValueOnce(new ApiError(403, 'forbidden', 'no'))
      .mockResolvedValueOnce({});
    const result = await box.flush(send);
    expect(result.sent).toBe(1);
    expect(result.rejected.map((p) => p.expense.id)).toEqual(['1']);
    expect(box.all()).toEqual([]);
  });

  it('notifies subscribers on changes', () => {
    const box = new Outbox(memory());
    const listener = vi.fn();
    const unsubscribe = box.subscribe(listener);
    box.add({ wgId: 'w', expense: expense('1'), queuedAt: 't' });
    unsubscribe();
    box.add({ wgId: 'w', expense: expense('2'), queuedAt: 't' });
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
