"""Build src/lib/food/foods.json: one food list for Aura, from four sources (see SOURCES.md next to this file).

1. INDB (src/lib/food/indb.json, built by tools/build-foods.py): Indian dishes as cooked and served.
2. IFCT 2017 (ICMR-NIN), via the npm package @ifct2017/compositions: 528 Indian ingredients with local names in
   Indian languages, which become search aliases. Energy is given in kJ and converted (1 kcal = 4.184 kJ).
3. USDA FoodData Central SR Legacy (public domain), via tempo-food-db (CC-BY-4.0, TempoLife): generic foods,
   drinks, restaurant and fast food. Only rows whose source is USDA are used.
4. Calculated dishes (tools/food/recipes.py): dishes missing from the tables above, calculated from a standard
   recipe using the ingredient values in this same list, and marked as calculated ("calc": 1).

Usage: python3 tools/food/build_world.py <ifct index.csv> <tempolife-foods.json>
"""
import json, csv, re, sys, os, importlib.util
HERE = os.path.dirname(__file__); ROOT = os.path.join(HERE, '..', '..')
ifct_csv, tempo_json = sys.argv[1:3]

def norm(s): return re.sub(r'[^a-z0-9]+', ' ', s.lower()).strip()
out, seen = [], set()
def add(f):
    k = norm(f['n'])
    if k in seen: return False
    seen.add(k); out.append(f); return True

# 1. INDB as it is (its CoFID / USDA ingredient rows keep their "src"), except dishes whose numbers count all the
#    frying oil: fat over 70% of the macros and over 300 kcal/100 g, for foods that aren't fats, pickles or tempering.
#    Poori at 738 kcal with 8 g carbs isn't a poori. The common ones come back as calculated recipes (recipes.FIXES).
FATTY = re.compile(r'\boil\b|ghee|butter|cream|mayonnaise|dressing|pickle|lard|\bfat\b|achar|baghar|sauce', re.I)
dropped = []
for f in json.load(open(os.path.join(ROOT, 'src/lib/food/indb.json'))):
    f = dict(f); f['db'] = 'INDB' if not f.get('src') else f['src']
    m = f['p'] + f['c'] + f['f']
    if f['db'] == 'INDB' and m and f['f'] / m > 0.7 and f['k'] > 300 and not FATTY.search(f['n']): dropped.append(f"{f['n']} ({f['k']} kcal, fat {f['f']} g, carbs {f['c']} g)"); continue
    add(f)
open(os.path.join(HERE, 'DROPPED.md'), 'w').write('# INDB rows left out\n\nTheir numbers count all the frying oil (fat over 70% of the macros, over 300 kcal per 100 g). '
    'Common ones are replaced by calculated recipes in recipes.py (FIXES).\n\n' + '\n'.join('- ' + d for d in dropped) + '\n')

# 2. IFCT 2017
LANG = re.compile(r'^(A|B|Guj|H|Kan|Kash|Kon|Mal|Mar|M|O|P|Tam|Tel|Urdu|Sik|Beng|Tulu)\.\s*', re.I)
rows = csv.reader(open(ifct_csv)); h = {c.split(';')[1].strip(): i for i, c in enumerate(next(rows))}
for r in rows:
    try:
        kj, p, c, fat = float(r[h['enerc']] or 0), float(r[h['protcnt']] or 0), float(r[h['choavldf']] or 0), float(r[h['fatce']] or 0)
    except ValueError: continue
    if kj <= 0: continue
    names = [LANG.sub('', x).strip() for x in re.split(r'[;,]', r[h['lang']]) if x.strip()]
    names = [n for n in names if 2 < len(n) < 30 and re.fullmatch(r"[A-Za-z' \-()]+", n)]
    # local names go in their own field: they're useful, but looser than curated names (IFCT lists "spinach" under agathi)
    add({'id': 'ifct:' + r[h['code']], 'n': r[h['name']], 'a': [], 'l': names[:12], 'u': 'g', 'g': 100,
         'k': round(kj / 4.184, 1), 'p': round(p, 1), 'c': round(c, 1), 'f': round(fat, 1), 'src': 'IFCT 2017', 'db': 'IFCT 2017'})

# 3. USDA SR Legacy
UNIT = {'Joogid': ('glass', 250), 'Supid': ('bowl', 250), 'Puuviljad ja marjad': ('piece', 120), 'Leivad ja pagarittooted': ('piece', 50),
        'Magustoidud ja küpsetised': ('piece', 70), 'Snäkid ja suupisted': ('serving', 30), 'Valmistoidud': ('serving', 220)}
