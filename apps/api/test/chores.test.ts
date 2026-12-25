import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { as, register, setup, type TestUser } from './helpers.js';

let app: FastifyInstance;
let close: () => Promise<void>;
let anna: TestUser;
let ben: TestUser;
let outsider: TestUser;
let wgId: string;

const thisMonday = () => {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
};

beforeAll(async () => {
  ({ app, close } = await setup());
  [anna, ben, outsider] = (await Promise.all(
    ['Anna', 'Ben', 'Olga'].map((n) => register(app, n)),
  )) as [TestUser, TestUser, TestUser];
  wgId = (
    await app.inject({
      method: 'POST',
      url: '/api/wgs',
      headers: as(anna),
      payload: { name: 'WG' },
    })
  ).json().wg.id;
  const { code } = (
    await app.inject({ method: 'POST', url: `/api/wgs/${wgId}/invites`, headers: as(anna) })
  ).json();
  await app.inject({ method: 'POST', url: `/api/invites/${code}/accept`, headers: as(ben) });
});
afterAll(() => close());

describe('chores', () => {
  it('creates two chores that start with different people and rotate weekly', async () => {
    for (const name of ['Kitchen', 'Bathroom']) {
      const res = await app.inject({
        method: 'POST',
        url: `/api/wgs/${wgId}/chores`,
        headers: as(anna),
        payload: { name, rotation: [anna.id, ben.id] },
      });
      expect(res.statusCode).toBe(201);
    }
    const { week, chores } = (
      await app.inject({ url: `/api/wgs/${wgId}/chores`, headers: as(ben) })
    ).json();
    expect(week).toBe(thisMonday());
    expect(
      chores.map((c: { name: string; assignee: string; upcoming: string[] }) => [
        c.name,
        c.assignee,
        c.upcoming,
      ]),
    ).toEqual([
      ['Kitchen', anna.id, [ben.id, anna.id, ben.id]],
      ['Bathroom', ben.id, [anna.id, ben.id, anna.id]],
    ]);
  });

  it('marks a chore done for the week and undoes it', async () => {
    const { chores } = (
      await app.inject({ url: `/api/wgs/${wgId}/chores`, headers: as(anna) })
    ).json();
    const kitchen = chores[0].id;
    const week = thisMonday();
    const done = await app.inject({
      method: 'POST',
      url: `/api/wgs/${wgId}/chores/${kitchen}/done`,
      headers: as(anna),
      payload: { week },
    });
    expect(done.statusCode).toBe(204);
    let list = (await app.inject({ url: `/api/wgs/${wgId}/chores`, headers: as(anna) })).json();
    expect(list.chores[0].doneBy).toBe(anna.id);

    const next = new Date(Date.parse(week) + 7 * 864e5).toISOString().slice(0, 10);
    const nextWeek = (
      await app.inject({ url: `/api/wgs/${wgId}/chores?week=${next}`, headers: as(anna) })
    ).json();
    expect(nextWeek.chores[0]).toMatchObject({ assignee: ben.id, doneBy: null });

    await app.inject({
      method: 'DELETE',
      url: `/api/wgs/${wgId}/chores/${kitchen}/done?week=${week}`,
      headers: as(anna),
    });
    list = (await app.inject({ url: `/api/wgs/${wgId}/chores`, headers: as(anna) })).json();
    expect(list.chores[0].doneBy).toBeNull();
  });

  it('validates rotations and keeps outsiders out', async () => {
    const bad = [[anna.id, anna.id], [outsider.id], []];
    for (const rotation of bad) {
      const res = await app.inject({
        method: 'POST',
        url: `/api/wgs/${wgId}/chores`,
        headers: as(anna),
        payload: { name: 'X', rotation },
      });
      expect(res.statusCode).toBe(400);
    }
    expect(
      (await app.inject({ url: `/api/wgs/${wgId}/chores`, headers: as(outsider) })).statusCode,
    ).toBe(403);
  });

  it('archives a chore', async () => {
    const { chores } = (
      await app.inject({ url: `/api/wgs/${wgId}/chores`, headers: as(anna) })
    ).json();
    const res = await app.inject({
      method: 'DELETE',
      url: `/api/wgs/${wgId}/chores/${chores[1].id}`,
      headers: as(ben),
    });
    expect(res.statusCode).toBe(204);
    const after = (await app.inject({ url: `/api/wgs/${wgId}/chores`, headers: as(anna) })).json();
    expect(after.chores).toHaveLength(1);
  });
});
