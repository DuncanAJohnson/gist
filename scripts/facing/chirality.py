import json, sys, os

# Resolved from this file, not the cwd, so it runs from anywhere.
_ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')

M = json.load(open(os.path.join(_ROOT, 'public', 'renderables', 'manifest.json')))
items = M['items']

def pip(pt, poly):
    x, y = pt; n = len(poly); inside = False
    j = n - 1
    for i in range(n):
        xi, yi = poly[i]; xj, yj = poly[j]
        if ((yi > y) != (yj > y)) and (x < (xj - xi) * (y - yi) / (yj - yi + 1e-18) + xi):
            inside = not inside
        j = i
    return inside

def iou_mirror(poly, cx, grid=56):
    xs = [p[0] for p in poly]; ys = [p[1] for p in poly]
    minx, maxx, miny, maxy = min(xs), max(xs), min(ys), max(ys)
    mir = [[2*cx - x, y] for x, y in poly]
    mxs = [p[0] for p in mir]
    minx = min(minx, min(mxs)); maxx = max(maxx, max(mxs))
    if maxx <= minx or maxy <= miny: return None
    inter = union = 0
    for i in range(grid):
        y = miny + (i + .5) * (maxy - miny) / grid
        for j in range(grid):
            x = minx + (j + .5) * (maxx - minx) / grid
            a = pip((x, y), poly); b = pip((x, y), mir)
            if a or b: union += 1
            if a and b: inter += 1
    return inter / union if union else None

stats = {'no_collider': 0, 'circle': 0, 'rect': 0, 'poly': 0, 'other': 0}
rows = []
for e in items:
    name = e.get('name')
    pp = e.get('physical_properties') or {}
    c = pp.get('collider')
    if not c:
        stats['no_collider'] += 1; continue
    t = c.get('type')
    vb = e.get('view_box')
    if t in ('polygon', 'convex'):
        stats['poly'] += 1
        verts = c.get('vertices') or []
        if len(verts) < 3 or not vb: continue
        cx = vb[0] + vb[2] / 2.0
        s = iou_mirror(verts, cx)
        if s is not None:
            rows.append((s, name, e.get('status')))
    elif t == 'circle':
        stats['circle'] += 1
    elif t in ('rectangle', 'box', 'rect'):
        stats['rect'] += 1
    else:
        stats['other'] = stats.get('other', 0) + 1

print('TOTAL entries:', len(items))
print('collider census:', stats)
print()
approved = [r for r in rows if r[2] == 'approved']
print('polygon colliders scored:', len(rows), ' (approved:', len(approved), ')')
for label, thr in (('near-symmetric  IoU>=0.97', 0.97), ('mild  0.90-0.97', 0.90), ('chiral  <0.90', 0.0)):
    pass
def band(rs, lo, hi):
    return [r for r in rs if lo <= r[0] < hi]
print()
print('  IoU >= 0.97 (mirror is a no-op, visually safe):      ', len(band(rows,0.97,1.01)))
print('  0.90 <= IoU < 0.97 (mild asymmetry):                 ', len(band(rows,0.90,0.97)))
print('  0.75 <= IoU < 0.90 (clearly chiral):                 ', len(band(rows,0.75,0.90)))
print('  IoU  < 0.75 (strongly chiral):                       ', len(band(rows,0.0,0.75)))
print()
print('--- 20 most chiral polygon colliders ---')
for s, n, st in sorted(rows)[:20]:
    print('  %.3f  %-28s %s' % (s, n, st))
