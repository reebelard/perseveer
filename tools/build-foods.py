"""Build src/lib/food/indb.json from the Indian Nutrient Databank (INDB).

Source: Vijayakumar A, Dubasi HB, Awasthi A, Jaacks LM. Development of an Indian Food Composition Database.
Curr Dev Nutr 2024;8(7):103790. Data: github.com/lindsayjaacks/Indian-Nutrient-Databank-INDB- (INDB.xlsx).
The repository carries no licence file: written permission is needed before a public release.

Cleaning:
- per-100 g energy and macros are kept as published;
- rows whose macros disagree with energy by more than 35% are dropped;
- serving weights (derived from the per-serving values) are kept only when realistic for the unit,
  otherwise replaced by a typical weight for that unit.
Put INDB.xlsx, UK_fct.xlsx and US_fct.xlsx from that repository in tools/ (they are not committed here), then run: python3 tools/build-foods.py
"""
import json, re, openpyxl, os
HERE = os.path.dirname(__file__)
TYPICAL = {  # grams: (min, max, default)
    'bowl': (120, 350, 200), 'katori': (100, 250, 150), 'plate': (150, 450, 250), 'cup': (100, 250, 150), 'tea cup': (100, 200, 150),
    'glass': (150, 350, 250), 'piece': (15, 180, 60), 'pieces': (15, 180, 60), 'number': (15, 180, 60), 'slice': (15, 80, 35),
    'tablespoon': (8, 25, 15), 'teaspoon': (3, 8, 5), 'cookie': (8, 40, 15), 'biscuit': (5, 30, 10), 'ladle': (60, 150, 100),
    'chapati': (25, 60, 40), 'roti': (25, 60, 40), 'paratha': (50, 120, 80), 'dosa': (60, 150, 100), 'idli': (30, 60, 40),
    'vada': (30, 80, 50), 'laddoo': (20, 60, 35), 'samosa': (40, 120, 70), 'puri': (15, 40, 25), 'sandwich': (80, 200, 130),
}
wb = openpyxl.load_workbook(os.path.join(HERE, 'INDB.xlsx'), read_only=True)
rows = list(wb.active.iter_rows(values_only=True)); h = {k: i for i, k in enumerate(rows[0])}
out, dropped, fixed = [], 0, 0
for r in rows[1:]:
    g = lambda k: r[h[k]] if r[h[k]] not in (None, '', 'NA') else 0
    kcal, p, c, f = float(g('energy_kcal')), float(g('protein_g')), float(g('carb_g')), float(g('fat_g'))
    if kcal <= 0: dropped += 1; continue
    est = 4 * p + 4 * c + 9 * f
    if est <= 0 or abs(est - kcal) / kcal > 0.35: dropped += 1; continue
    unit = (r[h['servings_unit']] or 'serving').strip().lower()
    ukcal = float(g('unit_serving_energy_kcal'))
    grams = ukcal / kcal * 100 if ukcal else 0
    CONTAINER = ('bowl', 'plate', 'glass', 'cup', 'dish', 'jar', 'serving', 'mould')
    lo, hi, dflt = TYPICAL.get(unit, (100, 400, 200) if any(w in unit for w in CONTAINER) else (15, 200, 70))
    if not (lo <= grams <= hi): grams = dflt; fixed += 1
    name = r[h['food_name']].strip()
    m = re.match(r'^(.*?)\s*\((.*)\)\s*$', name)
    main, aliases = (m.group(1), [a.strip(' )(') for a in re.split(r'[,/]', m.group(2)) if a.strip(' )(')]) if m else (name, [])
    if '/' in main: parts = [x.strip() for x in main.split('/')]; main, aliases = parts[0], parts[1:] + aliases
    out.append({'id': r[h['food_code']], 'n': main, 'a': aliases, 'u': unit, 'g': round(grams),
                'k': round(kcal, 1), 'p': round(p, 1), 'c': round(c, 1), 'f': round(f, 1)})
# raw ingredients from the UK (CoFID, Open Government Licence) and USDA (public domain) tables shipped with INDB
for f, src in (('UK_fct.xlsx', 'UK CoFID 2021'), ('US_fct.xlsx', 'USDA FoodData Central')):
    ws = openpyxl.load_workbook(os.path.join(HERE, f), read_only=True).active
    rr = list(ws.iter_rows(values_only=True)); hh = {k: i for i, k in enumerate(rr[0])}
    for r in rr[1:]:
        if not r[hh['food_name']]: continue
        def num(k):
            v = r[hh[k]]
            try: return float(v)
            except (TypeError, ValueError): return 0.0  # 'Tr' (trace), 'N', NA
        kcal = num('energy_kcal')
        if kcal <= 0: continue
        nm = str(r[hh['food_name']]).strip()
        nm = nm[0] + nm[1:].lower() if nm.isupper() else nm
        parts = [x.strip() for x in nm.split(',')]
        out.append({'id': str(r[hh['food_code']]), 'n': nm, 'a': [], 'u': 'g', 'g': 100,
                    'k': round(kcal, 1), 'p': round(num('protein_g'), 1), 'c': round(num('carb_g'), 1), 'f': round(num('fat_g'), 1), 'src': src})
json.dump(out, open(os.path.join(HERE, '..', 'src', 'lib', 'food', 'indb.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print(f'kept {len(out)}, dropped {dropped} (energy/macros mismatch), serving weight replaced for {fixed}')
