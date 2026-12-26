"""Builds public/person.bin: the clothed person shown in the exercises.

Source: MakeHuman base mesh, rig, weights and shape targets, all released as CC0
(https://github.com/makehumancommunity/makehuman, LICENSE.ASSETS.md). None of its code is used.
Usage: python3 scripts/build-person.py <folder with base.obj, default.mhskel, default_weights.mhw and the *-young.target files> <woman|man> <output>

File: uint32 header length, JSON header, then for each part: int16 positions, int8 normals, uint8 bones, uint8 weights, uint16 triangles.
"""
import json, math, re, struct, sys
from pathlib import Path

src = Path(sys.argv[1])
MAN = sys.argv[2] == 'man'
V, F, g = [], {}, None
for l in open(src / 'base.obj'):
    if l.startswith('v '): V.append([float(x) for x in l.split()[1:4]])
    elif l.startswith('g '): g = l[2:].strip()
    elif l.startswith('f '): F.setdefault(g, []).append([int(x.split('/')[0]) - 1 for x in l.split()[1:]])
for name, share in {'caucasian': .7, 'asian': .14, 'african': .16}.items():
    for l in open(src / f"{name}-{'male' if MAN else 'female'}-young.target"):
        if l[0] == '#' or not l.strip(): continue
        i, *d = l.split()
        for c in range(3): V[int(i)][c] += share * float(d[c])

# A small skeleton: every fine bone of the original hands its weight to one of these.
rig = json.load(open(src / 'default.mhskel'))
FINE = rig['bones']
KEEP = ['root', 'spine03', 'spine01', 'neck01', 'head'] + [f'{b}.{s}' for s in 'LR' for b in ('clavicle', 'upperarm01', 'lowerarm01', 'wrist', 'upperleg01', 'lowerleg01', 'foot', 'toe1-1')]
def owner(b):
    if re.match(r'toe\d', b): return 'toe1-1' + b[-2:]
    while b not in KEEP: b = FINE[b]['parent']
    return b
def joint(b):
    at = rig['joints'][FINE[b]['head']]
    return [sum(V[i][c] for i in at) / len(at) for c in range(3)]
W = [{} for _ in V]
for b, ws in json.load(open(src / 'default_weights.mhw'))['weights'].items():
    k = KEEP.index(owner(b))
    for i, w in ws: W[i][k] = W[i].get(k, 0) + w
bones = [{'name': b, 'parent': -1 if b == 'root' else KEEP.index(owner(FINE[b]['parent'])), 'at': joint(b)} for b in KEEP]

def sub(a, b): return [a[c] - b[c] for c in range(3)]
def dot(a, b): return sum(a[c] * b[c] for c in range(3))
def cross(a, b): return [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]]
def unit(a): n = math.sqrt(dot(a, a)) or 1; return [x / n for x in a]
def smooth(a, b, x): t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t)
def table(x, pts):
    for (a, p), (b, q) in zip(pts, pts[1:]):
        if x <= b: return p + (q - p) * min(1, max(0, (x - a) / (b - a)))
    return pts[-1][1]

def surface(faces, offset=None):
    """Triangles with normals taken from the whole surface, so cut edges do not show in the light."""
    tris = [t for f in faces for t in ((f[0], f[1], f[2]), (f[0], f[2], f[3]))]
    def normals(at):
        n = {}
        for t in tris:
            c = cross(sub(at[t[1]], at[t[0]]), sub(at[t[2]], at[t[0]]))
            for i in t:
                m = n.setdefault(i, [0, 0, 0])
                for k in range(3): m[k] += c[k]
        return {i: unit(m) for i, m in n.items()}
    used = {i for t in tris for i in t}
    pos = {i: V[i] for i in used}
    n = normals(pos)
    if offset:
        pos = {i: [V[i][c] + n[i][c] * offset(V[i]) for c in range(3)] for i in used}
        n = normals(pos)
    return [tuple((pos[i], n[i], W[i], V[i]) for i in t) for t in tris]

