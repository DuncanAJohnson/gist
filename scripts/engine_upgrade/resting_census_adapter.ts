// Resting-contact census through the SHIPPED adapters — 2026-12-10.
//
//   npx tsx scripts/engine_upgrade/resting_census_adapter.ts <engine> [out.txt]   # sweep
//   npx tsx scripts/engine_upgrade/resting_census_adapter.ts --child <engine> <sprite>
//   env: SEAT=box|collider (default box = what the app does)
//   score: python3 scripts/rapier_resting_contact/score.py <out.txt>
//
// The #1557 scene of ../rapier_resting_contact/census_ab.ts (5 × 2.4 m sprite,
// 1200 kg, µ 0.05, e 0.8, v0 6 m/s, flat floor plus side walls, 10 s at 480 Hz ×
// 8), but driven through createPhysicsAdapter instead of a hand-mirrored copy of
// RapierAdapter. That harness swaps engine MODULES; this one swaps engine KINDS,
// which is what rapier_wbt needs (its bounce threshold lives in the adapter).
// Same output line format, so score.py reads both. One child process per sprite
// (rapier_resting_contact README trap 3); 8 at a time.
import * as fs from 'fs';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { createPhysicsAdapter, type PhysicsEngineKind } from '../../src/physics';
import { scaleManifestColliderToShape } from '../../src/physics/shapeHelpers';

const here = fileURLToPath(import.meta.url);
const man = JSON.parse(fs.readFileSync(new URL('../../public/renderables/manifest.json', import.meta.url), 'utf8'));
const items = ((man.items ?? man) as any[]).filter((i) => i?.physical_properties?.collider?.vertices);
const W = 5, H = 2.4, PPU = 16, MASS = 1200, MU = 0.05, V0 = 6, FRAME = 1 / 60, SUB = 8, ITERS = 8;

async function child(engine: PhysicsEngineKind, name: string) {
  const item = items.find((i) => i.name === name);
  const [, , vbw, vbh] = item.view_box;
  const shape = scaleManifestColliderToShape(item.physical_properties.collider, W, H, vbw, vbh, name, false);
  const a = await createPhysicsAdapter(engine, { gravity: { x: 0, y: -9.81 }, solverIterations: ITERS });
  const bounds = { minX: 0, minY: 0, maxX: 800 / PPU, maxY: 600 / PPU };
  a.createWalls((['bottom', 'left', 'right'] as const).map((side) => ({ side, bounds, thickness: 40 / PPU })));
  const ps: any[] = shape.type === 'compound' ? (shape as any).parts : [shape];
  const yMin = Math.min(...ps.flatMap((p) => (p.type === 'polygon' ? p.vertices.map((v: any) => v.y) : [])));
  const seatY = process.env.SEAT === 'collider' ? -yMin : H / 2;
  const b = a.createBody({ id: name, position: { x: 3, y: seatY }, shape, mass: MASS, friction: MU, restitution: 0.8, velocity: { x: V0, y: 0 } });
  let yLo = Infinity, yHi = -Infinity, wMax = 0;
  for (let f = 0; f < 601; f++) {
    for (let k = 0; k < SUB; k++) a.step(FRAME / SUB);
    yLo = Math.min(yLo, b.position.y); yHi = Math.max(yHi, b.position.y);
    wMax = Math.max(wMax, Math.abs(b.angularVelocity));
  }
  console.log(`${name.padEnd(20)} ${engine.padEnd(10)}  480Hz it=${ITERS} mu=${MU} parts=${String(ps.length).padStart(2)}  x@10s=${b.position.x.toFixed(2).padStart(6)}  vx=${b.velocity.x.toFixed(2).padStart(6)}  dY=${(yHi - yLo).toFixed(3)}  |w|max=${wMax.toFixed(2)}`);
}

async function sweep(engine: string, out?: string) {
  const lines: string[] = [];
  const queue = items.map((i) => i.name as string);
  const t0 = Date.now();
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (queue.length) {
      const n = queue.shift()!;
      await new Promise<void>((res) => {
        const p = spawn('npx', ['tsx', here, '--child', engine, n], { stdio: ['ignore', 'pipe', 'ignore'], env: process.env });
        let buf = '';
        p.stdout.on('data', (d) => (buf += d));
        p.on('close', () => { const l = buf.split('\n').find((x) => x.startsWith(n + ' ')); lines.push(l ?? `ERR ${n}`); res(); });
      });
    }
  }));
  lines.sort();
  const text = lines.join('\n') + '\n';
  if (out) fs.writeFileSync(out, text); else process.stdout.write(text);
  console.error(`${engine}: ${lines.length} sprites in ${((Date.now() - t0) / 1000).toFixed(0)} s${out ? ' -> ' + out : ''}`);
}

if (process.argv[2] === '--child') child(process.argv[3] as PhysicsEngineKind, process.argv[4]);
else sweep(process.argv[2] ?? 'rapier', process.argv[3]);