n_usda = 0
for i, f in enumerate(json.load(open(tempo_json))):
    if f.get('source') != 'usda_sr_legacy' or f['kcal_per_100g'] is None: continue
    u, g = UNIT.get(f['category'], ('g', 100))
    name = f['name'].strip()
    # brand-led names ("McDONALD'S, BIG MAC") also get the product as an alias ("big mac")
    parts = [x.strip() for x in name.split(',')]
    alias = [parts[1].lower()] if len(parts) > 1 and parts[0].isupper() and len(parts[0]) > 2 else []
    if add({'id': f'usda:{i}', 'n': name, 'a': alias, 'u': u, 'g': g, 'k': f['kcal_per_100g'], 'p': f['protein_g'] or 0,
            'c': f['carbs_g'] or 0, 'f': f['fat_g'] or 0, 'src': 'USDA SR Legacy', 'db': 'USDA SR Legacy'}): n_usda += 1

# 4. everyday names (aliases) and short names for USDA rows ("Soup, miso" also answers to "miso soup")
def load(name):
    spec = importlib.util.spec_from_file_location(name, os.path.join(HERE, name + '.py')); m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m); return m
byname = {f['n'].lower(): f for f in out}
CATEGORY = re.compile(r'^(Fish|Crustaceans|Mollusks|Nuts|Seeds|Spices|Beverages|Candies|Snacks|Cereals ready-to-eat|Alcoholic beverage|Fast foods|Restaurant, \\w+)$', re.I)
DESC = re.compile(r'raw|cooked|boiled|fresh|frozen|canned|prepared|dry|dried|plain|regular|all|commercial|enriched|unprepared|ready|with|without|includes|fluid|mature|meat', re.I)
for f in out:
    if f['db'] != 'USDA SR Legacy': continue
    parts = [x.strip() for x in f['n'].split(',')]
    if len(parts) > 1 and not DESC.search(parts[1]) and len(parts[1].split()) <= 3 and not parts[0].isupper():
        # "Fish, salmon, ..." is salmon; "Soup, miso" is miso soup
        f['a'] = f['a'] + [parts[1].lower() if CATEGORY.match(parts[0]) else f"{parts[1]} {parts[0]}".lower()]


# 5. calculated dishes
R = load('recipes'); log = []
def find(q):
    if q in R.I: q = R.I[q]
    return byname.get(q.lower())
missing, n_calc = set(), 0
pending = list(R.DISHES)
while pending:  # passes, so a dish can use one defined later in the list
    left = []
    for d in pending:
        tot = {'k': 0, 'p': 0, 'c': 0, 'f': 0}; w = 0; ok = True
        for q, g in d['ing']:
            w += g
            if q == 'water': continue
            f = find(q)
            if not f: missing.add(q); ok = False; continue
            log.append(f"{d['n']}: {q} -> {f['n']} ({f['k']})")
            for k in 'kpcf': tot[k] += f[k] * g / 100
        if not ok: left.append(d); continue
        r = 100 / (w * d.get('yld', 1.0))  # cooked weight = ingredient weight x yield
        f = {'id': 'calc:' + norm(d['n']).replace(' ', '-'), 'n': d['n'], 'a': d.get('a', []), 'u': d['u'], 'g': d['g'],
             'k': round(tot['k'] * r, 1), 'p': round(tot['p'] * r, 1), 'c': round(tot['c'] * r, 1), 'f': round(tot['f'] * r, 1),
             'calc': 1, 'db': 'Calculated from a recipe'}
        old = byname.get(d['n'].lower())
        if old and d.get('replace'):  # the table's row is implausible: the recipe replaces it
            old.update({k: f[k] for k in ('k', 'p', 'c', 'f', 'calc', 'db')}); old['a'] = list(dict.fromkeys(old['a'] + f['a'])); n_calc += 1
        elif old: old['a'] = list(dict.fromkeys(old['a'] + f['a']))  # already in a table: keep its numbers, add the names
        elif add(f): byname[f['n'].lower()] = f; n_calc += 1
    if len(left) == len(pending): break
    pending = left; missing = set() if left else missing
bad = []
for name, al in load('aliases').ALIASES.items():
    f = byname.get(name.lower())
    if not f: bad.append(name); continue
    f['a'] = list(dict.fromkeys(al + f['a']))
if bad: print('ALIAS TARGETS NOT FOUND:', bad)
open('/tmp/recipe-log.txt', 'w').write('\n'.join(log))
json.dump(out, open(os.path.join(ROOT, 'src/lib/food/foods.json'), 'w'), separators=(',', ':'), ensure_ascii=False)
print(f'dropped {len(dropped)} INDB rows (frying oil)'); print(f'{len(out)} foods: INDB {sum(1 for f in out if f["db"] in ("INDB","UK CoFID 2021","USDA FoodData Central"))}, IFCT {sum(1 for f in out if f["db"]=="IFCT 2017")}, USDA {n_usda}, calculated {n_calc}')
if missing: print('MISSING INGREDIENTS:', sorted(missing))
