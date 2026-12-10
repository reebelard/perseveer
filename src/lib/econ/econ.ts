/**
 * Rewards, earned never bought (Phase C). Three currencies: Grit (coins), Shards (from duplicates), Embers (AURA
 * fragments). No real money anywhere, nothing for opening the app or time spent in it.
 *
 * Grit is worked out from your history every time, never stored: ticks (4 each, up to 8 a day), won days, food
 * targets, perfect weeks, streak milestones and chapters. A day changed after it was over (edited) earns nothing new,
 * so correcting a past day never pays. What you spend, open and craft is an append-only log (it syncs and merges).
 */

export const TIERS = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary', 'Mythic', 'Ascendant', 'AURA'] as const;
export const TIER_COLOR = ['#b9b2a6', '#5fc9a8', '#4f8dff', '#a46bff', '#ffb238', '#ff3d55', '#ffe1a6', '#ffffff'];
export const DUP = [5, 10, 25, 75, 250, 800, 2500, 0];
export const CRAFT = [40, 80, 200, 600, 2000, 6400, 20000, Infinity];
export const PRICE = [120, 240, 600, 1500, 4000];
export type Slot = 'scarf' | 'coat' | 'hood' | 'wraps' | 'band' | 'shoes' | 'aura' | 'trail' | 'prop';
export const SLOTS: { k: Slot; name: string }[] = [
  { k: 'scarf', name: 'Scarf' }, { k: 'coat', name: 'Coat' }, { k: 'hood', name: 'Hood' }, { k: 'wraps', name: 'Wraps' }, { k: 'band', name: 'Headband' },
  { k: 'shoes', name: 'Shoes' }, { k: 'aura', name: 'Glow' }, { k: 'trail', name: 'Trail' }, { k: 'prop', name: 'Rooftop' }
];
export interface Item { id: string; name: string; slot: Slot; tier: number; color: string; lore: string; realm?: 'ink' | 'dusk' | 'void' }

