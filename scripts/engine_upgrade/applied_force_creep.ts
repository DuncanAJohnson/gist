// Static-friction creep under an applied force, through the SHIPPED adapters
// (2026-12-09). The instrument behind PhysicsBody.setAppliedForce.
//
//   npx tsx scripts/engine_upgrade/applied_force_creep.ts                 # full sweep
//   npx tsx scripts/engine_upgrade/applied_force_creep.ts <engine> <delivery> <frac> [hz]
//     engine   rapier | planck
//     delivery force   — body.setAppliedForce(F) before every step (the app since 2026-12-09)
//              impulse — body.applyImpulse(F·dt) before every step (the app before)
//     frac     applied force as a fraction of breakaway (µ·m·g)
//
// A 2 kg 1 m box on flat ground, µ 0.5, 20 s, logical frames of 1/60 s split
// into hz/60 steps like the app. Below breakaway (frac < 1) the box must HOLD;
// above it, it must accelerate at (frac − 1)·µ·g. One child process per cell
// (scripts/rapier_resting_contact/README.md, trap 3).
import * as fs from 'fs';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { createPhysicsAdapter, type PhysicsEngineKind } from '../../src/physics';

const G = 9.81, M = 2, MU = 0.5;
const here = fileURLToPath(import.meta.url);
const ver = (pkg: string) => JSON.parse(fs.readFileSync(new URL(`../../node_modules/${pkg}/package.json`, import.meta.url), 'utf8')).version;

async function cell(engine: PhysicsEngineKind, delivery: string, frac: number, hz: number) {
  const a = await createPhysicsAdapter(engine, { gravity: { x: 0, y: -G }, solverIterations: 8 });
  a.createWalls([{ side: 'bottom', bounds: { minX: -50, minY: 0, maxX: 400, maxY: 20 }, thickness: 1 }]);
  const b = a.createBody({ id: 'b', position: { x: 0, y: 0.5 }, mass: M, friction: MU, restitution: 0, shape: { type: 'rectangle', width: 1, height: 1 } });
  const F = frac * MU * M * G, sub = Math.round(hz / 60), dt = 1 / 60 / sub;
  const marks: string[] = [];
  let x10 = 0;
  for (let f = 1; f <= 1200; f++) {
    for (let k = 0; k < sub; k++) {
      if (delivery === 'force') b.setAppliedForce({ x: F, y: 0 });
      else b.applyImpulse({ x: F * dt, y: 0 });
      a.step(dt);
    }
    if (f === 600) x10 = b.position.x;
    if ([60, 600, 1200].includes(f)) marks.push(`${f / 60}s ${(b.position.x * 1000).toFixed(2).padStart(9)} mm`);
  }
  const v = engine === 'rapier' ? ver('@dimforge/rapier2d-compat') : ver('planck');
  // Above breakaway: x(t) = ½·a·t², so the 10 s → 20 s window gives a directly.
  const aMeas = frac > 1 ? (2 * (b.position.x - x10)) / (400 - 100) : NaN;
  const aExp = frac > 1 ? (frac - 1) * MU * G : NaN;
  console.log(
    `${engine.padEnd(6)} ${v.padEnd(6)} ${delivery.padEnd(7)} frac ${frac.toFixed(2)} ${String(hz).padStart(3)} Hz   ${marks.join('   ')}` +
      (frac > 1 ? `   a ${aMeas.toFixed(3)} (expect ${aExp.toFixed(3)})` : ''),
  );
}

const [e, d, fr, hz] = process.argv.slice(2);
if (e) {
  cell(e as PhysicsEngineKind, d, Number(fr), Number(hz ?? 480)).catch((err) => { console.log(`ERR ${e} ${d} ${fr}: ${String(err).slice(0, 200)}`); process.exitCode = 1; });
} else {
  for (const engine of ['rapier', 'planck'])
    for (const delivery of ['impulse', 'force'])
      for (const [frac, h] of [[0.25, 480], [0.5, 480], [0.9, 480], [0.5, 60], [1.1, 480]] as const) {
        const r = spawnSync('npx', ['tsx', here, engine, delivery, String(frac), String(h)], { encoding: 'utf8' });
        console.log(r.stdout.split('\n').find((l) => /^(rapier|planck|ERR)/.test(l)) ?? r.stderr.slice(0, 200));
      }
}
