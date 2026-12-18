/**
 * His voice: what he says on the stage, from one place (asked for 19 Dec 2026). Grounded, observant, calm, now and then
 * dry; never preachy, never a motivational quote, no exclamation marks. He notices context: the time of day, how much
 * is done, what's next, a long run on one habit, a return after time away. Most ticks get nothing: he speaks when
 * something is worth noticing, so a line still means something.
 */
export interface Day { hour: number; done: number; total: number; next?: string; won: boolean; away: number; slipped: boolean; streak: number; name?: string }
export type Moment = { kind: 'open'; day: Day } | { kind: 'tick'; day: Day; title: string; must: boolean; run?: number; first: boolean } | { kind: 'fuel' };

const pick = (a: string[], seed: number) => a[Math.abs(seed) % a.length];

export function say(m: Moment, seed = Date.now() >> 10): string | null {
  if (m.kind === 'fuel') return pick(['Fuel’s in. Targets hit.', 'Ate like you meant it.'], seed);
  const d = m.day, left = d.total - d.done, next = d.next ? ` Next: ${d.next}.` : '';
  if (m.kind === 'open') {
    if (d.won) return pick(['Day’s done. Sit with it for a second.', 'All done. The rest of today is yours.'], seed);
    if (d.away >= 2) return pick(['Good to see you. No catching up needed, just today.', 'You’re back. One small thing gets it moving.'], seed) + next;
    if (d.slipped) return 'Yesterday’s gone. Today’s still open.' + next;
    if (!d.total) return 'Nothing planned yet. Pick the few things that decide today.';
    if (d.done > 0) return `${d.done} down, ${left} to go.` + next;
    const hi = d.name ? `, ${d.name}` : '';
    if (d.hour < 12) return pick([`Morning${hi}. ${d.total} on the list.`, `Morning${hi}. Start with the easy one.`], seed) + next;
    if (d.hour < 17) return pick([`Afternoon${hi}. Still plenty of day.`, `Afternoon${hi}. One thing, then the next.`], seed) + next;
    return pick(['Still time for one.', 'Evening. Small is fine. Just start.'], seed) + next;
  }
  // a tick: only the ones worth a word
  if (m.run && m.run >= 7 && m.run % 7 === 0) return `${m.run} days running on ${m.title.toLowerCase()}. That’s a habit now.`;
  if (m.first && m.must && left > 1) return pick(['That’s the start. The rest gets easier.', 'First one down.'], seed) + next;
  if (m.must && left > 1 && seed % 3 === 0) return pick(['Good. Keep it moving.', 'Steady.', 'That counts.'], seed) + next;
  return null;
}
