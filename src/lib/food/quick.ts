/** Food from a phrase, for the command bar: "2 roti" -> the best match and its weight (from the full list). */
import type { Food } from './search';
import { resolveText } from './store';
export async function findFood(text: string, own: Food[], recent: Set<string>) {
  const m = (await resolveText(text, own, recent))[0];
  return m ? { food: m.food, grams: m.grams } : null;
}
