/** The character ids the won-day scripts and reactions are keyed by (kept when the 3D world left in package 8). */
export const CHARACTER_IDS = ['hero', 'warrior', 'machine', 'underdog', 'monk', 'phoenix'] as const;
export type CharacterId = (typeof CHARACTER_IDS)[number];
