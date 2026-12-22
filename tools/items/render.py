"""Paint a picture of every shop item with the app's own drawing code, into public/items/<id>.webp.
Start the dev server first (npm run dev), then: python tools/items/render.py [http://localhost:5173/] [item ids...]
(no ids: all of them)
Needs: pip install playwright && playwright install chromium
"""
import base64, pathlib, sys
from playwright.sync_api import sync_playwright

url = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:5173/'
out = pathlib.Path(__file__).resolve().parents[2] / 'public' / 'items'; out.mkdir(parents=True, exist_ok=True)
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(); pg.goto(url); pg.wait_for_timeout(1500)
    ids = pg.evaluate("async () => (await import('/src/lib/econ/econ.ts')).CATALOG.map((i) => i.id)")
    ids = [i for i in ids if len(sys.argv) < 3 or i in sys.argv[2:]]
    pg.evaluate("document.body.innerHTML = ''")
    for id in ids:
        d = pg.evaluate("async (id) => { const { byId } = await import('/src/lib/econ/econ.ts'), { portrait } = await import('/src/lib/scene/portrait.ts'); return portrait(byId.get(id)); }", id)
        (out / f'{id}.webp').write_bytes(base64.b64decode(d.split(',')[1]))
    print(len(ids), 'items,', sum(f.stat().st_size for f in out.glob('*.webp')) // 1024, 'KB'); b.close()
