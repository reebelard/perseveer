/**
 * Forgiving food search for typed Indian food: spelling variants (chapathi/chapati, idly/idli, sambhar/sambar),
 * typos (paner, lemon rise) and local names (rajmah, dahi chawal) all find the right dish.
 */
export interface Food {
  id: string; n: string; a: string[]; u: string; g: number; // name, aliases, serving unit, grams per serving
  k: number; p: number; c: number; f: number;               // per 100 g: kcal, protein, carbs, fat
  src?: string; own?: boolean;
  db?: string;      // where the numbers come from (INDB, IFCT 2017, USDA SR Legacy, Calculated from a recipe, Estimate)
  calc?: number;    // 1 = calculated from a recipe, not measured
  l?: string[];     // local names in Indian languages (IFCT): matched, but ranked below curated names
  est?: number;     // 1 = an estimate (no match was close enough)
}

/** Spellings that still differ after folding but mean the same word: [variant, canonical], as people type them. */
const SAME: [string, string][] = [
  ['parantha', 'paratha'], ['parotta', 'paratha'], ['porotta', 'paratha'], ['khitchdi', 'khichdi'], ['khichri', 'khichdi'], ['kichadi', 'khichdi'],
  ['biryani', 'biriyani'], ['biriani', 'biriyani'], ['panner', 'paneer'], ['omlet', 'omelet'], ['omlette', 'omelet'], ['omelette', 'omelet'],
  ['macroni', 'macaroni'], ['dahl', 'dal'], ['chole', 'chhole'], ['chiken', 'chicken'], ['rosogolla', 'rasgulla'], ['rasogolla', 'rasgulla'],
  ['donut', 'doughnut'], ['coffe', 'coffee'], ['tikki', 'tikki'], ['laddu', 'ladoo'], ['chai', 'chai']
];
let VARIANT: Record<string, string> | null = null;
const variants = () => (VARIANT ??= Object.fromEntries(SAME.map(([a, b]) => [baseFold(a), baseFold(b)])));
const EXACT = 1.15;
const STOP = new Set(['with', 'and', 'the', 'of', 'in', 'ka', 'ki', 'ke', 'aur', 'a', 'an']);

/** Fold spelling variants to one form. */
export const fold = (word: string): string => { const w = baseFold(word); return variants()[w] ?? w; };
function baseFold(word: string): string {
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
  let pp = new Array<number>(n + 1), p = Array.from({ length: n + 1 }, (_, j) => j), c = new Array<number>(n + 1);
  for (let i = 1; i <= m; i++) {
    c[0] = i;
    for (let j = 1; j <= n; j++) {
      c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], pp[j - 2] + 1);
    }
    [pp, p, c] = [p, c, pp];
  }
  return p[n];
}
function tokenScore(q: string, t: string): number {
  if (q === t) return 1;
  if (q[0] !== t[0]) return q.length >= 4 && t.includes(q) ? 0.6 : 0; // typos almost never hit the first letter: skip the costly checks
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
  if (qt.length === ct.length && qt.every((q, i) => q === ct[i])) return EXACT; // exactly a name or alias
  let sum = 0;
  for (const q of qt) { let best = 0; for (const t of ct) best = Math.max(best, tokenScore(q, t)); sum += best; }
  let s = sum / qt.length;
  const head = tokenScore(qt[qt.length - 1], ct[ct.length - 1]) >= 0.8;   // same head word: "moong dal" is a dal, "moong dal kheer" is a kheer
  if (s > 0 && head) s += 0.1;
  if (s > 0 && head && tokenScore(qt[0], ct[0]) >= 0.8) s += 0.04;     // and it leads with what you typed
  s -= 0.025 * Math.max(0, ct.length - qt.length);                           // prefer plain dishes over long variants
  return s;
}

export interface Indexed { food: Food; names: string[][]; raw?: boolean; nl: number /* names before the local ones */ }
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
    names: [tokens(food.src ? food.n.split(',')[0] : food.n), ...(food.src ? [tokens(food.n)] : []), ...food.a.map(tokens), ...(food.l ?? []).map(tokens)],
    raw: !!food.src,
    nl: 1 + (food.src ? 1 : 0) + food.a.length
  }));

