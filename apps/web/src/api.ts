import type { Split } from '@wg-kasse/core';

export type Locale = 'en' | 'de';
export interface User {
  id: string;
  email: string;
  name: string;
  locale: Locale;
}
export interface WgSummary {
  id: string;
  name: string;
  currency: string;
  role: 'admin' | 'member';
}
export interface Member {
  id: string;
  name: string;
  role: 'admin' | 'member';
}
export interface Expense {
  id: string;
  description: string;
  amountCents: number;
  paidBy: string;
  category: Category;
  spentOn: string;
  split: Split;
}
export const categories = [
  'groceries',
  'household',
  'rent',
  'utilities',
  'internet',
  'other',
] as const;
export type Category = (typeof categories)[number];
export interface Transfer {
  fromUser: string;
  toUser: string;
  amountCents: number;
}
export interface Balances {
  balances: { userId: string; balanceCents: number }[];
  transfers: Transfer[];
}

export interface Chore {
  id: string;
  name: string;
  rotation: string[];
  assignee: string;
  doneBy: string | null;
  upcoming: string[];
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    credentials: 'include',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok)
    throw new ApiError(res.status, data.error ?? 'unknown', data.message ?? res.statusText);
  return data as T;
}

export const api = {
  me: () => request<{ user: User }>('GET', '/api/me'),
  register: (body: { email: string; name: string; password: string; locale: Locale }) =>
    request<{ user: User }>('POST', '/api/auth/register', body),
  login: (body: { email: string; password: string }) =>
    request<{ user: User }>('POST', '/api/auth/login', body),
  logout: () => request<void>('POST', '/api/auth/logout'),
  updateMe: (body: Partial<Pick<User, 'name' | 'locale'>>) =>
    request<{ user: User }>('PATCH', '/api/me', body),

  wgs: () => request<{ wgs: WgSummary[] }>('GET', '/api/wgs'),
  createWg: (name: string) => request<{ wg: WgSummary }>('POST', '/api/wgs', { name }),
  wg: (id: string) => request<{ wg: WgSummary; members: Member[] }>('GET', `/api/wgs/${id}`),
  createInvite: (wgId: string) =>
    request<{ code: string; expiresAt: string }>('POST', `/api/wgs/${wgId}/invites`),
  invite: (code: string) => request<{ wgName: string }>('GET', `/api/invites/${code}`),
  acceptInvite: (code: string) => request<{ wgId: string }>('POST', `/api/invites/${code}/accept`),

  expenses: (wgId: string) => request<{ expenses: Expense[] }>('GET', `/api/wgs/${wgId}/expenses`),
  addExpense: (wgId: string, body: Omit<Expense, 'id'>) =>
    request<{ expense: Expense }>('POST', `/api/wgs/${wgId}/expenses`, body),
  updateExpense: (wgId: string, id: string, body: Omit<Expense, 'id'>) =>
    request<{ expense: Expense }>('PUT', `/api/wgs/${wgId}/expenses/${id}`, body),
  expensesCsvUrl: (wgId: string) => `/api/wgs/${wgId}/expenses.csv`,
  deleteExpense: (wgId: string, id: string) =>
    request<void>('DELETE', `/api/wgs/${wgId}/expenses/${id}`),
  chores: (wgId: string) =>
    request<{ week: string; chores: Chore[] }>('GET', `/api/wgs/${wgId}/chores`),
  addChore: (wgId: string, body: { name: string; rotation: string[] }) =>
    request<unknown>('POST', `/api/wgs/${wgId}/chores`, body),
  removeChore: (wgId: string, id: string) =>
    request<void>('DELETE', `/api/wgs/${wgId}/chores/${id}`),
  markChoreDone: (wgId: string, id: string, week: string) =>
    request<void>('POST', `/api/wgs/${wgId}/chores/${id}/done`, { week }),
  unmarkChoreDone: (wgId: string, id: string, week: string) =>
    request<void>('DELETE', `/api/wgs/${wgId}/chores/${id}/done?week=${week}`),
  balances: (wgId: string) => request<Balances>('GET', `/api/wgs/${wgId}/balances`),
  settle: (wgId: string, body: Transfer) =>
    request<unknown>('POST', `/api/wgs/${wgId}/settlements`, body),
};
