import { assigneeForWeek, weekStart } from '@wg-kasse/core';
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { assertMember } from '../access.js';
import { requireUser } from '../auth.js';
import type { Db } from '../db/client.js';
import { choreCompletions, chores } from '../db/schema.js';
import { badRequest, notFound } from '../errors.js';

const wgParams = z.object({ wgId: z.string().uuid() });
const choreParams = wgParams.extend({ choreId: z.string().uuid() });
const isoDate = (d: Date) => d.toISOString().slice(0, 10);

const createBody = z.object({
  name: z.string().trim().min(1).max(60),
  rotation: z.array(z.string().uuid()).min(1).max(20),
});
const weekQuery = z.object({ week: z.string().date().optional() });
const doneBody = z.object({ week: z.string().date() });
const UPCOMING_WEEKS = 4;

export async function choreRoutes(
  app: FastifyInstance,
  { db, onChange }: { db: Db; onChange: (wgId: string) => void },
) {
  app.get('/api/wgs/:wgId/chores', async (request) => {
    const me = requireUser(request);
    const { wgId } = wgParams.parse(request.params);
    await assertMember(db, wgId, me.id);
    const { week } = weekQuery.parse(request.query);
    const monday = weekStart(week ? new Date(`${week}T00:00:00Z`) : new Date());

    const rows = await db
      .select()
      .from(chores)
      .where(and(eq(chores.wgId, wgId), isNull(chores.archivedAt)))
      .orderBy(asc(chores.createdAt));
    const done =
      rows.length === 0
        ? []
        : await db
            .select()
            .from(choreCompletions)
            .where(
              and(
                inArray(
                  choreCompletions.choreId,
                  rows.map((r) => r.id),
                ),
                eq(choreCompletions.weekStart, isoDate(monday)),
              ),
            );

    return {
      week: isoDate(monday),
      chores: rows.map((chore) => {
        const started = new Date(`${chore.startedAt}T00:00:00Z`);
        const assigneeAt = (offsetWeeks: number) =>
          assigneeForWeek(
            chore.rotation,
            started,
            new Date(monday.getTime() + offsetWeeks * 7 * 864e5),
            chore.rotationOffset,
          );
        const completion = done.find((d) => d.choreId === chore.id);
        return {
          id: chore.id,
          name: chore.name,
          rotation: chore.rotation,
          assignee: assigneeAt(0),
          doneBy: completion?.doneBy ?? null,
          upcoming: Array.from({ length: UPCOMING_WEEKS - 1 }, (_, i) => assigneeAt(i + 1)),
        };
      }),
    };
  });

  app.post('/api/wgs/:wgId/chores', async (request, reply) => {
    const me = requireUser(request);
    const { wgId } = wgParams.parse(request.params);
    const members = await assertMember(db, wgId, me.id);
    const body = createBody.parse(request.body);
    if (new Set(body.rotation).size !== body.rotation.length) {
      throw badRequest('Each person can appear only once in a rotation');
    }
    if (body.rotation.some((id) => !members.has(id))) {
      throw badRequest('Everyone in the rotation must be a member of this WG');
    }
    const active = await db
      .select({ id: chores.id })
      .from(chores)
      .where(and(eq(chores.wgId, wgId), isNull(chores.archivedAt)));
    const [chore] = await db
      .insert(chores)
      .values({
        wgId,
        name: body.name,
        rotation: body.rotation,
        startedAt: isoDate(weekStart(new Date())),
        rotationOffset: active.length % body.rotation.length,
      })
      .returning();
    onChange(wgId);
    return reply.code(201).send({ chore });
  });

  app.delete('/api/wgs/:wgId/chores/:choreId', async (request, reply) => {
    const me = requireUser(request);
    const { wgId, choreId } = choreParams.parse(request.params);
    await assertMember(db, wgId, me.id);
    const [archived] = await db
      .update(chores)
      .set({ archivedAt: new Date() })
      .where(and(eq(chores.id, choreId), eq(chores.wgId, wgId), isNull(chores.archivedAt)))
      .returning({ id: chores.id });
    if (!archived) throw notFound('Chore');
    onChange(wgId);
    return reply.code(204).send();
  });

  async function findChore(wgId: string, choreId: string) {
    const [chore] = await db
      .select({ id: chores.id })
      .from(chores)
      .where(and(eq(chores.id, choreId), eq(chores.wgId, wgId), isNull(chores.archivedAt)));
    if (!chore) throw notFound('Chore');
  }

  app.post('/api/wgs/:wgId/chores/:choreId/done', async (request, reply) => {
    const me = requireUser(request);
    const { wgId, choreId } = choreParams.parse(request.params);
    await assertMember(db, wgId, me.id);
    await findChore(wgId, choreId);
    const week = isoDate(weekStart(new Date(`${doneBody.parse(request.body).week}T00:00:00Z`)));
    await db
      .insert(choreCompletions)
      .values({ choreId, weekStart: week, doneBy: me.id })
      .onConflictDoNothing();
    onChange(wgId);
    return reply.code(204).send();
  });

  app.delete('/api/wgs/:wgId/chores/:choreId/done', async (request, reply) => {
    const me = requireUser(request);
    const { wgId, choreId } = choreParams.parse(request.params);
    await assertMember(db, wgId, me.id);
    await findChore(wgId, choreId);
    const week = isoDate(weekStart(new Date(`${doneBody.parse(request.query).week}T00:00:00Z`)));
    await db
      .delete(choreCompletions)
      .where(and(eq(choreCompletions.choreId, choreId), eq(choreCompletions.weekStart, week)));
    onChange(wgId);
    return reply.code(204).send();
  });
}
