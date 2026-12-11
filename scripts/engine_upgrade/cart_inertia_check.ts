// Does `inertia: 1e10` stop the dynamics_cart wheelie? — 2026-12-10
// (Notes_on_Engine_Upgrades_Refactor.md → Findings 2026-12-10, second VM drive).
//
//   npx tsx scripts/engine_upgrade/cart_inertia_check.ts          # ~10 s
//
// Two `dynamics_cart`s meeting head-on tilt 8-19 deg on both engines, because the
// collider's bumpers meet above the centre of mass (VM finding O2). The schema
// says "Set [inertia] to 1e10 to prevent body rotation". This runs the VM's
// three cart scenes (r2-e1-1into1, r2-e1-3into1, r2-e0-3into1) with and without
// it, on both engines, through the SHIPPED adapter.
//
// Scene: 0.6 x 0.257143 m carts, frictionless, g 9.8, cart A at x 1.5 moving at
// 2 m/s into cart B at rest at x 3.5; impact at about 0.7 s. Kinetic energy is
// compared between 0.4 s and 1.6 s; tilt and lift are maxima over that window.
// Shipped stepping: 480 Hz, solverIterations 8.
// Walls are created left, right, bottom, as in the VM's scenes. ORDER MATTERS ON
// RAPIER: created bottom, left, right, the same elastic 1-into-1 collision gives
// v 0.173, 1.828 and tilt 9.2 deg instead of 0.154, 1.846 and 8.0 deg. Planck is
// identical either way. So read Rapier's cart numbers as a range, not a value.
// One child process per run (rapier_resting_contact README trap 3: a second
// Rapier world in one process does not reproduce the first).
import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';
import { createPhysicsAdapter, type PhysicsEngineKind } from '../../src/physics';
import { scaleManifestColliderToShape } from '../../src/physics/shapeHelpers';

const here = fileURLToPath(import.meta.url);
const MANIFEST = path.resolve(path.dirname(here), '../../public/renderables/manifest.json');
const HZ = 480, G = 9.8, W = 0.6, H = 0.257143;
// name: [mass A, mass B, restitution, analytic v after (A, B)]
const SCENES: Record<string, [number, number, number, string]> = {
  'e1-1into1': [1, 1, 1, '0.000, 2.000'],
  'e1-3into1': [3, 1, 1, '1.000, 3.000'],
  'e0-3into1': [3, 1, 0, '1.500, 1.500'],
};
const ENGINES: PhysicsEngineKind[] = ['rapier', 'planck'];

async function child(scene: string, engine: PhysicsEngineKind, inertia: number | undefined) {
  const [mA, mB, e] = SCENES[scene];
  const man = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
  const item = (man.items ?? man).find((i: { name: string }) => i.name === 'dynamics_cart');
  const [, , vbw, vbh] = item.view_box;
  const a = await createPhysicsAdapter(engine, { gravity: { x: 0, y: -G }, solverIterations: 8 });
  a.createWalls((['left', 'right', 'bottom'] as const).map((side) => ({
    side, bounds: { minX: 0, minY: 0, maxX: 8, maxY: 6 }, thickness: 0.4,
  })));
  const mk = (id: string, x: number, vx: number, mass: number) => a.createBody({
    id, position: { x, y: H / 2 }, angle: 0, velocity: { x: vx, y: 0 }, mass,
    restitution: e, friction: 0,
    shape: scaleManifestColliderToShape(item.physical_properties.collider, W, H, vbw, vbh, 'dynamics_cart', false),
    ...(inertia !== undefined ? { inertia } : {}),
  });
  const bodies = [{ b: mk('cartA', 1.5, 2, mA), m: mA }, { b: mk('cartB', 3.5, 0, mB), m: mB }];
  const ke = () => bodies.reduce((s, x) => s + 0.5 * x.m * (x.b.velocity.x ** 2 + x.b.velocity.y ** 2), 0);
  const start = Math.round(0.4 * HZ), end = Math.round(1.6 * HZ);
  let ke0 = 0, y0: number[] = [], tilt = 0, lift = 0;
  for (let k = 0; k < end; k++) {
    a.step(1 / HZ);
    if (k === start) { ke0 = ke(); y0 = bodies.map((x) => x.b.position.y); }
    if (k > start) bodies.forEach((x, i) => {
      tilt = Math.max(tilt, Math.abs(x.b.angle) * 180 / Math.PI);
      lift = Math.max(lift, x.b.position.y - y0[i]);
    });
  }
  const v = bodies.map((x) => x.b.velocity.x.toFixed(3)).join(', ');
  const p = bodies.reduce((s, x) => s + x.m * x.b.velocity.x, 0);
  console.log(
    `${scene.padEnd(10)} ${engine.padEnd(7)} inertia ${String(inertia ?? 'unset').padEnd(6)} ` +
    `v after ${v} (analytic ${SCENES[scene][3]})  KE kept ${(ke() / ke0).toFixed(3)}  p ${p.toFixed(3)}  ` +
    `tilt ${tilt.toFixed(1)} deg  lift ${(lift * 1000).toFixed(1)} mm`,
  );
  a.destroy();
}

if (process.argv[2] === '--child') {
  const inertia = process.argv[5] === 'unset' ? undefined : Number(process.argv[5]);
  await child(process.argv[3], process.argv[4] as PhysicsEngineKind, inertia);
} else {
  for (const scene of Object.keys(SCENES)) for (const engine of ENGINES) for (const inertia of ['unset', '1e10']) {
    const r = spawnSync('npx', ['tsx', here, '--child', scene, engine, inertia], { encoding: 'utf8' });
    process.stdout.write(r.stdout.split('\n').filter((l) => l.startsWith(scene)).join('\n') + '\n');
  }
}
