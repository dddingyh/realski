#!/usr/bin/env python3
"""Turn open map data into a skiable resort: assets/resorts/<id>.json + .bin
pip install numpy scipy rasterio pyarrow fsspec aiohttp requests shapely
usage: tools/build_resort.py [id]        (downloads are cached in ./.resort-cache)
Sources: OpenStreetMap via Overture Maps (pistes, lifts, buildings), Copernicus GLO-30 (elevation), Meta/WRI canopy height (trees)."""
import sys, os, re, json, math, collections
import numpy as np, requests, fsspec, rasterio, pyarrow.parquet as pq
from rasterio.windows import from_bounds
from shapely import wkb, wkt
from shapely.geometry import Polygon
from scipy.ndimage import map_coordinates, gaussian_filter, gaussian_filter1d
from concurrent.futures import ThreadPoolExecutor

RESORTS = {
    # origin lon/lat; core box in metres east/north of it (4 m grid); widths by the letter that starts the piste name
    'nanshan': dict(name='北京南山', lon=116.856, lat=40.3287, core=(-560, -700, 560, 760), start='2缆车',
                    width={'A': 24, 'B': 24, 'B3': 15, 'B4': 15, 'B6': 11, 'C': 26, 'C4': 18, 'D1': 20, 'D2': 12, 'M': 14, 'E': 11, 'P': 18, '东': 12, '西': 13, '道': 9}),
}
ID = sys.argv[1] if len(sys.argv) > 1 else 'nanshan'; R = RESORTS[ID]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); CACHE = os.environ.get('RESORT_CACHE', os.path.join(ROOT, '.resort-cache')); os.makedirs(CACHE, exist_ok=True)
OV = 'https://overturemaps-us-west-2.s3.amazonaws.com/'; fs = fsspec.filesystem('https', client_kwargs={'trust_env': True})
KX, KY = 111320 * math.cos(math.radians(R['lat'])), 110950
ll = lambda e, n: (R['lon'] + np.asarray(e) / KX, R['lat'] + np.asarray(n) / KY); en = lambda c: [((x - R['lon']) * KX, (y - R['lat']) * KY) for x, y in (p[:2] for p in c)]
e0, n0, e1, n1 = R['core']; box = (*ll(e0 - 250, n0 - 250), *ll(e1 + 250, n1 + 250)); box = [float(b) for b in box]

def overture(theme, typ, cols):
    p = f'{CACHE}/{ID}-{typ}.json'
    if os.path.exists(p): return json.load(open(p))
    rel = sorted(re.findall(r'<Prefix>release/([\d.-]+)/', requests.get(OV + '?list-type=2&prefix=release/&delimiter=/').text))[-1]; keys, tok = [], ''
    while True:
        r = requests.get(OV + f'?list-type=2&prefix=release/{rel}/theme={theme}/type={typ}/' + ('&continuation-token=' + requests.utils.quote(tok, safe='') if tok else '')).text; keys += re.findall(r'<Key>([^<]+parquet)', r); m = re.search(r'<NextContinuationToken>([^<]+)', r)
        if not m: break
        tok = m[1]
    def one(k):
        f = pq.ParquetFile(fs.open(OV + k, block_size=2**20)); m = f.metadata; ci = {m.schema.column(i).path: i for i in range(m.num_columns)}; out = []
        for g in range(m.num_row_groups):
            s = lambda n, a: getattr(m.row_group(g).column(ci['bbox.' + n]).statistics, a)
            if s('xmin', 'min') > box[2] or s('xmax', 'max') < box[0] or s('ymin', 'min') > box[3] or s('ymax', 'max') < box[1]: continue
            for d in f.read_row_group(g, columns=[c for c in ['bbox', 'geometry', 'names'] + cols if c in f.schema_arrow.names]).to_pylist():
                b = d['bbox']
                if b['xmin'] <= box[2] and b['xmax'] >= box[0] and b['ymin'] <= box[3] and b['ymax'] >= box[1]:
                    out.append(dict(wkt=wkb.loads(d['geometry']).wkt, name=(d.get('names') or {}).get('primary'), tags=dict(d.get('source_tags') or []), **{c: d.get(c) for c in cols if c != 'source_tags'}))
        return out
    with ThreadPoolExecutor(16) as ex: r = [x for l in ex.map(one, keys) for x in l]
    json.dump(r, open(p, 'w'), ensure_ascii=False); return r

