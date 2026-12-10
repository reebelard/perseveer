/**
 * Gentle reminders. At most one evening nudge (only if musts are still open) and one bedtime nudge (only if
 * tomorrow isn't set), each once a day, never in quiet hours, and only while Aura is in the background: if
 * you're looking at Aura, it doesn't interrupt you. The Windows app uses system notifications; the browser,
 * its own where allowed.
 *
 * The Android app: a phone pauses an app in the background, so Aura can't check every minute there. Instead,
 * when Aura goes to the background, the reminders that would be due later today are scheduled with the phone
 * (same rules, same quiet hours), and when Aura comes back they're cancelled.
 */
import { isTauri, isNative } from './platform';
import { getSetting, setSetting } from './db';

export async function canNotify(ask = false): Promise<boolean> {
  try {
    if (isNative()) {
      const { LocalNotifications } = await import('@capacitor/local-notifications');
      if ((await LocalNotifications.checkPermissions()).display === 'granted') return true;
      return ask ? (await LocalNotifications.requestPermissions()).display === 'granted' : false;
    }
    if (isTauri()) {
      const n = await import('@tauri-apps/plugin-notification');
      if (await n.isPermissionGranted()) return true;
      return ask ? (await n.requestPermission()) === 'granted' : false;
    }
    if (!('Notification' in window)) return false;
    if (Notification.permission === 'granted') return true;
    return ask && Notification.permission !== 'denied' ? (await Notification.requestPermission()) === 'granted' : false;
  } catch { return false; }
}
export async function notify(title: string, body: string) {
  if (!(await canNotify())) return;
  try {
    if (isNative()) { const { LocalNotifications } = await import('@capacitor/local-notifications'); await LocalNotifications.schedule({ notifications: [{ id: 1 + (Date.now() % 1e9), title, body }] }); return; }
    if (isTauri()) { (await import('@tauri-apps/plugin-notification')).sendNotification({ title, body }); return; }
    new Notification(title, { body, silent: false });
  } catch { /* no notification is better than an error */ }
}

const mins = (s: string) => { const [h, m] = s.split(':').map(Number); return h * 60 + (m || 0); };
/** Inside quiet hours (which may wrap past midnight)? */
export function quiet(now: number, from: string, to: string) { const a = mins(from), b = mins(to); return a <= b ? now >= a && now < b : now >= a || now < b; }

/** A task (or habit) with its own reminder time, still open today. */
export interface TaskRemind { uid: string; title: string; at: string }
export interface ReminderState { today: string; open: number; won: boolean; tomorrowSealed: boolean; hidden: boolean; tasks?: TaskRemind[];
  r: { evening: boolean; eveningAt: string; bedtime: boolean; bedtimeAt: string; quietFrom: string; quietTo: string } }