/* Candidates: only foods with a word starting with the same two letters as a word you typed (a 10-20x cut). */
const KEYS = new WeakMap<Indexed[], Map<string, Indexed[]>>();
const key2 = (t: string) => t.slice(0, 2);
function candidates(ix: Indexed[], words: string[]): Iterable<Indexed> {
  let m = KEYS.get(ix);
  if (!m) {
    m = new Map();
    for (const it of ix) for (const k of new Set(it.names.flat().map(key2))) { let l = m.get(k); if (!l) m.set(k, (l = [])); l.push(it); }
    KEYS.set(ix, m);
  }
  const set = new Set<Indexed>();
  for (const w of words) for (const it of m.get(key2(w)) ?? []) set.add(it);
  return set;
}

export function search(ix: Indexed[], query: string, limit = 6, boost: (f: Food) => number = () => 0) {
  const qt = tokens(query);
  if (!qt.length) return [];
  const alt = tokens(query.toLowerCase().split(/\s+/).map((w) => SYN[fold(w)] ?? w).join(' '));
  const variants = alt.join(' ') !== qt.join(' ') ? [qt, alt] : [qt];
  const out: { food: Food; score: number }[] = [];
  for (const it of candidates(ix, [...qt, ...alt])) {
    let best = 0;
    let own = false, alias = false, local = false, curated = false;
    const first = it.raw ? 2 : 1; // names from here up to nl are curated aliases
    for (const v of variants) it.names.forEach((n, i) => {
      const sc = phraseScore(v, n);
      // a raw ingredient's first word ("Chicken, whole, raw") is its category, so it counts as less than a curated alias
      if (sc >= EXACT) { if (i === 0 && !it.raw) own = true; else if (i < it.nl) { alias = true; if (i >= first) curated = true; } else local = true; }
      else best = Math.max(best, Math.min(1.1, sc) * (i ? 0.97 : 1) * (it.raw ? 0.93 : 1));
    });
    // an exact name wins outright: its own name, then a curated alias, then an Indian-language name from IFCT
    if (own || alias) best = EXACT + (own ? 0.01 : 0) + (curated ? 0.005 : 0);
    else if (local) best = Math.max(best, 1.12);
    if (best >= 0.45) out.push({ food: it.food, score: best + boost(it.food) });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, limit);
}

/* ---------- one phrase to one food, with how sure the match is ---------- */
export type Confidence = 'high' | 'medium' | 'low';
export interface Match { food: Food; grams: number; score: number; confidence: Confidence; alts: Food[]; parsed: Parsed }
/**
 * The best food for a phrase ("2 rotis", "a bowl of curd"), its weight, and how sure the match is. When nothing is
 * close enough, the answer is an estimate from similar dishes, clearly marked; it is never "no result".
 * `learned` maps a phrase you corrected to the food (and weight) you chose instead.
 */
