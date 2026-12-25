import { computeBalances, simplifyDebts, splitAmount, type Split } from '@wg-kasse/core';
import { and, asc, desc, eq, isNull } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { assertMember } from '../access.js';
import { requireUser } from '../auth.js';
import type { Db } from '../db/client.js';
import { expenses, memberships, settlements, users } from '../db/schema.js';
import { expensesToCsv } from '../csv.js';
import type { WgEventHub } from '../realtime.js';
import { badRequest, conflict, notFound } from '../errors.js';

const wgParams = z.object({ wgId: z.string().uuid() });
const expenseParams = wgParams.extend({ expenseId: z.string().uuid() });
const cents = z.number().int().positive().max(100_000_000); // up to 1,000,000.00

const splitSchema: z.ZodType<Split> = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('equal'), members: z.array(z.string().uuid()).min(1) }),
  z.object({
    kind: z.literal('shares'),
    shares: z.record(z.string().uuid(), z.number().int().min(0)),
  }),
  z.object({
    kind: z.literal('exact'),
    amounts: z.record(z.string().uuid(), z.number().int().min(0)),
  }),
]);

const expenseBody = z.object({
  description: z.string().trim().min(1).max(120),
  amountCents: cents,
  paidBy: z.string().uuid(),
  category: z
    .enum(['groceries', 'household', 'rent', 'utilities', 'internet', 'other'])
    .default('other'),
  spentOn: z.string().date(),
  split: splitSchema,
});

const settlementBody = z.object({
  fromUser: z.string().uuid(),
  toUser: z.string().uuid(),
  amountCents: cents,
});

function splitMembers(split: Split): string[] {
  if (split.kind === 'equal') return split.members;
  if (split.kind === 'shares') return Object.keys(split.shares);
  return Object.keys(split.amounts);
}

