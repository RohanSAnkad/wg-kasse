import type { Category, Member } from './api';

// No yellow: it would vanish against the lit windows of the house.
const memberColors = [
  '#ff9ec7',
  '#ff9a5c',
  '#7fe0b5',
  '#8cc4ff',
  '#c3a6ff',
  '#cde86b',
  '#ff8f87',
  '#5fd0dc',
];

/** Members come in a stable order from the API, so flatmates in a WG get distinct colours. */
export function memberColor(members: Member[], id: string): string {
  const index = Math.max(
    0,
    members.findIndex((m) => m.id === id),
  );
  return memberColors[index % memberColors.length]!;
}

export const categoryColor: Record<Category, string> = {
  groceries: '#ffd23f',
  household: '#7fe0b5',
  rent: '#ff9ec7',
  utilities: '#ff9a5c',
  internet: '#8cc4ff',
  other: '#c3a6ff',
};
