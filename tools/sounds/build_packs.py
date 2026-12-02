#!/usr/bin/env python3
"""
Builds Aura's sound theme from Romain Raynal's Open Sounds pack Modern UI Vol.1.

  build_packs.py <modern-folder> <out-folder>                       (the shipped theme, Modern only)
  build_packs.py <modern-folder> <orchestral-folder> <out-folder>   (also the retired Orchestral theme)

For every interface event it picks a sound, trims the silence at the start (so it fires instantly), matches
loudness by role (frequent sounds quiet, big moments fuller, and the same in both themes), encodes Opus, and
writes one .aurasound file per theme with the licence inside, plus sound-map.md.

The Orchestral pack is music, not UI sounds: its theme keeps the subtle Modern taps and cuts short hits,
swells and phrases from the tracks for the big moments (task done, day won, milestone, sealing, welcome).

The packs may not be redistributed as files (licence), so neither the packs nor the .aurasound outputs go in
the public repo: they live in the user's own storage and are imported or downloaded inside Aura.
"""
import json, struct, subprocess, sys, pathlib, tempfile
import numpy as np

if len(sys.argv) == 3: MODERN, OUT = map(pathlib.Path, sys.argv[1:3]); ORCH = None
else: MODERN, ORCH, OUT = map(pathlib.Path, sys.argv[1:4])
OUT.mkdir(parents=True, exist_ok=True)
SR = 48000

# role: target loudness (mean dB of the trimmed sound) so equal roles sound equally loud in both themes
ROLE_DB = {'hover': -42, 'tap': -38, 'soft': -36, 'mid': -32, 'big': -28, 'hero': -26}

# event -> (role, what it's for)
EVENTS = {
  'hover':        ('hover', 'Pointer over a button, task or card'),
  'tap':          ('tap',   'Any button press'),
  'toggleOn':     ('soft',  'A switch or choice turned on'),
  'toggleOff':    ('soft',  'A switch or choice turned off'),
  'open':         ('soft',  'A sheet or panel opens (music, settings, seal)'),
  'close':        ('soft',  'A sheet or panel closes'),
  'transition':   ('soft',  'Moving between tabs (Day, Food, Days) and the Wall'),
  'taskDone':     ('mid',   'A task completed'),
  'taskUndo':     ('tap',   'A task un-ticked'),
  'foodLogged':   ('mid',   'A meal logged'),
  'confirm':      ('soft',  'Something saved or added'),
  'delete':       ('soft',  'Something removed'),
  'error':        ('mid',   'Something could not be done'),
  'notify':       ('mid',   'A reminder or a prompt that needs you (missed day)'),
  'allDone':      ('big',   'Every must done: the day is won'),
  'milestone':    ('hero',  '7, 30, 100, 365 won days'),
  'seal':         ('big',   'Sealing the day'),
  'welcome':      ('big',   'The intro, as Aura opens'),
  'songChange':   ('soft',  'Switching songs'),
  'reset':        ('big',   'Day One: starting a new run'),
}

M = lambda fam, n: MODERN / f'UI_{fam}-{n:03d}.wav'
MODERN_MAP = {
  'hover': M('Notif_Bubble_Clicky', 7), 'tap': M('Click_Generic', 1), 'toggleOn': M('Pop_Classic', 1), 'toggleOff': M('Pop_Classic', 2),
  'open': M('Slide_Transition_Short', 1), 'close': M('Slide_Transition_Short', 2), 'transition': M('Swoosh_Short', 1),
  'taskDone': M('Confirm_Blips_Smooth', 1), 'taskUndo': M('Click_Bubble', 2), 'foodLogged': M('Notif_Bubble_Clicky', 3),
  'confirm': M('Confirm_Cyber_Whoosh', 1), 'delete': M('Deny_Bleep', 1), 'error': M('Click_Error_Pop', 1), 'notify': M('Notif_Soft_Modern', 1),
  'allDone': M('Confirm_SciFi_Long', 1), 'milestone': MODERN / 'UI_Whoosh_Magic.wav', 'seal': M('Confirm_SciFi_Long', 3),
  'welcome': M('Welcome_Modern', 1), 'songChange': M('Swoosh_Short', 3), 'reset': M('Confirm_Cyber_Whoosh', 4),
}
# Orchestral: the subtle, frequent sounds stay the Modern ones; the moments come from the music
ORCH_CUTS = {
  'taskDone':   ('Action-Heroes-Theme.wav', 'hit', 0.95),
  'foodLogged': ('Medieval-Party-Pirates.wav', 'hit', 0.8),
  'allDone':    ('Epic-Choir-Requiem.wav', 'swell', 2.8),
  'milestone':  ('Action-Heroes-Theme.wav', 'peak', 4.2),
  'seal':       ('Mediaval-Calm-Sadness.wav', 'calm', 3.0),
  'welcome':    ('Action-Heroes-Theme.wav', 'open', 2.6),
  'reset':      ('Action-Heroes-Theme.wav', 'hit', 1.6),
}

