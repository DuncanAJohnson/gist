// Tipping census — does Planck's 1.4.2 centre-of-mass bug explain "marginal
// tips differ"? Planck 1.4.2 → 1.5.1 bump, 2026-12-09
// (Notes_on_Engine_Upgrades_Refactor.md, §B and Phase 1 step 3).
//
//   npx tsx scripts/engine_upgrade/tipping_census.ts                 # both engines, writes a TSV
//   npx tsx scripts/engine_upgrade/tipping_census.ts --engines planck
//   npx tsx scripts/engine_upgrade/tipping_census.ts --summary A.tsv
//   npx tsx scripts/engine_upgrade/tipping_census.ts --compare A.tsv B.tsv
//
// Every manifest polygon collider (native aspect, larger side 1 m) is released
// at rest, tilted by each of ANGLES, with its lowest point 5 mm above a flat
// floor, both facings, µ 0.8, e 0. After 6 s we record which way it came to rest.
// Shipped stepping: 1/60 s frames of 8 × 480 Hz steps, solverIterations 8.
//
// Two modes, in the same world (bodies 6 m apart, never touching):
//   density — no mass override. Both engines weight parts by area, so Rapier's
//             centre of mass is exact (planck_com_check.ts) and is the reference.
//             This is the clean test of §B.
//   mass    — `mass` set, as 27 of 46 fixture objects do. Rapier then splits it
//             evenly across parts (the 2026-12-05 count-split divergence), so
//             NEITHER engine is a reference; this is what ships.
//
// A cell DISAGREES when the two engines' final angles differ by more than 10°.
// The §B hypothesis predicts density-mode disagreement falls after the bump.
// One child process per sprite per engine, one world each (rapier_resting_contact
// README trap 3).
import * as fs from 'fs';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { createPhysicsAdapter, type PhysicsEngineKind } from '../../src/physics';
import { scaleManifestColliderToShape } from '../../src/physics/shapeHelpers';

type V = { x: number; y: number };
const here = fileURLToPath(import.meta.url);
const ANGLES = [-50, -35, -20, 0, 20, 35, 50];
const G = 9.81, FRAME = 1 / 60, SUB = 8, ITERS = 8, SECONDS = 6, GAP = 6;
const man = JSON.parse(fs.readFileSync(new URL('../../public/renderables/manifest.json', import.meta.url), 'utf8'));
const polys = ((man.items ?? man) as any[]).filter((i) =>
  ['polygon', 'convex'].includes(i?.physical_properties?.collider?.type));
const ver = (p: string) => JSON.parse(fs.readFileSync(new URL(`../../node_modules/${p}/package.json`, import.meta.url), 'utf8')).version;
const partsOf = (s: any): V[][] => (s.type === 'compound' ? s.parts.flatMap(partsOf) : s.type === 'polygon' ? [s.vertices] : []);
const area = (parts: V[][]) => parts.reduce((t, v) => { let a = 0; for (let i = 0; i < v.length; i++) { const q = v[(i + 1) % v.length]; a += v[i].x * q.y - q.x * v[i].y; } return t + a / 2; }, 0);
const wrap = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;

// ── child: one sprite, one engine ────────────────────────────────────────────
async function child(engine: PhysicsEngineKind, name: string) {
  const item = polys.find((i) => i.name === name);
  const [, , vbw, vbh] = item.view_box ?? [0, 0, 64, 64];
  const L = Math.max(vbw, vbh), w = vbw / L, h = vbh / L;
  const a = await createPhysicsAdapter(engine, { gravity: { x: 0, y: -G }, solverIterations: ITERS });
  const cells: { key: string; body: any }[] = [];
  let x = 0;
  for (const mode of ['density', 'mass'] as const) for (const mirror of [false, true]) for (const deg of ANGLES) {
    const shape = scaleManifestColliderToShape(item.physical_properties.collider, w, h, vbw, vbh, name, mirror);
    const parts = partsOf(shape);
    if (!parts.length) continue;
    const th = (deg * Math.PI) / 180, c = Math.cos(th), s = Math.sin(th);
    const minY = Math.min(...parts.flat().map((p) => p.x * s + p.y * c));
    const body = a.createBody({
      id: `${mode}-${mirror}-${deg}`, position: { x, y: 0.005 - minY }, angle: th, shape,
      friction: 0.8, restitution: 0, ...(mode === 'mass' ? { mass: 5 * area(parts) } : {}),
    });
    cells.push({ key: `${name}\t${mirror ? 'mirrored' : 'native'}\t${deg}\t${mode}`, body });
    x += GAP;
  }
  a.createWalls([{ side: 'bottom', bounds: { minX: -GAP, minY: 0, maxX: x, maxY: 20 }, thickness: 1 }]);
  for (let f = 0; f < SECONDS / FRAME; f++) for (let k = 0; k < SUB; k++) a.step(FRAME / SUB);
  for (const { key, body } of cells) {
    const settled = Math.abs(body.angularVelocity) < 0.05 && Math.hypot(body.velocity.x, body.velocity.y) < 0.02;
    console.log(`ROW\t${key}\t${wrap((body.angle * 180) / Math.PI).toFixed(2)}\t${settled ? 1 : 0}`);
  }
}

