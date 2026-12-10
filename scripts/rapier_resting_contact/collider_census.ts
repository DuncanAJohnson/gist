// Geometry census of the whole renderable manifest — the instrument behind three
// numbers cited in Rapier_Resting_Contact_Evidence.md and Notes_on_Engine_Upgrades_Refactor.md
// ("Resting-contact residual", moved from parking_lot.md 2026-12-10).
// Engine-agnostic: it touches no physics engine, only the project's own
// scaleManifestColliderToShape + decomposition.
//
//   cd scripts/rapier_resting_contact && npx tsx collider_census.ts
//
// Prints three things:
//   1. TOPOLOGY     — parts per collider, and whether the parts touching the
//                     resting plane form one footprint or separate lobes.
//                     This is the metric that FALSIFIED the first diagnosis:
//                     it does not correlate with failure (59/62/67%).
//   2. FLAT BOTTOM  — longest contiguous run of collider boundary within a
//                     contact tolerance of the lowest point, as a fraction of
//                     width. This is the one metric that DOES correlate, and the
//                     evidence for a possible upstream SVG flat-bottom rule
//                     (>90% flat survives 92% vs a 36% base rate).
//   3. SEAT DROP    — how far each sprite free-falls on the bounding-box seat
//                     that expandObjects uses (median 11 mm, max 557 mm). The
//                     contributing trigger, and ours rather than Rapier's.
//
// Pair the output with census_ab.ts results to reproduce the correlations.

import * as fs from 'fs';
import { scaleManifestColliderToShape } from '../../src/physics/shapeHelpers';
import type { ShapeDescriptor } from '../../src/physics/types';

const manifest = JSON.parse(
  fs.readFileSync(new URL('../../public/renderables/manifest.json', import.meta.url), 'utf8'),
);
const items: any[] = manifest.items ?? manifest;

// The authored sprite box used throughout the investigation.
const W = 5.0, H = 2.4;
const CONTACT_EPS = 0.01 * H;   // 24 mm — a contact tolerance, not a tuned value

type Row = {
  name: string; nparts: number; ncontact: number; lobed: boolean;
  flatFrac: number; dropMm: number;
};

function partsOf(s: ShapeDescriptor) {
  return s.type === 'compound' ? (s as any).parts : [s];
}

const rows: Row[] = [];
let skipped = 0, errored = 0;

for (const item of items) {
  const collider = item.physical_properties?.collider;
  if (!collider?.vertices) { skipped++; continue; }
  const [, , vbw, vbh] = item.view_box ?? [0, 0, 64, 64];

  let shape: ShapeDescriptor;
  try {
    shape = scaleManifestColliderToShape(collider, W, H, vbw, vbh, item.name, false);
  } catch { errored++; continue; }

  // ---- 1. topology: which parts touch the resting plane, and are they contiguous?
  const parts = partsOf(shape).filter((p: any) => p.type === 'polygon');
  if (!parts.length) { skipped++; continue; }
  const spans = parts.map((p: any) => ({
    minX: Math.min(...p.vertices.map((v: any) => v.x)),
    maxX: Math.max(...p.vertices.map((v: any) => v.x)),
    minY: Math.min(...p.vertices.map((v: any) => v.y)),
  }));
  const yMin = Math.min(...spans.map(s => s.minY));
  const touching = spans.filter(s => s.minY <= yMin + 0.02 * H);
  const sorted = [...touching].sort((a, b) => a.minX - b.minX);
  let gaps = 0;
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].minX > sorted[i - 1].maxX + 1e-9) gaps++;
  }

  // ---- 2. flat bottom: longest contiguous boundary run near the lowest point.
  // Measured on the ORIGINAL outline, walked as a closed loop, wrapping once so a
  // run spanning the first/last vertex seam is not cut in half.
  const sx = W / vbw, sy = H / vbh;
  const P: [number, number][] = collider.vertices.map(
    ([x, y]: number[]) => [(x - vbw / 2) * sx, (vbh / 2 - y) * sy],
  );
  const oYMin = Math.min(...P.map(p => p[1]));
  const width = Math.max(...P.map(p => p[0])) - Math.min(...P.map(p => p[0]));
  const near = P.map(p => Math.abs(p[1] - oYMin) <= CONTACT_EPS);
  let best = 0, cur = 0;
  for (let i = 0; i < 2 * P.length; i++) {
    const a = P[i % P.length], b = P[(i + 1) % P.length];
    if (near[i % P.length] && near[(i + 1) % P.length]) {
      cur += Math.abs(b[0] - a[0]);
      best = Math.max(best, cur);
    } else cur = 0;
  }

  // ---- 3. seat drop: bounding-box seat puts the box bottom at the floor, so the
  // body falls the distance from the box bottom up to the collider's lowest point.
  rows.push({
    name: item.name,
    nparts: parts.length,
    ncontact: touching.length,
    lobed: touching.length >= 2 && gaps >= 1,
    flatFrac: width > 0 ? best / width : 0,
    dropMm: (oYMin - -H / 2) * 1000,
  });
}

