#!/usr/bin/env node
/**
 * Freesound fetcher: searches Freesound for every role in wanted.json (Creative Commons 0 only), downloads the
 * high-quality preview of the best candidates, and writes a listening page where you pick the ones to keep.
 *
 *   npm run sounds:fetch            search and download candidates into tools/freesound/candidates/
 *   npm run sounds:fetch -- rain    only roles whose id contains "rain"
 *
 * The API key never goes in the repo or in a chat: put it in tools/freesound/.env.local as
 *   FREESOUND_TOKEN=your-key
 * (get one at https://freesound.org/apiv2/apply). Token access covers search and previews; original files need
 * OAuth2, which this script doesn't do yet. Previews are about 192 kbps OGG, plenty for ambience and body sounds.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url)), OUT = join(HERE, 'candidates'), API = 'https://freesound.org/apiv2';
const token = process.env.FREESOUND_TOKEN ?? (existsSync(join(HERE, '.env.local')) ? /FREESOUND_TOKEN=(\S+)/.exec(readFileSync(join(HERE, '.env.local'), 'utf8'))?.[1] : undefined);
if (!token) { console.error('No FREESOUND_TOKEN. Put it in tools/freesound/.env.local (see the top of this file).'); process.exit(1); }
const wanted = JSON.parse(readFileSync(join(HERE, 'wanted.json'), 'utf8')), only = process.argv[2];
const auth = { headers: { Authorization: `Token ${token}` } }, sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url, tries = 3) {
  for (let i = 0; ; i++) {
    const r = await fetch(url, auth);
    if (r.ok) return r;
    if (r.status === 429 && i < tries) { await sleep(5000 * (i + 1)); continue; }   // throttled: wait and retry
    throw new Error(`${r.status} ${r.statusText} for ${url.replace(token, '***')}`);
  }
}

const picked = [];
for (const role of wanted.roles) {
  if (only && !role.id.includes(only)) continue;
  const [lo, hi] = role.seconds;
  const q = new URLSearchParams({ query: role.query, filter: `license:"${wanted.license}" duration:[${lo} TO ${hi}]`, sort: 'rating_desc', page_size: String(role.take * 2),
    fields: 'id,name,username,license,duration,previews,avg_rating,num_ratings,num_downloads,url,tags' });
  const res = await (await get(`${API}/search/text/?${q}`)).json();
  // rated sounds first; among them, the ones people actually download
  const list = res.results.filter((s) => s.license.includes('/zero/') || s.license.includes('publicdomain')).sort((a, b) => (b.avg_rating * Math.min(1, b.num_ratings / 5) + Math.log10(1 + b.num_downloads)) - (a.avg_rating * Math.min(1, a.num_ratings / 5) + Math.log10(1 + a.num_downloads))).slice(0, role.take);
  mkdirSync(join(OUT, role.id), { recursive: true });
  for (const s of list) {
    const file = join(OUT, role.id, `${s.id}.ogg`);
    if (!existsSync(file)) { writeFileSync(file, Buffer.from(await (await get(s.previews['preview-hq-ogg'])).arrayBuffer())); await sleep(300); }
    picked.push({ role: role.id, for: role.for, id: s.id, name: s.name, by: s.username, license: s.license, seconds: +s.duration.toFixed(1), rating: s.avg_rating, downloads: s.num_downloads, url: s.url, file: `${role.id}/${s.id}.ogg` });
  }
  console.log(`${role.id}: ${list.length} candidates`);
}
writeFileSync(join(OUT, 'candidates.json'), JSON.stringify(picked, null, 2));

// a listening page: play each, tick the keepers, and save picks.json next to this script
const roles = [...new Set(picked.map((p) => p.role))];
writeFileSync(join(OUT, 'index.html'), `<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pick sounds</title>
<style>body{margin:0;padding:20px 16px 80px;background:#0b0a09;color:#e9e2d6;font:14px system-ui,sans-serif}h2{font:600 13px system-ui;letter-spacing:.08em;text-transform:uppercase;color:#c9a27a;margin:28px 0 4px}p{margin:0 0 10px;color:#9b9286}
label{display:grid;grid-template-columns:24px 1fr;gap:8px;align-items:center;padding:8px 0;border-top:1px solid #2a2622}audio{width:100%;height:32px}small{color:#9b9286}button{position:fixed;left:16px;right:16px;bottom:16px;height:48px;border:0;border-radius:10px;background:#c98a3a;color:#120d08;font:600 15px system-ui}</style>
${roles.map((r) => { const rows = picked.filter((p) => p.role === r); return `<h2>${r}</h2><p>${rows[0].for}</p>${rows.map((p) => `<label><input type="checkbox" value="${p.role}/${p.id}"><span>${p.name.replace(/</g, '&lt;')} <small>· ${p.seconds}s · ${p.by} · ★${(+p.rating).toFixed(1)}</small><audio controls preload="none" src="${p.file}"></audio></span></label>`).join('')}`; }).join('')}
<button onclick="const v=[...document.querySelectorAll('input:checked')].map(i=>i.value);const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(v,null,2)],{type:'application/json'}));a.download='picks.json';a.click()">Save picks.json</button>`);
console.log(`Done. Open tools/freesound/candidates/index.html, tick the keepers, save picks.json into tools/freesound/.`);