export async function moneyRoutes(app: FastifyInstance, { db, hub }: { db: Db; hub: WgEventHub }) {
  const changed = (wgId: string) => hub.publish(wgId, ['expenses', 'balances']);
  app.get('/api/wgs/:wgId/expenses', async (request) => {
    const me = requireUser(request);
    const { wgId } = wgParams.parse(request.params);
    await assertMember(db, wgId, me.id);
    const rows = await db
      .select()
      .from(expenses)
      .where(and(eq(expenses.wgId, wgId), isNull(expenses.deletedAt)))
      .orderBy(desc(expenses.spentOn), desc(expenses.createdAt));
    return { expenses: rows };
  });

  function validateExpense(members: Set<string>, body: z.infer<typeof expenseBody>) {
    if (!members.has(body.paidBy)) throw badRequest('The payer is not a member of this WG');
    const outsiders = splitMembers(body.split).filter((id) => !members.has(id));
    if (outsiders.length > 0) throw badRequest('Everyone in the split must be a member of this WG');
    try {
      splitAmount(body.amountCents, body.split); // validates exact sums and zero shares
    } catch (error) {
      throw badRequest((error as Error).message);
    }
  }

  // Clients may send their own id (offline queue). Retrying the same request is then
  // idempotent: the second call returns the stored expense instead of creating a duplicate.
  app.post('/api/wgs/:wgId/expenses', async (request, reply) => {
    const me = requireUser(request);
    const { wgId } = wgParams.parse(request.params);
    const members = await assertMember(db, wgId, me.id);
    const { id, ...body } = expenseBody
      .extend({ id: z.string().uuid().optional() })
      .parse(request.body);
    validateExpense(members, body);

    const [created] = await db
      .insert(expenses)
      .values({ ...body, ...(id ? { id } : {}), wgId, createdBy: me.id })
      .onConflictDoNothing({ target: expenses.id })
      .returning();
    if (!created) {
      const [existing] = await db
        .select()
        .from(expenses)
        .where(and(eq(expenses.id, id!), eq(expenses.wgId, wgId)));
      if (!existing) throw conflict('This id is already in use');
      return reply.code(200).send({ expense: existing });
    }
    changed(wgId);
    return reply.code(201).send({ expense: created });
  });

  app.put('/api/wgs/:wgId/expenses/:expenseId', async (request) => {
    const me = requireUser(request);
    const { wgId, expenseId } = expenseParams.parse(request.params);
    const members = await assertMember(db, wgId, me.id);
    const body = expenseBody.parse(request.body);
    validateExpense(members, body);

    const [expense] = await db
      .update(expenses)
      .set({ ...body, updatedAt: new Date() })
      .where(and(eq(expenses.id, expenseId), eq(expenses.wgId, wgId), isNull(expenses.deletedAt)))
      .returning();
    if (!expense) throw notFound('Expense');
    changed(wgId);
    return { expense };
  });

  app.get('/api/wgs/:wgId/expenses.csv', async (request, reply) => {
    const me = requireUser(request);
    const { wgId } = wgParams.parse(request.params);
    await assertMember(db, wgId, me.id);
    const memberRows = await db
      .select({ id: users.id, name: users.name })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(eq(memberships.wgId, wgId));
    const rows = await db
      .select()
      .from(expenses)
      .where(and(eq(expenses.wgId, wgId), isNull(expenses.deletedAt)))
      .orderBy(asc(expenses.spentOn), asc(expenses.createdAt));
    const csv = expensesToCsv(rows, memberRows);
    return reply
      .header('Content-Type', 'text/csv; charset=utf-8')
      .header('Content-Disposition', 'attachment; filename="wg-kasse-expenses.csv"')
      .send(csv);
  });

  app.delete('/api/wgs/:wgId/expenses/:expenseId', async (request, reply) => {
    const me = requireUser(request);
    const { wgId, expenseId } = expenseParams.parse(request.params);
    await assertMember(db, wgId, me.id);
    const [deleted] = await db
      .update(expenses)
      .set({ deletedAt: new Date() })
      .where(and(eq(expenses.id, expenseId), eq(expenses.wgId, wgId), isNull(expenses.deletedAt)))
      .returning({ id: expenses.id });
    if (!deleted) throw notFound('Expense');
    changed(wgId);
    return reply.code(204).send();
  });

  app.get('/api/wgs/:wgId/settlements', async (request) => {
    const me = requireUser(request);
    const { wgId } = wgParams.parse(request.params);
    await assertMember(db, wgId, me.id);
    const rows = await db
      .select()
      .from(settlements)
      .where(eq(settlements.wgId, wgId))
      .orderBy(desc(settlements.createdAt));
    return { settlements: rows };
  });

  app.post('/api/wgs/:wgId/settlements', async (request, reply) => {
    const me = requireUser(request);
    const { wgId } = wgParams.parse(request.params);
    const members = await assertMember(db, wgId, me.id);
    const body = settlementBody.parse(request.body);
    if (body.fromUser === body.toUser) throw badRequest('A member cannot pay themselves');
    if (!members.has(body.fromUser) || !members.has(body.toUser)) {
      throw badRequest('Both people must be members of this WG');
    }
    const [settlement] = await db
      .insert(settlements)
      .values({ ...body, wgId, createdBy: me.id })
      .returning();
    changed(wgId);
    return reply.code(201).send({ settlement });
  });

  app.get('/api/wgs/:wgId/balances', async (request) => {
    const me = requireUser(request);
    const { wgId } = wgParams.parse(request.params);
    const members = await assertMember(db, wgId, me.id);
    const [expenseRows, settlementRows] = await Promise.all([
      db
        .select({ paidBy: expenses.paidBy, amount: expenses.amountCents, split: expenses.split })
        .from(expenses)
        .where(and(eq(expenses.wgId, wgId), isNull(expenses.deletedAt))),
      db
        .select({
          from: settlements.fromUser,
          to: settlements.toUser,
          amount: settlements.amountCents,
        })
        .from(settlements)
        .where(eq(settlements.wgId, wgId)),
    ]);
    const balances = computeBalances(expenseRows, settlementRows);
    for (const id of members) if (!balances.has(id)) balances.set(id, 0);
    return {
      balances: [...balances].map(([userId, balanceCents]) => ({ userId, balanceCents })),
      transfers: simplifyDebts(balances).map((t) => ({
        fromUser: t.from,
        toUser: t.to,
        amountCents: t.amount,
      })),
    };
  });
}