const n = rows.length;
console.log(`${n} colliders measured (${skipped} without a usable polygon collider, ${errored} errored)`);
console.log(`sprite box ${W} x ${H} m, contact tolerance ${(CONTACT_EPS * 1000).toFixed(0)} mm\n`);

console.log('1. TOPOLOGY — does NOT predict failure (that is the point)');
const single = rows.filter(r => r.nparts === 1);
const oneFoot = rows.filter(r => r.nparts > 1 && !r.lobed);
const lobed = rows.filter(r => r.lobed);
for (const [label, g] of [
  ['single-part (convex)', single],
  ['multi-part, one footprint', oneFoot],
  ['multi-part, LOBED footprint', lobed],
] as [string, Row[]][]) {
  console.log(`   ${label.padEnd(30)} n=${String(g.length).padStart(3)}`);
}
console.log('   (measured failure rates at 480 Hz / 8 iters were 59% / 62% / 67% —');
console.log('    flat across all three, which is why part count is not the cause)');
console.log('   NB: the dossier quotes n=117 for the middle group, not 118. The drive');
console.log('   excluded `wooden_bucket`, which throws in Rapier convexHull on BOTH');
console.log('   engine versions (a separate, pre-existing issue). Percentages unaffected.\n');

console.log('2. FLAT BOTTOM — the one metric that does correlate');
const buckets: [number, number, string][] = [
  [0, 0.01, 'none   (0%)'], [0.01, 0.25, 'slight (1-25%)'], [0.25, 0.5, 'partial(25-50%)'],
  [0.5, 0.9, 'most   (50-90%)'], [0.9, 1.01, 'full   (>90%)'],
];
for (const [lo, hi, label] of buckets) {
  const g = rows.filter(r => r.flatFrac >= lo && r.flatFrac < hi);
  console.log(`   ${label.padEnd(18)} n=${String(g.length).padStart(3)}`);
}
console.log('   (measured survival by bucket: 34% / 22% / 40% / 50% / 92%)\n');

console.log('3. SEAT DROP on the bounding-box seat (expandObjects)');
const drops = rows.map(r => r.dropMm).sort((a, b) => a - b);
console.log(`   median ${drops[drops.length >> 1].toFixed(1)} mm    max ${Math.max(...drops).toFixed(0)} mm    zero-drop ${drops.filter(d => d < 0.001).length}`);
for (const [lo, hi, label] of [
  [0, 2, '<2 mm'], [2, 10, '2-10 mm'], [10, 50, '10-50 mm'],
  [50, 200, '50-200 mm'], [200, 1e9, '>200 mm'],
] as [number, number, string][]) {
  console.log(`   ${label.padEnd(12)} ${String(rows.filter(r => r.dropMm >= lo && r.dropMm < hi).length).padStart(3)}`);
}

if (process.env.CSV) {
  const out = 'name,nparts,ncontact,lobed,flatFrac,dropMm\n' +
    rows.map(r => `${r.name},${r.nparts},${r.ncontact},${r.lobed},${r.flatFrac.toFixed(4)},${r.dropMm.toFixed(3)}`).join('\n');
  fs.writeFileSync('collider_census.csv', out);
  console.log('\nwrote collider_census.csv');
}
