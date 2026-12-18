/**
 * The home's world (package 5): the painted 2D scene and the physics hero, behind the same calls the app already
 * makes of its world (setDay, react, cinematic, focus, seal, dayOne, snapshot, pause, dispose…), so the tracker
 * around it doesn't change. It never writes anything back: the day goes in, pictures and timing come out.
 */
import { Scene } from './scene';
import { HeroView } from './heroview';
import { M_SNAP } from './hero';
import type { AudioFrame } from '../audio/band';
import type { WorldState } from '../measures';
import type { DayLook } from './director';

export interface StageOptions {
  /** his line goes on (true) and off (false) screen, kept to his own clock so it matches his mouth and hand */
  speaking?: (on: boolean) => void;
  music?: () => AudioFrame;
  reduce?: boolean;
  /** the won-day slow-down for the song (0..1 each frame) and the snap back on the beat */
  tape?: (k: number) => void;
  snap?: () => void;
  /** he gets up (Back.: the first action after time away) */
  rise?: () => void;
}
interface DayLight { musts: number; mustsTotal: number; extras: number; extrasTotal: number; won: boolean; fuel?: number }

export function createStage(host: HTMLElement, opts: StageOptions = {}) {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;display:block;touch-action:none';
  host.style.overflow = 'hidden';
  host.appendChild(canvas);
  const scene = new Scene(canvas, { reduced: opts.reduce }), hv = new HeroView(scene), m = hv.mover;
  let ready: (() => void) | null = null, readyDone = false, paused = false, disposed = false, phase = 'intro';
  let cine: { at: number; onEnd?: () => void; snapped: boolean } | null = null, clock = 0, tapeOn = false;
  /** Back.: after a missed day, or two or more days away with something planned, he's down on one knee when you open
   * the app, until your first tick gets him up */
  let hard = false, away = false, knelt = false, none = false, skyOf = '';
  const kneel = () => { if ((hard || away) && none && !knelt && phase === 'day') { knelt = true; m.fall(true); } };
  hv.onBurst = () => { if (cine && !cine.snapped) { cine.snapped = true; opts.snap?.(); } };

  let spoke = false;
  const onFrame = (dt: number) => {
    clock += dt;
    hv.music = opts.music?.() ?? null;
    const k = m.cel.tape; if (k > 0.001 || tapeOn) { opts.tape?.(k); tapeOn = k > 0.001; }
    scene.hold = !!cine;
    if (m.speaking !== spoke) { spoke = m.speaking; opts.speaking?.(spoke); }
    if (cine && !m.power && clock > 0.5) { const end = cine.onEnd; cine = null; end?.(); }
    if (scene.mood !== skyOf) { skyOf = scene.mood; const [c, d] = skyOf === 'night' || skyOf === 'blue' ? ['#9fb4e6', 'rgba(159,180,230,.3)'] : skyOf === 'overcast' ? ['#c9c4cc', 'rgba(201,196,204,.28)'] : skyOf === 'dawn' ? ['#f4b0a4', 'rgba(244,176,164,.3)'] : ['#e8a45c', 'rgba(232,164,92,.32)']; document.documentElement.style.setProperty('--sky', c); document.documentElement.style.setProperty('--sky-dim', d); }
    if (!readyDone) { readyDone = true; queueMicrotask(() => ready?.()); }
  };
  const start = () => { if (!paused && !disposed) scene.start(onFrame); };
  // A phone's keyboard shrinks the screen while you type a goal: rebuilding every painted layer then cost 2 to 3 s each
  // way. The canvas keeps its tallest height (the keyboard just covers the bottom) and only rebuilds when the screen
  // gets wider, narrower or taller.
  let lw = 0, lh = 0;
  const fit = () => { const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; if (w === lw && h <= lh) return;
    lh = w === lw ? Math.max(lh, h) : h; lw = w; canvas.style.height = lh + 'px'; scene.layout(); };
  const ro = new ResizeObserver(fit); ro.observe(host); fit();
  start();

  return {
    onReady(cb: () => void) { ready = cb; if (readyDone) cb(); },
    /** the old world shifted him for a side panel; the 2D scene keeps its own composition */
    frame(_x: number) { /* kept for the app's call */ },
    setPhase(p: string) { phase = p; kneel(); },
    setRealm(_r: string) { /* chapters arrive with the city of your days */ },
    setDay(d: DayLight) { if (!m.power) hv.dayWon = d.won; none = d.musts + d.extras === 0; kneel(); },
    setMarks(_l: unknown[]) { /* the North Stars' landmarks come through setState */ },
    setState(ws: WorldState, instant = false) { scene.setState(ws, instant); away = ws.back; kneel(); },
    /** what rose today, floated around him in the won-day moment ("+86 Grit", "42 days won") */
    setValues(list: string[]) { hv.values = list; },
    /** a tick: he runs a few strides toward the light; more of the day done, a longer run */
    react(progress = 0.5) { if (m.down) { m.rise(); opts.rise?.(); return; } if (!cine && !opts.reduce) m.run(1.2 + 1.4 * progress); else hv.glowPulse = 0.3; },
    /**
     * The won-day moment. Returns when (seconds from now) the snap lands: on the song's beat when the app has one
     * (`landing`, moved on whole beats until there's room for the slow walk before it), else a default.
     */
    cinematic(script: { big?: boolean; climax?: number; line?: string; shot?: 0 | 1 | 2 }, landing: number | null, period: number | null, onEnd?: () => void): number | undefined {
      if (phase !== 'day') { onEnd?.(); return undefined; }
      let at = landing ?? M_SNAP; if (at < 2.6) at = period ? at + Math.ceil((2.6 - at) / period) * period : 2.6;
      cine = { at, onEnd, snapped: false }; clock = 0;
      // his line sets how long he talks: about a third of a second a word, never rushed, never long
      const line = script.line ?? '', words = line ? line.split(/\s+/).length : 0;
      m.celebrate('day', { snap: at, full: !!script.big, shot: script.shot ?? 0, talk: words ? Math.min(4.2, Math.max(2.2, 1.1 + words * 0.36)) : 2.2 });
      if (!m.power) { const end = onEnd; cine = null; setTimeout(() => end?.(), 1200); }
      return at;
    },
    get playing() { return cine != null; },
    /** the frame kept for the reel: the talk, while he points at us with his line on screen */
    get lingerAt() { return cine ? cine.at + 1.25 : null; },
    focus(on: boolean) { m.focus(on); },
    grade(_k: 'gold' | 'dawn' | null) { /* the day's grade arrives with the real sky */ },
    /** Day One: he goes down on one knee, and rises */
    dayOne() { m.fall(); setTimeout(() => m.rise(), opts.reduce ? 200 : 1800); },
    setStory(s: { streak: number; wonTotal: number; hard: boolean; low?: boolean }) { hard = s.hard; kneel(); if (s.streak > 0 !== scene.dawn && scene.day) scene.setDay(scene.day, s.streak > 0); },
    /** today's look from the director; dawn only when earned (a run of won days is alive) */
    setDayLook(look: DayLook, dawn: boolean) { scene.setDay(look, dawn); },
    /** what he wears from the shop (an item being tried on included), drawn on him as cloth and light */
    setLook(l: Partial<Record<string, { id: string; color: string } | undefined>>) {
      const c = (k: string) => l[k]?.color;
      hv.look = { band: c('band'), hood: c('hood'), scarf: c('scarf'), coat: c('coat'), wraps: c('wraps'), shoes: c('shoes'), aura: c('aura'), trail: c('trail'), prop: l.prop?.id };
    },
    /** the fitting room: the camera comes in on him while something is being tried on */
    fit(on: boolean) { hv.fit = on; },
    /** wear an unlocked piece (0 none, 1 on) */
    wraps(on: boolean) { hv.wraps = on ? 1 : 0; },
    seal() { hv.glowPulse = Math.max(hv.glowPulse, 0.6); },
    skipCinematic() { m.skip(); },
    snapshot(): Promise<Blob | null> { return new Promise((r) => canvas.toBlob((b) => r(b), 'image/webp', 0.92)); },
    step(now: number) { void now; scene.frame(1 / 60); },
    pause(on: boolean) { paused = on; if (on) scene.stop(); else start(); },
    dispose() { disposed = true; scene.stop(); ro.disconnect(); canvas.remove(); },
    get scene() { return scene; }
  };
}
export type Stage = ReturnType<typeof createStage>;