def cut(tris, keep, curved=False):
    """Keeps the side where keep(rest position) >= 0, slicing triangles for a clean edge."""
    out = []
    mix = lambda a, b, t: [a[c] + (b[c] - a[c]) * t for c in range(3)]
    blend = lambda a, b, s: (mix(a[0], b[0], s), unit(mix(a[1], b[1], s)), {j: a[2].get(j, 0) * (1 - s) + b[2].get(j, 0) * s for j in {*a[2], *b[2]}}, mix(a[3], b[3], s))
    fine = []
    for t in tris:
        # Smaller triangles along the edge make a curved cut look curved.
        some = [t]
        for _ in range(2 if curved else 0):
            if len({keep(p[3]) >= 0 for p in t}) == 1: break
            some = [n for a, b, c in some for ab, bc, ca in [(blend(a, b, .5), blend(b, c, .5), blend(c, a, .5))] for n in ((a, ab, ca), (ab, b, bc), (ca, bc, c), (ab, bc, ca))]
        fine += some
    for t in fine:
        d = [keep(p[3]) for p in t]
        if min(d) >= 0: out.append(t); continue
        if max(d) < 0: continue
        poly = []
        for k in range(3):
            a, b, da, db = t[k], t[(k + 1) % 3], d[k], d[(k + 1) % 3]
            if da >= 0: poly.append(a)
            if (da >= 0) != (db >= 0):
                s = da / (da - db)
                poly.append(blend(a, b, s))
        out += [(poly[0], poly[k], poly[k + 1]) for k in range(1, len(poly) - 1)]
    return out

J = {b['name']: b['at'] for b in bones}
def along_arm(p):
    """0 at the shoulder, 1 at the elbow; below 0 on the body."""
    s = 'L' if p[0] > 0 else 'R'
    a, d = J['upperarm01.' + s], sub(J['lowerarm01.' + s], J['upperarm01.' + s])
    return dot(sub(p, a), d) / dot(d, d)
def on_arm(p):
    """True close to the lines from shoulder to elbow to fingertips; the hips are just as wide, but further away."""
    s = 'L' if p[0] > 0 else 'R'
    def gap(a, b, reach):
        d = sub(b, a); t = min(reach, max(0, dot(sub(p, a), d) / dot(d, d)))
        return math.dist(p, [a[c] + d[c] * t for c in range(3)])
    shoulder, elbow, wrist = (J[f'{b}.{s}'] for b in ('upperarm01', 'lowerarm01', 'wrist'))
    return abs(p[0]) > 1.3 and p[1] < 5.8 and min(gap(shoulder, elbow, 1), gap(elbow, wrist, 1.9)) < 1.0
hem = J['upperleg01.L'][1] - .45
neck = lambda p: J['neck01'][1] - .1 - (.5 * smooth(.2, 1.1, p[2])) - p[1]       # a round neckline, lower in front
sleeve = lambda p: .62 - along_arm(p) if on_arm(p) else 1
groin = lambda p: J['upperleg01.L'][1] - 1.15 + 1.0 * min(1.6, abs(p[0])) - p[1]
ankle = J['foot.L'][1] + .1

tights = F['helper-tights']
shirt = surface(tights, lambda p: .1 + .06 * smooth(4.6, 5.3, p[1]) + .06 * smooth(1.5, hem, p[1]) + .07 * smooth(.2, .6, along_arm(p)) * on_arm(p))
shirt = cut(cut(cut(shirt, lambda p: 1 if on_arm(p) else p[1] - hem), neck, True), sleeve)
legs = cut(cut(surface(tights, lambda p: .02 - .1 * smooth(hem - .05, hem + .2, p[1])), lambda p: -1 if on_arm(p) else hem + .5 - p[1]), lambda p: p[1] - ankle)
foot = cut(surface(tights, lambda p: .07), lambda p: ankle + .12 - p[1])
sole = J['toe1-1.L'][1] - .1
skin = cut(surface(F['body']), lambda p: max(along_arm(p) - .5 if on_arm(p) else -1, -neck(p) + .08), True)