export function resolve(ix: Indexed[], phrase: string, learned: Record<string, { id: string; g?: number }> = {}, boost?: (f: Food) => number): Match {
  let parsed = parse(phrase);
  // a dish whose name has a number in it ("chicken 65") is that dish, not 65 portions
  if (parsed.qty !== 1 && !parsed.unit && (search(ix, phrase, 1)[0]?.score ?? 0) >= EXACT) parsed = { query: phrase.trim(), qty: 1, unit: null };
  const key = learnKey(parsed.query), mine = learned[key];
  const hits = search(ix, parsed.query, 6, boost);
  if (mine) { const f = ix.find((x) => x.food.id === mine.id)?.food; if (f) return { food: f, grams: mine.g && parsed.qty === 1 && !parsed.unit ? mine.g : grams(f, parsed.qty, parsed.unit), score: 2, confidence: 'high', alts: hits.map((h) => h.food).filter((x) => x.id !== f.id), parsed }; }
  const top = hits[0], cov = top ? coverage(tokens(parsed.query), ix.find((x) => x.food === top.food)!.names) : 0;
  const confidence: Confidence = !top ? 'low' : top.score >= 1.1 || (top.score >= 0.97 && cov >= 0.99) ? 'high' : top.score >= 0.8 && cov >= 0.66 ? 'medium' : 'low';
  // a real food that shares what you typed beats an average: shown as a low-confidence match with its alternatives
  const close = top && (confidence !== 'low' || (top.score >= 0.62 && cov >= 0.5 && headMatch(tokens(parsed.query), ix.find((x) => x.food === top.food)!.names)));
  if (top && close) return { food: top.food, grams: grams(top.food, parsed.qty, parsed.unit), score: top.score, confidence, alts: hits.slice(1).map((h) => h.food), parsed };
  // a known dish with a word we don't know ("prawn biryani", "peri peri fries", "rohu fish"): the dish without that word,
  // shown with low confidence and the alternatives, rather than an average
  const near = nearest(ix, parsed.query, boost);
  if (near) return { food: near.food, grams: grams(near.food, parsed.qty, parsed.unit), score: near.score, confidence: 'low', alts: [...hits.map((h) => h.food), ...near.alts].filter((f) => f.id !== near.food.id).slice(0, 6), parsed };
  const est = estimate(ix, parsed.query);
  return { food: est, grams: grams(est, parsed.qty, parsed.unit), score: top?.score ?? 0, confidence: 'low', alts: hits.map((h) => h.food), parsed };
}
export const learnKey = (q: string) => tokens(q).join(' ');

/**
 * A whole meal typed as one sentence ("2 rotis with dal fry, a bowl of curd and a banana") into its foods.
 * "and" / "with" only split when the words around them aren't one dish ("mac and cheese", "curd rice with pickle").
 */
export function splitMeal(ix: Indexed[], text: string): string[] {
  const bits = text.split(/\s*(,|;|\+|&|\balong with\b|\band\b|\bwith\b|\bplus\b|\baur\b)\s*/i);
  const out: string[] = [bits[0]];
  for (let i = 1; i < bits.length; i += 2) {
    const sep = bits[i], next = bits[i + 1] ?? '', joined = `${out[out.length - 1]} ${sep} ${next}`;
    const soft = /^(and|with|&)$/i.test(sep);
    if (soft && next && (search(ix, parse(joined).query, 1)[0]?.score ?? 0) >= EXACT) out[out.length - 1] = joined;
    else out.push(next);
  }
  return out.map((x) => x.trim()).filter(Boolean);
}
export const resolveMeal = (ix: Indexed[], text: string, learned: Record<string, { id: string; g?: number }> = {}, boost?: (f: Food) => number) =>
  splitMeal(ix, text).map((p) => resolve(ix, p, learned, boost));
/** Words that name a way of cooking, not a food: on their own they say too little ("crab curry" is crab, not any curry). */
const GENERIC = new Set(['fish', 'curry', 'fry', 'masala', 'gravy', 'sabzi', 'sabji', 'subzi', 'salad', 'soup', 'juice', 'chaat', 'dry', 'roast', 'grilled', 'fried', 'bowl', 'plate', 'dish', 'special', 'combo', 'meal']);
/** Of those, the ones that still name a kind of food: as a last resort "fish moilee" is better as a fish dish than an
 * average. A cooking word alone ("zorbo curry" → any curry) never is: that becomes a labelled estimate. */
const FOODWORD = new Set(['fish', 'soup', 'juice', 'salad', 'sabzi', 'sabji', 'subzi', 'chaat']);
/**
 * A dish we know with a word we don't. Drop leading words first, since the dish word usually comes last ("prawn
 * biryani", "peri peri fries"); then any single word ("rohu fish"). A lone cooking word is a last resort.
 */
