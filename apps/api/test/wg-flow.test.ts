import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { as, register, setup, type TestUser } from './helpers.js';

let app: FastifyInstance;
let close: () => Promise<void>;
let anna: TestUser;
let ben: TestUser;
let cem: TestUser;
let outsider: TestUser;
let wgId: string;

beforeAll(async () => {
  ({ app, close } = await setup());
  [anna, ben, cem, outsider] = (await Promise.all(
    ['Anna', 'Ben', 'Cem', 'Olga'].map((n) => register(app, n)),
  )) as [TestUser, TestUser, TestUser, TestUser];
});
afterAll(() => close());

describe('a WG from creation to settling up', () => {
  it('creates a WG and invites two flatmates', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/api/wgs',
      headers: as(anna),
      payload: { name: 'Weserstraße 12' },
    });
    expect(created.statusCode).toBe(201);
    wgId = created.json().wg.id;

    const invite = await app.inject({
      method: 'POST',
      url: `/api/wgs/${wgId}/invites`,
      headers: as(anna),
    });
    const { code } = invite.json();

    const preview = await app.inject({ url: `/api/invites/${code}` });
    expect(preview.json()).toEqual({ wgName: 'Weserstraße 12' });

    for (const user of [ben, cem]) {
      const res = await app.inject({
        method: 'POST',
        url: `/api/invites/${code}/accept`,
        headers: as(user),
      });
      expect(res.json()).toEqual({ wgId });
    }

    const wg = await app.inject({ url: `/api/wgs/${wgId}`, headers: as(ben) });
    expect(wg.json().members.map((m: { name: string }) => m.name)).toEqual(['Anna', 'Ben', 'Cem']);
    expect((await app.inject({ url: '/api/wgs', headers: as(cem) })).json().wgs).toHaveLength(1);
  });

  it('keeps outsiders out', async () => {
    for (const url of [
      `/api/wgs/${wgId}`,
      `/api/wgs/${wgId}/expenses`,
      `/api/wgs/${wgId}/balances`,
    ]) {
      expect((await app.inject({ url, headers: as(outsider) })).statusCode).toBe(403);
      expect((await app.inject({ url })).statusCode).toBe(401);
    }
  });

  it('records expenses and computes balances with suggested transfers', async () => {
    const all = [anna.id, ben.id, cem.id];
    const add = (headers: { cookie: string }, payload: object) =>
      app.inject({ method: 'POST', url: `/api/wgs/${wgId}/expenses`, headers, payload });

    expect(
      (
        await add(as(anna), {
          description: 'Groceries',
          amountCents: 3000,
          paidBy: anna.id,
          category: 'groceries',
          spentOn: '2026-12-20',
          split: { kind: 'equal', members: all },
        })
      ).statusCode,
    ).toBe(201);
    expect(
      (
        await add(as(ben), {
          description: 'Internet',
          amountCents: 1200,
          paidBy: ben.id,
          category: 'internet',
          spentOn: '2026-12-21',
          split: { kind: 'equal', members: [anna.id, ben.id] },
        })
      ).statusCode,
    ).toBe(201);

    const balances = (
      await app.inject({ url: `/api/wgs/${wgId}/balances`, headers: as(cem) })
    ).json();
    const byUser = Object.fromEntries(
      balances.balances.map((b: { userId: string; balanceCents: number }) => [
        b.userId,
        b.balanceCents,
      ]),
    );
    expect(byUser).toEqual({ [anna.id]: 1400, [ben.id]: -400, [cem.id]: -1000 });
    expect(balances.transfers).toEqual([
      { fromUser: cem.id, toUser: anna.id, amountCents: 1000 },
      { fromUser: ben.id, toUser: anna.id, amountCents: 400 },
    ]);
  });

  it('rejects payers and split members from outside the WG, and exact splits that do not add up', async () => {
    const base = { description: 'Bad', amountCents: 1000, spentOn: '2026-12-22' };
    const cases = [
      { ...base, paidBy: outsider.id, split: { kind: 'equal', members: [anna.id] } },
      { ...base, paidBy: anna.id, split: { kind: 'equal', members: [anna.id, outsider.id] } },
      {
        ...base,
        paidBy: anna.id,
        split: { kind: 'exact', amounts: { [anna.id]: 400, [ben.id]: 500 } },
      },
      { ...base, amountCents: 12.5, paidBy: anna.id, split: { kind: 'equal', members: [anna.id] } },
    ];
    for (const payload of cases) {
      const res = await app.inject({
        method: 'POST',
        url: `/api/wgs/${wgId}/expenses`,
        headers: as(anna),
        payload,
      });
      expect(res.statusCode).toBe(400);
    }
  });

  it('settles up to zero', async () => {
    for (const [from, amount] of [
      [cem, 1000],
      [ben, 400],
    ] as const) {
      const res = await app.inject({
        method: 'POST',
        url: `/api/wgs/${wgId}/settlements`,
        headers: as(from),
        payload: { fromUser: from.id, toUser: anna.id, amountCents: amount },
      });
      expect(res.statusCode).toBe(201);
    }
    const balances = (
      await app.inject({ url: `/api/wgs/${wgId}/balances`, headers: as(anna) })
    ).json();
    expect(balances.balances.every((b: { balanceCents: number }) => b.balanceCents === 0)).toBe(
      true,
    );
    expect(balances.transfers).toEqual([]);
  });

  it('soft-deletes an expense and leaves it out of balances', async () => {
    const list = (await app.inject({ url: `/api/wgs/${wgId}/expenses`, headers: as(anna) })).json();
    const internet = list.expenses.find(
      (e: { description: string }) => e.description === 'Internet',
    );
    const del = await app.inject({
      method: 'DELETE',
      url: `/api/wgs/${wgId}/expenses/${internet.id}`,
      headers: as(ben),
    });
    expect(del.statusCode).toBe(204);
    const again = await app.inject({
      method: 'DELETE',
      url: `/api/wgs/${wgId}/expenses/${internet.id}`,
      headers: as(ben),
    });
    expect(again.statusCode).toBe(404);

    const balances = (
      await app.inject({ url: `/api/wgs/${wgId}/balances`, headers: as(anna) })
    ).json();
    const byUser = Object.fromEntries(
      balances.balances.map((b: { userId: string; balanceCents: number }) => [
        b.userId,
        b.balanceCents,
      ]),
    );
    // Settlements stay, so removing the 12.00 internet bill moves 6.00 back from Ben to Anna.
    expect(byUser).toEqual({ [anna.id]: 600, [ben.id]: -600, [cem.id]: 0 });
  });

  it('edits an expense to an uneven split and rejects edits from outsiders', async () => {
    const list = (await app.inject({ url: `/api/wgs/${wgId}/expenses`, headers: as(anna) })).json();
    const groceries = list.expenses.find(
      (e: { description: string }) => e.description === 'Groceries',
    );
    const payload = {
      description: 'Groceries and wine',
      amountCents: 4000,
      paidBy: anna.id,
      category: 'groceries',
      spentOn: '2026-12-20',
      split: { kind: 'exact', amounts: { [anna.id]: 2000, [ben.id]: 1000, [cem.id]: 1000 } },
    };
    const url = `/api/wgs/${wgId}/expenses/${groceries.id}`;
    expect(
      (await app.inject({ method: 'PUT', url, headers: as(outsider), payload })).statusCode,
    ).toBe(403);

    const res = await app.inject({ method: 'PUT', url, headers: as(cem), payload });
    expect(res.statusCode).toBe(200);
    expect(res.json().expense).toMatchObject({
      description: 'Groceries and wine',
      amountCents: 4000,
    });

    const bad = await app.inject({
      method: 'PUT',
      url,
      headers: as(cem),
      payload: { ...payload, split: { kind: 'exact', amounts: { [anna.id]: 1 } } },
    });
    expect(bad.statusCode).toBe(400);

    // Paid 40.00, owes 20.00 of it, received 14.00 in settlements earlier.
    const balances = (
      await app.inject({ url: `/api/wgs/${wgId}/balances`, headers: as(anna) })
    ).json();
    const mine = balances.balances.find((b: { userId: string }) => b.userId === anna.id);
    expect(mine.balanceCents).toBe(2000 - 1400);
  });

  it('exports expenses as CSV', async () => {
    const res = await app.inject({ url: `/api/wgs/${wgId}/expenses.csv`, headers: as(ben) });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/csv');
    const lines = res.body.slice(1).trim().split('\r\n');
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain('Groceries and wine,groceries,40.00,Anna');
    expect(
      (await app.inject({ url: `/api/wgs/${wgId}/expenses.csv`, headers: as(outsider) }))
        .statusCode,
    ).toBe(403);
  });

  it('accepts a client-chosen id and treats a retry as the same expense', async () => {
    const id = '7d2b5f0e-1c3a-4e8b-9f6d-2a4c6e8b0d1f';
    const payload = {
      id,
      description: 'Offline bread',
      amountCents: 350,
      paidBy: ben.id,
      spentOn: '2026-12-25',
      split: { kind: 'equal', members: [ben.id, cem.id] },
    };
    const first = await app.inject({
      method: 'POST',
      url: `/api/wgs/${wgId}/expenses`,
      headers: as(ben),
      payload,
    });
    expect(first.statusCode).toBe(201);
    const retry = await app.inject({
      method: 'POST',
      url: `/api/wgs/${wgId}/expenses`,
      headers: as(ben),
      payload,
    });
    expect(retry.statusCode).toBe(200);
    expect(retry.json().expense.id).toBe(id);
    const list = (await app.inject({ url: `/api/wgs/${wgId}/expenses`, headers: as(ben) })).json();
    expect(list.expenses.filter((e: { id: string }) => e.id === id)).toHaveLength(1);
  });

  it('refuses to reuse an expense id from another WG', async () => {
    const other = (
      await app.inject({
        method: 'POST',
        url: '/api/wgs',
        headers: as(outsider),
        payload: { name: 'Other' },
      })
    ).json().wg.id;
    const res = await app.inject({
      method: 'POST',
      url: `/api/wgs/${other}/expenses`,
      headers: as(outsider),
      payload: {
        id: '7d2b5f0e-1c3a-4e8b-9f6d-2a4c6e8b0d1f',
        description: 'Hijack',
        amountCents: 100,
        paidBy: outsider.id,
        spentOn: '2026-12-25',
        split: { kind: 'equal', members: [outsider.id] },
      },
    });
    expect(res.statusCode).toBe(409);
  });
});