const I = (id: string, name: string, slot: Slot, tier: number, color: string, lore: string, realm?: Item['realm']): Item => ({ id, name, slot, tier, color, lore, realm });
/** The first catalogue: 43 items, all of them original. */
export const CATALOG: Item[] = [
  I('wraps-street', 'Street Wraps', 'wraps', 0, '#d8d1c4', 'Wrapped before every session. Unwrapped never.'),
  I('scarf-grey', 'Grey Scarf', 'scarf', 0, '#8d877d', 'It was cold the first morning. It still is.'),
  I('shoes-canvas', 'Canvas Shoes', 'shoes', 0, '#c9c2b4', 'Worn flat on the stairs to the roof.'),
  I('band-black', 'Black Headband', 'band', 0, '#2a2724', 'Keeps the sweat out of your eyes. Nothing else.'),
  I('hood-work', 'Work Hood', 'hood', 0, '#3b3732', 'For mornings that start in the dark.'),
  I('coat-plain', 'Plain Coat', 'coat', 0, '#2e2a26', 'No name on it. Yet.'),
  I('prop-bar', 'Pull-up Bar', 'prop', 0, '#6d675e', 'Two pipes and a bar. Enough.'),
  I('trail-chalk', 'Chalk Dust', 'trail', 0, '#e8e2d6', 'Every landing leaves a little white.'),
  I('aura-ember', 'Steady Ember', 'aura', 0, '#ff9a4a', 'The light you start with.'),
  I('wraps-jade', 'Jade Wraps', 'wraps', 1, '#5fc9a8', 'Green like the first monsoon on the roof.'),
  I('scarf-monsoon', 'Monsoon Scarf', 'scarf', 1, '#3fa6a0', 'Heavy with rain, still moving.'),
  I('shoes-runner', 'Runner Shoes', 'shoes', 1, '#5fc9a8', 'Zone 2 before the city wakes.'),
  I('band-red', 'Red Headband', 'band', 1, '#c43d2a', 'Tied tight on the hard days.'),
  I('hood-rain', 'Rain Hood', 'hood', 1, '#2f5450', 'The rain never asked if you were ready.'),
  I('prop-plant', 'Rooftop Plant', 'prop', 1, '#5fc9a8', 'It grows when your streak grows.'),
  I('prop-speaker', 'Old Speaker', 'prop', 1, '#8a7f6e', 'It pulses with whatever you play.'),
  I('trail-ink', 'Ink Prints', 'trail', 1, '#15120e', 'Footprints that take a while to dry.', 'ink'),
  I('scarf-cobalt', 'Cobalt Scarf', 'scarf', 2, '#4f8dff', 'Blue like the hour before sunrise.'),
  I('coat-night', 'Night Coat', 'coat', 2, '#1d2840', 'Long enough to catch the wind.'),
  I('hood-signal', 'Signal Hood', 'hood', 2, '#3a5fb0', 'Lit by the antenna lights across the city.'),
  I('prop-bag', 'Punching Bag', 'prop', 2, '#6b4a33', 'Hangs from the water tank. Takes everything.'),
  I('trail-ember', 'Ember Steps', 'trail', 2, '#ff8a3d', 'Each step leaves a spark.', 'dusk'),
  I('wraps-steel', 'Steel Wraps', 'wraps', 2, '#8fb4ff', 'Cold to the touch, warm after the first set.'),
  I('aura-cobalt', 'Cold Flame', 'aura', 2, '#4f8dff', 'A blue that burns slower.'),
  I('scarf-violet', 'Violet Scarf', 'scarf', 3, '#a46bff', 'Sheds light like dust in a sunbeam.'),
  I('coat-storm', 'Storm Coat', 'coat', 3, '#3b2a5c', 'The wind argues with it and loses.'),
  I('wraps-rune', 'Ink-Rune Wraps', 'wraps', 3, '#a46bff', 'Marks you drew yourself, one for each comeback.', 'ink'),
  I('prop-sign', 'Neon Sign', 'prop', 3, '#ff5ac8', 'One word, buzzing: ONWARD.'),
  I('trail-crack', 'Void Cracks', 'trail', 3, '#c9b6ff', 'The roof remembers where you landed.', 'void'),
  I('aura-kick', 'Kick Pulse', 'aura', 3, '#a46bff', 'Your aura hits on the kick drum.'),
  I('scarf-ember', 'Ember Scarf', 'scarf', 4, '#ffb238', 'The tail burns and never burns out.'),
  I('coat-gold', 'Gilded Coat', 'coat', 4, '#7a5a1e', 'Earned, so it fits.'),
  I('hood-lion', 'Lion Hood', 'hood', 4, '#a0761f', 'Quiet. Then not.'),
  I('aura-bass', 'Bass Flame', 'aura', 4, '#ffb238', 'A flame that follows the low end.'),
  I('wraps-sigil', 'Sigil Wraps', 'wraps', 5, '#ff3d55', 'A circle turns at your feet when you stand still.'),
  I('scarf-bloodmoon', 'Blood Moon Scarf', 'scarf', 5, '#ff3d55', 'Red like the last light over the Spire.'),
  I('aura-drop', 'Still Until the Drop', 'aura', 5, '#ff3d55', 'Nothing moves. Then the song drops.'),
  I('coat-lastlight', 'Last Light', 'coat', 6, '#ffe1a6', 'Woven from the last hour of a day you didn\'t quit.'),
  I('scarf-dawn', 'Dawnbreaker', 'scarf', 6, '#ffd27a', 'It caught the sunrise and kept it.'),
  I('band-halo', 'Halo Band', 'band', 6, '#ffe1a6', 'Light finds you now.'),
  I('aura-inkborn', 'Inkborn', 'coat', 7, '#15120e', 'A year of wins, drawn in one stroke.', 'ink'),
  I('aura-duskbearer', 'Duskbearer', 'coat', 7, '#ff9a4a', 'A year of wins, carried at sunset.', 'dusk'),
  I('aura-voidwalker', 'Voidwalker', 'coat', 7, '#ece6da', 'A year of wins, where no one is watching.', 'void')
];
export const byId = new Map(CATALOG.map((i) => [i.id, i]));
export const AURA_ITEMS = CATALOG.filter((i) => i.tier === 7);