def run(*a): subprocess.run(a, check=True, capture_output=True)
def mean_db(path):
    e = subprocess.run(['ffmpeg', '-nostats', '-i', str(path), '-af', 'volumedetect', '-f', 'null', '-'], capture_output=True, text=True).stderr
    return float(e.split('mean_volume: ')[1].split(' dB')[0])
def load_mono(path, sr=22050):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-ac', '1', '-ar', str(sr), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32), sr

def find_cut(track, kind, length):
    """Pick where to cut from the track's loudness envelope: a sharp hit, the loudest swell, a calm phrase."""
    x, sr = load_mono(ORCH / track); hop = int(sr * 0.02)
    env = np.sqrt(np.convolve(x ** 2, np.ones(hop) / hop, 'same'))[::hop]
    onset = np.maximum(0, np.diff(env, prepend=env[0])); n = int(length / 0.02)
    win = np.convolve(env, np.ones(n) / n, 'valid')
    if kind == 'hit':
        i = int(np.argmax(onset[: len(env) - n])); return max(0, i * 0.02 - 0.01)
    if kind == 'open':
        thr = env.max() * 0.25; i = int(np.argmax(env > thr)); return max(0, i * 0.02 - 0.02)
    if kind in ('swell', 'peak'):
        i = int(np.argmax(win)); j = max(0, i - int(0.6 / 0.02)); k = j + int(np.argmax(onset[j:i + 1])); return k * 0.02 - 0.01
    if kind == 'calm':
        med = np.median(win); i = int(np.argmin(np.abs(win - med * 0.8))); return i * 0.02
    raise ValueError(kind)

def render(src, dst, role, start=None, length=None, fade_out=0.25):
    """Trim the silence at the start, cut, fade, match loudness for the role, encode Opus."""
    with tempfile.TemporaryDirectory() as td:
        mid = pathlib.Path(td) / 'a.wav'
        cut = ['-ss', f'{start:.3f}', '-t', f'{length:.3f}'] if start is not None else []
        af = 'silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.002'
        if length: af += f',afade=t=in:d=0.008,afade=t=out:st={max(0.05, length - fade_out):.3f}:d={fade_out:.3f}'
        run('ffmpeg', '-y', '-v', 'error', *cut, '-i', str(src), '-af', af, '-ar', str(SR), str(mid))
        gain = ROLE_DB[role] - mean_db(mid)
        peak_room = -1.0  # never clip: limit the boost by the peak
        e = subprocess.run(['ffmpeg', '-nostats', '-i', str(mid), '-af', 'volumedetect', '-f', 'null', '-'], capture_output=True, text=True).stderr
        peak = float(e.split('max_volume: ')[1].split(' dB')[0]); gain = min(gain, peak_room - peak)
        run('ffmpeg', '-y', '-v', 'error', '-i', str(mid), '-af', f'volume={gain:.2f}dB', '-c:a', 'libopus', '-b:a', '96k', '-ar', str(SR), str(dst))
        dur = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(dst)], capture_output=True, text=True).stdout)
        return round(dur, 3), round(gain, 1)

