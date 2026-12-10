// FBD closure (invariant #14) and sleep-disable check through the SHIPPED
// RapierAdapter — engine upgrade, 2026-12-09 (Notes_on_Engine_Upgrades_Refactor.md,
// Phase 2 steps 3 and 5).
//
//   npx tsx scripts/engine_upgrade/closure_and_sleep_check.ts            # all scenes
//   npx tsx scripts/engine_upgrade/closure_and_sleep_check.ts <scene>     # one scene
//   ENGINE=planck npx tsx ...                                             # Planck (default rapier)
//
// Closure: the app derives force-net = m·Δv/Δt and draws the components from
// getContactForces() plus gravity (and appliedForce). They must agree. Residual
// = |m·a_derived − (m·g + N + f + F_applied)|, reported as a fraction of m·g.
//
// Sleep: below breakaway the body must stay awake with a populated FBD — a
// sleeping body's impulses flatten and the normal/friction arrows vanish (the
// 2026-08-09 decision). Core 0.35 rewrote sleeping, so this re-checks it.
//
// Stepping mirrors the app: 1/60 s frames split into 480 Hz adapter.step()
// calls, applied force set with setAppliedForce before EACH step (the app's
// handlePreStep since 2026-12-09; before that an impulse F·dt), forces read
// once per frame after the last step.
// One child process per scene (scripts/rapier_resting_contact/README.md, trap 3).
import * as fs from 'fs';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { createPhysicsAdapter, type PhysicsEngineKind } from '../../src/physics';

const G = 9.81, M = 2, FRAME = 1 / 60, HZ = 480, ITERS = 8;
const here = fileURLToPath(import.meta.url);
const ENGINE = (process.env.ENGINE ?? 'rapier') as PhysicsEngineKind;
const pkg = ENGINE === 'rapier' ? '@dimforge/rapier2d-compat' : 'planck';
const ver = `${ENGINE} ` + JSON.parse(fs.readFileSync(new URL(`../../node_modules/${pkg}/package.json`, import.meta.url), 'utf8')).version;

type Scene = { name: string; deg: number; mu: number; push: number; expect: string };
const SCENES: Scene[] = [
  { name: 'rest-flat', deg: 0, mu: 0.5, push: 0, expect: 'at rest, N = mg, f = 0' },
  { name: 'slide-ramp', deg: 20, mu: 0.1, push: 0, expect: 'slides, a = g(sin − µcos) = 2.43 m/s²' },
  { name: 'stuck-ramp', deg: 20, mu: 0.6, push: 0, expect: 'below breakaway: at rest, f = mg·sin20 = 6.71 N' },
  { name: 'stuck-flat-push', deg: 0, mu: 0.5, push: 0.5 * 0.5 * M * G, expect: 'pushed at half breakaway: at rest, f = −4.905 N' },
];