def elevation(half):                      # Copernicus tiles are 1 x 1 degree
    la, lo = math.floor(R['lat']), math.floor(R['lon']); u = f'Copernicus_DSM_COG_10_N{la:02d}_00_E{lo:03d}_00_DEM'; p = f'{CACHE}/{u}.tif'
    if not os.path.exists(p): open(p, 'wb').write(requests.get(f'https://copernicus-dem-30m.s3.amazonaws.com/{u}/{u}.tif').content)
    with rasterio.open(p) as d: return d.read(1).astype('f8'), d.transform

def canopy():
    p = f'{CACHE}/{ID}-chm.npz'; M = 6378137; mx = lambda l: M * math.radians(l); my = lambda l: M * math.asinh(math.tan(math.radians(l)))
    if not os.path.exists(p):
        z = 9; x = int((R['lon'] + 180) / 360 * 2**z); y = int((1 - my(R['lat']) / M / math.pi) / 2 * 2**z); k = ''.join(str(((x >> i) & 1) + 2 * ((y >> i) & 1)) for i in range(z - 1, -1, -1))
        with fs.open(f'https://dataforgood-fb-data.s3.amazonaws.com/forests/v1/alsgedi_global_v6_float/chm/{k}.tif', block_size=2**20) as f, rasterio.open(f) as d:
            w = from_bounds(mx(box[0]), my(box[1]), mx(box[2]), my(box[3]), d.transform).round_offsets().round_lengths(); a = d.read(1, window=w); T = d.window_transform(w)
        np.savez_compressed(p, a=a.astype('u1'), t=[T.a, T.e, T.c, T.f])
    d = np.load(p); a, t = d['a'], d['t']
    def at(e, n): lo, la = ll(e, n); return map_coordinates(a.astype('f4'), [(M * np.arcsinh(np.tan(np.radians(la))) - t[3]) / t[1] - .5, (M * np.radians(lo) - t[2]) / t[0] - .5], order=0, cval=0)
    return at

dem, T = elevation(0); dem1 = gaussian_filter(dem, 0.55)
def H(e, n, a=dem1): lo, la = ll(e, n); return map_coordinates(a, [(la - T.f) / T.e - .5, (lo - T.c) / T.a - .5], order=3, mode='nearest')
def resample(p, step=4.0, sig=1.5):
    p = np.array(p, 'f8'); s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; m = max(2, int(s[-1] / step) + 1); u = np.linspace(0, s[-1], m); q = np.c_[np.interp(u, s, p[:, 0]), np.interp(u, s, p[:, 1])]
    if m > 6: q = np.c_[gaussian_filter1d(q[:, 0], sig, mode='nearest'), gaussian_filter1d(q[:, 1], sig, mode='nearest')]
    return q

inside = lambda p: e0 < np.mean([a for a, _ in p]) < e1 and n0 < np.mean([b for _, b in p]) < n1
pistes, lifts = [], []
for d in overture('base', 'land_use', ['subtype', 'class', 'source_tags']):
    g = wkt.loads(d['wkt'])
    if d['subtype'] != 'winter_sports' or g.geom_type != 'LineString' or not inside(en(g.coords)): continue
    q = resample(en(g.coords)); h = H(*q.T)
    if h[0] < h[-1]: q, h = q[::-1], h[::-1]
    nm = d['name'] or ''; w = next((R['width'][k] for k in (nm[:2], nm[:1]) if k in R['width']), 16); L = 4.0 * (len(q) - 1); kind = {'M': 'mogul', 'E': 'wave', 'P': 'park'}.get(nm[:1], '') if d['class'] == 'snow_park' else ''
    h = gaussian_filter1d(h, 4, mode='nearest'); f = h.copy()                 # keep the run gliding: remove uphill bumps that are only noise in 30 m data
    for i in range(1, len(f)): f[i] = min(f[i], f[i - 1] - 0.02 * 4)
    h = np.maximum(f, h - 2.5); pistes.append(dict(name=nm, diff=d['tags'].get('piste:difficulty', 'easy'), kind=kind, w=w, q=q, h=h, L=L))