def pack(theme_id, name, mapping, licence, credit):
    files, blobs, events, rows = [], [], {}, []
    work = OUT / theme_id; work.mkdir(exist_ok=True)
    for ev, (role, what) in EVENTS.items():
        spec = mapping[ev]; dst = work / f'{ev}.ogg'
        if isinstance(spec, tuple):
            track, kind, length = spec; start = find_cut(track, kind, length)
            dur, gain = render(ORCH / track, dst, role, start, length, fade_out=min(1.2, length * 0.45)); src = f'{track} @ {start:.2f}s, {length:.1f}s {kind}'
        else:
            dur, gain = render(spec, dst, role); src = spec.name
        data = dst.read_bytes(); files.append({'name': f'{ev}.ogg', 'size': len(data), 'type': 'audio/ogg', 'seconds': dur}); blobs.append(data)
        events[ev] = {'file': f'{ev}.ogg', 'role': role}
        rows.append((ev, what, src, dur))
    off = 0
    for f in files: f['offset'] = off; off += f['size']
    header = {'magic': 'AURA-SOUNDS-1', 'id': theme_id, 'name': name, 'version': 1, 'credit': credit, 'licence': licence, 'events': events, 'files': files}
    hj = json.dumps(header).encode()
    out = OUT / f'aura-{theme_id}.aurasound'
    with open(out, 'wb') as fh: fh.write(b'AURA-SOUNDS-1\n'); fh.write(struct.pack('<I', len(hj))); fh.write(hj); [fh.write(b) for b in blobs]
    print(out, round(out.stat().st_size / 1024), 'KB')
    return rows

lic_modern = (MODERN / 'Readme_Modern-UI-Vol1.txt').read_text()
modern_rows = pack('modern', 'Modern', MODERN_MAP, lic_modern, 'Sounds by Romain Raynal (Open Sounds, Modern UI Vol.1)')
if ORCH is None:
    md = ['# Aura sound map', '', 'Every interface event and the sound it plays. Loudness is matched by role, so everything sits under the music.', '',
          '| Event | When it plays | Role | Sound |', '|---|---|---|---|']
    md += [f'| {ev} | {what} | {EVENTS[ev][0]} | {src} |' for ev, what, src, _ in modern_rows]
    md += ['', 'Licence: Modern UI Vol.1 by Romain Raynal (Open Sounds). Use in personal and commercial apps is allowed, and editing is allowed. Redistributing the files on their own is not, so they stay out of the public repo. Credit: "Sounds by Romain Raynal".']
    (OUT / 'sound-map.md').write_text('\n'.join(md) + '\n'); print('ok'); sys.exit()
lic_orch = (ORCH / 'Readme_Orchestral-Vol1.txt').read_text()
orch_map = {**MODERN_MAP, **ORCH_CUTS}
orch_rows = pack('orchestral', 'Orchestral', orch_map, lic_modern + '\n\n' + lic_orch, 'Music by Romain Raynal (Open Sounds, Orchestral Vol.1). Sounds by Romain Raynal (Modern UI Vol.1)')

md = ['# Aura sound map', '', 'Every interface event and the sound it plays in each theme. Loudness is matched by role, so the two themes sit at the same level, under the music.', '',
      '| Event | When it plays | Role | Modern | Orchestral |', '|---|---|---|---|---|']
for (ev, what, msrc, _), (_, _, osrc, _) in zip(modern_rows, orch_rows):
    md.append(f'| {ev} | {what} | {EVENTS[ev][0]} | {msrc} | {osrc if osrc != msrc else "same as Modern"} |')
md += ['', 'Licence: both packs by Romain Raynal (Open Sounds). Use in personal and commercial apps is allowed, and editing is allowed. Redistributing the files on their own is not, so they stay out of the public repo. Credit: "Music by Romain Raynal" is required for the orchestral cuts; "Sounds by Romain Raynal" is given for the UI sounds.']
(OUT / 'sound-map.md').write_text('\n'.join(md) + '\n')
print('ok')
