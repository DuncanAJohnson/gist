// Contact-force probe for the Rapier upgrade — Notes_on_Engine_Upgrades_Refactor.md.
//
// Rebuilds the never-saved "step-3 harness" of 2026-08-06: a 2 kg box resting on
// the floor, read back through the SHIPPED RapierAdapter.getContactForces(), so it
// tests the code path the FBD arrows use (including the `corr` factor, or its
// absence after the bump). Correct behaviour: N/(m·g) ≈ 1.000 at every solver
// iteration count. Before 2026-12-09 the adapter multiplies by iters/(iters+1) to
// undo Rapier core < 0.35.2's extra stabilization substep; on core ≥ 0.35.2 that
// factor must be gone, or every contact force reads low (invariant #4).
//
//   npx tsx scripts/engine_upgrade/contact_force_probe.ts            # full sweep
//   npx tsx scripts/engine_upgrade/contact_force_probe.ts <iters> <hz>  # one cell
//
// The sweep runs ONE CHILD PROCESS PER CELL: two Rapier worlds in one Node process
// share the module-scoped wasm instance (scripts/rapier_resting_contact/README.md,
// trap 3), and the adapter keeps one shared world for the process lifetime.
//
// Stepping mirrors the app: logical frames of 1/60 s, each split into hz/60 calls
// to adapter.step(1/hz), and contact forces read ONCE per frame after its last
// step (world.timestep then holds that step's dt, which is what the adapter
// divides by).
import * as fs from 'fs';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { RapierAdapter } from '../../src/physics/rapier/RapierAdapter';

const G = 9.81;
const MASS = 2;
const FRAME = 1 / 60;
const SETTLE_FRAMES = 120; // 2 s to settle
const MEASURE_FRAMES = 60; // then average over 1 s

const here = fileURLToPath(import.meta.url);
const rapierVersion = JSON.parse(
  fs.readFileSync(new URL('../../node_modules/@dimforge/rapier2d-compat/package.json', import.meta.url), 'utf8'),
).version as string;

async function cell(iters: number, hz: number): Promise<void> {
  const adapter = new RapierAdapter({ gravity: { x: 0, y: -G }, solverIterations: iters });
  await adapter.init();
  adapter.createWalls([{ side: 'bottom', bounds: { minX: 0, minY: 0, maxX: 10, maxY: 10 }, thickness: 1 }]);
  // Seated flush (centre at half-height): this probe is about the force reading,
  // not the seat-drop trigger the resting-contact census studies.
  const box = adapter.createBody({
    id: 'box',
    position: { x: 5, y: 0.5 },
    shape: { type: 'rectangle', width: 1, height: 1 },
    mass: MASS,
    friction: 0.5,
    restitution: 0,
  });

  const substeps = Math.max(1, Math.round(FRAME * hz));
  const dt = FRAME / substeps;
  let sumN = 0, sumF = 0, minN = Infinity, maxN = -Infinity;
  for (let f = 0; f < SETTLE_FRAMES + MEASURE_FRAMES; f++) {
    for (let s = 0; s < substeps; s++) adapter.step(dt);
    if (f < SETTLE_FRAMES) continue;
    const { normal, friction } = box.getContactForces();
    const r = normal.y / (MASS * G);
    sumN += r; minN = Math.min(minN, r); maxN = Math.max(maxN, r);
    sumF += Math.hypot(friction.x, friction.y);
  }
  const mean = sumN / MEASURE_FRAMES;
  const drift = box.position.y - 0.5;
  console.log(
    `rapier ${rapierVersion}  ${String(hz).padStart(4)} Hz  iters ${String(iters).padStart(2)}  ` +
      `N/(m·g) = ${mean.toFixed(4)}  (min ${minN.toFixed(4)}, max ${maxN.toFixed(4)})  ` +
      `|friction| = ${(sumF / MEASURE_FRAMES).toExponential(1)} N  y-drift = ${(drift * 1000).toFixed(3)} mm`,
  );
}

const [a, b] = process.argv.slice(2);
if (a !== undefined) {
  cell(Number(a), Number(b ?? 480)).catch((e) => {
    console.log(`ERR iters=${a} hz=${b}: ${String(e).slice(0, 200)}`);
    process.exitCode = 1;
  });
} else {
  for (const hz of [60, 480]) {
    for (const iters of [1, 2, 4, 8, 16]) {
      const r = spawnSync('npx', ['tsx', here, String(iters), String(hz)], { encoding: 'utf8' });
      const line = r.stdout.split('\n').find((l) => l.startsWith('rapier') || l.startsWith('ERR'));
      console.log(line ?? `?? iters=${iters} hz=${hz}: ${r.stderr.slice(0, 200)}`);
    }
  }
}
