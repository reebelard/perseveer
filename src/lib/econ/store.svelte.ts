/**
 * The economy on this device: earnings worked out from your history, plus the log of what you opened, bought,
 * crafted and unlocked (it syncs; two devices' logs are joined). Equipped items per slot.
 */
import { app } from '../state.svelte';
import { getSetting, setSetting } from '../db';
import { earned, wallet, rollTiers, applyPity, itemsFor, auraReady, rngCrypto, byId, CRAFT, PRICE, COST, rotation, type Earned, type Event, type Pack, type Slot, type Item, type Got } from './econ';

const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const EMPTY: Earned = { grit: 0, embers: 0, daily: 0, chests: 0, gifts: [], wonTotal: 0 };

class Econ {
  log = $state<Event[]>([]);
  equip = $state<Partial<Record<Slot, string>>>({});
  earned = $state<Earned>(EMPTY);
  /** an item shown on him before buying (the shop's Try on) */
  trying = $state<Item | null>(null);
  /** days won this month: the line every pack carries about real progress */
  monthWon = $state(0);
  wallet = $derived(wallet(this.earned, this.log));
  today = $derived(rotation(app.today));
  async load() {
    this.log = await getSetting<Event[]>('econ:log', []); this.equip = await getSetting<Partial<Record<Slot, string>>>('econ:equip', {});
    await this.refresh();
  }
  /** Earnings from history: won days, ticks (edited days don't pay), food targets, weeks, streaks, chapters. */
  async refresh() {
    const h = await app.history(), t = app.targets, m = app.today.slice(0, 7);
    this.monthWon = h.days.filter((d) => d.status === 'won' && d.date.startsWith(m)).length;
    this.earned = earned(h.days.filter((d) => d.status !== 'empty' || d.mustsDone + d.extrasDone > 0).map((d) => ({
      date: d.date, won: d.status === 'won', edited: d.edited, ticks: d.mustsDone + d.extrasDone,
      macros: !!t && d.p >= t.p && d.kcal >= t.kcal * 0.9 && d.kcal <= t.kcal * 1.1
    })));
  }
  private async save() { await setSetting('econ:log', $state.snapshot(this.log)); }
  /** Open a pack. Returns what came out (for the reveal), or null if it isn't affordable or available. */
  async open(pack: Pack, giftKey?: string): Promise<{ got: Got[]; embers: number; pack: Pack } | null> {
    const w = this.wallet;
    if (pack === 'rooftop' || pack === 'void') { if (w.grit < COST[pack]) return null; }
    else if (pack === 'daily') { if (w.dailyLeft < 1) return null; }
    else if (pack === 'chest') { if (w.chestsLeft < 1) return null; }
    let tiers: number[];
    if (pack === 'gift') { const g = w.gifts.find((x) => x.key === giftKey); if (!g) return null; tiers = [g.tier]; }
    else { tiers = rollTiers(pack, rngCrypto); if (pack === 'rooftop' || pack === 'void') tiers = applyPity(tiers, w.pity); }
    const r = itemsFor(tiers, w.owned, rngCrypto);
    const ev: Event = { id: uid(), at: Date.now(), k: 'open', pack, cost: pack === 'rooftop' || pack === 'void' ? COST[pack] : 0, got: r.got, embers: r.embers || undefined, key: giftKey };
    this.log = [...this.log, ev]; await this.save();
    return { got: r.got, embers: r.embers, pack };
  }
  /** Open several earned packs at once (Daily Packs piling up after time away); one reveal for all of them. */
  async openMany(pack: 'daily' | 'chest', n: number) {
    const got: Got[] = []; let embers = 0;
    for (let i = 0; i < n; i++) { const r = await this.open(pack); if (!r) break; got.push(...r.got); embers += r.embers; }
    return got.length || embers ? { got, embers, pack: pack as Pack } : null;
  }
  async buy(it: Item) { if (it.tier > 4 || this.wallet.owned.has(it.id) || this.wallet.grit < PRICE[it.tier]) return false; this.log = [...this.log, { id: uid(), at: Date.now(), k: 'buy', item: it.id, cost: PRICE[it.tier] }]; await this.save(); return true; }
  async craft(it: Item) { if (it.tier > 6 || this.wallet.owned.has(it.id) || this.wallet.shards < CRAFT[it.tier]) return false; this.log = [...this.log, { id: uid(), at: Date.now(), k: 'craft', item: it.id, cost: CRAFT[it.tier] }]; await this.save(); return true; }
  /** AURA: earned with a year of wins and 10 Embers; the Embers are spent, the year is not. */
  async unlockAura(it: Item) { if (it.tier !== 7 || this.wallet.owned.has(it.id) || !auraReady(this.earned.wonTotal, this.wallet.embers)) return false; this.log = [...this.log, { id: uid(), at: Date.now(), k: 'aura', item: it.id, embers: 10 }]; await this.save(); return true; }
  async wear(slot: Slot, id: string | null) { const e = { ...this.equip }; if (id) e[slot] = id; else delete e[slot]; this.equip = e; await setSetting('econ:equip', $state.snapshot(e)); }
  /** What he wears now (with an item being tried on in its slot). */
  look() { const out: Partial<Record<Slot, Item>> = {}; for (const [k, v] of Object.entries(this.equip)) { const it = byId.get(v!); if (it && this.wallet.owned.has(it.id)) out[k as Slot] = it; } if (this.trying) out[this.trying.slot] = this.trying; return out; }
}
export const econ = new Econ();