/* ---------- earning ---------- */
export interface EconDay { date: string; won: boolean; edited?: boolean; ticks: number; macros: boolean }
export interface Earned { grit: number; embers: number; daily: number; chests: number; gifts: { key: string; tier: number; why: string }[]; wonTotal: number }
const STREAK = [[7, 250, 2, 0], [30, 600, 3, 0], [100, 1500, 4, 2], [180, 2500, 5, 3], [365, 5000, 6, 5]] as const; // days, grit, guaranteed tier, embers
const CHAPTER = [[30, 3, 0], [100, 4, 1], [180, 5, 2], [270, 6, 2]] as const; // days won, guaranteed tier, embers
const weekKey = (date: string) => { const [y, m, d] = date.split('-').map(Number), dt = new Date(Date.UTC(y, m - 1, d)); dt.setUTCDate(dt.getUTCDate() - ((dt.getUTCDay() + 6) % 7)); return dt.toISOString().slice(0, 10); };
/** Everything your days have earned, worked out from scratch (days oldest first). Edited days earn nothing new. */
export function earned(days: EconDay[]): Earned {
  let grit = 0, embers = 0, daily = 0, chests = 0, run = 0, won = 0, perfect = 0, runStart = '';
  const gifts: Earned['gifts'] = [], weeks = new Map<string, { n: number; ok: boolean }>();
  for (const d of days) {
    const honest = !d.edited;
    if (honest) { grit += Math.min(8, d.ticks) * 4; if (d.macros) grit += 15; }
    if (d.won) {
      won++; run++; if (run === 1) runStart = d.date;
      if (honest) { grit += 40; daily++; }
      for (const [n, g, tier, e] of STREAK) if (run === n) { grit += g; embers += e; gifts.push({ key: `streak:${n}:${runStart}`, tier, why: `${n} days in a row` }); }
      for (const [n, tier, e] of CHAPTER) if (won === n) { embers += e; gifts.push({ key: `chapter:${n}`, tier, why: `${n} days won` }); }
    } else run = 0;
    const w = weekKey(d.date), cur = weeks.get(w) ?? { n: 0, ok: true }; cur.n++; cur.ok = cur.ok && d.won && honest; weeks.set(w, cur);
  }
  for (const [, w] of weeks) if (w.n === 7 && w.ok) { perfect++; grit += 150; chests++; if (perfect % 4 === 0) embers++; }
  return { grit, embers, daily, chests, gifts, wonTotal: won };
}

/* ---------- packs, odds and pity ---------- */
export type Pack = 'daily' | 'rooftop' | 'void' | 'chest' | 'gift';
/** Odds per item, by tier (Common..Ascendant), in percent: published on every pack. */
export const ODDS: Record<'daily' | 'rooftop' | 'chestBonus', number[]> = {
  daily: [60, 26, 10.5, 3, 0.5, 0, 0],
  rooftop: [52, 27, 13.5, 5.5, 1.6, 0.35, 0.05],
  chestBonus: [0, 0, 70, 24, 5, 1, 0]
};
/** The Void Pack's third slot: Epic or better, or an AURA Ember. */
export const VOID_SLOT = { tiers: [0, 0, 0, 70, 22, 6, 1.5], ember: 0.5 };
export const COST: Record<'rooftop' | 'void', number> = { rooftop: 300, void: 900 };
export const PITY = { epic: 10, legendary: 30, mythic: 80 };
export type Rng = () => number;
const pickTier = (odds: number[], r: number) => { let a = 0; const tot = odds.reduce((x, y) => x + y, 0); for (let i = 0; i < odds.length; i++) { a += odds[i] / tot; if (r < a) return i; } return odds.length - 1; };
/** Raw tiers for one pack (no pity): numbers 0..6, or -1 for an Ember. */
export function rollTiers(pack: Exclude<Pack, 'gift'>, rng: Rng): number[] {
  if (pack === 'daily') return [pickTier(ODDS.daily, rng())];
  if (pack === 'rooftop') return [0, 1, 2].map(() => pickTier(ODDS.rooftop, rng()));
  if (pack === 'chest') return [pickTier(ODDS.rooftop, rng()), pickTier(ODDS.chestBonus, rng())];
  const third = rng() * 100 < VOID_SLOT.ember ? -1 : pickTier(VOID_SLOT.tiers, rng());
  return [pickTier(ODDS.rooftop, rng()), pickTier(ODDS.rooftop, rng()), third];
}
/** Pity, counted over bought packs: an Epic within 10, a Legendary within 30, a Mythic within 80. Raises the best slot. */
export function applyPity(tiers: number[], since: { epic: number; legendary: number; mythic: number }): number[] {
  const out = [...tiers], best = () => out.reduce((b, t, i) => (t > out[b] ? i : b), 0), top = Math.max(...out);
  if (since.mythic + 1 >= PITY.mythic && top < 5) out[best()] = 5;
  else if (since.legendary + 1 >= PITY.legendary && top < 4) out[best()] = 4;
  else if (since.epic + 1 >= PITY.epic && top < 3) out[best()] = 3;
  return out;
}

