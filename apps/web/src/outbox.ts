import { useSyncExternalStore } from 'react';
import { ApiError, type Expense } from './api';

/**
 * Expenses added while offline wait here (in localStorage) until they can be sent.
 *
 * Each entry carries a client-generated id, and the API treats a repeated id as the same
 * expense, so sending an entry twice (for example when the connection drops mid-request)
 * never creates a duplicate.
 */
export interface PendingExpense {
  wgId: string;
  expense: Expense;
  queuedAt: string;
}

export interface OutboxStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const KEY = 'wg-kasse.outbox.v1';

export class Outbox {
  private listeners = new Set<() => void>();

  constructor(private readonly storage: OutboxStorage = localStorage) {}

  all(): PendingExpense[] {
    try {
      return JSON.parse(this.storage.getItem(KEY) ?? '[]') as PendingExpense[];
    } catch {
      return [];
    }
  }

  forWg(wgId: string): PendingExpense[] {
    return this.all().filter((p) => p.wgId === wgId);
  }

  add(entry: PendingExpense): void {
    this.save([...this.all().filter((p) => p.expense.id !== entry.expense.id), entry]);
  }

  clear(): void {
    this.save([]);
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * Sends entries oldest first. Stops at the first network failure (still offline) and keeps
   * the rest. An entry the server rejects outright (4xx) is dropped and reported, since
   * retrying it would fail forever.
   */
  async flush(
    send: (entry: PendingExpense) => Promise<unknown>,
  ): Promise<{ sent: number; rejected: PendingExpense[] }> {
    let sent = 0;
    const rejected: PendingExpense[] = [];
    for (const entry of this.all()) {
      try {
        await send(entry);
        sent += 1;
      } catch (error) {
        if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
          rejected.push(entry);
        } else {
          break;
        }
      }
      this.save(this.all().filter((p) => p.expense.id !== entry.expense.id));
    }
    return { sent, rejected };
  }

  private save(entries: PendingExpense[]): void {
    this.storage.setItem(KEY, JSON.stringify(entries));
    this.listeners.forEach((l) => l());
  }
}

export const outbox = new Outbox();

/** True when a fetch failed because there is no connection, not because the server said no. */
export const isNetworkError = (error: unknown) => error instanceof TypeError;

/** Pending expenses for a WG, re-rendering when the outbox changes. */
export function usePendingExpenses(wgId: string): PendingExpense[] {
  const raw = useSyncExternalStore(
    (cb) => outbox.subscribe(cb),
    () => JSON.stringify(outbox.forWg(wgId)),
  );
  return JSON.parse(raw) as PendingExpense[];
}