def globe(c, rx, ry, rz, w, rings=12, around=20):
    at = lambda i, j: [math.sin(math.pi * i / rings) * math.cos(2 * math.pi * j / around), math.cos(math.pi * i / rings), math.sin(math.pi * i / rings) * math.sin(2 * math.pi * j / around)]
    def point(i, j):
        u = at(i, j)
        q = [c[0] + rx * u[0], c[1] + ry * u[1], c[2] + rz * u[2]]
        return q, unit([u[0] / rx, u[1] / ry, u[2] / rz]), w, q
    return [t for i in range(rings) for j in range(around) for t in ((point(i, j), point(i, j + 1), point(i + 1, j)), (point(i, j + 1), point(i + 1, j + 1), point(i + 1, j)))]

# Hair and brows are thin shells over the head, so their edges are clean curves.
top = max(p[1] for p in V[:13380])
EDGE = ([(-.6, 1.85), (-.25, 1.6), (-.05, .96), (.38, .92), (.47, 1.25), (.57, 1.25), (.67, .9), (.95, .62), (1.25, .4)] if MAN else
        [(-.6, 2.05), (-.25, 1.8), (.05, 1.32), (.3, 1.2), (.6, 1.02), (.95, .66), (1.25, .36)])
hairline = lambda p: top - table(p[2], EDGE) - .06 * smooth(.35, 0, abs(p[0]))
head = [f for f in F['body'] if min(V[i][1] for i in f) > J['head'][1] - .9]
def refine(faces):
    """Splits every face in four, for detail the original mesh is too coarse to hold."""
    made = {}
    def mid(*ids):
        key = tuple(sorted(set(ids)))
        if key not in made:
            made[key] = len(V)
            V.append([sum(V[i][c] for i in key) / len(key) for c in range(3)])
            W.append({k: sum(W[i].get(k, 0) for i in key) / len(key) for k in {k for i in key for k in W[i]}})
        return made[key]
    out = []
    for f in faces:
        m = mid(*f); e = [mid(f[k], f[(k + 1) % 4]) for k in range(4)]
        out += [[f[k], e[k], m, e[k - 1]] for k in range(4)]
    return out
def lift(p):
    """How far the hair stands off the head: thin at the edge, combed back in strands, with a parting."""
    inside = smooth(-.05, .45, p[1] - hairline(p))
    strands = .024 * math.sin(20 * math.atan2(p[0], p[1] - top + 1.1) + 1.5 * p[2])
    if MAN: return -.02 + inside * (.15 + strands + .17 * smooth(-.2, .9, p[2]) * smooth(top - .8, top - .1, p[1]))
    return -.02 + inside * (.17 + strands - .1 * smooth(.07, 0, abs(p[0])) * smooth(-.3, .2, p[2]))
scalp = refine([f for f in head if max(V[i][1] - hairline(V[i]) for i in f) > -.3])
hair = cut(surface(scalp, lift), lambda p: min(p[1] - hairline(p) + .06, 1 if p[1] > J['head'][1] + .56 else .74 - abs(p[0])), True)  # the ears stay bare
if not MAN:
    # A plait that starts at the back of the neck and lies over the right shoulder.
    path = [(-.1, 6.95, -.72), (-.42, 6.5, -.62), (-.72, 6.08, -.3), (-.9, 5.92, .2), (-.95, 5.62, .78), (-.92, 5.15, 1.16), (-.9, 4.6, 1.5), (-.88, 4.05, 1.8), (-.88, 3.6, 1.88)]
    turns = 26
    for i in range(turns):
        u = i / (turns - 1) * (len(path) - 1); k = min(len(path) - 2, int(u)); f = u - k
        c = [path[k][n] + (path[k + 1][n] - path[k][n]) * f for n in range(3)]
        size = .25 * (1 - .4 * i / turns)
        c[0] += .42 * size * (-1) ** i
        up = min(1, max(0, 1 - i / 9))
        hair += globe(c, size * .95, size * 1.15, size * .8, {KEEP.index('head'): up, KEEP.index('spine01'): 1 - up}, 7, 10)
