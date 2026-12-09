// Mirror-stability + empty-decomposition census — the instrument behind the
// claims in shapeHelpers.ts's `mirrorShapeX` doc comment, decision cards A6/A8
// (Decision_Console_2026-12-06), and Notes_on_Facing_Refactor.md drive-2
// finding 6.
//
//   npx tsx scripts/facing/mirror_stability.ts            # census, 3 checks
//   npx tsx scripts/facing/mirror_stability.ts --sweep    # + width sweep (slow)
//
// It calls the SHIPPED scaleManifestColliderToShape, so it measures the repo
// rather than a copy of its logic. Run it before and after touching the mirror
// or decomposition path: pre-fix it reports 18/19 unstable entries and 68
// zero-part cells, post-fix zero of each.
import * as fs from 'fs';
import * as decomp from 'poly-decomp';
import { scaleManifestColliderToShape } from '../../src/physics/shapeHelpers';
import type { ShapeDescriptor, Vec2 } from '../../src/physics/types';

const PLANCK_CAP = 12;
const man = JSON.parse(
  fs.readFileSync(new URL('../../public/renderables/manifest.json', import.meta.url), 'utf8'),
);
const items = (man.items ?? man) as any[];
const polys = items.filter(
  (i) => ['polygon', 'convex'].includes(i?.physical_properties?.collider?.type),
);

const partsOf = (s: ShapeDescriptor): ShapeDescriptor[] =>
  s.type === 'compound' ? s.parts : [s];
const nVerts = (p: ShapeDescriptor) => (p.type === 'polygon' ? p.vertices.length : 0);
const profile = (s: ShapeDescriptor) => {
  const ps = partsOf(s);
  return { n: ps.length, max: Math.max(0, ...ps.map(nVerts)), counts: ps.map(nVerts) };
};
// Shoelace, summed over parts. Reflection is an isometry: total area must match.
const area = (s: ShapeDescriptor) =>
  partsOf(s).reduce((acc, p) => {
    if (p.type !== 'polygon') return acc;
    const v = p.vertices as Vec2[];
    let a = 0;
    for (let i = 0; i < v.length; i++) {
      const b = v[(i + 1) % v.length];
      a += v[i].x * b.y - b.x * v[i].y;
    }
    return acc + Math.abs(a) / 2;
  }, 0);
const signedArea = (p: ShapeDescriptor) => {
  if (p.type !== 'polygon') return 0;
  const v = p.vertices as Vec2[];
  let a = 0;
  for (let i = 0; i < v.length; i++) {
    const b = v[(i + 1) % v.length];
    a += v[i].x * b.y - b.x * v[i].y;
  }
  return a / 2;
};

// Raw quickDecomp count for one (w, h, orientation) cell — deliberately NOT
// routed through decomposePolygonShape, so the harness can distinguish "the
// hazard was present and the guard caught it" from "the shape came out fine".
function rawDecompCount(item: any, w: number, h: number, mx: number, vbw: number, vbh: number): number {
  const sx = w / vbw, sy = h / vbh;
  const ring: [number, number][] = item.physical_properties.collider.vertices
    .map(([x, y]: [number, number]) => [(x - vbw / 2) * sx * mx, (vbh / 2 - y) * sy] as [number, number]);
  decomp.makeCCW(ring);
  return decomp.quickDecomp(ring).length;
}

const build = (item: any, w: number, mirror: boolean) => {
  const [, , vbw, vbh] = item.view_box ?? [0, 0, 64, 64];
  const h = w * (vbh / vbw);
  return scaleManifestColliderToShape(
    item.physical_properties.collider, w, h, vbw, vbh, item.name, mirror,
  );
};

let unstableParts = 0, unstableMax = 0, areaBad = 0, cwParts = 0, zero = 0;
const overCap: string[] = [];

console.log(`\n=== mirror-stability census — ${polys.length} polygon/convex entries, w = 2.6 m ===\n`);
for (const item of polys) {
  const u = build(item, 2.6, false), m = build(item, 2.6, true);
  const pu = profile(u), pm = profile(m);
  if (pu.n !== pm.n) { unstableParts++; console.log(`  PART COUNT  ${item.name}: ${pu.n} -> ${pm.n}`); }
  if (pu.max !== pm.max) { unstableMax++; console.log(`  MAX VERTS   ${item.name}: ${pu.max} -> ${pm.max}`); }
  if (Math.abs(area(u) - area(m)) > 1e-9) { areaBad++; console.log(`  AREA        ${item.name}: ${area(u)} vs ${area(m)}`); }
  for (const p of partsOf(m)) if (signedArea(p) < 0) { cwParts++; break; }
  if (pu.n === 0 || pm.n === 0) { zero++; console.log(`  ZERO PARTS  ${item.name}`); }
  if (pu.max > PLANCK_CAP || pm.max > PLANCK_CAP) overCap.push(`${item.name} (${pu.max}/${pm.max})`);
}