for d in overture('base', 'infrastructure', ['subtype', 'class', 'source_tags']):
    g = wkt.loads(d['wkt'])
    if d['subtype'] != 'aerialway' or g.geom_type != 'LineString' or not inside(en(g.coords)): continue
    p = en(g.coords); z = H(*np.array(p).T); p = p if z[0] < z[-1] else p[::-1]; lifts.append(dict(name=d['name'] or '', type=d['class'], pts=p))
ch = [l for l in lifts if l['type'] == 'chair_lift']; known = {l['name'] for l in ch}
for l in ch:
    if not l['name']: l['name'] = next(f'{i}缆车' for i in range(1, 9) if f'{i}缆车' not in known)

# ---- fine grid (row 0 = north). Level the pistes across, keep the measured ground elsewhere
ST = 4.0; nx, nz = int((e1 - e0) / ST) + 1, int((n1 - n0) / ST) + 1; EE, NN = np.meshgrid(e0 + np.arange(nx) * ST, n1 - np.arange(nz) * ST); G = H(EE.ravel(), NN.ravel()).reshape(nz, nx); W = np.zeros_like(G); A = np.zeros_like(G); best = np.full_like(G, 1e9)
for p in pistes:
    q, h, r = p['q'], p['h'], p['w'] / 2 + 12; dd = np.full_like(G, 1e9); th = np.zeros_like(G)
    for i in range(len(q) - 1):
        a, b = q[i], q[i + 1]; j0, j1 = int((min(a[0], b[0]) - r - e0) / ST), int((max(a[0], b[0]) + r - e0) / ST) + 2; i0, i1 = int((n1 - max(a[1], b[1]) - r) / ST), int((n1 - min(a[1], b[1]) + r) / ST) + 2; sl = (slice(max(i0, 0), i1), slice(max(j0, 0), j1)); x, y = EE[sl] - a[0], NN[sl] - a[1]; v = b - a; t = np.clip((x * v[0] + y * v[1]) / (v @ v), 0, 1); d = np.hypot(x - t * v[0], y - t * v[1]); m = d < dd[sl]; dd[sl][m] = d[m]; th[sl][m] = (h[i] + t * (h[i + 1] - h[i]))[m]
    k = np.clip((p['w'] / 2 + 12 - dd) / 12, 0, 1); k = k * k * (3 - 2 * k); A += k * th; W += k; best = np.minimum(best, dd - p['w'] / 2)
k = np.minimum(W, 1); G = G * (1 - k) + np.where(W > 0, A / np.maximum(W, 1e-9), 0) * k; G = gaussian_filter(G, 0.9); base = float(np.floor(G.min()))
at = lambda e, n: map_coordinates(G, [(n1 - np.asarray(n)) / ST, (np.asarray(e) - e0) / ST], order=1)

# ---- buildings, trees
blds = []
for d in overture('buildings', 'building', ['height', 'num_floors', 'class']):
    g = wkt.loads(d['wkt'])
    for q in ([g] if g.geom_type == 'Polygon' else g.geoms):
        P = Polygon(en(q.exterior.coords)).simplify(0.8); c = P.centroid
        if P.area < 25 or not (e0 - 200 < c.x < e1 + 200 and n0 < c.y < n1 + 200): continue
        blds.append(dict(h=round(d['height'] or (d['num_floors'] or (3 if P.area > 900 else 1.4)) * 3.1, 1), p=P))
