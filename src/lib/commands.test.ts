import { describe, it, expect } from 'vitest';
import { interpret, matchTask, splitFoods } from './commands';
describe('command bar', () => {
  it('logs several foods in one line', () => {
    expect(interpret('log 2 rotis and dal')).toEqual({ kind: 'log', items: ['2 rotis', 'dal'], text: '2 rotis and dal' });
    expect(splitFoods('poha, chai + 1 banana')).toEqual(['poha', 'chai', '1 banana']);
  });
  it('completes, undoes and adds tasks', () => {
    expect(interpret('complete reading')).toEqual({ kind: 'done', task: 'reading' });
    expect(interpret('Done run.')).toEqual({ kind: 'done', task: 'run' });
    expect(interpret('undo push day')).toEqual({ kind: 'undo', task: 'push day' });
    expect(interpret('add extra Stretch 10 min')).toEqual({ kind: 'add', title: 'Stretch 10 min', extra: true, tomorrow: false });
    expect(interpret('add Run 5 km tomorrow')).toEqual({ kind: 'add', title: 'Run 5 km', extra: false, tomorrow: true });
  });
  it('music, focus and opening things', () => {
    expect(interpret('play next song').kind).toBe('song');
    expect(interpret('next')).toEqual({ kind: 'song', to: 'next' });
    expect(interpret('pause music')).toEqual({ kind: 'song', to: 'pause' });
    expect(interpret('focus 50')).toEqual({ kind: 'focus', minutes: 50 });
    expect(interpret('deep work 1.5 hours')).toEqual({ kind: 'focus', minutes: 90 });
    expect(interpret('deep work')).toEqual({ kind: 'focus', minutes: 90 });
    expect(interpret('set tomorrow')).toEqual({ kind: 'open', what: 'seal' });
    expect(interpret('open wall')).toEqual({ kind: 'open', what: 'wall' });
    expect(interpret('weekly review')).toEqual({ kind: 'open', what: 'review' });
    expect(interpret('hello there').kind).toBe('none');
  });
  it('finds the task you meant', () => {
    const ts = [{ title: 'Run 5 km' }, { title: 'Read 20 pages' }, { title: 'Push day' }];
    expect(matchTask(ts, 'reading')?.title).toBe('Read 20 pages');
    expect(matchTask(ts, 'run')?.title).toBe('Run 5 km');
    expect(matchTask(ts, 'push')?.title).toBe('Push day');
    expect(matchTask(ts, 'zzz')).toBe(null);
  });
});
