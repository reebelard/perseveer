/**
 * The fixed diet: one day of meals, logged with one tap each. A lean-bulk day for early-morning training:
 * vegetarian plus eggs (at most two whole eggs), low fat but never under ~20% of calories. Values per 100 g come
 * from Aura's own food tables (INDB, IFCT 2017, USDA SR Legacy), so the plan's numbers are the numbers Aura logs.
 * Two are label values, not table values: low-fat paneer (a low-fat paneer label; skimmed-milk paneer is close)
 * and whey isolate (a typical unflavoured isolate; use the tub's label).
 * Totals: ~2,900 kcal, ~164 g protein, ~404 g carbs, ~66 g fat (21%). Change only by the weekly rule (DIET_RULE).
 */
import type { Meal } from '../db';

/** per 100 g: kcal, protein, carbs, fat, and the table it comes from (foodId as Aura logs it) */
const V: Record<string, { id: string; n: string; v: [number, number, number, number] }> = {
  banana: { id: 'indb:ifct:E009', n: 'Banana', v: [110.7, 1.2, 24.9, 0.3] },
  dates: { id: 'indb:ifct:E018', n: 'Dates', v: [310.9, 2.4, 72.7, 0.3] },
  whey: { id: 'diet:whey-isolate', n: 'Whey isolate', v: [367, 83.3, 5, 1.7] },
  skim: { id: 'indb:usda:5724', n: 'Skimmed milk', v: [35, 3.4, 4.9, 0.2] },
  idli: { id: 'indb:ASC144', n: 'Idli', v: [137.5, 4.6, 28.2, 0.3] },
  sambar: { id: 'indb:ASC167', n: 'Sambar', v: [96.9, 3.4, 10.6, 4.4] },
  egg: { id: 'indb:usda:5491', n: 'Boiled egg, whole', v: [143, 12.6, 0.7, 9.5] },
  rice: { id: 'indb:ASC113', n: 'Rice, cooked', v: [117.2, 2.6, 25.7, 0.2] },
  toor: { id: 'indb:usda:1366', n: 'Toor dal (dry weight)', v: [343, 21.7, 62.8, 1.5] },
  soya: { id: 'indb:usda:1410', n: 'Soya chunks (dry weight)', v: [327, 51.5, 33.9, 1.2] },
  beans: { id: 'indb:ifct:D049', n: 'Beans poriyal', v: [24.4, 2.5, 2.7, 0.3] },
  carrot: { id: 'indb:ifct:F002', n: 'Carrot', v: [33.2, 0.9, 5.5, 0.5] },
  curd: { id: 'indb:usda:5814', n: 'Curd (skimmed or toned milk)', v: [63, 5.3, 7.0, 1.6] },
  oil: { id: 'indb:usda:6497', n: 'Groundnut oil (cooking)', v: [884, 0, 0, 100] },
  ghee: { id: 'indb:T506', n: 'Ghee', v: [878, 0.1, 0, 97.6] },
  ragi: { id: 'indb:ifct:A010', n: 'Ragi flour (malt)', v: [320.7, 7.2, 66.8, 1.9] },
  moong: { id: 'indb:usda:1325', n: 'Sprouted moong (dry weight)', v: [347, 23.9, 62.6, 1.2] },
  salad: { id: 'indb:ifct:D043', n: 'Cucumber, tomato, onion, carrot', v: [20, 0.8, 3.4, 0.2] },
  peanut: { id: 'indb:ifct:H012', n: 'Peanuts', v: [520.1, 23.6, 17.3, 39.6] },
  papaya: { id: 'indb:ifct:E049', n: 'Papaya', v: [23.9, 0.4, 4.6, 0.2] },
  atta: { id: 'indb:ifct:A019', n: 'Chapati (atta, dry weight)', v: [320.3, 10.6, 64.2, 1.5] },
  paneer: { id: 'diet:lowfat-paneer', n: 'Low-fat paneer bhurji', v: [173, 24.5, 3.9, 6.5] },
  spinach: { id: 'indb:ifct:C033', n: 'Palak / spinach sabzi', v: [24.4, 2.1, 2.0, 0.6] },
  pomegranate: { id: 'indb:ifct:E055', n: 'Pomegranate', v: [54.7, 1.3, 11.6, 0.1] }
};

