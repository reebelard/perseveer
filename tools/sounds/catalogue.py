#!/usr/bin/env python3
"""Catalogue a sound pack folder: name, format, length, loudness and a category from the file name.
Usage: catalogue.py <folder> <out.json>   (the pack itself never goes into this public repo; see LICENSE notes)"""
import json, subprocess, sys, re, pathlib
def probe(f):
    d = json.loads(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration:stream=sample_rate,channels,codec_name','-of','json',str(f)],capture_output=True,text=True).stdout)
    s = d['streams'][0]; return float(d['format']['duration']), s['sample_rate'], s['channels'], s['codec_name']
def loud(f):
    e = subprocess.run(['ffmpeg','-nostats','-i',str(f),'-af','volumedetect,silencedetect=n=-50dB:d=0.005','-f','null','-'],capture_output=True,text=True).stderr
    mean = float(re.search(r'mean_volume: (-?[\d.]+)', e).group(1)); peak = float(re.search(r'max_volume: (-?[\d.]+)', e).group(1))
    m = re.search(r'silence_start: 0(?:\.0+)?\s.*?silence_end: ([\d.]+)', e, re.S); lead = float(m.group(1)) if m else 0.0
    return mean, peak, lead
out = []
for f in sorted(pathlib.Path(sys.argv[1]).glob('*.wav')):
    if f.name.startswith('Romain_Raynal_'): continue  # the same 136 sounds under a second naming style
    dur, sr, ch, codec = probe(f); mean, peak, lead = loud(f)
    m = re.match(r'UI_(.+?)-(\d+)\.wav$', f.name) or re.match(r'UI_(.+?)\.wav$', f.name)
    out.append({'file': f.name, 'family': m.group(1) if m else f.stem, 'n': int(m.group(2)) if m and m.lastindex == 2 else 1,
                'format': f'{codec} {sr} Hz {ch}ch', 'seconds': round(dur, 3), 'mean_db': mean, 'peak_db': peak, 'lead_silence': round(lead, 3)})
json.dump(out, open(sys.argv[2], 'w'), indent=1)
print(len(out), 'sounds')
