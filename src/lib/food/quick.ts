/** Food from a phrase, for the command bar: "2 roti" -> the best match and its weight. */
import foodsRaw from './indb.json';
import { index, search, parse, grams, type Food, type Indexed } from './search';
let ix: Indexed[] | null = null;
export function findFood(text: string, own: Food[], recent: Set<string>) {
  const p = parse(text); if (!p.query) return null;
  ix ??= index(foodsRaw as Food[]);
  const hit = search([...index(own), ...ix], p.query, 1, (f) => (f.own ? 0.12 : 0) + (recent.has('indb:' + f.id) ? 0.1 : 0))[0];
  return hit ? { food: hit.food, grams: grams(hit.food, p.qty, p.unit) } : null;
}
