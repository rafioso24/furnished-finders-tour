# Builds the Pool & Clubhouse community center plus the lake terrain between the house and the clubhouse.
# Run: /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python blender/build_community.py -- tour
# Output: <outdir>/community.glb and <outdir>/community.json
# Units: 1 Blender unit = 1 foot. Authoring coordinates are the tour's (three.js) coordinates:
#   x east, y up, z south. The script converts to Blender (x, -z, y); the glTF exporter converts back.
import bpy, bmesh, math, json, random, sys, os
import numpy as np
from mathutils import Vector, Matrix, geometry

OUT = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else 'tour'
# Local community coordinates -> world: the clubhouse sits ~1,240 ft NNE of the house (from the owner's map, 1.46 ft per map pixel).
OX, OZ = 485.0, -1191.0
HOUSE = (10.0, 25.0)
MAPPX = 1.46
def MAPW(px, py): return (HOUSE[0] + (px - 340) * MAPPX, HOUSE[1] + (py - 950) * MAPPX)

random.seed(11); np.random.seed(11)
ox = oz = 0.0
oy = 0.0; LV2 = False   # oy lifts boxes to the clubhouse 2nd floor; LV2 sends their colliders to COLS2 (y-banded)
MATS, BM, COLS, COLS2 = {}, {}, [], []

def lin(c): return c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
def hexlin(h): h = h.lstrip('#'); return tuple(lin(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4))
def mk(name, color, tex=None, tile=8.0, alpha=1.0, emit=None):
    MATS[name] = dict(color=color, tex=tex, tile=tile, alpha=alpha, emit=emit)

# ---------------- textures (numpy, tileable enough) ----------------
IMGS = {}
def mktex(name, w, h, fn):
    a = np.ones((h, w, 4), dtype=np.float32); fn(a, w, h)
    im = bpy.data.images.new(name, w, h, alpha=False)
    im.pixels = a.ravel().tolist(); im.pack(); IMGS[name] = im
def col3(h): return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], dtype=np.float32)
def noise(w, h, s): return np.random.rand(h, w).astype(np.float32) * s
def t_paver(a, w, h):
    base = col3('#dcbfa6'); n = 4; cs = w // n
    for r in range(n):
        for c in range(n):
            a[r * cs:(r + 1) * cs, c * cs:(c + 1) * cs, :3] = base * (1 + (random.random() - .5) * .12)
    a[:, :, :3] += (noise(w, h, .05))[:, :, None] - .025
    for k in range(n):
        a[k * cs:k * cs + 2, :, :3] = col3('#b99e88'); a[:, k * cs:k * cs + 2, :3] = col3('#b99e88')
def t_stone(a, w, h):
    pts = np.random.rand(46, 2) * [w, h]; yy, xx = np.mgrid[0:h, 0:w]
    best = np.full((h, w), 1e9, np.float32); sec = np.full((h, w), 1e9, np.float32); idx = np.zeros((h, w), int)
    for i, (px, py) in enumerate(pts):
        for dx in (-w, 0, w):
            for dy in (-h, 0, h):
                d = np.hypot(xx - px - dx, yy - py - dy)
                m = d < best; sec = np.where(m, best, np.minimum(sec, d)); idx = np.where(m, i, idx); best = np.where(m, d, best)
    tone = np.array([.80 + random.random() * .16 for _ in pts])[idx]
    for ch, k in enumerate((1, .98, .93)): a[:, :, ch] = tone * k
    edge = (sec - best) < 3.2; a[edge, :3] = col3('#8f897d')
def t_cedar(a, w, h):
    yy, xx = np.mgrid[0:h, 0:w]; u = ((xx + yy) % w) / w; board = (u * 8).astype(int)
    tone = np.array([.85 + random.random() * .3 for _ in range(9)])[board]
    base = col3('#b0612f'); a[:, :, :3] = base * tone[:, :, None] * (1 - .12 * np.random.rand(h, w))[:, :, None]
    edge = ((u * 8) % 1) < .05; a[edge, :3] = col3('#5a2f16')
def t_slate(a, w, h):
    n = 4; cs = w // n
    for r in range(n):
        for c in range(n):
            a[r * cs:(r + 1) * cs, c * cs:(c + 1) * cs, :3] = col3('#3a3b3f') * (.8 + random.random() * .4)
    a[:, :, :3] *= (1 - noise(w, h, .12))[:, :, None]
    for k in range(n): a[k * cs:k * cs + 2, :, :3] = col3('#222326'); a[:, k * cs:k * cs + 2, :3] = col3('#222326')
def t_thatch(a, w, h):
    cols = np.random.rand(w); base = col3('#a58a5a')
    for x in range(w): a[:, x, :3] = base * (.7 + cols[x] * .5)
    a[:, :, :3] *= (1 - noise(w, h, .25))[:, :, None]
    for y in range(0, h, 16): a[y:y + 2, :, :3] *= .75