async function run(sc: Scene): Promise<void> {
  const a = await createPhysicsAdapter(ENGINE, { gravity: { x: 0, y: -G }, solverIterations: ITERS });
  a.createWalls([{ side: 'bottom', bounds: { minX: -70, minY: 0, maxX: 20, maxY: 40 }, thickness: 1 }]);
  const th = (sc.deg * Math.PI) / 180;
  const s = 0.5; // box half-size
  let pos = { x: 0, y: s };
  if (sc.deg > 0) {
    // Static right-triangle ramp, high side on the left, like makeRamp's
    // default. Surface: from (-L, L·tan) down to (0, 0).
    // Long enough that the sliding box is still on it at 10 s.
    const L = 60;
    a.createBody({
      id: 'ramp', isStatic: true, friction: 0, restitution: 0, position: { x: 0, y: 0 },
      shape: { type: 'polygon', vertices: [{ x: -L, y: 0 }, { x: 0, y: 0 }, { x: -L, y: L * Math.tan(th) }] },
    });
    // Seat the box flush on the slope, halfway up, rotated to the slope.
    const u = sc.mu < Math.tan(th) ? -L + 2 : -L / 2; // contact x: near the top if it will slide
    const surfY = -u * Math.tan(th);
    // The slope descends to the right, so its outward normal is (sin θ, cos θ).
    pos = { x: u + s * Math.sin(th), y: surfY + s * Math.cos(th) };
  }
  const box = a.createBody({
    id: 'box', position: pos, angle: -th, mass: M, friction: sc.mu, restitution: 0,
    shape: { type: 'rectangle', width: 2 * s, height: 2 * s },
  });

  const sub = Math.round(FRAME * HZ), dt = FRAME / sub;
  let prevV = { x: box.velocity.x, y: box.velocity.y };
  let worstResid = 0, sumResid = 0, jitterFrames = 0, sumF = { x: 0, y: 0 }, sumN = { x: 0, y: 0 }, sumA = { x: 0, y: 0 }, n = 0;
  let sleptFrames = 0;
  const startX = box.position.x, startY = box.position.y;
  for (let f = 0; f < 600; f++) {
    for (let k = 0; k < sub; k++) {
      // The app's path since 2026-12-09 (handlePreStep → setAppliedForce).
      box.setAppliedForce({ x: sc.push, y: 0 });
      a.step(dt);
    }
    const v = { x: box.velocity.x, y: box.velocity.y };
    const acc = { x: (v.x - prevV.x) / FRAME, y: (v.y - prevV.y) / FRAME };
    prevV = v;
    const { normal: N, friction: Fr } = box.getContactForces();
    const raw = box as unknown as { rigid?: { isSleeping(): boolean }; body?: { isAwake(): boolean } };
    if (raw.rigid ? raw.rigid.isSleeping() : raw.body ? !raw.body.isAwake() : false) sleptFrames++;
    if (f < 120) continue; // 2 s settle
    if (sc.deg > 0 && box.position.x > -1) break; // reached the foot of the ramp: stop measuring
    const rx = M * acc.x - (N.x + Fr.x + sc.push);
    const ry = M * acc.y - (N.y + Fr.y - M * G);
    const resid = Math.hypot(rx, ry) / (M * G);
    worstResid = Math.max(worstResid, resid);
    sumResid += resid;
    if (resid > 0.005) jitterFrames++; // over 0.5% of mg
    sumF.x += Fr.x; sumF.y += Fr.y; sumN.x += N.x; sumN.y += N.y; sumA.x += acc.x; sumA.y += acc.y; n++;
  }
  const mean = (v: { x: number; y: number }) => `(${(v.x / n).toFixed(3)}, ${(v.y / n).toFixed(3)})`;
  const along = (sumA.x / n) * Math.cos(th) - (sumA.y / n) * Math.sin(th); // down-slope (+x on flat)
  const moved = Math.hypot(box.position.x - startX, box.position.y - startY);
  console.log(
    `${ver}  ${sc.name.padEnd(16)} ${sc.expect}\n` +
      `    closure residual: worst ${(worstResid * 100).toFixed(3)}%, mean ${((sumResid / n) * 100).toFixed(3)}% of mg, ${jitterFrames}/${n} frames over 0.5%   ` +
      `mean a_along = ${along.toFixed(3)} m/s²   |N| = ${Math.hypot(sumN.x / n, sumN.y / n).toFixed(3)} N ${mean(sumN)}   ` +
      `f = ${mean(sumF)} |f| = ${Math.hypot(sumF.x / n, sumF.y / n).toFixed(3)} N   moved ${(moved * 1000).toFixed(2)} mm   asleep ${sleptFrames}/600 frames`,
  );
}

const arg = process.argv[2];
if (arg) {
  const sc = SCENES.find((s) => s.name === arg);
  if (!sc) throw new Error(`unknown scene ${arg}`);
  run(sc).catch((e) => { console.log(`ERR ${arg}: ${String(e).slice(0, 200)}`); process.exitCode = 1; });
} else {
  for (const sc of SCENES) {
    const r = spawnSync('npx', ['tsx', here, sc.name], { encoding: 'utf8' });
    console.log(r.stdout.split('\n').filter((l) => /^(rapier|planck) /.test(l) || l.startsWith('    ') || l.startsWith('ERR')).join('\n') || r.stderr.slice(0, 300));
  }
}