console.log(`\n  part count differs mirrored vs unmirrored : ${unstableParts}   (expect 0)`);
console.log(`  largest part differs                     : ${unstableMax}   (expect 0)`);
console.log(`  total area not preserved by the mirror   : ${areaBad}   (expect 0)`);
console.log(`  mirrored entries with a CW part          : ${cwParts}   (expect 0 — engines want CCW)`);
console.log(`  entries decomposing to ZERO parts        : ${zero}   (expect 0)`);
console.log(`  over Planck's ${PLANCK_CAP}-vertex cap            : ${overCap.length}   ${overCap.join(', ') || ''}`);

// Off-centre `box` colliders (F27 / D7, added 2026-12-09). They skip
// decomposition — `scaleManifestColliderToShape` builds a 4-corner polygon
// around the mapped centre — so the polygon census above never sees them, and
// nothing asserted their winding until now. Both orientations, signed area.
const boxes = items.filter((i) => i?.physical_properties?.collider?.type === 'box');
let offCentre = 0, boxCwU = 0, boxCwM = 0;
for (const item of boxes) {
  const u = build(item, 2.6, false), m = build(item, 2.6, true);
  if (u.type !== 'polygon') continue; // centred box → `rectangle`, its own reflection
  offCentre++;
  if (signedArea(u) < 0) boxCwU++;
  if (m.type === 'polygon' && signedArea(m) < 0) boxCwM++;
}
console.log(`\n  box entries: ${boxes.length}, off-centre (built as polygons): ${offCentre}`);
console.log(`  off-centre boxes CW, unmirrored          : ${boxCwU}   (expect 0)`);
console.log(`  off-centre boxes CW, mirrored            : ${boxCwM}   (expect 0 — D7 made this ${offCentre})`);

// The two known landmines, at the exact widths the fixture used.
console.log(`\n=== known empty-decomposition specimens ===\n`);
for (const name of ['box', 'spike_prime_car']) {
  const item = polys.find((i) => i.name === name);
  if (!item) { console.log(`  ${name}: not in manifest`); continue; }
  for (const mirror of [false, true]) {
    const p = profile(build(item, 2.6, mirror));
    console.log(`  ${name.padEnd(16)} mirrored=${String(mirror).padEnd(5)} -> ${p.n} part(s) [${p.counts}]  ${p.n === 0 ? 'FAIL' : 'ok'}`);
  }
}

if (process.argv.includes('--sweep')) {
  // Sweep w and h INDEPENDENTLY. An aspect-ratio-derived height is NOT enough:
  // the first version of this harness swept width only and reported a clean 0,
  // while the documented `box` failure sits at the fixture's ROUNDED height
  // (2.364) rather than the exact aspect height (2.3636). Those two cells are
  // neighbours and they disagree — which is the sensitivity class itself
  // (GIST_Physics_System_Topics.md), reproduced by the instrument built to
  // check it. A width-only sweep is a dated measurement, not a property.
  //
  // Two counts, and the DIFFERENCE between them is the point:
  //   guard fired  — cells where quickDecomp returned nothing (the hazard is
  //                  real and reachable at ordinary authoring sizes)
  //   final zero   — cells where the returned shape still has no collider
  //                  (must be 0: that is what the guard promises)
  const STEP = 0.25, LO = 0.5, HI = 6.0;
  let cells = 0, guard = 0;
  const finalZero: string[] = [];
  const hit = new Map<string, number>();
  for (const item of polys) {
    for (let w = LO; w <= HI + 1e-9; w += STEP) {
      for (let h = LO; h <= HI + 1e-9; h += STEP) {
        for (const mirror of [false, true]) {
          cells++;
          const [, , vbw, vbh] = item.view_box ?? [0, 0, 64, 64];
          const raw = rawDecompCount(item, w, h, mirror ? -1 : 1, vbw, vbh);
          if (raw === 0) { guard++; hit.set(item.name, (hit.get(item.name) ?? 0) + 1); }
          const s = scaleManifestColliderToShape(
            item.physical_properties.collider, w, h, vbw, vbh, item.name, mirror,
          );
          if (profile(s).n === 0) finalZero.push(`${item.name}@${w.toFixed(2)}x${h.toFixed(2)}${mirror ? 'M' : ''}`);
        }
      }
    }
  }
  console.log(`\n=== independent w x h sweep: ${polys.length} sprites, ${LO}..${HI} m step ${STEP}, both orientations ===\n`);
  console.log(`  cells examined                     : ${cells}`);
  console.log(`  quickDecomp returned EMPTY (guard) : ${guard}  (${(100 * guard / cells).toFixed(3)}%) — the hazard, still real`);
  console.log(`  final shapes with NO collider      : ${finalZero.length}  (expect 0) — what the guard promises`);
  if (hit.size) {
    console.log(`\n  sprites that ever need the guard (${hit.size}):`);
    for (const [n, c] of [...hit].sort((a, b) => b[1] - a[1])) {
      console.log(`    ${n.padEnd(20)} ${c} cell(s)`);
    }
  }
  if (finalZero.length) console.log(`\n  LEAKED: ${finalZero.slice(0, 20).join(', ')}`);
}
console.log();