function nearest(ix: Indexed[], q: string, boost?: (f: Food) => number) {
  const w = q.split(/\s+/).filter(Boolean);
  if (w.length < 2 || w.length > 5) return null;
  const tries: string[] = [];
  for (let i = 1; i < w.length; i++) tries.push(w.slice(i).join(' '));          // tails, longest first
  for (let i = w.length - 1; i >= 0; i--) tries.push(w.filter((_, j) => j !== i).join(' ')); // then one word out
  type Pick = { food: Food; score: number } | null;
  const alts: Food[] = []; let best: Pick = null, fallback: Pick = null;
  for (const t of tries) {
    const h = search(ix, t, 2, boost)[0];
    if (!h || h.score < 0.97) continue;
    alts.push(h.food);
    const vague = t.split(' ').every((x) => GENERIC.has(x));
    if (vague) { if (t.split(' ').some((x) => FOODWORD.has(x))) fallback ??= { food: h.food, score: h.score * 0.8 }; continue; }
    best ??= { food: h.food, score: h.score * 0.8 };
  }
  // only a cooking word matched ("zorbo curry"): an estimate of curries says more than one random curry
  const pick = best ?? fallback;
  return pick && { ...pick, alts };
}
/** Whether the food's name has the dish word you typed ("rice" in "egg fried rice", "dosa" in "set dosa"). */
function headMatch(qt: string[], names: string[][]): boolean {
  const head = qt[qt.length - 1];
  return names.some((n) => n.some((t) => tokenScore(head, t) >= 0.8));
}
/** How much of what you typed the food's name accounts for (0..1). */
function coverage(qt: string[], names: string[][]): number {
  let best = 0;
  for (const n of names) { let hit = 0; for (const q of qt) if (n.some((t) => tokenScore(q, t) >= 0.74)) hit++; best = Math.max(best, qt.length ? hit / qt.length : 0); }
  return best;
}
/* An estimate: the average of similar dishes (by kind), or of all cooked dishes. Always labelled as an estimate. */
const KINDS: [RegExp, string, string, number][] = [
  [/curry|masala|gravy|korma|sabzi|sabji|subji|jhol|kosha|kurma/, 'curries', 'bowl', 200], [/dal|daal|sambar|rasam/, 'dals', 'bowl', 200],
  [/rice|pulao|biryani|biriyani|khichdi|pilaf|risotto/, 'rice dishes', 'plate', 250], [/roti|naan|paratha|kulcha|bread|chapati|thepla|puri|luchi/, 'breads', 'piece', 60],
  [/noodle|ramen|pasta|spaghetti|udon|chowmein|chow mein|lo mein/, 'noodle and pasta dishes', 'plate', 250], [/soup|shorba|broth/, 'soups', 'bowl', 250],
  [/salad|chaat|kosambari/, 'salads', 'bowl', 150], [/sandwich|burger|wrap|roll|sub|toast/, 'sandwiches and burgers', 'piece', 180],
  [/cake|halwa|barfi|burfi|ladoo|laddu|sweet|pitha|kheer|payasam|mithai|dessert/, 'sweets', 'piece', 60],
  [/juice|shake|smoothie|lassi|sharbat|soda|drink/, 'drinks', 'glass', 250], [/tea|chai|coffee/, 'tea and coffee', 'cup', 150],
  [/pakora|pakoda|bhaji|vada|samosa|tikki|cutlet|fritter|bonda/, 'fried snacks', 'piece', 50], [/dosa|idli|uttapam|appam|chilla|cheela|pancake/, 'dosas and pancakes', 'piece', 100],
  [/chicken|mutton|fish|prawn|egg|pork|beef|meat|keema/, 'meat and egg dishes', 'bowl', 180]
];
function estimate(ix: Indexed[], q: string): Food {
  const s = q.toLowerCase(), kind = KINDS.find(([re]) => re.test(s));
  const pool = ix.filter((x) => !x.raw && !x.food.est && !x.food.own && (kind ? kind[0].test(x.food.n.toLowerCase()) : x.food.db === 'INDB'));
  const avg = (k: 'k' | 'p' | 'c' | 'f') => Math.round(pool.reduce((a, x) => a + x.food[k], 0) / Math.max(1, pool.length) * 10) / 10;
  return { id: 'est:' + learnKey(q), n: q.replace(/\b\w/g, (c) => c.toUpperCase()), a: [], u: kind?.[2] ?? 'serving', g: kind?.[3] ?? 200,
    k: avg('k'), p: avg('p'), c: avg('c'), f: avg('f'), est: 1, db: `Estimate: the average of ${pool.length} ${kind ? kind[1] : 'cooked dishes'}` };
}

