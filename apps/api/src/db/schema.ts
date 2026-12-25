import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import type { Split } from '@wg-kasse/core';

export const localeEnum = pgEnum('locale', ['en', 'de']);
export const roleEnum = pgEnum('member_role', ['admin', 'member']);

const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  passwordHash: text('password_hash').notNull(),
  locale: localeEnum('locale').notNull().default('en'),
  createdAt: createdAt(),
});

export const sessions = pgTable(
  'sessions',
  {
    /** SHA-256 of the cookie token, so a database leak does not leak live sessions. */
    tokenHash: text('token_hash').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('sessions_user_idx').on(t.userId)],
);

export const wgs = pgTable('wgs', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  currency: text('currency').notNull().default('EUR'),
  createdAt: createdAt(),
});

export const memberships = pgTable(
  'memberships',
  {
    wgId: uuid('wg_id')
      .notNull()
      .references(() => wgs.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: roleEnum('role').notNull().default('member'),
    joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.wgId, t.userId] }), index('memberships_user_idx').on(t.userId)],
);

export const invites = pgTable('invites', {
  code: text('code').primaryKey(),
  wgId: uuid('wg_id')
    .notNull()
    .references(() => wgs.id, { onDelete: 'cascade' }),
  createdBy: uuid('created_by')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: createdAt(),
});

export const expenses = pgTable(
  'expenses',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    wgId: uuid('wg_id')
      .notNull()
      .references(() => wgs.id, { onDelete: 'cascade' }),
    paidBy: uuid('paid_by')
      .notNull()
      .references(() => users.id),
    amountCents: bigint('amount_cents', { mode: 'number' }).notNull(),
    description: text('description').notNull(),
    category: text('category').notNull().default('other'),
    spentOn: date('spent_on').notNull(),
    split: jsonb('split').$type<Split>().notNull(),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id),
    createdAt: createdAt(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    /** Soft delete keeps the history auditable and lets a delete sync to offline clients. */
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (t) => [
    index('expenses_wg_idx').on(t.wgId, t.spentOn),
    check('expenses_amount_positive', sql`${t.amountCents} > 0`),
  ],
);

export const settlements = pgTable(
  'settlements',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    wgId: uuid('wg_id')
      .notNull()
      .references(() => wgs.id, { onDelete: 'cascade' }),
    fromUser: uuid('from_user')
      .notNull()
      .references(() => users.id),
    toUser: uuid('to_user')
      .notNull()
      .references(() => users.id),
    amountCents: bigint('amount_cents', { mode: 'number' }).notNull(),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [
    index('settlements_wg_idx').on(t.wgId),
    check('settlements_amount_positive', sql`${t.amountCents} > 0`),
    check('settlements_distinct_users', sql`${t.fromUser} <> ${t.toUser}`),
  ],
);

export const chores = pgTable(
  'chores',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    wgId: uuid('wg_id')
      .notNull()
      .references(() => wgs.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    /** Member ids in rotation order; the chore moves one place each ISO week. */
    rotation: jsonb('rotation').$type<string[]>().notNull(),
    startedAt: date('started_at').notNull(),
    /** Shifts the rotation so chores created together start with different people. */
    rotationOffset: integer('rotation_offset').notNull().default(0),
    createdAt: createdAt(),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
  },
  (t) => [index('chores_wg_idx').on(t.wgId)],
);

export const choreCompletions = pgTable(
  'chore_completions',
  {
    choreId: uuid('chore_id')
      .notNull()
      .references(() => chores.id, { onDelete: 'cascade' }),
    /** Monday of the ISO week the completion counts for. */
    weekStart: date('week_start').notNull(),
    doneBy: uuid('done_by')
      .notNull()
      .references(() => users.id),
    doneAt: timestamp('done_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.choreId, t.weekStart] })],
);