// ── parent ───────────────────────────────────────────────────────────────────
type Row = { k: string; ang: number; settled: boolean };
const load = (f: string) => {
  const m = new Map<string, Row>();
  for (const l of fs.readFileSync(f, 'utf8').split('\n')) {
    const p = l.split('\t'); if (p.length < 7 || p[0] === 'engine') continue;
    m.set(`${p[0]}\t${p.slice(1, 5).join('\t')}`, { k: p.slice(1, 5).join('\t'), ang: +p[5], settled: p[6] === '1' });
  }
  return m;
};
function disagree(m: Map<string, Row>, A: string, B: string, mode: string, label: string) {
  let n = 0, dis = 0, uns = 0; const sprites = new Set<string>();
  for (const [key, r] of m) {
    if (!key.startsWith(A + '\t') || !r.k.endsWith('\t' + mode)) continue;
    const o = m.get(B + '\t' + r.k); if (!o) continue;
    n++;
    // A body still moving at 6 s (rolling, rocking) has an arbitrary final
    // angle, so only cells where BOTH settled can disagree.
    if (!r.settled || !o.settled) { uns++; continue; }
    if (Math.abs(wrap(r.ang - o.ang)) > 10) { dis++; sprites.add(r.k.split('\t')[0]); }
  }
  console.log(`${label.padEnd(44)} ${mode.padEnd(8)} disagree ${String(dis).padStart(4)}/${n - uns} settled  (${sprites.size} sprites)   unsettled in either ${uns}`);
}

async function parent() {
  const argv = process.argv.slice(2);
  if (argv[0] === '--summary') {
    const m = load(argv[1]);
    for (const e of ['planck', 'rapier']) {
      const rs = [...m].filter(([k]) => k.startsWith(e + '\t'));
      for (const mode of ['density', 'mass']) { const x = rs.filter(([, r]) => r.k.endsWith('\t' + mode)); console.log(`${e} ${mode.padEnd(8)} unsettled ${x.filter(([, r]) => !r.settled).length}/${x.length}`); }
    }
    for (const mode of ['density', 'mass']) disagree(m, 'planck', 'rapier', mode, 'planck vs rapier');
    return;
  }
  if (argv[0] === '--compare') {
    // Rows of both files, engines tagged by file so A-planck can meet B-planck.
    const [fa, fb] = argv.slice(1);
    const a = load(fa), b = load(fb), m = new Map<string, Row>();
    const tagA = (e: string) => `${e}@A`, tagB = (e: string) => `${e}@B`;
    for (const [k, r] of a) m.set(k.replace(/^(\w+)/, (e) => tagA(e)), r);
    for (const [k, r] of b) m.set(k.replace(/^(\w+)/, (e) => tagB(e)), r);
    console.log(`A = ${fa}\nB = ${fb}`);
    for (const mode of ['density', 'mass']) {
      disagree(m, 'planck@A', 'rapier@A', mode, 'planck(A) vs rapier(A)');
      disagree(m, 'planck@B', 'rapier@A', mode, 'planck(B) vs rapier(A)');
      disagree(m, 'planck@B', 'planck@A', mode, 'planck(B) vs planck(A) — cells that moved');
      if ([...b.keys()].some((k) => k.startsWith('rapier'))) disagree(m, 'rapier@B', 'rapier@A', mode, 'rapier(B) vs rapier(A) — must be 0');
    }
    return;
  }
  const engines = (argv.includes('--engines') ? argv[argv.indexOf('--engines') + 1].split(',') : ['planck', 'rapier']) as PhysicsEngineKind[];
  const tag = engines.map((e) => `${e}${ver(e === 'rapier' ? '@dimforge/rapier2d-compat' : 'planck')}`).join('_');
  const out = new URL(`./results_2026-12-09_tipping_${tag}.tsv`, import.meta.url);
  const lines = ['engine\tsprite\tfacing\tdeg\tmode\tfinal_deg\tsettled'];
  const jobs = engines.flatMap((e) => polys.map((p) => [e, p.name] as const));
  let done = 0, fail = 0;
  const run = ([e, n]: readonly [string, string]) => new Promise<void>((res) => {
    const p = spawn('npx', ['tsx', here, '--child', e, n], { stdio: ['ignore', 'pipe', 'pipe'] });
    let buf = '', err = '';
    p.stdout.on('data', (d) => (buf += d)); p.stderr.on('data', (d) => (err += d));
    p.on('close', () => {
      const rows = buf.split('\n').filter((l) => l.startsWith('ROW\t'));
      if (!rows.length) { fail++; console.error(`FAIL ${e} ${n}: ${err.split('\n').find((l) => /Error/.test(l)) ?? err.slice(0, 150)}`); }
      for (const r of rows) lines.push(`${e}\t${r.slice(4)}`);
      if (++done % 50 === 0) console.error(`  ${done}/${jobs.length}`);
      res();
    });
  });
  const queue = [...jobs];
  await Promise.all(Array.from({ length: 8 }, async () => { while (queue.length) await run(queue.shift()!); }));
  fs.writeFileSync(out, lines.join('\n') + '\n');
  console.log(`${tag}: ${lines.length - 1} cells, ${fail} sprite runs failed -> ${fileURLToPath(out)}`);
  const m = load(fileURLToPath(out));
  if (engines.length === 2) for (const mode of ['density', 'mass']) disagree(m, 'planck', 'rapier', mode, 'planck vs rapier');
}

if (process.argv[2] === '--child') child(process.argv[3] as PhysicsEngineKind, process.argv[4]);
else parent();
