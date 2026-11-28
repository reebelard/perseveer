/**
 * Forgiving food search for typed Indian food: spelling variants (chapathi/chapati, idly/idli, sambhar/sambar),
 * typos (paner, lemon rise) and local names (rajmah, dahi chawal) all find the right dish.
 */
export interface Food {
  id: string; n: string; a: string[]; u: string; g: number; // name, aliases, serving unit, grams per serving
  k: number; p: number; c: number; f: number;               // per 100 g: kcal, protein, carbs, fat
  src?: string; own?: boolean;
}

const STOP = new Set(['with', 'and', 'the', 'of', 'in', 'ka', 'ki', 'ke', 'aur', 'a', 'an']);

/** Fold spelling variants to one form. */
export function fold(word: string): string {
  let w = word.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  w = w.replace(/sh/g, 's').replace(/([bcdgjkpt])h/g, '$1').replace(/w/g, 'v').replace(/z/g, 'j').replace(/q/g, 'k');
  w = w.replace(/ee/g, 'i').replace(/oo/g, 'u').replace(/(.)\1+/g, '$1');
  w = w.replace(/y$/, 'i').replace(/(?<=[a-z]{3})s$/, ''); // idly -> idli, rotis -> roti
  return w;
}
export const tokens = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9À-ɏ ]+/g, ' ').split(/\s+/).filter((t) => t && !STOP.has(t)).map(fold).filter(Boolean);

function osa(a: string, b: string): number {
  const m = a.length, n = b.length;
  if (Math.abs(m - n) > 2) return 3;
  const d: number[][] = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  return d[m][n];
}
function tokenScore(q: string, t: string): number {
  if (q === t) return 1;
  if (q.length >= 2 && t.startsWith(q)) return 0.92 - 0.02 * Math.min(4, t.length - q.length);
  if (q.length >= 4 && t.length >= 4) {
    const e = osa(q, t);
    if (e === 1) return 0.82;
    if (e === 2 && q.length >= 7) return 0.66;
    if (q.length >= 5 && osa(q, t.slice(0, q.length)) === 1) return 0.74; // typo in a prefix
  }
  if (q.length >= 4 && t.includes(q)) return 0.6;
  return 0;
}
function phraseScore(qt: string[], ct: string[]): number {
  if (!ct.length) return 0;
  let sum = 0;
  for (const q of qt) { let best = 0; for (const t of ct) best = Math.max(best, tokenScore(q, t)); sum += best; }
  let s = sum / qt.length;
  const head = tokenScore(qt[qt.length - 1], ct[ct.length - 1]) >= 0.8;   // same head word: "moong dal" is a dal, "moong dal kheer" is a kheer
  if (s > 0 && head) s += 0.1;
  if (s > 0 && head && tokenScore(qt[0], ct[0]) >= 0.8) s += 0.04;     // and it leads with what you typed
  s -= 0.025 * Math.max(0, ct.length - qt.length);                           // prefer plain dishes over long variants
  return s;
}

export interface Indexed { food: Food; names: string[][]; raw?: boolean }
/** Everyday Hindi / Indian-English words to the names used in the data. */
const SYN: Record<string, string> = {
  curd: 'yogurt', dahi: 'yogurt', anda: 'egg', ande: 'egg', dudh: 'milk', aloo: 'potato', alu: 'potato', matar: 'peas',
  palak: 'spinach', chana: 'chickpea', chawal: 'rice', bhat: 'rice', sabji: 'vegetable', subji: 'vegetable', murg: 'chicken', mutton: 'lamb',
  kela: 'banana', seb: 'apple', mungfali: 'peanut', badam: 'almond', atta: 'wheat flour', besan: 'gram flour'
};
export const index = (foods: Food[]): Indexed[] =>
  foods.map((food) => ({
    food,
    // raw ingredients ("Bananas, raw, flesh only…") also match by their short name so they aren't buried under dishes
    names: [tokens(food.src ? food.n.split(',')[0] : food.n), ...(food.src ? [tokens(food.n)] : []), ...food.a.map(tokens)],
    raw: !!food.src
  }));