eye = lambda s: [sum(V[i][c] for i in ids) / len(ids) for ids in [sorted({i for f in F[f'helper-{s}-eye'] for i in f})] for c in range(3)]
E = eye('l')
def brow(p):
    x = abs(p[0]) - E[0]
    return (.046 - .05 * smooth(.02, .3, x) - abs(p[1] - (E[1] + .31 + .015 * smooth(-.2, .1, x) - .1 * smooth(.1, .32, x)))) if -.2 < x < .32 and p[2] > .8 else -1
brows = cut(surface(head, lambda p: .012), brow, True)
eyes, iris = [], []
for s in 'lr':
    c = eye(s); r = max(p[2] for p in (V[i] for f in F[f'helper-{s}-eye'] for i in f)) - c[2]
    ball = surface(F[f'helper-{s}-eye'])
    ring = lambda p, c=c, r=r: .5 * r - math.hypot(p[0] - c[0], p[1] - c[1]) if p[2] > c[2] else -1
    iris += cut(ball, ring, True); eyes += cut(ball, lambda p: -ring(p), True)

parts = {
    'skin': skin, 'shirt': shirt, 'hair': hair, 'brow': brows, 'eye': eyes, 'iris': iris,
    'hips': cut(legs, lambda p: -groin(p)),
    'legL': cut(cut(legs, groin), lambda p: p[0]), 'legR': cut(cut(legs, groin), lambda p: -p[0]),
    'shoe': cut(foot, lambda p: p[1] - sole), 'sole': cut(foot, lambda p: sole - p[1]),
}
SCALE = 3000 # units per decimetre
blob, info = b'', []
for name, tris in parts.items():
    seen, idx, P, N, B, Q = {}, [], [], [], [], []
    for t in tris:
        for p, n, w, _ in t:
            key = tuple(round(x * SCALE) for x in p)
            if key not in seen:
                seen[key] = len(P)
                best = sorted(w.items(), key=lambda x: -x[1])[:4]; best += [(0, 0)] * (4 - len(best))
                total = sum(x for _, x in best)
                q = [round(255 * x / total) for _, x in best]; q[0] += 255 - sum(q)
                P.append(key); N.append([round(127 * x) for x in n]); B.append([b for b, _ in best]); Q.append(q)
            idx.append(seen[key])
    assert len(P) < 65536
    flat = lambda rows: [x for r in rows for x in r]
    blob += struct.pack(f'<{len(P)*3}h', *flat(P)) + struct.pack(f'<{len(idx)}H', *idx) + struct.pack(f'<{len(P)*3}b', *flat(N)) + struct.pack(f'<{len(P)*4}B', *flat(B)) + struct.pack(f'<{len(P)*4}B', *flat(Q))
    blob += b'\0' * (-len(blob) % 4)
    info.append({'name': name, 'vertices': len(P), 'indices': len(idx)})
    print(f'{name:6} {len(P):6} vertices {len(idx)//3:6} triangles')
header = json.dumps({'scale': SCALE, 'bones': [{**b, 'at': [round(x, 4) for x in b['at']]} for b in bones], 'ground': min(p[0][1] for t in foot for p in t), 'parts': info}).encode()
header += b' ' * (-len(header) % 4)
out = Path(sys.argv[3]); out.write_bytes(struct.pack('<I', len(header)) + header + blob)
print(out, out.stat().st_size, 'bytes')
