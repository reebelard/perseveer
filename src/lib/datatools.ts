/**
 * Your data, out and gone: every log as spreadsheets (CSV files in one zip, readable in Excel or Sheets), and
 * deleting everything on this device. Deleting never touches the encrypted sync copy on the server: this device
 * just stops syncing first, so the other devices keep their data.
 */
import Dexie from 'dexie';
import { db, getSetting, type Day } from './db';
import { csv, zip, trend, type Lift } from './body';
import { describe, streak, type Routine } from './routines';
import { dayKey } from './time';
import { isTauri, listData, removeData } from './platform';

/** Local date and time, as a spreadsheet reads it: 2026-12-11 07:30:00 */
const iso = (t?: number) => { if (!t) return ''; const d = new Date(t), p = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; };
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export async function exportCsv(): Promise<Blob> {
  const [tasks, days, entries] = await Promise.all([db.tasks.orderBy('date').toArray(), db.days.toArray(), db.entries.orderBy('at').toArray()]);
  const routines = await getSetting<Routine[]>('routines', []), today = dayKey();
  days.sort((a, b) => (a.date < b.date ? -1 : 1));
  const name = new Map(routines.map((r) => [r.id, r.title]));
  const files = [
    { name: 'tasks.csv', text: csv([['date', 'title', 'kind', 'done', 'done_at', 'amount_done', 'amount_target', 'unit', 'habit', 'note', 'reminder', 'edited_at'],
      ...tasks.map((t) => [t.date, t.title, t.kind, t.done, iso(t.doneAt), t.got, t.target, t.unit, t.routine ? name.get(t.routine) ?? t.routine : '', t.note, t.at, iso(t.edited)])]) },
    { name: 'days.csv', text: csv([['date', 'won', 'won_at', 'sealed_at', 'day_one', 'missed_day', 'edited_at', 'water_ml', 'weight_kg'],
      ...days.map((d: Day) => [d.date, !!d.wonAt, iso(d.wonAt), iso(d.sealedAt), !!d.dayOne, d.missDecision ?? '', iso(d.editedAt), d.water, d.weight])]) },
    { name: 'food.csv', text: csv([['date', 'time', 'meal', 'food', 'grams', 'kcal', 'protein_g', 'carbs_g', 'fat_g'],
      ...entries.map((e) => [e.date, iso(e.at).slice(11, 16), e.meal ?? '', e.name, e.grams, Math.round(e.kcal), +e.p.toFixed(1), +e.c.toFixed(1), +e.f.toFixed(1)])]) },
    { name: 'strength.csv', text: csv([['date', 'exercise', 'set', 'reps', 'kg', 'seconds', 'logged_at'],
      ...days.flatMap((d) => (d.lifts ?? []).flatMap((l: Lift) => l.sets.map((s, i) => [d.date, l.ex, i + 1, s.reps, s.kg, s.secs, iso(s.at)])))]) },
    { name: 'weight.csv', text: (() => { const pts = days.filter((d) => d.weight != null).map((d) => ({ date: d.date, kg: d.weight! })), tr = trend(pts);
      return csv([['date', 'kg', 'trend_kg'], ...pts.map((p, i) => [p.date, p.kg, +tr[i].kg.toFixed(2)])]); })() },
    { name: 'habits.csv', text: csv([['habit', 'kind', 'repeats', 'type', 'target', 'unit', 'rest_days', 'since', 'paused_since', 'reminder', 'streak', 'best'],
      ...routines.map((r) => { const s = streak(r, today, tasks); return [r.title, r.kind, describe(r), r.type, r.target, r.unit, r.rest.map((d) => DAY[d]).join(' '), r.from, r.paused ?? '', r.at, `${s.current} ${s.unit}`, `${s.best} ${s.unit}`]; })]) }
  ];
  return new Blob([zip(files) as BlobPart], { type: 'application/zip' });
}

/** Delete every log, song, picture and setting on this device (and Aura's own backup folder on Windows), then restart. */
export async function deleteEverything() {
  try { const { sync, turnOff } = await import('./sync/sync.svelte'); if (sync.on) await turnOff(); } catch { /* not set up */ }
  if (isTauri()) for (const dir of ['media/songs', 'media/pictures', 'backups']) for (const n of await listData(dir).catch(() => [] as string[])) await removeData(`${dir}/${n}`).catch(() => {});
  const name = db.name; db.close(); await Dexie.delete(name);
  try { localStorage.clear(); sessionStorage.clear(); } catch { /* fine */ }
}
