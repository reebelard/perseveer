/**
 * Gentle reminders. At most one evening nudge (only if musts are still open) and one bedtime nudge (only if
 * tomorrow isn't set), each once a day, never in quiet hours, and only while Aura is running in the
 * background: if you're looking at Aura, it doesn't interrupt you. The Windows app uses system
 * notifications; elsewhere, the browser's, where allowed.
 */
import { isTauri } from './platform';
import { getSetting, setSetting } from './db';

export async function canNotify(ask = false): Promise<boolean> {
  try {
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
    if (isTauri()) { (await import('@tauri-apps/plugin-notification')).sendNotification({ title, body }); return; }
    new Notification(title, { body, silent: false });
  } catch { /* no notification is better than an error */ }
}

const mins = (s: string) => { const [h, m] = s.split(':').map(Number); return h * 60 + (m || 0); };
/** Inside quiet hours (which may wrap past midnight)? */
export function quiet(now: number, from: string, to: string) { const a = mins(from), b = mins(to); return a <= b ? now >= a && now < b : now >= a || now < b; }

export interface ReminderState { today: string; open: number; won: boolean; tomorrowSealed: boolean; hidden: boolean;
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
export async function check(s: ReminderState, d = new Date()) {
  const k = (w: string) => `remind:${w}:${s.today}`;
  const fired = { evening: await getSetting(k('evening'), false), bedtime: await getSetting(k('bedtime'), false) };
  const w = due(s, d.getHours() * 60 + d.getMinutes(), fired); if (!w) return;
  const c = w === 'evening' ? COPY.evening(s.open) : COPY.bedtime();
  await setSetting(k(w), true); await notify(c.title, c.body);
}
