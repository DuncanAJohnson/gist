// Centre-of-mass and inertia check on DECOMPOSED parts, through the SHIPPED
// adapters — Planck 1.4.2 → 1.5.1 bump, 2026-12-09
// (Notes_on_Engine_Upgrades_Refactor.md, §B and Phase 1 step 2).
//
//   npx tsx scripts/engine_upgrade/planck_com_check.ts            # summary
//   npx tsx scripts/engine_upgrade/planck_com_check.ts --worst 15 # + worst entries
//
// §B: planck 1.4.2's addVec2 writes `out.y = v.x + w.y`, so every polygon
// fixture's centre is displaced in y by (cx − cy) of its area centroid relative
// to its vertex average. §B measured the magnitude on RAW OUTLINES (median 4.8%,
// worst ≈29% of extent) and said to re-measure on the parts Planck actually
// receives. This does that.
//
// Every manifest polygon collider, at native aspect with its larger side 1 m (so
// an error in metres reads as a fraction of extent), both facings, built by the
// shipped scaleManifestColliderToShape and handed to the shipped createBody.
// Reads the engine's own local centre and inertia and compares them with the
// exact values computed here from the same parts.
//
// No mass override by default, so both engines use a uniform density and the
// exact answer is the area-weighted one. The `mass` lines check the override
// path. Until 2026-12-10 Rapier split it EVENLY across parts (the 2026-12-05
// "count vs area" divergence): median 9.63%, worst 37.58% on this check. Since
// then it uses one shared density and reads like the control.
//
// Rapier is the control: its mass properties are computed in Rust and should
// read exact. One world per engine, no stepping (scripts/rapier_resting_contact
// README trap 3 is about stepping several Rapier worlds in one process).
import * as fs from 'fs';
import { createPhysicsAdapter } from '../../src/physics';
import { scaleManifestColliderToShape } from '../../src/physics/shapeHelpers';

type V = { x: number; y: number };
const man = JSON.parse(fs.readFileSync(new URL('../../public/renderables/manifest.json', import.meta.url), 'utf8'));
const polys = ((man.items ?? man) as any[]).filter((i) =>
  ['polygon', 'convex'].includes(i?.physical_properties?.collider?.type));
const ver = (p: string) => JSON.parse(fs.readFileSync(new URL(`../../node_modules/${p}/package.json`, import.meta.url), 'utf8')).version;
const worstN = process.argv.includes('--worst') ? Number(process.argv[process.argv.indexOf('--worst') + 1] ?? 10) : 0;

const partsOf = (s: any): V[][] => (s.type === 'compound' ? s.parts.flatMap(partsOf) : s.type === 'polygon' ? [s.vertices] : []);
// Exact area, centroid and second moment about the ORIGIN of a simple polygon.
function polyMass(v: V[]) {
  let a = 0, cx = 0, cy = 0, io = 0;
  for (let i = 0; i < v.length; i++) {
    const p = v[i], q = v[(i + 1) % v.length], c = p.x * q.y - q.x * p.y;
    a += c; cx += (p.x + q.x) * c; cy += (p.y + q.y) * c;
    io += c * (p.x * p.x + p.x * q.x + q.x * q.x + p.y * p.y + p.y * q.y + q.y * q.y);
  }
  a /= 2;
  return { a, c: { x: cx / (6 * a), y: cy / (6 * a) }, io: io / 12 };
}
function exact(parts: V[][]) {
  let A = 0, cx = 0, cy = 0, Io = 0;
  for (const p of parts) { const m = polyMass(p); A += m.a; cx += m.c.x * m.a; cy += m.c.y * m.a; Io += m.io; }
  const c = { x: cx / A, y: cy / A };
  return { A, c, Icom: Io - A * (c.x * c.x + c.y * c.y) };
}
// §B's raw-outline measure: the y displacement 1.4.2 would give the outline if it
// were one fixture = (cx − cy) of the centroid relative to the vertex average.
function rawOutlineErr(v: V[]) {
  const s = v.reduce((t, p) => ({ x: t.x + p.x / v.length, y: t.y + p.y / v.length }), { x: 0, y: 0 });
  const c = polyMass(v).c;
  return Math.abs((c.x - s.x) - (c.y - s.y));
}