/* ---------- quantities: "2 roti", "dal 200g", "1/2 bowl rajma", "half plate lemon rice" ---------- */
const WORDNUM: Record<string, number> = { a: 1, an: 1, half: 0.5, quarter: 0.25, one: 1, two: 2, three: 3, four: 4, five: 5, ek: 1, do: 2, teen: 3 };
const UNIT: Record<string, string> = {
  g: 'g', gm: 'g', gms: 'g', gram: 'g', grams: 'g', kg: 'kg', ml: 'ml', l: 'l', litre: 'l', liter: 'l',
  bowl: 'bowl', bowls: 'bowl', katori: 'katori', katoris: 'katori', handful: 'handful', handfuls: 'handful', mug: 'mug', mugs: 'mug', spoon: 'tbsp', spoons: 'tbsp', plate: 'plate', plates: 'plate', cup: 'cup', cups: 'cup',
  glass: 'glass', glasses: 'glass', piece: 'piece', pieces: 'piece', pc: 'piece', pcs: 'piece', slice: 'slice', slices: 'slice',
  tbsp: 'tbsp', tsp: 'tsp', scoop: 'scoop', scoops: 'scoop', serving: 'serving', servings: 'serving', x: 'serving'
};
/** Size words scale the usual serving: "large fries", "small coke". */
const SIZE: Record<string, number> = { small: 0.7, regular: 1, medium: 1, large: 1.4, big: 1.4, jumbo: 1.8, mini: 0.5, half: 0.5, full: 1, double: 2 };
const UNIT_G: Record<string, number> = { katori: 150, handful: 30, mug: 300, bowl: 200, plate: 250, cup: 150, glass: 250, piece: 60, slice: 35, tbsp: 15, tsp: 5, scoop: 30 };

export interface Parsed { query: string; qty: number; unit: string | null }
export function parse(input: string): Parsed {
  let s = ' ' + input.toLowerCase().replace(/(\d)([a-z])/g, '$1 $2') + ' '; // "200g" -> "200 g", "2bowls" -> "2 bowls"
  let qty = 1, unit: string | null = null;
  const num = String.raw`(\d+(?:\.\d+)?|\d+\/\d+|a|an|half|quarter|one|two|three|four|five|ek|do|teen)`;
  const toNum = (t: string) => (t.includes('/') ? +t.split('/')[0] / +t.split('/')[1] : WORDNUM[t] ?? parseFloat(t));
  const unitRe = Object.keys(UNIT).sort((a, b) => b.length - a.length).join('|');
  // a number word needs a space before its unit, so "dog" isn't "do g"
  const m = s.match(new RegExp(String.raw`\s${num}(?:\s+(${unitRe}))?\s`)) ?? s.match(new RegExp(String.raw`\s(?:x)${num}\s`));
  if (m) {
    qty = toNum(m[1]); unit = m[2] ? UNIT[m[2]] : null;
    s = s.replace(m[0], ' ');
  } else {
    const u = s.match(new RegExp(String.raw`\s(${unitRe})\s`));
    if (u && UNIT[u[1]] !== 'serving' && u[1] !== 'x') { unit = UNIT[u[1]]; s = s.replace(u[0], ' '); }
  }
  s = s.replace(/^\s*of\s/, ' ');
  const z = s.match(/\s(small|regular|medium|large|big|jumbo|mini|full|double)(\s+(?:size|sized|portion|plate|serving))?\s/);
  if (z && s.trim() !== z[1]) { qty *= SIZE[z[1]]; s = s.replace(z[0], ' '); }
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
/** The portion as you'll read it: "2 pieces · 72 g", "1 katori · 150 g", "200 g". */
export function portionLabel(food: Food, p: Parsed, g: number): string {
  const n = +p.qty.toFixed(2), w = `${Math.round(g)} g`;
  if (p.unit && ['g', 'ml', 'kg', 'l'].includes(p.unit)) return w;
  const unit = p.unit ?? (food.u === 'g' ? '' : food.u);
  if (!unit) return w;
  const many = n !== 1 && !/s$/.test(unit) ? (/(ch|sh|x)$/.test(unit) ? unit + 'es' : unit + 's') : unit;
  return `${n} ${n === 1 ? unit : many} · ${w}`;
}
