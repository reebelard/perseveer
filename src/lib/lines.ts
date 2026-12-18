/**
 * What he says to the camera when the day is won (Vedanth's ask, 18 Dec 2026): one short line, said like it's nothing,
 * shown as a subtitle in the film's bottom bar. The line fits the day: a comeback, a milestone, every target hit, a long
 * run, an early or late finish, otherwise one from the everyday set. Picked from the date, so a replay says the same.
 */
export interface LineDay { date: string; count: number; streak: number; milestone: boolean; grade: 'gold' | 'dawn' | null; hour: number }

const EVERYDAY = [
  'Same time tomorrow.',
  'That was all you.',
  "Didn't feel like it. Did it anyway.",
  'Easy. Again tomorrow.',
  "Nobody saw it. Didn't need them to.",
  'One more in the book.',
  "Told you we'd get it done.",
  'Keep the receipts.'
];
const BACK = ['Fell once. Not twice.', "I'm back. Keep up."];
const GOLD = ['Every box. Every last one.', 'All of it. Not most of it.'];
const RUN = (n: number) => [`${n} in a row. Keep counting.`, `${n} straight. Don't make it weird.`];
const MILESTONE = (n: number) => [`${n} days. Just getting started.`, `${n}. Still here.`];

/** a small stable hash of a string, so the same day always picks the same line and the same shot */
export function seedOf(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
const pick = <T>(list: T[], seed: number) => list[seed % list.length];

export function wonLine(d: LineDay): string {
  const s = seedOf(d.date);
  if (d.grade === 'dawn') return pick(BACK, s);
  if (d.milestone && d.count > 1) return pick(MILESTONE(d.count), s);
  if (d.grade === 'gold') return pick(GOLD, s);
  if (d.streak >= 3 && s % 3 === 0) return pick(RUN(d.streak), s >>> 3);
  if (d.hour < 12 && s % 2 === 0) return 'Done before lunch.';
  if (d.hour >= 22 && s % 2 === 0) return 'Late. Still counts.';
  return pick(EVERYDAY, s >>> 5);
}
/** which camera the day gets (0 the turn, 1 the push-in, 2 the long front); a day whose pick matches the day before's raw pick moves on one, so repeats are rare */
export function shotOf(date: string, prev?: string): 0 | 1 | 2 {
  const a = (seedOf(date) >>> 7) % 3, b = prev ? (seedOf(prev) >>> 7) % 3 : -1;
  return (a === b ? (a + 1) % 3 : a) as 0 | 1 | 2;
}
