// Over-cap split census — the instrument behind `splitOverCapRing` in
// shapeHelpers.ts (2026-12-08).
//
//   npx tsx scripts/facing/overcap_split.ts                 # shipped manifest (~1 min)
//   npx tsx scripts/facing/overcap_split.ts <manifest.json> # any other library
//
// Sweeps w and h INDEPENDENTLY (0.5..6 m, step 0.25, both orientations) through
// the SHIPPED scaleManifestColliderToShape and reports, per library: a hash of
// every shape built (compare across a code change to prove nothing moved), the
// largest part anywhere, and whether every part is convex, CCW and tiles the
// outline's area. To exercise the split itself, feed it a library that still
// has over-cap specimens:
//   git show '3e367c3^:public/renderables/manifest.json' > /tmp/old.json
import * as fs from 'fs';
import * as crypto from 'crypto';
import { scaleManifestColliderToShape } from '../../src/physics/shapeHelpers';

const manifestPath =
  process.argv[2] ?? new URL('../../public/renderables/manifest.json', import.meta.url);
const man = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const polys = ((man.items ?? man) as any[]).filter((i) =>
  ['polygon', 'convex'].includes(i?.physical_properties?.collider?.type));
const partsOf = (s: any) => (s.type === 'compound' ? s.parts : [s]);
const sArea = (v: any[]) => { let a = 0; for (let i = 0; i < v.length; i++) { const b = v[(i + 1) % v.length]; a += v[i].x * b.y - b.x * v[i].y; } return a / 2; };
const convexCCW = (v: any[]) => { for (let i = 0; i < v.length; i++) { const p = v[i], q = v[(i + 1) % v.length], r = v[(i + 2) % v.length]; if ((q.x - p.x) * (r.y - q.y) - (q.y - p.y) * (r.x - q.x) < -1e-9) return false; } return true; };
const ringArea = (item: any, w: number, h: number) => { const [, , vbw, vbh] = item.view_box ?? [0, 0, 64, 64]; return Math.abs(sArea(item.physical_properties.collider.vertices.map(([x, y]: number[]) => ({ x: (x - vbw / 2) * w / vbw, y: (vbh / 2 - y) * h / vbh })))); };

const hash = crypto.createHash('sha256');
let cells = 0, maxPart = 0, overCells = 0, areaBad = 0, nonConvex = 0, cw = 0, empty = 0;
const over = new Map<string, number>();
for (const item of polys) {
  const [, , vbw, vbh] = item.view_box ?? [0, 0, 64, 64];
  for (let w = 0.5; w <= 6 + 1e-9; w += 0.25) for (let h = 0.5; h <= 6 + 1e-9; h += 0.25) for (const m of [false, true]) {
    cells++;
    const s = scaleManifestColliderToShape(item.physical_properties.collider, w, h, vbw, vbh, item.name, m);
    hash.update(JSON.stringify(s));
    const ps = partsOf(s);
    if (ps.length === 0) empty++;
    const mx = Math.max(0, ...ps.map((p: any) => p.vertices.length));
    maxPart = Math.max(maxPart, mx);
    if (mx > 12) { overCells++; over.set(item.name, Math.max(over.get(item.name) ?? 0, mx)); }
    const a = ps.reduce((t: number, p: any) => t + sArea(p.vertices), 0), ra = ringArea(item, w, h);
    if (Math.abs(a - ra) > 1e-9 * Math.max(1, ra)) areaBad++;
    for (const p of ps) { if (sArea(p.vertices) <= 0) cw++; if (!convexCCW(p.vertices)) nonConvex++; }
  }
}
console.log(`entries ${polys.length}  cells ${cells}`);
console.log(`sha256 of every shape      : ${hash.digest('hex').slice(0, 16)}`);
console.log(`largest part anywhere      : ${maxPart}`);
console.log(`cells with a part over 12  : ${overCells}  ${[...over].map(([n, c]) => `${n}(${c})`).join(' ')}`);
console.log(`cells with no collider     : ${empty}`);
console.log(`parts' area != outline area (hull-fallback cells only) : ${areaBad}`);
console.log(`non-CCW parts / non-convex parts               : ${cw} / ${nonConvex}`);
