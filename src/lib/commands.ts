/**
 * The command bar's language. Plain phrases in, one intent out; nothing here touches the app, so it's easy
 * to test. Examples: "log 2 rotis and dal", "complete reading", "add extra stretch", "play next song",
 * "focus 50", "set tomorrow", "open wall".
 */
export type Intent =
  | { kind: 'log'; items: string[]; text: string }
  | { kind: 'done'; task: string } | { kind: 'undo'; task: string }
  | { kind: 'add'; title: string; extra: boolean; tomorrow: boolean }
  | { kind: 'song'; to: 'next' | 'prev' | 'play' | 'pause' }
  | { kind: 'focus'; minutes: number } | { kind: 'focusEnd' }
  | { kind: 'open'; what: 'food' | 'days' | 'day' | 'wall' | 'admire' | 'music' | 'settings' | 'seal' | 'review' }
  | { kind: 'replay' }
  | { kind: 'none' };

const strip = (s: string) => s.trim().replace(/[.!]+$/, '').trim();
/** "2 rotis and dal, 1 banana" -> ["2 rotis", "dal", "1 banana"] */
export const splitFoods = (s: string) => s.split(/\s*(?:,|\+|&|\band\b|\bwith\b|\bplus\b)\s*/i).map(strip).filter(Boolean);

export function interpret(raw: string): Intent {
  const s = strip(raw).toLowerCase().replace(/\s+/g, ' ');
  if (!s) return { kind: 'none' };
  let m: RegExpMatchArray | null;
  if ((m = s.match(/^(?:log|ate|had|eat)\s+(.+)$/))) return { kind: 'log', items: splitFoods(m[1]), text: m[1] };
  if ((m = s.match(/^(?:complete|completed|done|did|finish|finished|tick|check)\s+(.+)$/))) return { kind: 'done', task: m[1] };
  if ((m = s.match(/^(?:undo|untick|uncheck|not done)\s+(.+)$/))) return { kind: 'undo', task: m[1] };
  if ((m = s.match(/^(?:add|new)\s+(?:(extra|must)\s+)?(?:task\s+)?(.+?)(\s+(?:for\s+)?tomorrow)?$/))) {
    const title = strip(raw).replace(/^(?:add|new)\s+(?:(?:extra|must)\s+)?(?:task\s+)?/i, '').replace(/\s+(?:for\s+)?tomorrow$/i, '');
    return { kind: 'add', title, extra: m[1] === 'extra', tomorrow: !!m[3] };
  }
  if (/^(?:play\s+)?next(?:\s+song|\s+track)?$|^skip(?:\s+song)?$/.test(s)) return { kind: 'song', to: 'next' };
  if (/^(?:play\s+)?(?:previous|prev|last)(?:\s+song|\s+track)?$/.test(s)) return { kind: 'song', to: 'prev' };
  if (/^(?:pause|stop)(?:\s+(?:the\s+)?(?:music|song))?$/.test(s)) return { kind: 'song', to: 'pause' };
  if (/^(?:play|resume)(?:\s+(?:the\s+)?(?:music|song))?$/.test(s)) return { kind: 'song', to: 'play' };
  if (/^(?:end|stop|finish)\s+(?:focus|deep work)$/.test(s)) return { kind: 'focusEnd' };
  if ((m = s.match(/^(?:focus|deep work|deep)(?:\s+(?:for\s+)?(\d{1,3})\s*(?:m|min|mins|minutes)?|\s+(\d(?:\.\d)?)\s*(?:h|hr|hrs|hours?))?$/))) {
    const min = m[1] ? +m[1] : m[2] ? Math.round(+m[2] * 60) : 90;
    return { kind: 'focus', minutes: Math.max(5, Math.min(240, min)) };
  }
  if (/^(?:set tomorrow|seal(?: the day)?|tomorrow|plan tomorrow)$/.test(s)) return { kind: 'open', what: 'seal' };
  if (/^replay(?: today| the cinematic)?$/.test(s)) return { kind: 'replay' };
  if ((m = s.match(/^(?:open|show|go to)?\s*(food|days|day|today|wall|admire|music|songs|settings|review|week|weekly review)$/))) {
    const w = m[1];
    return { kind: 'open', what: w === 'today' ? 'day' : w === 'songs' ? 'music' : w === 'week' || w === 'weekly review' ? 'review' : (w as 'food') };
  }
  return { kind: 'none' };
}

/** Closest task to what was typed: whole words first, then a shared prefix, then letters in order. */
export function matchTask<T extends { title: string }>(tasks: T[], q: string): T | null {
  const qq = q.toLowerCase().trim(); if (!qq) return null;
  const score = (t: T) => {
    const title = t.title.toLowerCase();
    if (title === qq) return 100;
    if (title.includes(qq)) return 80 - (title.length - qq.length) * 0.1;
    const words = qq.split(' ').filter((w) => w.length > 2);
    // a shared stem counts: "reading" finds "Read 20 pages", "runs" finds "Run 5 km"
    const shared = (a: string, b: string) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return i; };
    const hits = words.filter((w) => title.split(/\W+/).some((tw) => tw.length >= 3 && shared(w, tw) >= Math.min(4, tw.length))).length;
    if (hits) return 40 + hits * 10;
    let i = 0; for (const ch of title) if (ch === qq[i]) i++;
    return i === qq.length ? 20 : 0;
  };
  let best: T | null = null, bs = 0;
  for (const t of tasks) { const s = score(t); if (s > bs) { bs = s; best = t; } }
  return best;
}

/** What the bar offers while you type: examples that match the start of your text. */
export const EXAMPLES = ['log 2 roti and dal', 'complete ', 'add extra ', 'next song', 'focus 90', 'set tomorrow', 'open wall', 'admire', 'review', 'replay'];
