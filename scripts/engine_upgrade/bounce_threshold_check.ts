// Bounce-threshold checks through the SHIPPED adapters — rapier_wbt, 2026-12-10
// (Notes_on_Engine_Upgrades_Refactor.md → Findings 2026-12-10).
//
//   npx tsx scripts/engine_upgrade/bounce_threshold_check.ts          # all engines × scenes
//
// What the threshold must change, and what it must not:
//   drop-0.8   ball, e 0.8, dropped from 2 m: bounces normally until a landing is
//              slower than 1 m/s (apex ≈ 5 cm), then lands dead. Plain Rapier
//              bounces on down to nothing; Planck stops like rapier_wbt.
//   drop-1.0   ball, e 1, from 2 m: apex after 10 s must stay ≈ 2 m (an elastic
//              bounce at 6.3 m/s is far above the threshold).
//   wall-3     ball rolling at 3 m/s into a wall while resting on the floor, e 0.8:
//              must rebound at ≈ 2.4 m/s. The floor contact is slow, the wall
//              contact fast; per-collider restitution must not kill the wall bounce.
//   readback   body.restitution must read the AUTHORED 0.8 while in slow contact,
//              not the 0 the threshold writes to the collider.
// Shipped stepping: 1/60 s frames of 8 × 480 Hz steps, solverIterations 8.
// One child process per engine × scene (rapier_resting_contact README trap 3).
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { createPhysicsAdapter, type PhysicsEngineKind } from '../../src/physics';

const here = fileURLToPath(import.meta.url);
const G = 9.81, FRAME = 1 / 60, SUB = 8, R = 0.1;
const ENGINES: PhysicsEngineKind[] = ['rapier', 'rapier_wbt', 'planck'];
const SCENES = ['drop-0.8', 'drop-1.0', 'wall-3', 'readback'] as const;

async function child(engine: PhysicsEngineKind, scene: string) {
  const a = await createPhysicsAdapter(engine, { gravity: { x: 0, y: -G }, solverIterations: 8 });
  a.createWalls([
    { side: 'bottom', bounds: { minX: -10, minY: 0, maxX: 10, maxY: 20 }, thickness: 1 },
    { side: 'right', bounds: { minX: -10, minY: 0, maxX: 10, maxY: 20 }, thickness: 1 },
  ]);
  const e = scene === 'drop-1.0' ? 1 : 0.8;
  const start = scene.startsWith('drop') ? { x: 0, y: 2 + R } : { x: 5, y: R };
  const b = a.createBody({
    id: 'ball', position: start, shape: { type: 'circle', radius: R }, mass: 1, friction: 0, restitution: e,
    velocity: scene === 'wall-3' ? { x: 3, y: 0 } : undefined,
  });
  const apex: number[] = [];
  let prevVy = 0, rebound = NaN, readback = NaN;
  for (let f = 0; f < 600; f++) {
    for (let k = 0; k < SUB; k++) {
      a.step(FRAME / SUB);
      const vy = b.velocity.y;
      if (prevVy > 0 && vy <= 0) apex.push(b.position.y - R);
      prevVy = vy;
      if (scene === 'wall-3' && Number.isNaN(rebound) && b.velocity.x < 0) rebound = b.velocity.x;
    }
    if (scene === 'readback' && f === 120) readback = b.restitution;
  }
  const out =
    scene === 'drop-0.8' ? `bounces ${apex.filter((h) => h > 0.001).length}, last apex > 1 mm ${(apex.filter((h) => h > 0.001).pop() ?? 0).toFixed(3)} m, rest y ${(b.position.y - R).toFixed(4)}`
    : scene === 'drop-1.0' ? `apexes ${apex.length}, last apex ${(apex.pop() ?? 0).toFixed(3)} m (expect ≈ 2.000)`
    : scene === 'wall-3' ? `rebound vx ${rebound.toFixed(3)} m/s (expect ≈ -2.4)`
    : `body.restitution at 2 s, resting on floor: ${readback} (expect 0.8)`;
  console.log(`ROW ${engine.padEnd(10)} ${scene.padEnd(9)} ${out}`);
}

if (process.argv[2] === '--child') child(process.argv[3] as PhysicsEngineKind, process.argv[4]);
else for (const s of SCENES) for (const e of ENGINES) {
  const r = spawnSync('npx', ['tsx', here, '--child', e, s], { encoding: 'utf8' });
  console.log((r.stdout.split('\n').find((l) => l.startsWith('ROW ')) ?? `ERR ${e} ${s}: ${r.stderr.slice(0, 160)}`).slice(4));
}
