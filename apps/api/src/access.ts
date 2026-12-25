import { and, eq } from 'drizzle-orm';
import type { Db } from './db/client.js';
import { memberships } from './db/schema.js';
import { forbidden } from './errors.js';

/** Throws 403 unless the user belongs to the WG; returns the member ids of the WG. */
export async function assertMember(db: Db, wgId: string, userId: string): Promise<Set<string>> {
  const rows = await db
    .select({ userId: memberships.userId })
    .from(memberships)
    .where(eq(memberships.wgId, wgId));
  const members = new Set(rows.map((r) => r.userId));
  if (!members.has(userId)) throw forbidden();
  return members;
}

export async function isAdmin(db: Db, wgId: string, userId: string): Promise<boolean> {
  const [row] = await db
    .select({ role: memberships.role })
    .from(memberships)
    .where(and(eq(memberships.wgId, wgId), eq(memberships.userId, userId)));
  return row?.role === 'admin';
}
