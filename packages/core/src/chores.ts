import type { MemberId } from './split.js';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** ISO week start (Monday 00:00 UTC) for a date. */
export function weekStart(date: Date): Date {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = (d.getUTCDay() + 6) % 7; // Monday = 0
  d.setUTCDate(d.getUTCDate() - day);
  return d;
}

/**
 * Who does a chore in the week containing `date`, rotating through `members` weekly from
 * the week of `startedAt`. Chore `offset` shifts the rotation so two chores that start the
 * same week don't land on the same person.
 */
export function assigneeForWeek(
  members: readonly MemberId[],
  startedAt: Date,
  date: Date,
  offset = 0,
): MemberId {
  if (members.length === 0) throw new RangeError('a chore needs at least one member');
  const weeks = Math.round((weekStart(date).getTime() - weekStart(startedAt).getTime()) / WEEK_MS);
  const n = members.length;
  const index = (((weeks + offset) % n) + n) % n;
  return members[index]!;
}
