// Substep-default checks beyond the resting-contact census (step 3 of the engine
// upgrade, 2026-12-09). What 480 Hz x 8 was protecting, measured per grid cell
// through the SHIPPED adapter:
//   tunnel — a small fast ball at a thin static wall (480 Hz has been GIST's
//            stand-in for CCD; GIST_Physics_System_Topics.md -> CCD)
//   tunnel-dyn — the same against a heavy DYNAMIC slab (no default CCD there)
//   bounce — e = 1 ball dropped from 2 m: fraction of the bounce height left
//            after 10 s ("precision mode" and energy drift, G6)
//   cost   — 30 library sprites dropped into a box: wall ms per recorded frame
//
//   npx tsx scripts/engine_upgrade/substep_grid_checks.ts                    # full grid
//   npx tsx scripts/engine_upgrade/substep_grid_checks.ts <test> <hz> <iters> # one cell
//   ENGINE=planck ...                                                         # default rapier
//
// Stepping mirrors the app's precompute: 1/60 s frames split into hz/60 steps.
// One child process per cell (scripts/rapier_resting_contact/README.md, trap 3).
import * as fs from 'fs';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { createPhysicsAdapter, type PhysicsEngineKind } from '../../src/physics';
import { scaleManifestColliderToShape } from '../../src/physics/shapeHelpers';

const G = 9.81, FRAME = 1 / 60;
const here = fileURLToPath(import.meta.url);
const ENGINE = (process.env.ENGINE ?? 'rapier') as PhysicsEngineKind;

async function adapter(iters: number) {
  return createPhysicsAdapter(ENGINE, { gravity: { x: 0, y: -G }, solverIterations: iters });
}
function stepper(a: { step(dt: number): void }, hz: number) {
  const sub = Math.max(1, Math.round(FRAME * hz)), dt = FRAME / sub;
  return () => { for (let k = 0; k < sub; k++) a.step(dt); };
}

async function tunnel(hz: number, iters: number, dynamicWall = false): Promise<string> {
  // Five start offsets per speed: with one start position the ball can land
  // exactly ON the wall at a step boundary and "stop" by coincidence (100 m/s at
  // 60 Hz covers 1.67 m per step, and 3 steps reach x = 5).
  const OFFSETS = [0, 0.13, 0.29, 0.41, 0.77];
  const res: string[] = [];
  for (const v of [20, 50, 100]) {
    let through = 0;
    for (const x0 of OFFSETS) {
      // Bodies are removed between runs through the adapter, which is what the
      // app does between sims; the shared Rapier world survives.
      const a = await adapter(iters);
      a.setGravity({ x: 0, y: 0 });
      // dynamicWall: a heavy MOVING slab instead of a fixed one. Core 0.35+ runs CCD
      // by default only against FIXED colliders, so this is the case it does not cover.
      a.createBody({ id: 'wall', isStatic: !dynamicWall, mass: dynamicWall ? 1000 : undefined, position: { x: 5, y: 0 }, friction: 0, restitution: 0.5, shape: { type: 'rectangle', width: 0.02, height: 2 } });
      const ball = a.createBody({ id: 'ball', position: { x: x0, y: 0 }, velocity: { x: v, y: 0 }, mass: 0.1, friction: 0, restitution: 0.5, shape: { type: 'circle', radius: 0.05 } });
      const step = stepper(a, hz);
      for (let f = 0; f < 60; f++) step();
      if (ball.position.x > 5) through++;
      a.destroy();
    }
    res.push(`${v} m/s ${through}/${OFFSETS.length} through`);
  }
  return res.join(', ');
}

async function bounce(hz: number, iters: number): Promise<string> {
  const a = await adapter(iters);
  a.createWalls([{ side: 'bottom', bounds: { minX: -5, minY: 0, maxX: 5, maxY: 10 }, thickness: 1 }]);
  const r = 0.2, h0 = 2;
  const ball = a.createBody({ id: 'ball', position: { x: 0, y: h0 + r }, mass: 1, friction: 0, restitution: 1, shape: { type: 'circle', radius: r } });
  const step = stepper(a, hz);
  let apex = 0, lastApex = 0, prevVy = 0;
  for (let f = 0; f < 600; f++) {
    step();
    const vy = ball.velocity.y, y = ball.position.y - r;
    apex = Math.max(apex, y);
    if (prevVy > 0 && vy <= 0) { lastApex = apex; apex = 0; } // passed an apex
    prevVy = vy;
  }
  return `last apex ${lastApex.toFixed(3)} m of ${h0} (${((lastApex / h0) * 100).toFixed(1)}%)`;
}

async function cost(hz: number, iters: number): Promise<string> {
  const man = JSON.parse(fs.readFileSync(new URL('../../public/renderables/manifest.json', import.meta.url), 'utf8'));
  const polys = ((man.items ?? man) as any[]).filter((i) => i?.physical_properties?.collider?.vertices).slice(0, 30);
  const a = await adapter(iters);
  a.createWalls((['bottom', 'left', 'right'] as const).map((side) => ({ side, bounds: { minX: 0, minY: 0, maxX: 12, maxY: 20 }, thickness: 1 })));
  polys.forEach((item, i) => {
    const [, , vbw, vbh] = item.view_box;
    const shape = scaleManifestColliderToShape(item.physical_properties.collider, 1, 1, vbw, vbh, item.name, false);
    a.createBody({ id: `s${i}`, position: { x: 1 + (i % 6) * 2, y: 2 + Math.floor(i / 6) * 2 }, mass: 1, friction: 0.5, restitution: 0.8, shape });
  });
  const step = stepper(a, hz);
  const t0 = performance.now();
  for (let f = 0; f < 600; f++) step();
  return `${((performance.now() - t0) / 600).toFixed(2)} ms/frame (30 sprites)`;
}

const TESTS: Record<string, (hz: number, it: number) => Promise<string>> = {
  tunnel, 'tunnel-dyn': (hz, it) => tunnel(hz, it, true), bounce, cost,
};
const [t, hzA, itA] = process.argv.slice(2);
if (t) {
  TESTS[t](Number(hzA), Number(itA))
    .then((s) => console.log(`${ENGINE} ${t.padEnd(10)} ${String(hzA).padStart(3)} Hz it ${String(itA).padStart(2)}  ${s}`))
    .catch((e) => { console.log(`ERR ${t} ${hzA} ${itA}: ${String(e).slice(0, 200)}`); process.exitCode = 1; });
} else {
  for (const test of Object.keys(TESTS))
    for (const hz of [60, 120, 240, 480])
      for (const it of [2, 4, 8]) {
        const r = spawnSync('npx', ['tsx', here, test, String(hz), String(it)], { encoding: 'utf8' });
        console.log(r.stdout.split('\n').find((l) => /^(rapier|planck|ERR)/.test(l)) ?? r.stderr.slice(0, 200));
      }
}