export interface DietItem { foodId: string; name: string; grams: number; kcal: number; p: number; c: number; f: number; how: string }
export interface DietMeal { key: string; meal: Meal; time: string; name: string; items: DietItem[] }

const item = (k: keyof typeof V, grams: number, how: string): DietItem => {
  const { id, n, v } = V[k], r = grams / 100;
  return { foodId: id, name: n, grams, kcal: v[0] * r, p: v[1] * r, c: v[2] * r, f: v[3] * r, how };
};

export const DIET: DietMeal[] = [
  { key: 'pre', meal: 'pre', time: '05:30', name: 'Before training', items: [item('banana', 100, '1 medium banana'), item('dates', 16, '2 dates')] },
  { key: 'post', meal: 'post', time: '07:15', name: 'After training', items: [item('whey', 30, '1 scoop whey isolate'), item('skim', 200, '200 ml skimmed milk')] },
  { key: 'breakfast', meal: 'breakfast', time: '08:30', name: 'Breakfast', items: [item('idli', 200, '5 idli'), item('sambar', 200, '1 big katori sambar'), item('egg', 100, '2 whole eggs, boiled')] },
  { key: 'lunch', meal: 'lunch', time: '13:00', name: 'Lunch', items: [
    item('rice', 250, '1¾ cups cooked rice'), item('toor', 40, 'dal fry from 40 g toor dal'), item('soya', 30, 'soya chunk curry from 30 g dry chunks'),
    item('beans', 75, 'beans poriyal'), item('carrot', 75, 'carrot in the poriyal'), item('curd', 150, '1 katori curd'), item('oil', 8, '2 tsp oil across the cooking'), item('ghee', 5, '1 tsp ghee on the rice')] },
  { key: 'snack', meal: 'snacks', time: '16:30', name: 'Evening', items: [
    item('ragi', 30, 'ragi malt: 3 tbsp ragi'), item('skim', 250, '250 ml skimmed milk in the malt'), item('dates', 16, '2 dates to sweeten'),
    item('moong', 30, 'sprouted moong from 30 g dry'), item('salad', 100, 'cucumber, tomato, onion, carrot'), item('peanut', 30, 'a handful of peanuts'), item('papaya', 200, '1 bowl papaya')] },
  { key: 'dinner', meal: 'dinner', time: '20:00', name: 'Dinner', items: [
    item('atta', 90, '3 chapatis'), item('paneer', 80, 'paneer bhurji from 80 g low-fat paneer'), item('spinach', 150, '1 katori palak sabzi'),
    item('oil', 7, '1½ tsp oil across the cooking'), item('pomegranate', 150, '1 cup pomegranate')] }
];

export const sum = (xs: { kcal: number; p: number; c: number; f: number }[]) => xs.reduce((a, x) => ({ kcal: a.kcal + x.kcal, p: a.p + x.p, c: a.c + x.c, f: a.f + x.f }), { kcal: 0, p: 0, c: 0, f: 0 });
export const DIET_TOTALS = sum(DIET.flatMap((m) => m.items));
export const DIET_TARGETS = { kcal: Math.round(DIET_TOTALS.kcal / 10) * 10, p: Math.round(DIET_TOTALS.p), c: Math.round(DIET_TOTALS.c), f: Math.round(DIET_TOTALS.f) };

/** Swaps that keep the day's numbers (within ~5%), for variety without changing the plan. */
export const DIET_SWAPS = [
  'Dal: toor, moong, masoor or rajma, 40 g dry: all within 20 kcal and 2 g protein of each other.',
  'Fruit: papaya, apple, orange or pomegranate, a bowl each: within 40 kcal.',
  'Vegetables: beans, carrot, cabbage, beetroot, bhindi or spinach, a katori each: all light; pick by season.',
  'Pongal for breakfast (190 g) in place of the 5 idli: drop the lunch ghee that day.'
];
/** The only way the plan changes: by the weekly weigh-in average, never by a single day. */
export const DIET_RULE = 'Weigh in each morning, compare weekly averages. Gaining 0.2–0.4 kg a week: keep everything. Less than 0.2 for two weeks: add 150 kcal (1 banana and 10 g peanuts). More than 0.5: take the ghee and 15 g peanuts out.';
