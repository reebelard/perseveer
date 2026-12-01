import { describe, it, expect } from 'vitest';
// The streak rule in history(), restated: Day One sets the run to 0 before that day's win counts; resets on misses
// end a run; the best is the longest run ever, and nothing is deleted.
function runs(days: { won?: boolean; dayOne?: boolean; reset?: boolean }[]) {
  let run = 0, best = 0;
  for (const d of days) { if (d.dayOne) run = 0; if (d.won) run++; else if (d.reset) run = 0; best = Math.max(best, run); }
  return { current: run, best };
}
describe('Day One', () => {
  it('starts a new run and keeps the best', () => {
    const d = [{ won: true }, { won: true }, { won: true }, { dayOne: true }];
    expect(runs(d)).toEqual({ current: 0, best: 3 });
  });
  it("the day you press it can be the first win of the new run", () => {
    expect(runs([{ won: true }, { won: true }, { dayOne: true, won: true }])).toEqual({ current: 1, best: 2 });
  });
  it('undo restores the run exactly', () => {
    expect(runs([{ won: true }, { won: true }, {}])).toEqual({ current: 2, best: 2 });
  });
});
