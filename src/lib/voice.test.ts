import { describe, it, expect } from 'vitest';
import { say, type Day } from './voice';

const day = (o: Partial<Day> = {}): Day => ({ hour: 9, done: 0, total: 4, next: 'Run 5 km', won: false, away: 0, slipped: false, streak: 3, ...o });
describe('his voice', () => {
  it('greets by context: morning, partial, won, back, slipped, nothing planned', () => {
    expect(say({ kind: 'open', day: day() }, 0)).toMatch(/^Morning/);
    expect(say({ kind: 'open', day: day({ done: 2, hour: 15 }) }, 0)).toBe('2 down, 2 to go. Next: Run 5 km.');
    expect(say({ kind: 'open', day: day({ won: true }) }, 0)).toMatch(/done/i);
    expect(say({ kind: 'open', day: day({ away: 5 }) }, 0)).toMatch(/back|see you/i);
    expect(say({ kind: 'open', day: day({ slipped: true }) }, 0)).toMatch(/^Yesterday/);
    expect(say({ kind: 'open', day: day({ total: 0 }) }, 0)).toMatch(/Nothing planned/);
  });
  it('stays quiet for most ticks, notices the first one and a week-long run', () => {
    expect(say({ kind: 'tick', day: day({ done: 1 }), title: 'Run', must: true, first: true }, 1)).toMatch(/start|First/);
    expect(say({ kind: 'tick', day: day({ done: 2 }), title: 'Run', must: true, first: false }, 1)).toBeNull();
    expect(say({ kind: 'tick', day: day({ done: 2 }), title: 'Read 20 pages', must: false, first: false, run: 14 }, 1)).toMatch(/^14 days running on read 20 pages/);
  });
  it('never shouts', () => {
    for (let s = 0; s < 40; s++) for (const d of [day(), day({ hour: 14 }), day({ hour: 21 }), day({ done: 3 }), day({ won: true }), day({ away: 3 })]) { const l = say({ kind: 'open', day: d }, s); expect(l).not.toMatch(/!/); }
  });
});