/* ---------- the log: what was opened, bought, crafted ---------- */
export interface Got { id: string; dup: boolean; shards: number }
export type Event =
  | { id: string; at: number; k: 'open'; pack: Pack; cost: number; got: Got[]; embers?: number; key?: string }
  | { id: string; at: number; k: 'buy'; item: string; cost: number }
  | { id: string; at: number; k: 'craft'; item: string; cost: number }
  | { id: string; at: number; k: 'aura'; item: string; embers: number };
export interface Wallet { grit: number; shards: number; embers: number; owned: Set<string>; dailyLeft: number; chestsLeft: number; gifts: Earned['gifts']; pity: { epic: number; legendary: number; mythic: number } }
export function wallet(e: Earned, log: Event[]): Wallet {
  let grit = e.grit, shards = 0, embers = e.embers, daily = 0, chests = 0;
  const owned = new Set<string>(), claimed = new Set<string>(), pity = { epic: 0, legendary: 0, mythic: 0 };
  for (const ev of [...log].sort((a, b) => a.at - b.at)) {
    if (ev.k === 'open') {
      grit -= ev.cost; embers += ev.embers ?? 0;
      for (const g of ev.got) { if (g.dup) shards += g.shards; else owned.add(g.id); }
      if (ev.pack === 'daily') daily++; if (ev.pack === 'chest') chests++; if (ev.key) claimed.add(ev.key);
      if (ev.pack === 'rooftop' || ev.pack === 'void') {
        const top = Math.max(-1, ...ev.got.map((g) => byId.get(g.id)?.tier ?? 0));
        pity.epic = top >= 3 ? 0 : pity.epic + 1; pity.legendary = top >= 4 ? 0 : pity.legendary + 1; pity.mythic = top >= 5 ? 0 : pity.mythic + 1;
      }
    } else if (ev.k === 'buy') { grit -= ev.cost; owned.add(ev.item); }
    else if (ev.k === 'craft') { shards -= ev.cost; owned.add(ev.item); }
    else if (ev.k === 'aura') { embers -= ev.embers; owned.add(ev.item); }
  }
  return { grit: Math.max(0, grit), shards: Math.max(0, shards), embers: Math.max(0, embers), owned, dailyLeft: Math.max(0, e.daily - daily), chestsLeft: Math.max(0, e.chests - chests), gifts: e.gifts.filter((g) => !claimed.has(g.key)), pity };
}
/** Turn rolled tiers into items: Legendary and up never duplicate until you own the whole tier. */
export function itemsFor(tiers: number[], owned: Set<string>, rng: Rng): { got: Got[]; embers: number } {
  const got: Got[] = [], mine = new Set(owned); let embers = 0;
  for (const t of tiers) {
    if (t < 0) { embers++; continue; }
    const pool = CATALOG.filter((i) => i.tier === t), fresh = pool.filter((i) => !mine.has(i.id));
    const from = t >= 4 && fresh.length ? fresh : pool, it = from[Math.floor(rng() * from.length)];
    const dup = mine.has(it.id); got.push({ id: it.id, dup, shards: dup ? DUP[t] : 0 }); mine.add(it.id);
  }
  return { got, embers };
}
/** Today's rotation: 4 items you can buy with Grit, the same all day, never above Legendary. */
export function rotation(date: string): Item[] {
  let h = 2166136261; for (const c of date) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  const pool = CATALOG.filter((i) => i.tier <= 4), out: Item[] = [];
  while (out.length < 4) { h = Math.imul(h ^ (h >>> 13), 2654435761) >>> 0; const it = pool[h % pool.length]; if (!out.includes(it)) out.push(it); }
  return out.sort((a, b) => a.tier - b.tier);
}
/** AURA: 365 days won and 10 Embers held. Luck can't shorten it. */
export const auraReady = (wonTotal: number, embers: number) => wonTotal >= 365 && embers >= 10;
export const rngCrypto: Rng = () => { const u = new Uint32Array(1); crypto.getRandomValues(u); return u[0] / 4294967296; };
