import type { Member } from '../api';
import { memberColor } from '../colors';

/** Decorative: the name is always written next to it, so screen readers skip it. */
export function Avatar({ members, id }: { members: Member[]; id: string }) {
  const name = members.find((m) => m.id === id)?.name ?? '?';
  return (
    <span className="avatar" style={{ background: memberColor(members, id) }} aria-hidden="true">
      {initial(name)}
    </span>
  );
}

export function initial(name: string): string {
  return ([...name.trim()][0] ?? '?').toUpperCase();
}