def t_shingle(a, w, h):
    rows = 8; rh = h // rows
    for r in range(rows):
        off = (r % 2) * (w // 8)
        for c in range(8):
            x0 = (c * (w // 4) + off) % w
            a[r * rh:(r + 1) * rh - 2, x0:x0 + w // 4 - 2, :3] = col3('#5a4d4a') * (.8 + random.random() * .4)
    a[:, :, :3] *= (1 - noise(w, h, .1))[:, :, None]
def t_carpet(a, w, h): a[:, :, :3] = col3('#5b6864') * (.9 + noise(w, h, .2))[:, :, None]
def t_stucco(a, w, h): a[:, :, :3] = col3('#f1e6cb') * (.94 + noise(w, h, .1))[:, :, None]
def t_grass(a, w, h):
    a[:, :, :3] = col3('#6aa83e') * (.85 + noise(w, h, .3))[:, :, None]
    for _ in range(300):
        x, y = random.randrange(w), random.randrange(h); a[y:y + 3, x:x + 3, :3] *= (.8 + random.random() * .4)
def t_court(a, w, h): a[:, :, :3] = col3('#2a56b0') * (.96 + noise(w, h, .08))[:, :, None]

mktex('t_paver', 256, 256, t_paver); mktex('t_stone', 256, 256, t_stone); mktex('t_cedar', 256, 256, t_cedar)
mktex('t_slate', 256, 256, t_slate); mktex('t_thatch', 128, 128, t_thatch); mktex('t_shingle', 256, 256, t_shingle)
mktex('t_carpet', 128, 128, t_carpet); mktex('t_stucco', 128, 128, t_stucco); mktex('t_grass', 256, 256, t_grass)
mktex('t_court', 128, 128, t_court)

# ---------------- materials ----------------
mk('deck', '#ffffff', 't_paver', 8); mk('coping', '#d9a073'); mk('pool_floor', '#8fdce0'); mk('pool_wall', '#86d3d8'); mk('pool_step', '#a8e3e6')
mk('water', '#2fc4d8', alpha=.72); mk('lane', '#2c63ad'); mk('steel', '#c4c8cc'); mk('rope', '#f2f2f2'); mk('float_b', '#2c63ad')
mk('lounge', '#f3f3f0'); mk('umbr', '#0e7f86'); mk('black', '#1c1c1f'); mk('lampglass', '#fff3cf', emit='#fff3cf')
mk('thatch', '#ffffff', 't_thatch', 4); mk('wood', '#7a5a3a'); mk('woodDk', '#4a3322'); mk('white', '#f4f1ea'); mk('tabletop', '#efefea')
mk('stucco', '#ffffff', 't_stucco', 8); mk('band', '#a85c3c'); mk('roofgrey', '#6a6c6e'); mk('shingle', '#ffffff', 't_shingle', 6)
mk('win', '#27585e'); mk('glass', '#4a7f88', alpha=.35); mk('hedge', '#2f6a36'); mk('hedge2', '#3a7a3c'); mk('concrete', '#c9c4b8')
mk('court_green', '#4c8b5d'); mk('court_blue', '#ffffff', 't_court', 12); mk('line', '#f3f3f3'); mk('fence_dark', '#1c2420'); mk('pole', '#9aa0a3'); mk('net', '#202020', alpha=.5)
mk('bil_wall', '#8fa5a8'); mk('wain', '#f1efe8'); mk('carpet', '#ffffff', 't_carpet', 6); mk('felt', '#1f7d6c'); mk('tablewood', '#6b4332')
mk('sofa', '#7d8a5a'); mk('pend', '#f4f1e6', emit='#f4efd8'); mk('door_wood', '#6e3d2a'); mk('brass', '#c9a14a'); mk('frame', '#2a2522'); mk('frame_in', '#cfc8b8')
mk('slate', '#ffffff', 't_slate', 6); mk('carpet_brown', '#6b4a3d'); mk('stone', '#ffffff', 't_stone', 10); mk('cedar', '#ffffff', 't_cedar', 8)
mk('beam', '#f1eee6'); mk('ceil', '#dedcd6'); mk('ptable', '#4c50a8'); mk('foos', '#d9a441'); mk('bike', '#2a2a2e'); mk('red', '#c0261d'); mk('sign', '#14423a'); mk('letters', '#f1ecd8')
mk('ground', '#ffffff', 't_grass', 30); mk('lake', '#4d7f91'); mk('roof_o', '#c76f45'); mk('roof_g', '#7d8084'); mk('roof_t', '#a9503a'); mk('wall_c', '#efe3c8')
mk('tree1', '#3b7a3a'); mk('tree2', '#4c8f3f'); mk('tree3', '#2f6a36'); mk('road', '#5e6064')

# ---------------- mesh primitives ----------------
def bmfor(name):
    if name not in BM:
        b = bmesh.new(); b.loops.layers.uv.new('UVMap'); BM[name] = b
    return BM[name]

def face(name, pts, center=None, want=None):
    """pts are world three-space (x,y,z). center: outward = away from it. want: normal should point along this vector."""
    n = Vector((0, 0, 0))
    for i in range(len(pts)):
        a, b = pts[i], pts[(i + 1) % len(pts)]
        n += Vector(((a[1] - b[1]) * (a[2] + b[2]), (a[2] - b[2]) * (a[0] + b[0]), (a[0] - b[0]) * (a[1] + b[1])))
    if n.length < 1e-9: return
    c = Vector((sum(p[0] for p in pts), sum(p[1] for p in pts), sum(p[2] for p in pts))) / len(pts)
    if center is not None and n.dot(c - Vector(center)) < 0: pts = pts[::-1]; n = -n
    if want is not None and n.dot(Vector(want)) < 0: pts = pts[::-1]; n = -n
    bm = bmfor(name)
    try: f = bm.faces.new([bm.verts.new((p[0], -p[2], p[1])) for p in pts])
    except ValueError: return
    t = MATS[name]['tile']; uvl = bm.loops.layers.uv.active
    ax = max(range(3), key=lambda i: abs(n[i]))
    for loop, p in zip(f.loops, pts):
        u, v = (p[0] / t, p[2] / t) if ax == 1 else ((p[2] / t, p[1] / t) if ax == 0 else (p[0] / t, p[1] / t))
        loop[uvl].uv = (u, v)

def box(x0, x1, y0, y1, z0, z1, m, col=False):
    xs, ys, zs = (x0 + ox, x1 + ox), (y0 + oy, y1 + oy), (z0 + oz, z1 + oz)
    c = [(x, y, z) for x in xs for y in ys for z in zs]
    ctr = ((xs[0] + xs[1]) / 2, (ys[0] + ys[1]) / 2, (zs[0] + zs[1]) / 2)
    for idx in [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]:
        face(m, [c[i] for i in idx], center=ctr)
    if col: (COLS2 if LV2 else COLS).append([min(x0, x1) + ox, max(x0, x1) + ox, min(z0, z1) + oz, max(z0, z1) + oz])

def boxrx(x0, x1, y0, y1, z0, z1, m, ang, py, pz):
    """Box rotated about an x-parallel axis through (py,pz). Positive ang lifts the +z end."""
    s, c_ = math.sin(ang), math.cos(ang)
    def R(y, z): return (py + (y - py) * c_ + (z - pz) * s, pz - (y - py) * s + (z - pz) * c_)
    pts = []
    for x in (x0 + ox, x1 + ox):
        for y in (y0, y1):
            for z in (z0 + oz, z1 + oz):
                ry, rz = R(y, z - oz); pts.append((x, ry, rz + oz))
    ctr = tuple(sum(p[i] for p in pts) / 8 for i in range(3))
    for idx in [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]:
        face(m, [pts[i] for i in idx], center=ctr)

def circ(cx, cz, r, n=32): return [(cx + r * math.cos(2 * math.pi * i / n), cz + r * math.sin(2 * math.pi * i / n)) for i in range(n)]

def cylinder(cx, cz, r, y0, y1, m, n=14, col=False, r1=None):
    r1 = r if r1 is None else r1
    top = [(cx + ox + r1 * math.cos(2 * math.pi * i / n), y1, cz + oz + r1 * math.sin(2 * math.pi * i / n)) for i in range(n)]
    bot = [(cx + ox + r * math.cos(2 * math.pi * i / n), y0, cz + oz + r * math.sin(2 * math.pi * i / n)) for i in range(n)]
    ctr = (cx + ox, (y0 + y1) / 2, cz + oz)
    for i in range(n):
        j = (i + 1) % n; face(m, [bot[i], bot[j], top[j], top[i]], center=ctr)
    face(m, top, center=ctr); face(m, bot, center=ctr)
    if col: COLS.append([cx - r + ox, cx + r + ox, cz - r + oz, cz + r + oz])

def cone(cx, cz, r, y0, y1, m, n=28, both=True):
    apex = (cx + ox, y1, cz + oz)
    ring = [(cx + ox + r * math.cos(2 * math.pi * i / n), y0, cz + oz + r * math.sin(2 * math.pi * i / n)) for i in range(n)]
    ctr = (cx + ox, (y0 + y1) / 2, cz + oz)
    for i in range(n):
        j = (i + 1) % n; face(m, [ring[i], ring[j], apex], center=ctr)
        if both: face(m, [ring[j], ring[i], apex], center=(cx + ox, y1 + 50, cz + oz))

def flatpoly(m, outer, holes, y):
    pls = [outer] + holes
    pl3 = [[Vector((x + ox, -(z + oz), 0)) for x, z in pl] for pl in pls]
    tris = geometry.tessellate_polygon(pl3)
    pts = [p for pl in pls for p in pl]
    for a, b, c in tris:
        face(m, [(pts[i][0] + ox, y, pts[i][1] + oz) for i in (a, b, c)], want=(0, 1, 0))

def blob(m, x, y, z, sx, sy, sz):
    bm = bmfor(m)
    bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1.0, matrix=Matrix.Translation(Vector((x + ox, -(z + oz), y))) @ Matrix.Diagonal((sx, sz, sy, 1)))

def inside(pt, poly):
    x, z = pt; c = False
    for i in range(len(poly)):
        x1, z1 = poly[i]; x2, z2 = poly[(i + 1) % len(poly)]
        if (z1 > z) != (z2 > z) and x < (x2 - x1) * (z - z1) / (z2 - z1) + x1: c = not c
    return c

# ======================================================================
# COMMUNITY CENTER (local coords, then offset by OX, OZ)
# ======================================================================
ox, oz = OX, OZ
NODES, EDGES, PALMS = {}, [], []
def node(k, x, z, y=0): NODES[k] = [x + OX, z + OZ, y]

# ---- deck, pools ----
DECK = [(0, 0), (110, 0), (110, 84), (0, 84)]
# From the aerial photo (19, 20): the wide arm runs along the clubhouse, the narrower leg points away from it on the west side;
# the round kiddie pool sits east of the leg, the hot tub is the farthest thing from the clubhouse.
POOL = [(20, 14), (44, 14), (44, 38), (80, 38), (80, 74), (20, 74)]
COPE = [(19, 13), (45, 13), (45, 37), (81, 37), (81, 75), (19, 75)]
KIDS, SPA = (74, 22, 7.5), (68, 7, 3.5)
flatpoly('deck', DECK, [COPE, circ(KIDS[0], KIDS[1], KIDS[2] + 1), circ(SPA[0], SPA[1], SPA[2] + 1)], .05)
flatpoly('concrete', [(50, -40), (60, -40), (60, 0), (50, 0)], [], .03)
flatpoly('coping', COPE, [POOL], .06)
for cx, cz, r in (KIDS, SPA):
    flatpoly('coping', circ(cx, cz, r + 1), [circ(cx, cz, r)], .06)
    flatpoly('pool_floor', circ(cx, cz, r), [], -3.0 if r < 5 else -2.5)
    flatpoly('water', circ(cx, cz, r), [], -.3)
    n = 32
    for i in range(n):
        a, b = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
        P0 = (cx + ox + r * math.cos(a), cz + oz + r * math.sin(a)); P1 = (cx + ox + r * math.cos(b), cz + oz + r * math.sin(b))
        face('pool_wall', [(P0[0], -3, P0[1]), (P1[0], -3, P1[1]), (P1[0], .06, P1[1]), (P0[0], .06, P0[1])], want=(cx + ox - (P0[0] + P1[0]) / 2, 0, cz + oz - (P0[1] + P1[1]) / 2))
    COLS.append([cx - r - 1 + ox, cx + r + 1 + ox, cz - r - 1 + oz, cz + r + 1 + oz])
flatpoly('pool_floor', POOL, [], -5.0); flatpoly('water', POOL, [], -.35)
for i in range(len(POOL)):
    (ax_, az_), (bx_, bz_) = POOL[i], POOL[(i + 1) % len(POOL)]
    mx, mz = (ax_ + bx_) / 2, (az_ + bz_) / 2
    if az_ == bz_:
        sg = 1 if inside((mx, mz + .3), POOL) else -1   # +1: pool interior lies at +z, so the wall goes outside at -z
        box(min(ax_, bx_), max(ax_, bx_), -5, .06, (az_ - .25 if sg == 1 else az_), (az_ if sg == 1 else az_ + .25), 'pool_wall')
    else:
        sg = 1 if inside((mx + .3, mz), POOL) else -1
        box((ax_ - .25 if sg == 1 else ax_), (ax_ if sg == 1 else ax_ + .25), -5, .06, min(az_, bz_), max(az_, bz_), 'pool_wall')
COLS.append([19 + OX, 81 + OX, 37 + OZ, 75 + OZ]); COLS.append([19 + OX, 45 + OX, 13 + OZ, 37 + OZ])
for z in (47, 56, 65): box(22, 78, -4.98, -4.95, z - .3, z + .3, 'lane')
for x in range(22, 78, 2): box(x - .4, x + .4, -.45, -.12, 55.75, 56.25, 'float_b' if (x // 2) % 2 else 'rope')
box(22, 78, -.3, -.22, 55.95, 56.05, 'rope')
for k in range(3): box(80 - 1.4 * (k + 1), 80, -5, -1.2 * (k + 1), 52, 64, 'pool_step')
for z in (51.4, 64.6):
    box(80.7, 80.95, 0, 3.4, z - .12, z + .12, 'steel'); box(76.5, 80.95, 3.2, 3.4, z - .12, z + .12, 'steel'); box(76.5, 76.75, 1.2, 3.4, z - .12, z + .12, 'steel')

# ---- pool labels: three standing signs (text faces the walker who enters from the gate) ----
def label_sign(text, x, z, w, size=.62):
    box(x - .08, x + .08, 0, 3.6, z - .08, z + .08, 'steel'); box(x - w / 2, x + w / 2, 3.6, 5.3, z - .07, z + .07, 'sign')
    try:
        bpy.ops.object.text_add(location=(0, 0, 0)); to = bpy.context.object; to.data.body = text; to.data.size = size; to.data.align_x = 'CENTER'; to.data.align_y = 'CENTER'
        bpy.ops.object.convert(target='MESH'); me = to.data
        me.transform(Matrix.Translation(Vector((x + OX, -(z + OZ) + .1, 4.45))) @ Matrix.Rotation(math.radians(90), 4, 'X') @ Matrix.Rotation(math.pi, 4, 'Y'))
        bm = bmfor('letters'); bm.from_mesh(me)
        for f in bm.faces: f.smooth = False
        bpy.data.objects.remove(to)
    except Exception as e: print('label skipped', e)
    COLS.append([x - .2 + OX, x + .2 + OX, z - .2 + OZ, z + .2 + OZ])
label_sign('MAIN POOL WITH SWIM LANE', 62, 33.5, 9.6, .55); label_sign('KIDDIE POOL', 74, 12.5, 4.6, .5); label_sign('HOT TUB', 68, 1.8, 3.4, .5)

# ---- fences ----
def iron_fence(ax, c, a0, a1, gaps=(), h=5.0):
    segs, cur = [], a0
    for g0, g1 in sorted(gaps): segs.append((cur, g0)); cur = g1
    segs.append((cur, a1))
    for s0, s1 in segs:
        if s1 - s0 < .1: continue
        if ax == 'x':
            box(s0, s1, h - .3, h - .15, c - .08, c + .08, 'black'); box(s0, s1, .5, .65, c - .08, c + .08, 'black')
            x = s0
            while x <= s1: box(x - .05, x + .05, 0, h, c - .05, c + .05, 'black'); x += .7
            COLS.append([s0 + ox, s1 + ox, c - .2 + oz, c + .2 + oz])
        else:
            box(c - .08, c + .08, h - .3, h - .15, s0, s1, 'black'); box(c - .08, c + .08, .5, .65, s0, s1, 'black')
            z = s0
            while z <= s1: box(c - .05, c + .05, 0, h, z - .05, z + .05, 'black'); z += .7
            COLS.append([c - .2 + ox, c + .2 + ox, s0 + oz, s1 + oz])
iron_fence('x', 0, 0, 110, [(52, 58)]); iron_fence('z', 0, 0, 84, []); iron_fence('z', 110, 0, 84, [(38, 46)])
for gx in (51.2, 58.8): box(gx - .6, gx + .6, 0, 7, -.6, .6, 'stucco', col=True); box(gx - .8, gx + .8, 7, 7.3, -.8, .8, 'white')
box(51.2, 58.8, 8.3, 11.5, -.15, .15, 'sign'); box(51.2, 51.8, 7, 8.3, -.12, .12, 'white'); box(58.2, 58.8, 7, 8.3, -.12, .12, 'white')
try:
    bpy.ops.object.text_add(location=(0, 0, 0)); to = bpy.context.object; to.data.body = 'POOL & CLUBHOUSE'; to.data.size = .95; to.data.align_x = 'CENTER'; to.data.align_y = 'CENTER'
    bpy.ops.object.convert(target='MESH'); me = to.data
    me.transform(Matrix.Translation(Vector((55 + OX, -(OZ - .2), 9.9))) @ Matrix.Rotation(math.radians(90), 4, 'X'))
    bm = bmfor('letters'); bm.from_mesh(me)
    for f in bm.faces: f.smooth = False
    bpy.data.objects.remove(to)
except Exception as e: print('text skipped', e)

# ---- tiki huts ----
def tiki(cx, cz, r=7.0, tables=False):
    for i in range(6):
        a = 2 * math.pi * i / 6; px, pz = cx + (r - .6) * math.cos(a), cz + (r - .6) * math.sin(a)
        box(px - .3, px + .3, 0, 8.2, pz - .3, pz + .3, 'wood', col=True)
    cone(cx, cz, r + 2.4, 7.6, 7.6 + (r + 2.4) * .85, 'thatch', n=28)
    cylinder(cx, cz, r - .2, 8.0, 8.5, 'woodDk', n=18)
    if tables:
        for tx, tz in ((cx - 2.5, cz + .5), (cx + 2.2, cz + 1.8), (cx + .3, cz - 2.6)):
            cylinder(tx, tz, 1.5, 2.55, 2.75, 'tabletop', n=14); box(tx - .1, tx + .1, 0, 2.55, tz - .1, tz + .1, 'steel', col=False)
            COLS.append([tx - 1.5 + ox, tx + 1.5 + ox, tz - 1.5 + oz, tz + 1.5 + oz])
            for k in range(3):
                a = 2 * math.pi * k / 3 + 1; qx, qz = tx + 2.1 * math.cos(a), tz + 2.1 * math.sin(a); box(qx - .7, qx + .7, 1.4, 1.6, qz - .7, qz + .7, 'lounge'); box(qx - .7, qx + .7, 0, 1.4, qz - .1, qz + .1, 'lounge')
tiki(8, 32, 7); tiki(96, 72, 7, True)

# ---- deck furniture ----
def lounger(x, z, s=1):
    zs = lambda d: z + d * s
    box(x - 1, x + 1, 1.0, 1.15, min(zs(-2.4), zs(.9)), max(zs(-2.4), zs(.9)), 'lounge')
    ang = .55 * s
    boxrx(x - 1, x + 1, 1.0, 1.15, min(zs(.9), zs(3.4)), max(zs(.9), zs(3.4)), 'lounge', ang, 1.1, zs(.9))
    for dx in (-.9, .9):
        for dz in (-2.3, .8): box(x + dx - .06, x + dx + .06, 0, 1.0, zs(dz) - .06, zs(dz) + .06, 'lounge')
    COLS.append([x - 1 + ox, x + 1 + ox, min(zs(-2.4), zs(3.4)) + oz, max(zs(-2.4), zs(3.4)) + oz])
for i in range(6): lounger(24 + 6 * i, 8, 1)
for z in (36, 43, 50, 57): lounger(88, z, 1)
for x in (24, 31, 38): lounger(x, 79, -1)
def umbrella(x, z):
    cylinder(x, z, 1.0, 0, .3, 'white', n=10); box(x - .08, x + .08, .3, 7.2, z - .08, z + .08, 'steel'); cone(x, z, .6, 3.0, 7.6, 'umbr', n=10, both=False)
    COLS.append([x - .5 + ox, x + .5 + ox, z - .5 + oz, z + .5 + oz])
for x, z in ((27, 11), (39, 11), (93, 40), (93, 53), (24, 81), (40, 81)): umbrella(x, z)
def lamp(x, z):
    box(x - .15, x + .15, 0, 11, z - .15, z + .15, 'black', col=True); box(x - .5, x + .5, 11, 12.2, z - .5, z + .5, 'lampglass'); box(x - .65, x + .65, 12.2, 12.4, z - .65, z + .65, 'black')
for x, z in ((30, 6), (56, 26), (14, 50), (96, 30), (50, 80), (102, 12)): lamp(x, z)
for i in range(46):
    z = 1.5 + i * 1.75; blob('hedge2' if i % 2 else 'hedge', 112.4, 2.2, z, 1.4, 2.0, 1.5)

# ---- tennis courts (4 in a row, east of the deck, per the owner's map) ----
box(118, 280, -.2, .05, 0, 100, 'court_green')
COURTS = [125 + 37 * i for i in range(4)]
for x0 in COURTS:
    box(x0, x0 + 36, .05, .07, 11, 89, 'court_blue')
    for (a, b, c, d) in ((x0, x0 + .2, 11, 89), (x0 + 35.8, x0 + 36, 11, 89), (x0 + 4.5, x0 + 4.7, 11, 89), (x0 + 31.3, x0 + 31.5, 11, 89), (x0, x0 + 36, 11, 11.2), (x0, x0 + 36, 88.8, 89), (x0 + 4.5, x0 + 31.5, 29, 29.2), (x0 + 4.5, x0 + 31.5, 70.8, 71), (x0 + 17.9, x0 + 18.1, 29, 71)):
        box(a, b, .07, .09, c, d, 'line')
    box(x0 - .3, x0 + .1, 0, 3.6, 49.8, 50.2, 'pole'); box(x0 + 35.9, x0 + 36.3, 0, 3.6, 49.8, 50.2, 'pole')
    box(x0, x0 + 36, .6, 3.0, 49.95, 50.05, 'net'); box(x0, x0 + 36, 2.9, 3.1, 49.9, 50.1, 'white')
    COLS.append([x0 - .5 + ox, x0 + 36.5 + ox, 49.6 + oz, 50.4 + oz])
    px = x0 + 18
    for z in (4, 96):
        box(px - .35, px + .35, 0, 32, z - .35, z + .35, 'pole', col=True); box(px - 1.6, px + 1.6, 32, 33.1, z - .5, z + .5, 'black'); box(px - 1.4, px + 1.4, 31.9, 32.0, z - .4, z + .4, 'lampglass')
def tennis_fence(ax, c, a0, a1, gaps=()):
    segs, cur = [], a0
    for g0, g1 in sorted(gaps): segs.append((cur, g0)); cur = g1
    segs.append((cur, a1))
    for s0, s1 in segs:
        if ax == 'x':
            box(s0, s1, 0, 10, c - .12, c + .12, 'fence_dark', col=True); box(s0, s1, 10, 10.2, c - .15, c + .15, 'pole')
            for x in range(int(s0), int(s1) + 1, 10): box(x - .2, x + .2, 0, 10.3, c - .2, c + .2, 'pole')
        else:
            box(c - .12, c + .12, 0, 10, s0, s1, 'fence_dark', col=True); box(c - .15, c + .15, 10, 10.2, s0, s1, 'pole')
            for z in range(int(s0), int(s1) + 1, 10): box(c - .2, c + .2, 0, 10.3, z - .2, z + .2, 'pole')
tennis_fence('x', 0, 118, 280); tennis_fence('x', 100, 118, 280); tennis_fence('z', 280, 0, 100); tennis_fence('z', 118, 0, 100, [(38, 46)])
for bx in (180, 217): box(bx - 2.5, bx + 2.5, 1.5, 1.7, 96, 97.4, 'white', col=True); box(bx - 2.5, bx + 2.5, 1.7, 3.2, 97.3, 97.5, 'white'); box(bx - 2.4, bx - 2.2, 0, 1.5, 96.2, 97.2, 'white'); box(bx + 2.2, bx + 2.4, 0, 1.5, 96.2, 97.2, 'white')

# ---- clubhouse ----
XL, XR, ZF, ZB = 10, 100, 84, 114
def wallx(z, xa, xb, gaps, y1=20, t=.6, m='stucco'):
    cur = xa
    for a, b, y0, yy1, win in sorted(gaps):
        box(cur, a, 0, y1, z - t / 2, z + t / 2, m, col=True)
        if y0 > 0: box(a, b, 0, y0, z - t / 2, z + t / 2, m)
        box(a, b, yy1, y1, z - t / 2, z + t / 2, m)
        if win: COLS.append([a + ox, b + ox, z - t / 2 + oz, z + t / 2 + oz])
        cur = b
    box(cur, xb, 0, y1, z - t / 2, z + t / 2, m, col=True)
def wallz(x, za, zb, gaps, y1=20, t=.6, m='stucco'):
    cur = za
    for a, b, y0, yy1, win in sorted(gaps):
        box(x - t / 2, x + t / 2, 0, y1, cur, a, m, col=True)
        if y0 > 0: box(x - t / 2, x + t / 2, 0, y0, a, b, m)
        box(x - t / 2, x + t / 2, yy1, y1, a, b, m)
        if win: COLS.append([x - t / 2 + ox, x + t / 2 + ox, a + oz, b + oz])
        cur = b
    box(x - t / 2, x + t / 2, 0, y1, cur, zb, m, col=True)
SGAPS = [(38, 44, 0, 8.5, False), (62, 68, 0, 8.5, False), (14, 26, 3, 8, True), (48, 53, 3, 8, True), (78, 92, 3, 8, True)]
wallx(ZF, XL, XR, SGAPS); wallx(ZB, XL, XR, []); wallz(XL, ZF, ZB, [(96, 104, 3, 8, True)]); wallz(XR, ZF, ZB, [])
for a, b, y0, y1, win in SGAPS:
    if win:
        box(a, b, y0, y1, ZF - .06, ZF + .06, 'glass')
        for k in range(int((b - a) / 4) + 1): box(a + k * (b - a) / max(1, int((b - a) / 4)) - .06, a + k * (b - a) / max(1, int((b - a) / 4)) + .06, y0, y1, ZF - .15, ZF + .15, 'white')
        box(a - .1, b + .1, y0 - .15, y0, ZF - .5, ZF + .3, 'white')
    else:
        box(a - .4, a, 0, y1 + .6, ZF - .45, ZF + .35, 'white'); box(b, b + .4, 0, y1 + .6, ZF - .45, ZF + .35, 'white'); box(a - .4, b + .4, y1, y1 + .6, ZF - .45, ZF + .35, 'woodDk')
for x in range(10, 101, 15): box(x - .6, x + .6, 0, 20, ZF - 1.0, ZF - .3, 'stucco')
box(XL, XR, 17, 19.5, ZF - 1.1, ZF - .3, 'band')
for i in range(9):
    x = 17 + 9 * i; box(x - 2.2, x + 2.2, 11.5, 15.5, ZF - .45, ZF - .3, 'win'); box(x - 2.5, x - 2.2, 11.3, 15.7, ZF - .5, ZF - .3, 'white'); box(x + 2.2, x + 2.5, 11.3, 15.7, ZF - .5, ZF - .3, 'white')
    box(x - 2.5, x + 2.5, 11.3, 11.5, ZF - .5, ZF - .3, 'white'); box(x - 2.5, x + 2.5, 15.5, 15.7, ZF - .5, ZF - .3, 'white'); box(x - 2.8, x + 2.8, 10.1, 10.5, ZF - 2.0, ZF - .3, 'white')
for x0, x1 in ((10, 28), (82, 100)): boxrx(x0, x1, 14.5, 15.0, 80.7, 86.05, 'shingle', 1.0, 14.5, 80.7)
for x in range(14, 100, 12):
    box(x - .1, x + .1, 11.5, 15.5, ZB + .25, ZB + .4, 'win')
box(XL, XR, 20, 20.3, ZF, ZB, 'roofgrey')
for (a, b, c, d) in ((XL - .3, XR + .3, ZF - .3, ZF + .3), (XL - .3, XR + .3, ZB - .3, ZB + .3), (XL - .3, XL + .3, ZF, ZB), (XR - .3, XR + .3, ZF, ZB)): box(a, b, 20.3, 21.4, c, d, 'white')
for x in (30, 44, 66): box(x - 2, x + 2, 20.3, 23.8, 96, 99, 'steel')
# interior: ceiling slab, floors, skins
STH = (12, 28, 86, 90)   # stairwell opening in the 2nd-floor slab, over the lobby stairs
box(XL, STH[0], 10, 10.3, ZF, ZB, 'ceil'); box(STH[1], XR, 10, 10.3, ZF, ZB, 'ceil')
box(STH[0], STH[1], 10, 10.3, ZF, STH[2], 'ceil'); box(STH[0], STH[1], 10, 10.3, STH[3], ZB, 'ceil')
flatpoly('carpet', [(10.3, 84.3), (54.7, 84.3), (54.7, 113.7), (10.3, 113.7)], [], .04)
flatpoly('carpet', [(10.3, 84.3), (54.7, 84.3), (54.7, 113.7), (10.3, 113.7)], [[(STH[0], STH[2]), (STH[1], STH[2]), (STH[1], STH[3]), (STH[0], STH[3])]], 10.34)   # 2nd-floor billiards room carpet
flatpoly('slate', [(54.7, 84.3), (99.7, 84.3), (99.7, 113.7), (54.7, 113.7)], [], .04)
flatpoly('carpet_brown', [(72, 94), (94, 94), (94, 110), (72, 110)], [], .06)
wallz(55, ZF, ZB, [(88, 98, 0, 8.5, False)], y1=10, t=.6)
for a, b in ((84.3, 88), (98, 113.7)): box(54.55, 54.7, 0, 10, a, b, 'bil_wall'); box(54.55, 54.9, 0, 3.4, a, b, 'wain'); box(55.3, 55.45, 0, 10, a, b, 'wain')
box(10.3, 10.45, 0, 10, 84.3, 113.7, 'bil_wall'); box(10.3, 10.65, 0, 3.4, 84.3, 113.7, 'wain'); box(10.3, 10.75, 3.4, 3.6, 84.3, 113.7, 'wain')
box(10.3, 54.7, 0, 10, 113.55, 113.7, 'bil_wall'); box(10.3, 54.7, 0, 3.4, 113.35, 113.7, 'wain'); box(10.3, 54.7, 3.4, 3.6, 113.25, 113.7, 'wain')
box(10.3, 54.7, 9.3, 9.9, 84.3, 85.0, 'wain'); box(10.3, 54.7, 9.3, 9.9, 113.0, 113.7, 'wain'); box(10.3, 11.0, 9.3, 9.9, 84.3, 113.7, 'wain'); box(54.0, 54.7, 9.3, 9.9, 84.3, 113.7, 'wain')
box(55.3, 99.7, 0, 10, 113.55, 113.7, 'cedar'); box(99.55, 99.7, 0, 10, 84.3, 113.7, 'stone')
box(54.7, 55.3, 0, .04, ZF, ZB, 'slate')
def ptable(cx, cz):
    box(cx - 4.5, cx + 4.5, 2.0, 2.9, cz - 2.25, cz + 2.25, 'tablewood', col=True)
    for (a, b, c, d) in ((cx - 4.5, cx + 4.5, cz - 2.25, cz - 1.9), (cx - 4.5, cx + 4.5, cz + 1.9, cz + 2.25), (cx - 4.5, cx - 4.15, cz - 2.25, cz + 2.25), (cx + 4.15, cx + 4.5, cz - 2.25, cz + 2.25)): box(a, b, 2.9, 3.25, c, d, 'tablewood')
    box(cx - 4.15, cx + 4.15, 2.9, 3.05, cz - 1.9, cz + 1.9, 'felt')
    for dx in (-4, 4):
        for dz in (-1.9, 1.9): box(cx + dx - .3, cx + dx + .3, 0, 2.0, cz + dz - .3, cz + dz + .3, 'woodDk')
def sofa(cx, cz, w):
    box(cx - w / 2, cx + w / 2, .5, 1.7, cz - 1.3, cz + 1.3, 'sofa', col=True); box(cx - w / 2, cx + w / 2, 1.7, 3.2, cz + .9, cz + 1.3, 'sofa')
    box(cx - w / 2, cx - w / 2 + .5, 1.7, 2.5, cz - 1.3, cz + 1.3, 'sofa'); box(cx + w / 2 - .5, cx + w / 2, 1.7, 2.5, cz - 1.3, cz + 1.3, 'sofa')
# ground floor left half = clubhouse lobby: dark wood double doors on the back wall, stairs up to the billiards room
box(24.5, 30.5, 0, 7.8, 113.45, 113.55, 'door_wood'); box(27.4, 27.6, 0, 7.8, 113.4, 113.5, 'woodDk'); box(26.5, 26.8, 3.4, 4.2, 113.35, 113.45, 'brass'); box(28.2, 28.5, 3.4, 4.2, 113.35, 113.45, 'brass')
SN, RISE, RUN = 17, 10.3 / 17, 14.0 / 17
for i in range(SN): box(14 + i * RUN, 14 + (i + 1) * RUN, 0, (i + 1) * RISE, 86, 90, 'woodDk')
COLSY = [[15.6 + OX, 28 + OX, 86 + OZ, 90 + OZ, -1, 2.0]]   # keeps a ground-level walker out from under the stairs; a walker on the steps clears it
for z_ in (86, 90): box(14, 28, 0, .01, z_ - .05, z_ + .05, 'woodDk')
# 2nd floor: billiards room (photo 25), floor at y 10.3, ceiling 9.7 ft above it
oy = 10.3; LV2 = True
H2 = 9.7
box(54.55, 54.9, 0, H2, 84.3, 113.7, 'bil_wall'); box(54.55, 54.9, 0, 3.4, 84.3, 113.7, 'wain'); box(54.7, 55.3, 0, H2, ZF, ZB, 'stucco', col=True)
box(10.3, 10.45, 0, H2, 84.3, 113.7, 'bil_wall'); box(10.3, 10.65, 0, 3.4, 84.3, 113.7, 'wain'); box(10.3, 10.75, 3.4, 3.6, 84.3, 113.7, 'wain')
box(10.3, 54.7, 0, H2, 113.55, 113.7, 'bil_wall'); box(10.3, 54.7, 0, 3.4, 113.35, 113.7, 'wain'); box(10.3, 54.7, 3.4, 3.6, 113.25, 113.7, 'wain')
box(10.3, 54.7, 0, H2, 84.3, 84.45, 'bil_wall'); box(10.3, 54.7, 0, 3.4, 84.3, 84.65, 'wain'); box(10.3, 54.7, 3.4, 3.6, 84.3, 84.75, 'wain')
box(10.3, 54.7, H2 - .4, H2 - .1, 84.3, 85.0, 'wain'); box(10.3, 54.7, H2 - .4, H2 - .1, 113.0, 113.7, 'wain'); box(10.3, 11.0, H2 - .4, H2 - .1, 84.3, 113.7, 'wain'); box(54.0, 54.7, H2 - .4, H2 - .1, 84.3, 113.7, 'wain')
box(10.3, 54.7, H2 - .1, H2, 84.3, 113.7, 'ceil')
for z in (93, 100, 107): ptable(28, z)
for px_, pz_ in ((28, 93), (28, 100), (28, 107), (46, 100), (44, 90)):
    box(px_ - 1.1, px_ + 1.1, 6.4, 8.0, pz_ - .6, pz_ + .6, 'pend'); box(px_ - .05, px_ + .05, 8.0, H2 - .1, pz_ - .05, pz_ + .05, 'black')
sofa(39, 112, 6.5); sofa(47, 112, 6.0)
box(40.5, 44.5, 4.6, 7.2, 113.4, 113.55, 'frame'); box(40.8, 44.2, 4.9, 6.9, 113.35, 113.4, 'frame_in')
# guard rail around the stairwell opening
for z_ in (STH[2] + .1, STH[3] - .1):
    box(STH[0], STH[1], 3.0, 3.2, z_ - .05, z_ + .05, 'black')
    x_ = STH[0]
    while x_ <= STH[1]: box(x_ - .04, x_ + .04, 0, 3.0, z_ - .04, z_ + .04, 'black'); x_ += .8
box(STH[0] + .05, STH[0] + .15, 3.0, 3.2, STH[2], STH[3], 'black')
oy = 0.0; LV2 = False
# game room
box(61.5, 71.5, 2.4, 2.65, 95.5, 101.5, 'ptable', col=True); box(66.4, 66.6, 2.65, 3.2, 95.5, 101.5, 'net')
for dx in (62.2, 70.8):
    for dz in (96.2, 100.8): box(dx - .12, dx + .12, 0, 2.4, dz - .12, dz + .12, 'steel')
box(61.5, 71.5, 2.65, 2.68, 98.4, 98.6, 'line')
box(76, 83, 2.6, 3.0, 100.5, 104, 'woodDk', col=True); box(76.3, 82.7, 3.0, 3.04, 100.8, 103.7, 'tabletop')
for dx in (76.4, 82.6):
    for dz in (100.9, 103.6): box(dx - .15, dx + .15, 0, 2.6, dz - .15, dz + .15, 'woodDk')
box(89, 93.5, 2.6, 3.4, 98, 100.5, 'foos', col=True)
for dx in (89.3, 93.2):
    for dz in (98.3, 100.2): box(dx - .12, dx + .12, 0, 2.6, dz - .12, dz + .12, 'woodDk')
for k in range(4): box(88.3, 94.2, 3.0, 3.1, 98.3 + k * .6, 98.4 + k * .6, 'steel')
box(62, 63, 0, .3, 109, 112, 'bike', col=True); box(62.2, 62.8, .3, 3.4, 109.4, 109.6, 'bike'); box(62, 63, 3.4, 3.7, 109.2, 110.6, 'bike'); box(62.2, 62.8, .6, 1.8, 110.6, 111.4, 'bike')
box(70, 70.5, 3, 4.6, 113.0, 113.55, 'red')
for z in range(88, 113, 6): box(55.3, 99.7, 9.0, 10, z - .3, z + .3, 'beam')
for x in range(60, 100, 8):
    for z in (88, 94, 100, 106, 112): box(x - .25, x + .25, 8.98, 9.0, z - .25, z + .25, 'lampglass')

# ---- palms (placed from JS with the tour's palm() so they match the house palms) ----
for x in (8, 24, 40, 70, 86, 100): PALMS.append([x + OX, -9 + OZ, 22 + random.random() * 6, random.random() * 1.2 - .6])
for x, z in ((3, 18), (3, 48), (105, 8), (105, 78), (20, 122), (50, 124), (80, 122), (-6, 90), (114, -6)): PALMS.append([x + OX, z + OZ, 20 + random.random() * 8, random.random() * 1.2 - .6])
for x in range(130, 280, 22): PALMS.append([x + OX, 109 + OZ, 22 + random.random() * 6, random.random() * 1.2 - .6])
for z in range(10, 100, 22): PALMS.append([286 + OX, z + OZ, 22 + random.random() * 6, random.random() * 1.2 - .6])

# ---- hotspot graph (local) ----
for k, (x, z) in dict(cg=(55, 5), c2=(17, 5), c3=(17, 80), cs=(41, 80), cs2=(65, 80), gm=(65, 89), gm2=(86, 91),
                      c5=(100, 5), c6=(100, 30), ce=(106, 42), tg=(114, 42), t0=(128, 42), t1=(164, 42), t2=(200, 42), t3=(237, 42), t4=(273, 42), tb=(143, 8)).items(): node(k, x, z)
node('bd', 41, 99, 10.3); node('bd0', 41, 89); node('st0', 14.5, 88); node('st1', 28, 88, 10.3)
EDGES += [['cg', 'c2'], ['c2', 'c3'], ['c3', 'cs'], ['cs', 'cs2'], ['cs', 'bd0'], ['bd0', 'st0'], ['st0', 'st1'], ['st1', 'bd'], ['cs2', 'gm'], ['bd0', 'gm'], ['gm', 'gm2'], ['cg', 'c5'], ['c5', 'c6'], ['c6', 'ce'], ['ce', 'tg'], ['tg', 't0'],
          ['t0', 't1'], ['t1', 't2'], ['t2', 't3'], ['t3', 't4'], ['t0', 'tb']]
COMM_BOUNDS = [-40 + OX, 300 + OX, -60 + OZ, 140 + OZ]

# ======================================================================
# TERRAIN BETWEEN THE HOUSE AND THE CLUBHOUSE (world coords, from the owner's map)
# ======================================================================
ox = oz = 0.0
# the ground has holes where the pool basins are, so the water and pool floor show
POOL_HOLES = [[(x + OX, z + OZ) for x, z in COPE]] + [[(x + OX, z + OZ) for x, z in circ(cx, cz, r + 1)] for cx, cz, r in (KIDS, SPA)]
flatpoly('ground', [(-1700, -3600), (3000, -3600), (3000, 900), (-1700, 900)], POOL_HOLES, -1.5)
# Lake, canals and homes traced from the owner's satellite map (2184 x 1054 px). The house pin sits at (730, 975);
# the pool is at (1035, 245), which puts the scale at 1.63 ft per pixel with north up (-z) and east right (+x).
def MAP2(px, py): return (HOUSE[0] + (px - 730) * 1.63, HOUSE[1] + (py - 975) * 1.63)
LAKE_PX = [(795, 478), (812, 520), (825, 600), (850, 640), (995, 640), (1003, 590), (1020, 500), (1035, 440), (1055, 450), (1066, 520), (1082, 600), (1110, 640),
           (1150, 650), (1150, 700), (1050, 705), (1045, 780), (1050, 850), (1100, 862), (1300, 870), (1500, 860), (1700, 830), (1850, 770), (1935, 620), (1955, 460),
           (2010, 455), (1995, 600), (1935, 760), (1860, 835), (1720, 890), (1500, 915), (1300, 922), (1125, 918), (1122, 1054), (1080, 1054), (1080, 950), (790, 948),
           (790, 915), (940, 905), (945, 705), (640, 702), (625, 665), (650, 615), (740, 565), (780, 505)]
CREEK_PX = [(1190, 0), (1295, 0), (1480, 175), (1700, 320), (1960, 425), (2184, 462), (2184, 545), (1965, 500), (1690, 385), (1450, 235), (1250, 80)]   # Snapper Creek canal
LAKE = [MAP2(*p) for p in LAKE_PX]; CREEK = [MAP2(*p) for p in CREEK_PX]
flatpoly('lake', CREEK, [], -.5)
flatpoly('lake', LAKE, [], -.5)   # layers sit 1 ft apart: the tour uses a normal depth buffer, so thin gaps would flicker at long range
# (x0, y0, x1, y1, roof) in map pixels: orange-roof KendallTown rows west and around the lake, grey-roof blocks east, single homes beyond
O, G, T = 'roof_o', 'roof_g', 'roof_t'
RECTS = [(662, 298, 780, 352, O), (800, 298, 890, 352, O), (180, 375, 295, 420, O), (325, 370, 465, 410, O), (480, 365, 560, 420, O), (325, 425, 465, 470, O), (480, 430, 560, 475, O),
         (85, 410, 175, 470, O), (230, 450, 300, 500, O), (305, 510, 420, 560, O), (430, 520, 540, 570, O), (310, 575, 420, 620, O), (100, 520, 215, 580, O), (100, 600, 215, 650, O),
         (680, 470, 770, 540, O), (580, 560, 690, 640, O), (810, 445, 880, 560, O), (955, 440, 1015, 555, O), (850, 580, 990, 640, O), (1070, 435, 1110, 640, O), (1115, 520, 1160, 640, O),
         (1160, 425, 1280, 480, O), (1225, 500, 1290, 640, O), (1225, 650, 1290, 850, O), (1060, 705, 1140, 835, G), (1160, 700, 1220, 780, O), (1170, 800, 1280, 860, O),
         (575, 705, 700, 760, O), (710, 705, 850, 770, O), (860, 710, 935, 840, O), (90, 690, 200, 760, O), (240, 690, 330, 800, O), (340, 690, 440, 780, O), (440, 680, 520, 760, O),
         (80, 870, 220, 920, O), (250, 840, 380, 900, O), (420, 800, 520, 880, O), (570, 800, 620, 900, O), (650, 820, 700, 900, O), (720, 830, 860, 900, O), (640, 960, 1010, 1010, O),
         (1140, 950, 1200, 1000, T), (90, 940, 210, 1000, O), (220, 960, 350, 1010, O), (360, 950, 480, 1000, O), (500, 980, 620, 1040, O),
         (1390, 450, 1460, 580, G), (1400, 600, 1460, 700, G), (1540, 460, 1660, 500, G), (1575, 530, 1700, 580, G), (1545, 625, 1670, 670, G), (1660, 350, 1790, 420, G), (1780, 420, 1890, 520, G),
         (1760, 530, 1860, 640, G), (1680, 670, 1790, 770, G), (1560, 740, 1650, 800, G), (1380, 220, 1450, 330, G), (1490, 250, 1550, 320, G), (1560, 290, 1660, 360, G), (1440, 800, 1560, 840, G),
         (70, 80, 120, 160, G), (160, 60, 260, 110, G), (300, 20, 380, 150, G), (380, 190, 430, 230, G), (470, 190, 600, 230, G), (530, 20, 590, 140, G), (640, 100, 700, 210, G), (730, 180, 860, 220, G),
         (720, 0, 780, 60, G), (810, 20, 860, 170, G), (150, 200, 300, 240, G), (1900, 0, 1990, 80, T), (2000, 80, 2100, 200, G), (2100, 230, 2160, 300, T), (2030, 320, 2110, 380, G),
         (1700, 780, 1780, 840, G), (1800, 820, 1880, 880, T), (1900, 900, 1990, 960, G), (2000, 960, 2100, 1020, T), (1960, 550, 2040, 620, G), (2100, 600, 2170, 660, T), (1600, 950, 1700, 1000, G), (1450, 930, 1530, 980, G)]
mk('concrete', '#d3d0c8'); mk('clere', '#262c30')
def prism_poly(name, P, poly, ua, ub, center):
    """Extrude a polygon given in (depth, y) between u=ua and u=ub. P(u, d, y) maps to world (x, y, z)."""
    lo = [P(ua, d, y) for d, y in poly]; hi = [P(ub, d, y) for d, y in poly]
    face(name, lo, center=center); face(name, hi, center=center)
    for i in range(len(poly)):
        j = (i + 1) % len(poly); face(name, [lo[i], lo[j], hi[j], hi[i]], center=center)

def split_roof(x0, x1, z0, z1, mat_roof):
    """Each house gets two shed lines on the street side with a dark clerestory band between them, then one slope down the back.
    Concrete dividers between houses and at both ends rise 1.4 ft above the roofline."""
    alongx = (x1 - x0) >= (z1 - z0)
    L, D = (x1 - x0, z1 - z0) if alongx else (z1 - z0, x1 - x0)
    toward = (HOUSE[1] > (z0 + z1) / 2) if alongx else (HOUSE[0] > (x0 + x1) / 2)   # the street side faces the walkthrough house
    def P(u, d, y):
        if alongx: return (x0 + u + ox, y, (z1 - d if toward else z0 + d) + oz)
        return ((x1 - d if toward else x0 + d) + ox, y, z0 + u + oz)
    n = max(1, round(L / 24)); w = L / n
    y0 = 17.0; zA, zP = .32 * D, .52 * D
    prof = [(-1.2, y0), (zA, y0 + 3.4), (zA, y0 + 5.6), (zP, y0 + 7.4), (D + 1.2, y0 + .6)]
    ctr = P(L / 2, D / 2, y0 + 3)
    for k in range(n):
        ua, ub = k * w + .5, (k + 1) * w - .5
        for (d0, h0), (d1, h1), m in ((prof[0], prof[1], mat_roof), (prof[2], prof[3], mat_roof), (prof[3], prof[4], mat_roof)):
            face(m, [P(ua, d0, h0), P(ub, d0, h0), P(ub, d1, h1), P(ua, d1, h1)], center=ctr)
        face('clere', [P(ua, zA + .02, y0 + 3.4), P(ub, zA + .02, y0 + 3.4), P(ub, zA + .02, y0 + 5.6), P(ua, zA + .02, y0 + 5.6)], want=(P(0, 0, 0)[0] - P(0, 1, 0)[0], 0, P(0, 0, 0)[2] - P(0, 1, 0)[2]))
    poly = [(-1.5, 0), (D + 1.5, 0), (D + 1.5, y0 + .6 + 1.4), (zP, y0 + 7.4 + 1.4), (zA, y0 + 5.6 + 1.4), (zA, y0 + 3.4 + 1.4), (-1.5, y0 + 1.4)]
    for k in range(n + 1):
        u = k * w; prism_poly('concrete', P, poly, u - .5, u + .5, ctr)
BLD = []
for (a, b, c, d, roof) in RECTS:
    x0, z0 = MAP2(a, b); x1, z1 = MAP2(c, d); cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
    if math.hypot(cx - HOUSE[0], cz - HOUSE[1]) < 330: continue
    if COMM_BOUNDS[0] < cx < COMM_BOUNDS[1] and COMM_BOUNDS[2] < cz < COMM_BOUNDS[3]: continue
    if inside((cx, cz), LAKE) or inside((cx, cz), CREEK): continue
    box(x0, x1, 0, 17, z0, z1, 'wall_c'); split_roof(x0, x1, z0, z1, roof); BLD.append((x0, x1, z0, z1))
nt = 0
while nt < 520:
    px, py = random.uniform(40, 2180), random.uniform(0, 1050); x, z = MAP2(px, py)
    if inside((x, z), LAKE) or inside((x, z), CREEK) or math.hypot(x - HOUSE[0], z - HOUSE[1]) < 260: continue
    if COMM_BOUNDS[0] - 20 < x < COMM_BOUNDS[1] + 20 and COMM_BOUNDS[2] - 20 < z < COMM_BOUNDS[3] + 20: continue
    if any(b[0] - 6 < x < b[1] + 6 and b[2] - 6 < z < b[3] + 6 for b in BLD): continue
    s = random.uniform(11, 20); blob(random.choice(['tree1', 'tree2', 'tree3']), x, s * .9, z, s, s * .9, s); nt += 1

# ======================================================================
# EXPORT
# ======================================================================
for name, bm in BM.items():
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    d = MATS[name]; mat = bpy.data.materials.new(name)
    try: mat.use_nodes = True
    except Exception: pass
    b = mat.node_tree.nodes.get('Principled BSDF'); b.inputs['Roughness'].default_value = 1.0
    b.inputs['Base Color'].default_value = (*hexlin(d['color']), 1)
    b.inputs['Alpha'].default_value = d['alpha']
    if d['emit']:
        b.inputs['Emission Color'].default_value = (*hexlin(d['emit']), 1); b.inputs['Emission Strength'].default_value = 1.0
    if d['tex']:
        tn = mat.node_tree.nodes.new('ShaderNodeTexImage'); tn.image = IMGS[d['tex']]; mat.node_tree.links.new(tn.outputs['Color'], b.inputs['Base Color'])
    if d['alpha'] < 1:
        try: mat.surface_render_method = 'BLENDED'
        except Exception: pass
        try: mat.blend_method = 'BLEND'
        except Exception: pass
    me.materials.append(mat)
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'community.glb'), export_format='GLB', export_yup=True, export_apply=True, export_materials='EXPORT',
                          export_image_format='JPEG', export_jpeg_quality=88, export_cameras=False, export_lights=False)

def W(k): return NODES[k]
spots = [
    dict(id='cpool', name='Pool', photos=[19, 20, 21, 22, 27], at=[55 + OX, 5 + OZ, math.pi]),
    dict(id='ctennis', name='Tennis courts', photos=[23], at=[143 + OX, 8 + OZ, math.pi]),
    dict(id='cbil', name='Billiards room · 2nd floor', photos=[25], at=[30 + OX, 89 + OZ, math.pi - .35, 3]),
    dict(id='cgame', name='Game room', photos=[26], at=[65 + OX, 89 + OZ, math.pi + .45]),
]
regions = [['cbil', 10 + OX, 55 + OX, 84 + OZ, 114 + OZ], ['cgame', 55 + OX, 100 + OX, 84 + OZ, 114 + OZ], ['ctennis', 118 + OX, 280 + OX, 0 + OZ, 100 + OZ], ['cpool', -10 + OX, 118 + OX, -45 + OZ, 84 + OZ], ['clobby', 10 + OX, 55 + OX, 84 + OZ, 114 + OZ, 1]]
# Flight as the crow flies: climb out of the back yard, then one straight line to the pool gate, descending at the end
_A, _B = (13.1, -12.0), (55 + OX, -14 + OZ)
flight = [[13.1, 5.4, -12]] + [[_A[0] + (_B[0] - _A[0]) * t, h, _A[1] + (_B[1] - _A[1]) * t] for t, h in ((.04, 45), (.15, 140), (.4, 175), (.65, 160), (.85, 90), (.95, 35))] + [[55 + OX, 12, -6 + OZ], [55 + OX, 5.4, 5 + OZ]]
json.dump(dict(cols=COLS, cols2=COLS2, colsy=COLSY, nodes=NODES, edges=EDGES, spots=spots, regions=regions, palms=PALMS, flight=flight, bounds=[-40 + OX, 300 + OX, -60 + OZ, 140 + OZ]), open(os.path.join(OUT, 'community.json'), 'w'))
print('DONE meshes', len(BM), 'cols', len(COLS), 'buildings', len(BLD))
