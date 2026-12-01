/**
 * The food list, loaded once in the background (it's ~1.3 MB, so it never sits in the first screen's bundle), plus
 * what you've taught it: when you pick something other than the first match, that phrase means that food from now on.
 * Everything is on the device: works offline, nothing is sent anywhere unless you ask for a Claude estimate.
 */
import { getSetting, setSetting } from '../db';
import { index, resolveMeal, learnKey, type Food, type Indexed, type Match } from './search';

let ix: Indexed[] | null = null;
let loading: Promise<Indexed[]> | null = null;
export const ready = () => !!ix;
/** Start loading the list (call when the app is idle or the field gets focus). */
export function load(): Promise<Indexed[]> {
  return (loading ??= import('./foods.json').then((m) => (ix = index(m.default as Food[]))));
}

type Learned = Record<string, { id: string; g?: number }>;
let learned: Learned | null = null;
async function memory(): Promise<Learned> { return (learned ??= await getSetting<Learned>('foodLearn', {})); }

/** Remember that this phrase means this food (and, if you changed it, this portion). */
export async function learn(phrase: string, food: Food, grams?: number) {
  const m = await memory(), k = learnKey(phrase);
  if (!k || food.est) return;
  m[k] = { id: food.id, ...(grams ? { g: Math.round(grams) } : {}) };
  await setSetting('foodLearn', m);
}
export async function forget(phrase: string) { const m = await memory(); delete m[learnKey(phrase)]; await setSetting('foodLearn', m); }

/* your foods + the list, rebuilt only when your foods change (search keeps an index per list, so a new array
   on every keystroke would rebuild it every time) */
let combo: { key: string; ix: Indexed[] } | null = null;
function withOwn(own: Food[], base: Indexed[]): Indexed[] {
  const key = own.map((f) => `${f.id}:${f.k}:${f.n}`).join('|');
  if (combo?.key !== key || combo.ix.length !== base.length + own.length) combo = { key, ix: [...index(own), ...base] };
  return combo.ix;
}
/**
 * A typed line to matches, one per food ("2 rotis with dal fry, a bowl of curd and a banana" is three).
 * Your own foods come first, then foods you log often or recently.
 */
export async function resolveText(text: string, own: Food[], recent: Set<string>): Promise<Match[]> {
  const all = withOwn(own, await load());
  const mem = await memory();
  return resolveMeal(all, text, mem, (f) => (f.own ? 0.12 : 0) + (recent.has('indb:' + f.id) ? 0.08 : 0));
}
/** The same, without waiting: [] until the list has loaded. */
export function resolveNow(text: string, own: Food[], recent: Set<string>): Match[] {
  if (!ix) return [];
  return resolveMeal(withOwn(own, ix), text, learned ?? {}, (f) => (f.own ? 0.12 : 0) + (recent.has('indb:' + f.id) ? 0.08 : 0));
}
export const warm = () => { void load(); void memory(); };

/** Where a food's numbers come from, in a few words. */
export function sourceOf(f: Food): string {
  if (f.own) return 'Your food';
  if (f.est) return f.db ?? 'Estimate';
  if (f.calc) return 'Calculated from a recipe';
  return f.db === 'INDB' || !f.db ? 'Indian Nutrient Databank' : f.db;
}

/**
 * A Claude estimate for a food the list doesn't have. Only with your own API key (Settings), only when you tap it,
 * and always shown as an estimate. Returns per-100 g values and a usual serving.
 */
export async function claudeEstimate(name: string, key: string, fetcher: typeof fetch = fetch): Promise<Food> {
  const res = await fetcher('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
    body: JSON.stringify({
      model: 'claude-haiku-5-5', max_tokens: 200,
      system: 'You estimate nutrition for a food tracker. Reply with JSON only: {"name": string, "unit": string, "grams": number, "kcal": number, "protein": number, "carbs": number, "fat": number} where unit/grams is one usual serving and kcal/protein/carbs/fat are per 100 g as eaten. Indian portions when the food is Indian.',
      messages: [{ role: 'user', content: name }]
    })
  });
  if (!res.ok) throw new Error(res.status === 401 ? 'That API key was refused.' : `Claude didn't answer (${res.status}).`);
  const body = await res.json();
  const text: string = body?.content?.[0]?.text ?? '';
  const j = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
  const num = (v: unknown) => (typeof v === 'number' && isFinite(v) && v >= 0 ? v : 0);
  if (!num(j.kcal) || num(j.kcal) > 900) throw new Error("Claude's estimate didn't look right.");
  return { id: 'claude:' + learnKey(name), n: String(j.name || name).slice(0, 60), a: [], u: String(j.unit || 'serving').slice(0, 20), g: num(j.grams) || 100,
    k: num(j.kcal), p: num(j.protein), c: num(j.carbs), f: num(j.fat), est: 1, db: 'Claude estimate' };
}
