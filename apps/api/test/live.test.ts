import type { FastifyInstance } from 'fastify';
import WebSocket from 'ws';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { as, register, setup, type TestUser } from './helpers.js';

let app: FastifyInstance;
let close: () => Promise<void>;
let base: string;
let anna: TestUser;
let ben: TestUser;
let outsider: TestUser;
let wgId: string;

beforeAll(async () => {
  ({ app, close } = await setup());
  await app.listen({ port: 0, host: '127.0.0.1' });
  const address = app.server.address();
  base = `ws://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`;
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

function connect(
  user: TestUser | null,
): Promise<{ ws: WebSocket; messages: unknown[]; closed: Promise<number> }> {
  const ws = new WebSocket(`${base}/api/wgs/${wgId}/live`, { headers: user ? as(user) : {} });
  const messages: unknown[] = [];
  const closed = new Promise<number>((resolve) => ws.on('close', (code) => resolve(code)));
  return new Promise((resolve, reject) => {
    ws.on('message', (data) => {
      const msg = JSON.parse(String(data));
      messages.push(msg);
      if (msg.type === 'ready') resolve({ ws, messages, closed });
    });
    ws.on('error', reject);
    void closed.then(() => resolve({ ws, messages, closed }));
  });
}

const waitFor = async (check: () => boolean) => {
  for (let i = 0; i < 50 && !check(); i++) await new Promise((r) => setTimeout(r, 20));
  expect(check()).toBe(true);
};

describe('live updates', () => {
  it("tells Ben's phone when Anna adds an expense", async () => {
    const { ws, messages } = await connect(ben);
    await app.inject({
      method: 'POST',
      url: `/api/wgs/${wgId}/expenses`,
      headers: as(anna),
      payload: {
        description: 'Milk',
        amountCents: 129,
        paidBy: anna.id,
        spentOn: '2026-12-25',
        split: { kind: 'equal', members: [anna.id, ben.id] },
      },
    });
    await waitFor(() => messages.length === 2);
    expect(messages[1]).toEqual({ type: 'changed', topics: ['expenses', 'balances'] });
    ws.close();
  });

  it('refuses anonymous users and outsiders', async () => {
    expect(await (await connect(null)).closed).toBe(4401);
    expect(await (await connect(outsider)).closed).toBe(4403);
  });
});
