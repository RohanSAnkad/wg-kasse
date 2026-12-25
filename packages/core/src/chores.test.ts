import { describe, expect, it } from 'vitest';
import { assigneeForWeek, weekStart } from './chores.js';

describe('weekStart', () => {
  it('returns the Monday of the week', () => {
    expect(weekStart(new Date('2026-12-25T15:00:00Z')).toISOString()).toBe(
      '2026-12-21T00:00:00.000Z',
    );
    expect(weekStart(new Date('2026-12-21T00:00:00Z')).toISOString()).toBe(
      '2026-12-21T00:00:00.000Z',
    );
  });
});

describe('assigneeForWeek', () => {
  const members = ['anna', 'ben', 'cem'];
  const start = new Date('2026-12-21T00:00:00Z');

  it('rotates weekly and wraps around', () => {
    const weeks = [0, 1, 2, 3].map((w) =>
      assigneeForWeek(members, start, new Date(start.getTime() + w * 7 * 864e5 + 3 * 864e5)),
    );
    expect(weeks).toEqual(['anna', 'ben', 'cem', 'anna']);
  });

  it('applies an offset so chores do not collide', () => {
    expect(assigneeForWeek(members, start, start, 1)).toBe('ben');
  });

  it('handles dates before the start', () => {
    const before = new Date('2026-12-14T00:00:00Z');
    expect(assigneeForWeek(members, start, before)).toBe('cem');
  });

  it('rejects an empty rotation', () => {
    expect(() => assigneeForWeek([], start, start)).toThrow(RangeError);
  });
});
