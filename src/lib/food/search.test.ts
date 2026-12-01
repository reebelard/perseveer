import { describe, it, expect } from 'vitest';
import foods from './foods.json';
import { index, search, parse, grams, type Food } from './search';

const ix = index(foods as Food[]);
const top = (q: string) => search(ix, q, 3).map((r) => r.food.n + (r.food.a.length ? ' (' + r.food.a.join(', ') + ')' : ''));

describe('forgiving search', () => {
  const cases: [string, RegExp][] = [
    ['chapathi', /chapati/i], ['roti', /roti/i], ['idly', /^idli/i], ['sambhar', /^sambar/i], ['paner paratha', /paneer paran?tha/i],
    ['rajmah', /rajma/i], ['masala dosai', /masala dosa/i], ['lemon rise', /lemon rice/i], ['curd rice', /curd rice/i],
    ['dahi chawal', /curd rice/i], ['pohaa', /poha/i], ['moong dal', /^(?!.*kheer).*moong/i], ['peanut buter', /peanut butter/i], ['oats', /oats/i], ['curd', /yogurt|curd/i], ['2 ande', /egg/i], ['chicken', /^(?!chicken, whole).*chicken/i]
  ];
  for (const [q, re] of cases) it(`"${q}"`, () => expect(top(q)[0] ?? 'nothing', `top: ${top(q).join(' | ')}`).toMatch(re));
});

describe('quantities', () => {
  it('2 roti', () => expect(parse('2 roti')).toEqual({ query: 'roti', qty: 2, unit: null }));
  it('dal 200g', () => expect(parse('dal 200g')).toEqual({ query: 'dal', qty: 200, unit: 'g' }));
  it('1/2 bowl rajma', () => expect(parse('1/2 bowl rajma')).toEqual({ query: 'rajma', qty: 0.5, unit: 'bowl' }));
  it('half plate lemon rice', () => expect(parse('half plate lemon rice')).toEqual({ query: 'lemon rice', qty: 0.5, unit: 'plate' }));
  it('roti x3', () => expect(parse('roti x3')).toEqual({ query: 'roti', qty: 3, unit: null }));
  it('plain query', () => expect(parse('masala dosa')).toEqual({ query: 'masala dosa', qty: 1, unit: null }));
  it('grams from servings', () => {
    const roti = (foods as Food[]).find((f) => f.n === 'Chapati')!;
    expect(grams(roti, 2, null)).toBe(roti.g * 2);
    expect(grams(roti, 80, 'g')).toBe(80);
  });
});

import { portionLabel, parse as parseQ } from './search';
describe('portion labels', () => {
  const roti = { id: 'r', n: 'Chapati', a: [], u: 'piece', g: 36, k: 300, p: 9, c: 60, f: 3 };
  it('reads like a person would say it', () => {
    expect(portionLabel(roti, parseQ('2 rotis'), 72)).toBe('2 pieces · 72 g');
    expect(portionLabel(roti, parseQ('roti'), 36)).toBe('1 piece · 36 g');
    expect(portionLabel(roti, parseQ('roti 50g'), 50)).toBe('50 g');
    expect(portionLabel({ ...roti, u: 'g' }, parseQ('oats'), 100)).toBe('100 g');
    expect(portionLabel(roti, parseQ('1 katori dal'), 150)).toBe('1 katori · 150 g');
  });
});