export function search(ix: Indexed[], query: string, limit = 6, boost: (f: Food) => number = () => 0) {
  const qt = tokens(query);
  if (!qt.length) return [];
  const alt = tokens(query.toLowerCase().split(/\s+/).map((w) => SYN[fold(w)] ?? w).join(' '));
  const variants = alt.join(' ') !== qt.join(' ') ? [qt, alt] : [qt];
  const out: { food: Food; score: number }[] = [];
  for (const it of ix) {
    let best = 0;
    for (const v of variants) it.names.forEach((n, i) => (best = Math.max(best, phraseScore(v, n) * (i ? 0.97 : 1) * (it.raw ? 0.93 : 1))));
    if (best >= 0.45) out.push({ food: it.food, score: best + boost(it.food) });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, limit);
}

/* ---------- quantities: "2 roti", "dal 200g", "1/2 bowl rajma", "half plate lemon rice" ---------- */
const WORDNUM: Record<string, number> = { half: 0.5, quarter: 0.25, one: 1, two: 2, three: 3, four: 4, five: 5, ek: 1, do: 2, teen: 3 };
const UNIT: Record<string, string> = {
  g: 'g', gm: 'g', gms: 'g', gram: 'g', grams: 'g', kg: 'kg', ml: 'ml', l: 'l', litre: 'l', liter: 'l',
  bowl: 'bowl', bowls: 'bowl', katori: 'bowl', katoris: 'bowl', plate: 'plate', plates: 'plate', cup: 'cup', cups: 'cup',
  glass: 'glass', glasses: 'glass', piece: 'piece', pieces: 'piece', pc: 'piece', pcs: 'piece', slice: 'slice', slices: 'slice',
  tbsp: 'tbsp', tsp: 'tsp', scoop: 'scoop', scoops: 'scoop', serving: 'serving', servings: 'serving', x: 'serving'
};
const UNIT_G: Record<string, number> = { bowl: 200, plate: 250, cup: 150, glass: 250, piece: 60, slice: 35, tbsp: 15, tsp: 5, scoop: 30 };

export interface Parsed { query: string; qty: number; unit: string | null }
export function parse(input: string): Parsed {
  let s = ' ' + input.toLowerCase().replace(/(\d)\s*(g|gm|gms|kg|ml|l)\b/g, '$1 $2') + ' ';
  let qty = 1, unit: string | null = null;
  const num = String.raw`(\d+(?:\.\d+)?|\d+\/\d+|half|quarter|one|two|three|four|five|ek|do|teen)`;
  const toNum = (t: string) => (t.includes('/') ? +t.split('/')[0] / +t.split('/')[1] : WORDNUM[t] ?? parseFloat(t));
  const unitRe = Object.keys(UNIT).sort((a, b) => b.length - a.length).join('|');
  const m = s.match(new RegExp(String.raw`\s${num}\s*(${unitRe})?\s`)) ?? s.match(new RegExp(String.raw`\s(?:x)${num}\s`));
  if (m) {
    qty = toNum(m[1]); unit = m[2] ? UNIT[m[2]] : null;
    s = s.replace(m[0], ' ');
  } else {
    const u = s.match(new RegExp(String.raw`\s(${unitRe})\s`));
    if (u && UNIT[u[1]] !== 'serving' && u[1] !== 'x') { unit = UNIT[u[1]]; s = s.replace(u[0], ' '); }
  }
  return { query: s.trim().replace(/\s+/g, ' '), qty: qty > 0 ? qty : 1, unit };
}

/** Grams eaten for a parsed amount of a food. */
export function grams(food: Food, qty: number, unit: string | null): number {
  if (unit === 'g' || unit === 'ml') return qty;
  if (unit === 'kg' || unit === 'l') return qty * 1000;
  if (!unit || unit === 'serving' || unit === food.u || (food.u.includes(unit))) return qty * food.g;
  return qty * (UNIT_G[unit] ?? food.g);
}
export function macros(food: Food, g: number) {
  const r = g / 100;
  return { kcal: food.k * r, p: food.p * r, c: food.c * r, f: food.f * r };
}
export function servingLabel(food: Food) {
  return food.u === 'g' ? '100 g' : `1 ${food.u} · ${food.g} g`;
}