chm = canopy(); rng = np.random.default_rng(3); s = 3.6; ge, gn = np.meshgrid(np.arange(e0 - 200, e1 + 200, s), np.arange(n0 - 200, n1 + 200, s)); ge = ge.ravel() + rng.uniform(-1.4, 1.4, ge.size); gn = gn.ravel() + rng.uniform(-1.4, 1.4, gn.size); hh = chm(ge, gn)
keep = (hh >= 3) & (rng.random(hh.size) < np.clip(hh / 9, 0.35, 1)); ge, gn, hh = ge[keep], gn[keep], hh[keep]
def dist(e, n, line): d = np.full(e.shape, 1e9); q = np.array(line); [np.minimum(d, np.hypot(e - (a[0] + np.clip(((e - a[0]) * (b - a)[0] + (n - a[1]) * (b - a)[1]) / max((b - a) @ (b - a), 1e-9), 0, 1) * (b - a)[0]), n - (a[1] + np.clip(((e - a[0]) * (b - a)[0] + (n - a[1]) * (b - a)[1]) / max((b - a) @ (b - a), 1e-9), 0, 1) * (b - a)[1])), out=d) for a, b in zip(q[:-1], q[1:])]; return d
ok = np.ones(ge.shape, bool)
for p in pistes: ok &= dist(ge, gn, p['q']) > (0 if p['name'].startswith('道外') else p['w'] / 2 + 2.5)
for l in lifts: ok &= dist(ge, gn, l['pts']) > (5 if l['type'] == 'chair_lift' else 3)
for b in blds: c = b['p'].centroid; r = math.sqrt(b['p'].area) * 0.8 + 2; ok &= np.hypot(ge - c.x, gn - c.y) > r
ge, gn, hh = ge[ok], gn[ok], hh[ok]

# ---- surroundings: 30 m to +-2.4 km, 150 m to +-12 km
def ring(half, step): m = int(2 * half / step) + 1; a = np.arange(m) * step; E, N = np.meshgrid(-half + a, half - a); return m, H(E.ravel(), N.ravel(), dem1 if step < 60 else gaussian_filter(dem, 2))
m1, r1 = ring(2400, 30); m2, r2 = ring(12000, 150); i16 = lambda a, k: np.clip(np.round((a - base) * k), -32767, 32767).astype('<i2').tobytes()
parts = [i16(G.ravel(), 100), i16(r1, 20), i16(r2, 10), np.round(np.c_[ge, -gn] * 10).astype('<i2').tobytes(), hh.astype('u1').tobytes()]; off = np.r_[0, np.cumsum([len(x) for x in parts])]
rd = lambda p, k=1: [[round(float(a), k), round(-float(b), k)] for a, b in p]
J = dict(id=ID, name=R['name'], lon=R['lon'], lat=R['lat'], base=base, start=R['start'], grid=dict(x0=e0, z0=-n1, nx=nx, nz=nz, step=ST), rings=[dict(half=2400, step=30, n=m1, k=20), dict(half=12000, step=150, n=m2, k=10)], trees=len(ge), off=[int(o) for o in off],
         pistes=[dict(name=p['name'], diff=p['diff'], kind=p['kind'], w=p['w'], pts=rd(p['q'][::2] if len(p['q']) > 6 else p['q'])) for p in pistes], lifts=[dict(name=l['name'], type=l['type'], pts=rd(l['pts'])) for l in lifts],
         buildings=[dict(h=b['h'], pts=rd(list(b['p'].exterior.coords)[:-1])) for b in blds])
O = f'{ROOT}/assets/resorts/{ID}'; json.dump(J, open(O + '.json', 'w'), ensure_ascii=False, separators=(',', ':')); open(O + '.bin', 'wb').write(b''.join(parts))
print(f"{R['name']}: {len(pistes)} pistes, {len(lifts)} lifts, {len(blds)} buildings, {len(ge)} trees; elevation {G.min():.0f}-{G.max():.0f} m; files {os.path.getsize(O+'.json')//1024} + {os.path.getsize(O+'.bin')//1024} KB")
for p in pistes: h = at(*p['q'].T); g = np.degrees(np.arctan(-np.gradient(h, 4.0))); print(f"  {p['name'] or '?':14s} {p['diff']:13s}{p['kind']:6s} {p['L']:4.0f} m  drop {h[0]-h[-1]:4.0f}  mean {np.degrees(np.arctan((h[0]-h[-1])/p['L'])):4.1f}  max {g.max():4.1f} deg")
