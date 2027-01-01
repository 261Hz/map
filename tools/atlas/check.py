"""Asks every map of src/atlas-data.js for one tile inside its outline. It tells which gave no picture and writes them to dead.json.
It needs the open internet. Run: python3 tools/atlas/check.py, then make.py again."""
import concurrent.futures as cf, io, json, math, os, re, subprocess, sys, urllib.request
from PIL import Image
from shapely.geometry import Polygon
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = HERE + '/../..'
W = 40075016.685578488

def fill(url, z, x, y):
    """The address of one tile"""
    n = 2 ** z; s = W / n; box = ','.join('%.3f' % v for v in (x * s - W / 2, W / 2 - (y + 1) * s, (x + 1) * s - W / 2, W / 2 - y * s))
    for k, v in {'{z}': z, '{x}': x, '{y}': y, '{-y}': n - 1 - y, '{bbox}': box, '{width}': 256, '{height}': 256, '{proj}': 'EPSG:3857', '{wkid}': 3857}.items(): url = url.replace(k, str(v))
    return url

def one(q):
    """Asks for a few tiles in the middle of a map: the best answer counts"""
    say = ''
    r = max(q['at'], key=len); p = Polygon(list(zip(r[::2], r[1::2]))).buffer(0); c = p.representative_point(); pts = [(c.x, c.y)] + [(c.x + dx * .1, c.y + dy * .1) for dx, dy in ((1, 0), (0, 1), (-1, 0))]
    for z in [min(q['z'], max(q.get('min', 0), v)) for v in (14, 12, 16, 10)]:
        for lon, lat in pts[:2] if p.area > 1 else pts[:1]:
            n = 2 ** z; x = int((lon + 180) / 360 * n); y = int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)
            try:
                with urllib.request.urlopen(urllib.request.Request(fill(q['url'], z, x, y), headers={'User-Agent': 'Mozilla/5.0 (Linux; Android 15) PaperMap tile check'}), timeout=25) as a: b = a.read()
                im = Image.open(io.BytesIO(b)).convert('RGBA'); ex = im.getextrema(); flat = all(lo == hi for lo, hi in ex[:3]) or ex[3][1] == 0
                if not flat: return q['id'], True, f'z{z} {im.size[0]}px {len(b)}B'
                say = f'empty at z{z}'
            except Exception as e: say = f'{type(e).__name__} {str(e)[:80]}'
    return q['id'], False, say

if __name__ == '__main__':
    L = json.loads(subprocess.check_output(['node', '-e', "process.stdout.write(JSON.stringify(require('%s/src/atlas-data.js')))" % ROOT]))
    dead = []
    with cf.ThreadPoolExecutor(12) as ex:
        for i, good, say in ex.map(one, L):
            print('ok  ' if good else 'DEAD', i, say)
            if not good: dead.append(i)
    json.dump(sorted(dead), open(HERE + '/dead.json', 'w'), indent=0); print(len(L), 'asked,', len(dead), 'without a picture')