type Row = { name: string; mirror: boolean; parts: number; comErr: number; iErr: number; raw: number };
async function measure(engine: 'planck' | 'rapier', massOverride: boolean): Promise<Row[]> {
  const a = await createPhysicsAdapter(engine, { gravity: { x: 0, y: 0 } });
  const rows: Row[] = [];
  let k = 0;
  for (const item of polys) {
    const [, , vbw, vbh] = item.view_box ?? [0, 0, 64, 64];
    const L = Math.max(vbw, vbh), w = vbw / L, h = vbh / L;
    for (const mirror of [false, true]) {
      const shape = scaleManifestColliderToShape(item.physical_properties.collider, w, h, vbw, vbh, item.name, mirror);
      const parts = partsOf(shape);
      if (parts.length === 0) continue;
      const ex = exact(parts);
      const b: any = a.createBody({ id: `b${k++}`, position: { x: 0, y: 0 }, shape, ...(massOverride ? { mass: ex.A } : {}) });
      let lc: V, Icom: number, m: number;
      if (engine === 'planck') {
        const pb = b.planckBody;
        const c = pb.getLocalCenter(); lc = { x: c.x, y: c.y }; m = pb.getMass();
        Icom = pb.getInertia() - m * (lc.x * lc.x + lc.y * lc.y); // getInertia() is about the body origin
      } else {
        const rb = b.rigidBody;
        const c = rb.localCom(); lc = { x: c.x, y: c.y }; m = rb.mass();
        Icom = rb.principalInertia();
      }
      const raw = mirror ? NaN : rawOutlineErr(item.physical_properties.collider.vertices.map(([x, y]: number[]) => ({ x: (x - vbw / 2) * w / vbw, y: (vbh / 2 - y) * h / vbh })));
      rows.push({ name: item.name, mirror, parts: parts.length, comErr: Math.hypot(lc.x - ex.c.x, lc.y - ex.c.y), iErr: Math.abs(Icom / ex.Icom - 1), raw });
    }
  }
  return rows;
}

const pct = (x: number) => (100 * x).toFixed(2) + '%';
const q = (xs: number[], f: number) => { const s = [...xs].sort((p, r) => p - r); return s[Math.min(s.length - 1, Math.floor(f * s.length))]; };
function summary(label: string, rows: Row[]) {
  const c = rows.map((r) => r.comErr), i = rows.map((r) => r.iErr);
  console.log(`${label.padEnd(34)} COM err (of extent): median ${pct(q(c, 0.5))}  p90 ${pct(q(c, 0.9))}  worst ${pct(Math.max(...c))}  >1%: ${c.filter((x) => x > 0.01).length}/${rows.length}` +
    `   |  I err: median ${pct(q(i, 0.5))}  worst ${pct(Math.max(...i))}`);
}

console.log(`planck ${ver('planck')} · rapier ${ver('@dimforge/rapier2d-compat')} · ${polys.length} polygon colliders × 2 facings, native aspect, larger side 1 m`);
const raw = (await measure('planck', false)).filter((r) => !r.mirror).map((r) => r.raw);
console.log(`§B raw-outline prediction (1.4.2 formula, one fixture): median ${pct(q(raw, 0.5))}  worst ${pct(Math.max(...raw))}`);
const pl = await measure('planck', false);
summary(`planck, density (the bug)`, pl);
const rd = await measure('rapier', false);
summary(`rapier, density (control)`, rd);
const rdw = [...rd].sort((p, s) => s.comErr - p.comErr)[0];
console.log(`  control's worst: ${rdw.name}${rdw.mirror ? ' (mirrored)' : ''}, ${rdw.parts} parts — Rapier builds each part with convexHull, f32`);
summary(`planck, mass override`, await measure('planck', true));
const rm = await measure('rapier', true);
summary(`rapier, mass override`, rm);
console.log(`  rapier override, single-part only: COM worst ${pct(Math.max(0, ...rm.filter((r) => r.parts === 1).map((r) => r.comErr)))} (${rm.filter((r) => r.parts === 1).length} rows)`);
if (worstN) {
  console.log(`\nworst ${worstN}, planck density:`);
  for (const r of [...pl].sort((p, s) => s.comErr - p.comErr).slice(0, worstN))
    console.log(`  ${r.name.padEnd(24)} ${r.mirror ? 'mirrored' : 'native  '} parts ${String(r.parts).padStart(2)}  COM ${pct(r.comErr).padStart(7)}  I ${pct(r.iErr).padStart(7)}`);
}
