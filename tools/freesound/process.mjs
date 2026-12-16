#!/usr/bin/env node
/**
 * Turns the sounds you picked (tools/freesound/picks.json) into app-ready files in public/world-sounds/:
 * silence trimmed, loudness matched, short fades, encoded as Opus. Body sounds become mono; ambiences keep stereo
 * and are cut to at most 90 s (the app crossfades two copies, so they loop without a seam).
 *
 *   npm run sounds:process
 *
 * Needs ffmpeg on the PATH. Every file keeps its source in public/world-sounds/CREDITS.json, even though CC0
 * needs no credit: it's how we prove where a sound came from.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = join(HERE, '..', '..'), SRC = join(HERE, 'candidates'), OUT = join(ROOT, 'public', 'world-sounds');
const picks = JSON.parse(readFileSync(join(HERE, 'picks.json'), 'utf8')), meta = JSON.parse(readFileSync(join(SRC, 'candidates.json'), 'utf8'));
/** short body sounds sit forward; ambiences sit well back so they never fight the music */
const AMBIENT = /^(city|birds|crickets|wind|rain|thunder|festive)/;
const credits = [];
for (const key of picks) {
  const [role, id] = key.split('/'), m = meta.find((x) => x.role === role && String(x.id) === id); if (!m) { console.warn(`skip ${key}: not in candidates`); continue; }
  const amb = AMBIENT.test(role), dst = join(OUT, role); mkdirSync(dst, { recursive: true });
  const out = join(dst, `${id}.ogg`);
  const trim = 'silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.05,areverse,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.08,areverse';
  const filters = amb
    ? `atrim=0:90,${trim},loudnorm=I=-30:TP=-3:LRA=11,afade=t=in:d=1.5,areverse,afade=t=in:d=1.5,areverse`
    : `${trim},loudnorm=I=-20:TP=-2:LRA=7,afade=t=in:d=0.01,areverse,afade=t=in:d=0.04,areverse`;
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(SRC, role, `${id}.ogg`), '-af', filters, ...(amb ? [] : ['-ac', '1']), '-c:a', 'libopus', '-b:a', amb ? '96k' : '64k', out]);
  credits.push({ file: `${role}/${id}.ogg`, name: m.name, by: m.by, license: m.license, source: m.url });
  console.log(`${key} → public/world-sounds/${role}/${id}.ogg`);
}
writeFileSync(join(OUT, 'CREDITS.json'), JSON.stringify(credits, null, 2));
console.log(`${credits.length} sounds ready.`);
