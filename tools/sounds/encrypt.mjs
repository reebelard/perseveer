// Encrypt built sound themes for the public repo: the licence allows the sounds inside the app, not the files on
// their own. Output: "AURA-ENC-1\n" + 12-byte IV + AES-256-GCM ciphertext. The key is a build secret
// (AURA_SOUND_KEY, base64, 32 bytes): CI passes it to the app build as VITE_SOUND_KEY; it is never committed.
// Usage: AURA_SOUND_KEY=... node tools/sounds/encrypt.mjs <in.aurasound>... --out public/sounds
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import { webcrypto as c } from 'node:crypto';

const args = process.argv.slice(2), oi = args.indexOf('--out'), out = args[oi + 1], files = args.slice(0, oi);
const raw = Buffer.from(process.env.AURA_SOUND_KEY ?? '', 'base64');
if (raw.length !== 32) { console.error('AURA_SOUND_KEY must be 32 bytes, base64'); process.exit(1); }
const key = await c.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt']);
mkdirSync(out, { recursive: true });
for (const f of files) {
  const iv = c.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await c.subtle.encrypt({ name: 'AES-GCM', iv }, key, readFileSync(f)));
  const name = basename(f).replace(/^aura-/, '') + '.enc';
  writeFileSync(join(out, name), Buffer.concat([Buffer.from('AURA-ENC-1\n'), iv, ct]));
  console.log(name, ct.length);
}
