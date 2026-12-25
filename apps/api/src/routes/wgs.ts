import { randomBytes } from 'node:crypto';
import { and, asc, eq, gt } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { assertMember } from '../access.js';
import { requireUser } from '../auth.js';
import type { Db } from '../db/client.js';
import { invites, memberships, users, wgs } from '../db/schema.js';
import { notFound } from '../errors.js';
import type { WgEventHub } from '../realtime.js';

const INVITE_DAYS = 7;
const wgParams = z.object({ wgId: z.string().uuid() });
const createWgBody = z.object({ name: z.string().trim().min(1).max(80) });

export async function wgRoutes(app: FastifyInstance, { db, hub }: { db: Db; hub: WgEventHub }) {
  app.post('/api/wgs', async (request, reply) => {
    const me = requireUser(request);
    const body = createWgBody.parse(request.body);
    const wg = await db.transaction(async (tx) => {
      const [created] = await tx.insert(wgs).values({ name: body.name }).returning();
      await tx.insert(memberships).values({ wgId: created!.id, userId: me.id, role: 'admin' });
      return created!;
    });
    return reply.code(201).send({ wg });
  });

  app.get('/api/wgs', async (request) => {
    const me = requireUser(request);
    const rows = await db
      .select({ id: wgs.id, name: wgs.name, currency: wgs.currency, role: memberships.role })
      .from(memberships)
      .innerJoin(wgs, eq(wgs.id, memberships.wgId))
      .where(eq(memberships.userId, me.id))
      .orderBy(asc(wgs.name));
    return { wgs: rows };
  });

  app.get('/api/wgs/:wgId', async (request) => {
    const me = requireUser(request);
    const { wgId } = wgParams.parse(request.params);
    await assertMember(db, wgId, me.id);
    const [wg] = await db.select().from(wgs).where(eq(wgs.id, wgId));
    if (!wg) throw notFound('WG');
    const members = await db
      .select({
        id: users.id,
        name: users.name,
        role: memberships.role,
        joinedAt: memberships.joinedAt,
      })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(eq(memberships.wgId, wgId))
      .orderBy(asc(memberships.joinedAt));
    return { wg, members };
  });

  app.post('/api/wgs/:wgId/invites', async (request, reply) => {
    const me = requireUser(request);
    const { wgId } = wgParams.parse(request.params);
    await assertMember(db, wgId, me.id);
    const code = randomBytes(9).toString('base64url');
    const expiresAt = new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000);
    await db.insert(invites).values({ code, wgId, createdBy: me.id, expiresAt });
    return reply.code(201).send({ code, expiresAt });
  });

  app.get('/api/invites/:code', async (request) => {
    const { code } = z.object({ code: z.string().min(1) }).parse(request.params);
    const [row] = await db
      .select({ wgName: wgs.name })
      .from(invites)
      .innerJoin(wgs, eq(wgs.id, invites.wgId))
      .where(and(eq(invites.code, code), gt(invites.expiresAt, new Date())));
    if (!row) throw notFound('Invite');
    return row;
  });

  app.post('/api/invites/:code/accept', async (request) => {
    const me = requireUser(request);
    const { code } = z.object({ code: z.string().min(1) }).parse(request.params);
    const [invite] = await db
      .select()
      .from(invites)
      .where(and(eq(invites.code, code), gt(invites.expiresAt, new Date())));
    if (!invite) throw notFound('Invite');
    await db.insert(memberships).values({ wgId: invite.wgId, userId: me.id }).onConflictDoNothing();
    hub.publish(invite.wgId, ['members', 'balances']);
    return { wgId: invite.wgId };
  });
}
