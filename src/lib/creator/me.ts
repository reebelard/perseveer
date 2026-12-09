/**
 * Your character from a look: the shaped body, its skin, and what it wears, changed in place when the look changes.
 * Changes ease in (about 150 ms) so nothing snaps while you drag a slider.
 */
import { loadBody, type Body, type Shape } from './body';
import { figure, loadPiece, type Figure } from './figure';
import { skinMaterial } from './skin';
import type { Look } from './look';

/** Outfits are sets of pieces. */
export const OUTFITS: Record<string, { name: string; pieces: string[] }> = {
  traveller: { name: 'Traveller', pieces: ['tunic', 'boots'] }
};
export const HAIR_STYLES: Record<string, string> = { none: 'Shaved', short02: 'Short' };
/** a face painted from photos carries your own brows, so the modelled ones step aside */
export function piecesOf(look: Look): string[] {
  return ['eyes', ...(look.face ? [] : ['brows']), ...(look.hair.style !== 'none' ? [look.hair.style] : []), ...(OUTFITS[look.outfit]?.pieces ?? OUTFITS.traveller.pieces)];
}
const skinOf = (look: Look) => ({ ...look.skin, hair: look.hair.colour, scalp: look.hair.style === 'none' ? 0.18 : 1, stubble: look.stubble, face: look.face ?? null });

export interface Me { fig: Figure; body: Body; apply: (look: Look) => void; step: (dt: number) => boolean; look: () => Look }
export async function makeMe(look: Look): Promise<Me> {
  const body = await loadBody();
  const sk = await skinMaterial(skinOf(look));
  const fig = figure(body, look.shape, sk.material);
  fig.wear(await Promise.all(piecesOf(look).map((id) => loadPiece(id))));
  fig.colour({ hair: look.hair.colour, iris: look.iris });
  let cur: Look = structuredClone(look), target: Look = cur, wearing = piecesOf(look).join(',');
  const shape: Shape = structuredClone(look.shape);
  /** ease the shape toward the target; true while still moving */
  function step(dt: number) {
    const k = 1 - Math.exp(-dt / 0.05); let moving = false;
    const mm = shape.macro as unknown as Record<string, number>, tm = target.shape.macro as unknown as Record<string, number>;
    for (const key of ['gender', 'muscle', 'weight', 'height', 'proportions']) { const d = tm[key] - mm[key]; if (Math.abs(d) > 1e-4) { mm[key] += d * k; moving = true; } else mm[key] = tm[key]; }
    for (const r of ['african', 'asian', 'caucasian'] as const) shape.macro.race[r] = target.shape.macro.race[r];
    for (const id of new Set([...Object.keys(shape.s), ...Object.keys(target.shape.s)])) {
      const a = shape.s[id] ?? 0, b = target.shape.s[id] ?? 0, d = b - a;
      if (Math.abs(d) > 1e-4) { shape.s[id] = a + d * k; moving = true; } else if (b) shape.s[id] = b; else delete shape.s[id];
    }
    if (moving) fig.reshape(shape);
    return moving;
  }
  function apply(next: Look) {
    target = structuredClone(next);
    sk.apply(skinOf(next));
    const w = piecesOf(next).join(',');
    if (w !== wearing) { wearing = w; void Promise.all(piecesOf(next).map((id) => loadPiece(id))).then((ps) => { if (piecesOf(target).join(',') === w) { fig.wear(ps); fig.colour({ hair: target.hair.colour, iris: target.iris }); } }); }
    fig.colour({ hair: next.hair.colour, iris: next.iris });
    cur = target;
  }
  return { fig, body, apply, step, look: () => cur };
}
export type { Figure };