/** Which reminder (if any) is due now. Pure, so it can be tested. */
export function due(s: ReminderState, nowMin: number, fired: { evening: boolean; bedtime: boolean }): 'evening' | 'bedtime' | null {
  if (!s.hidden || quiet(nowMin, s.r.quietFrom, s.r.quietTo)) return null;
  if (s.r.bedtime && !fired.bedtime && !s.tomorrowSealed && nowMin >= mins(s.r.bedtimeAt) && nowMin < mins(s.r.bedtimeAt) + 120) return 'bedtime';
  if (s.r.evening && !fired.evening && !s.won && s.open > 0 && nowMin >= mins(s.r.eveningAt) && nowMin < mins(s.r.eveningAt) + 180) return 'evening';
  return null;
}
export const COPY = {
  evening: (n: number) => ({ title: n === 1 ? 'One must still open.' : `${n} musts still open.`, body: "There's still time today." }),
  bedtime: () => ({ title: 'Set tomorrow before you sleep.', body: "It'll be waiting for you in the morning." })
};
/** When each reminder would next be due today (minutes since midnight), or null. Pure, so it can be tested. */
export function ahead(s: ReminderState, nowMin: number, fired: { evening: boolean; bedtime: boolean }): { evening: number | null; bedtime: number | null } {
  const at = (on: boolean, done: boolean, ok: boolean, start: number, span: number) => {
    if (!on || done || !ok || nowMin >= start + span) return null;
    const m = Math.max(start, nowMin + 1); return quiet(m, s.r.quietFrom, s.r.quietTo) ? null : m;
  };
  return { evening: at(s.r.evening, fired.evening, !s.won && s.open > 0, mins(s.r.eveningAt), 180), bedtime: at(s.r.bedtime, fired.bedtime, !s.tomorrowSealed, mins(s.r.bedtimeAt), 120) };
}
/** Task reminders due now: at or past their time (within 2 hours), outside quiet hours, not sent yet. Pure. */
export function tasksDue(list: TaskRemind[], nowMin: number, r: { quietFrom: string; quietTo: string }, fired: Set<string>): TaskRemind[] {
  if (quiet(nowMin, r.quietFrom, r.quietTo)) return [];
  return list.filter((t) => /^\d\d:\d\d$/.test(t.at) && !fired.has(t.uid) && nowMin >= mins(t.at) && nowMin < mins(t.at) + 120);
}
/** A task reminder's notification id: stable per task, in its own range. */
export const taskId = (uid: string) => { let h = 0; for (const c of uid) h = (h * 31 + c.charCodeAt(0)) >>> 0; return 9200 + (h % 700); };
const IDS = { evening: 9101, bedtime: 9102 };
let tasksPlanned: number[] = [];
const planned: { evening?: number; bedtime?: number } = {};
/** Android: schedule today's remaining reminders when Aura goes to the background; cancel them when it's back. */
async function plan(s: ReminderState, d: Date, k: (w: string) => string) {
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  for (const w of ['evening', 'bedtime'] as const) if (planned[w] && Date.now() >= planned[w]!) { await setSetting(k(w), true); delete planned[w]; } // it went off
  await LocalNotifications.cancel({ notifications: [{ id: IDS.evening }, { id: IDS.bedtime }] }).catch(() => {});
  delete planned.evening; delete planned.bedtime;
  if (tasksPlanned.length) await LocalNotifications.cancel({ notifications: tasksPlanned.map((id) => ({ id })) }).catch(() => {});
  tasksPlanned = [];
  if (!s.hidden || !(await canNotify())) return;
  const fired = { evening: await getSetting(k('evening'), false), bedtime: await getSetting(k('bedtime'), false) };
  const due = ahead(s, d.getHours() * 60 + d.getMinutes(), fired), day = new Date(d); day.setHours(0, 0, 0, 0);
  const list = (['evening', 'bedtime'] as const).filter((w) => due[w] != null).map((w) => {
    const when = new Date(day.getTime() + due[w]! * 60000); planned[w] = when.getTime();
    const c = w === 'evening' ? COPY.evening(s.open) : COPY.bedtime();
    return { id: IDS[w], title: c.title, body: c.body, schedule: { at: when, allowWhileIdle: true } };
  });
  // each open task with a time later today, with a Done button
  const nowMin = d.getHours() * 60 + d.getMinutes();
  for (const t of s.tasks ?? []) {
    const m = mins(t.at); if (!(m > nowMin) || quiet(m, s.r.quietFrom, s.r.quietTo)) continue;
    const id = taskId(t.uid); tasksPlanned.push(id);
    list.push({ id, title: t.title, body: `${t.at} · still open`, schedule: { at: new Date(day.getTime() + m * 60000), allowWhileIdle: true }, actionTypeId: 'task', extra: { uid: t.uid } } as (typeof list)[number]);
  }
  if (list.length) await LocalNotifications.schedule({ notifications: list });
}
/**
 * Android: a task's reminder has a Done button. Tapping it opens Aura and ticks the task (with the usual undo).
 * The handler gets the task's uid and the action ('done', or 'tap' for the notification itself).
 */
export async function onTaskAction(f: (uid: string, action: string) => void) {
  if (!isNative()) return;
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    await LocalNotifications.registerActionTypes({ types: [{ id: 'task', actions: [{ id: 'done', title: 'Done' }] }] });
    await LocalNotifications.addListener('localNotificationActionPerformed', (e) => { const uid = (e.notification.extra as { uid?: string } | undefined)?.uid; if (uid) f(uid, e.actionId); });
  } catch { /* without it, the reminder still opens Aura */ }
}
export async function check(s: ReminderState, d = new Date()) {
  const k = (w: string) => `remind:${w}:${s.today}`;
  if (isNative()) { try { await plan(s, d, k); } catch { /* no reminder is better than an error */ } return; }
  const fired = { evening: await getSetting(k('evening'), false), bedtime: await getSetting(k('bedtime'), false) };
  const nowMin = d.getHours() * 60 + d.getMinutes();
  // task reminders (only while Aura is in the background, like the rest)
  if (s.hidden && s.tasks?.length) {
    const sent = new Set<string>(); for (const t of s.tasks) if (await getSetting(k('t:' + t.uid), false)) sent.add(t.uid);
    for (const t of tasksDue(s.tasks, nowMin, s.r, sent)) { await setSetting(k('t:' + t.uid), true); await notify(t.title, `${t.at} · still open`); }
  }
  const w = due(s, nowMin, fired); if (!w) return;
  const c = w === 'evening' ? COPY.evening(s.open) : COPY.bedtime();
  await setSetting(k(w), true); await notify(c.title, c.body);
}
