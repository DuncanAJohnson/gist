/**
 * Headless verification for sprite facing, Feature A (2026-12-05).
 * Numbers are written RE-DERIVABLE: every expectation states the geometry it
 * comes from, so the harness can be rebuilt from this file alone.
 */
import fs from 'node:fs';
import { authoredHeadingX, resolveMirrored, NON_FLIPPING_SPRITES } from '../../src/lib/facing';
import { expandObjects } from '../../src/lib/objectExpansion';
import { scaleManifestColliderToShape } from '../../src/physics/shapeHelpers';
import { getDiagnosticsSnapshot, clearDiagnostics } from '../../src/lib/diagnosticsBus';
import type { ObjectConfig } from '../../src/schemas/simulation';

const DEG = Math.PI / 180;
let pass = 0, fail = 0;
function ok(label: string, got: unknown, want: unknown) {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g === w) { pass++; console.log(`  ok   ${label}  = ${g}`); }
  else { fail++; console.log(`  FAIL ${label}\n       got  ${g}\n       want ${w}`); }
}
function approx(label: string, got: number, want: number, eps = 1e-9) {
  if (Math.abs(got - want) <= eps) { pass++; console.log(`  ok   ${label}  = ${got}`); }
  else { fail++; console.log(`  FAIL ${label}\n       got  ${got}\n       want ${want}`); }
}

// ---------------------------------------------------------------- headings
console.log('\n== authoredHeadingX: BOTH authoring forms, angleScale = DEG ==');
ok('undefined vector', authoredHeadingX(undefined, DEG), undefined);
ok('cartesian +8 -> +8', authoredHeadingX({ x: 8, y: 0 }, DEG), 8);
ok('cartesian -8 -> -8', authoredHeadingX({ x: -8, y: 0 }, DEG), -8);
ok('cartesian 0 -> no signal', authoredHeadingX({ x: 0, y: 0 }, DEG), undefined);
ok('cartesian vertical only -> no signal', authoredHeadingX({ x: 0, y: -12 }, DEG), undefined);
// THE ramp case: magnitude is ZERO, the angle carries the direction.
approx('polar {0, -30deg} (left-high downslope)', authoredHeadingX({ magnitude: 0, angle: -30 }, DEG)!, Math.cos(-30 * DEG));
approx('polar {0, 150deg} (right-high downslope)', authoredHeadingX({ magnitude: 0, angle: 150 }, DEG)!, Math.cos(150 * DEG));
ok('left-high downslope is POSITIVE', authoredHeadingX({ magnitude: 0, angle: -30 }, DEG)! > 0, true);
ok('right-high downslope is NEGATIVE', authoredHeadingX({ magnitude: 0, angle: 150 }, DEG)! < 0, true);
ok('polar straight up -> no signal', authoredHeadingX({ magnitude: 20, angle: 90 }, DEG), undefined);
ok('polar 180deg -> negative', authoredHeadingX({ magnitude: 7, angle: 180 }, DEG)! < 0, true);
// Radian angleUnit must work identically.
ok('polar {0, PI} in RADIANS -> negative', authoredHeadingX({ magnitude: 0, angle: Math.PI }, 1)! < 0, true);

// ---------------------------------------------------------------- ladder
console.log('\n== resolveMirrored ladder ==');
const T = (o: Partial<ObjectConfig> & { svg: string }) =>
  resolveMirrored({ svg: o.svg, facing: o.facing, velocity: o.velocity, appliedForce: o.appliedForce, acceleration: o.acceleration } as any, DEG);
ok('bare truck, nothing authored -> native right', T({ svg: 'truck' }), false);
ok('velocity.x -6 -> mirrored', T({ svg: 'truck', velocity: { x: -6, y: 0 } }), true);
ok('velocity.x +6 -> not mirrored', T({ svg: 'truck', velocity: { x: 6, y: 0 } }), false);
ok('polar downslope left-high -> not mirrored', T({ svg: 'truck', velocity: { magnitude: 0, angle: -30 } }), false);
ok('polar downslope right-high -> MIRRORED', T({ svg: 'truck', velocity: { magnitude: 0, angle: 150 } }), true);
ok('facing right PINS against -x velocity', T({ svg: 'truck', velocity: { x: -6, y: 0 }, facing: 'right' }), false);
ok('facing left PINS against +x velocity', T({ svg: 'truck', velocity: { x: 6, y: 0 }, facing: 'left' }), true);
ok('appliedForce -x used when velocity silent', T({ svg: 'truck', velocity: { x: 0, y: 0 }, appliedForce: { x: -50, y: 0 } }), true);
ok('acceleration -x used when both silent', T({ svg: 'truck', acceleration: { x: -3, y: 0 } }), true);
ok('velocity OUTRANKS appliedForce', T({ svg: 'truck', velocity: { x: 5, y: 0 }, appliedForce: { x: -50, y: 0 } }), false);
ok('appliedForce OUTRANKS acceleration', T({ svg: 'truck', appliedForce: { x: 50, y: 0 }, acceleration: { x: -3, y: 0 } }), false);
ok('arrow moving left auto-flips (off the opt-out list since 2026-12-15)', T({ svg: 'arrow', velocity: { x: -9, y: 0 } }), true);
ok('arrow with no motion faces right', T({ svg: 'arrow' }), false);
ok('arrow explicit facing left wins over +x velocity', T({ svg: 'arrow', velocity: { x: 9, y: 0 }, facing: 'left' }), true);
ok('clock explicit facing left STILL wins (until SG3)', T({ svg: 'alarm_clock', velocity: { x: 9, y: 0 }, facing: 'left' }), true);
ok('arrow not in opt-out set', NON_FLIPPING_SPRITES.has('arrow'), false);
ok('clock in opt-out set', NON_FLIPPING_SPRITES.has('alarm_clock'), true);
ok('ball not in opt-out set', NON_FLIPPING_SPRITES.has('soccer_ball'), false);
ok('billiard ball in opt-out set', NON_FLIPPING_SPRITES.has('billiard_ball_10'), true);
ok('milk carton in opt-out set', NON_FLIPPING_SPRITES.has('milk_carton'), true);
ok('billiard ball moving left is NOT mirrored', T({ svg: 'billiard_ball_10', velocity: { x: -3, y: 0 } }), false);
ok('cart moving left IS mirrored', T({ svg: 'dynamics_cart', velocity: { x: -3, y: 0 } }), true);
// The set is a hand copy of the manifest's `mirrorable: false` entries (SG3).
// An export that adds one must fail here until the name is added to the set.
{
  const manifest = JSON.parse(
    fs.readFileSync(new URL('../../public/renderables/manifest.json', import.meta.url), 'utf8'),
  ) as { items: { name: string; mirrorable?: boolean }[] };
  const missing = manifest.items
    .filter((item) => item.mirrorable === false && !NON_FLIPPING_SPRITES.has(item.name))
    .map((item) => item.name);
  ok('every manifest mirrorable:false name is in the opt-out set', missing, []);
  const notFalse = new Set(manifest.items.filter((item) => item.mirrorable === false).map((item) => item.name));
  ok('every opt-out name is mirrorable:false in the manifest', [...NON_FLIPPING_SPRITES].filter((n) => !notFalse.has(n)), []);
}

// ---------------------------------------------- collider mirror invariants
console.log('\n== collider mirror: isometry + AABB + vertex-count invariants ==');
// A deliberately chiral outline in a 64x64 viewBox, mapped into 4 x 2.
const chiral = { type: 'polygon' as const, vertices: [[4, 60], [60, 60], [60, 40], [40, 40], [40, 20], [4, 20]] as [number, number][] };
const plain = scaleManifestColliderToShape(chiral, 4, 2, 64, 64, 'spec', false);
const mir = scaleManifestColliderToShape(chiral, 4, 2, 64, 64, 'spec', true);
const verts = (s: any): { x: number; y: number }[] =>
  s.type === 'compound' ? s.parts.flatMap(verts) : s.type === 'polygon' ? s.vertices : [];
const area = (vs: { x: number; y: number }[]) => {
  let a = 0;
  for (let i = 0; i < vs.length; i++) { const p = vs[i], q = vs[(i + 1) % vs.length]; a += p.x * q.y - q.x * p.y; }
  return Math.abs(a / 2);
};
const bbox = (vs: { x: number; y: number }[]) => ({
  minX: Math.min(...vs.map(v => v.x)), maxX: Math.max(...vs.map(v => v.x)),
  minY: Math.min(...vs.map(v => v.y)), maxY: Math.max(...vs.map(v => v.y)),
});
const vp = verts(plain), vm = verts(mir);
ok('vertex COUNT preserved (Planck 12-cap census safe)', vm.length, vp.length);
approx('total AREA preserved (reflection is an isometry)', area(vm), area(vp), 1e-9);
const bp = bbox(vp), bm = bbox(vm);
approx('AABB minX mirrors to -maxX', bm.minX, -bp.maxX, 1e-12);
approx('AABB maxX mirrors to -minX', bm.maxX, -bp.minX, 1e-12);
approx('AABB WIDTH unchanged (seating + off-canvas untouched)', bm.maxX - bm.minX, bp.maxX - bp.minX, 1e-12);
approx('AABB height unchanged', bm.maxY - bm.minY, bp.maxY - bp.minY, 1e-12);
// Centroid must actually move - that is the physics difference.
const cx = (vs: { x: number; y: number }[]) => vs.reduce((s, v) => s + v.x, 0) / vs.length;
ok('mean x flips sign (the COM shift)', Math.abs(cx(vm) + cx(vp)) < 1e-12 && Math.abs(cx(vp)) > 1e-6, true);
// A centered circle is its own reflection.
ok('circle collider is mirror-identical', JSON.stringify(scaleManifestColliderToShape({ type: 'circle', radius: 20, center: [32, 32] } as any, 4, 4, 64, 64, 'c', true)),
   JSON.stringify(scaleManifestColliderToShape({ type: 'circle', radius: 20, center: [32, 32] } as any, 4, 4, 64, 64, 'c', false)));

// F27 / D7 (2026-12-09): an off-centre box is built as a 4-corner polygon
// around the (already mirrored) centre, skipping decomposition, so nothing
// re-normalizes its winding. Centre [40, 24] in a 64x64 viewBox, mapped into 4 x 2.
const offBox = { type: 'box' as const, center: [40, 24] as [number, number], width: 16, height: 20 };
const ob = scaleManifestColliderToShape(offBox as any, 4, 2, 64, 64, 'ob', false) as any;
const obm = scaleManifestColliderToShape(offBox as any, 4, 2, 64, 64, 'ob', true) as any;
const sArea = (vs: { x: number; y: number }[]) => {
  let a = 0;
  for (let i = 0; i < vs.length; i++) { const p = vs[i], q = vs[(i + 1) % vs.length]; a += p.x * q.y - q.x * p.y; }
  return a / 2;
};
ok('F27 off-centre box is built as a polygon', [ob.type, obm.type], ['polygon', 'polygon']);
ok('F27 off-centre box is CCW unmirrored (signed area > 0)', sArea(ob.vertices) > 0, true);
ok('F27 off-centre box is CCW MIRRORED too (D7 made it CW)', sArea(obm.vertices) > 0, true);
approx('F27 mirrored box centre x is the negation', cx(obm.vertices), -cx(ob.vertices), 1e-12);

// ------------------------------------------------------- the seam, end-to-end
console.log('\n== expandObjects: the ramp pair, which is the whole test ==');
const env = {
  angleScale: DEG, sceneWidth: 50, sceneHeight: 37.5, sceneMin: 37.5,
  unitLabel: 'm', hasBottomWall: true, airResistanceEnabled: false,
};
const mk = (over: Partial<ObjectConfig>): ObjectConfig => ({
  id: 'x', x: 0, y: 0, width: 5, height: 2.4, svg: 'truck', ...over,
} as ObjectConfig);
clearDiagnostics();
const out = expandObjects([
  mk({ id: 'left_ramp', x: 11, y: 0, ramp: { angle: 30, run: 18, highSide: 'left' }, width: undefined, height: undefined, svg: undefined } as any),
  mk({ id: 'down_left', x: 8, seatOn: 'left_ramp' }),
  mk({ id: 'uphill', x: 15, seatOn: 'left_ramp', velocity: { magnitude: 0, angle: 150 } }),
  mk({ id: 'right_ramp', x: 39, y: 0, ramp: { angle: 30, run: 18, highSide: 'right' }, width: undefined, height: undefined, svg: undefined } as any),
  mk({ id: 'down_right', x: 42, seatOn: 'right_ramp' }),
  mk({ id: 'cartesian', x: 14, seatOn: 'ground', velocity: { x: -6, y: 0 } }),
  mk({ id: 'pinned', x: 30, seatOn: 'ground', velocity: { x: -6, y: 0 }, facing: 'right' }),
], env as any);
const m = (id: string) => out.find(o => o.id === id)?.mirrored;
ok('left-high ramp rider faces RIGHT  (mirrored=false)', m('down_left'), false);
ok('right-high ramp rider faces LEFT   (mirrored=true)', m('down_right'), true);
ok('THE PAIR DISAGREES (velocity.x bug would make both false)', m('down_left') !== m('down_right'), true);
ok('uphill polar author faces LEFT on a left-high ramp', m('uphill'), true);
ok('cartesian -x faces LEFT', m('cartesian'), true);
ok('pinned facing:right faces RIGHT while moving left', m('pinned'), false);
ok('every object carries a resolved boolean', out.every(o => typeof o.mirrored === 'boolean'), true);
// Regression: the seeded down-slope velocity itself must be untouched.
const dl = out.find(o => o.id === 'down_left')!;
ok('seeded rider velocity is still polar', dl.velocity && 'magnitude' in (dl.velocity as any), true);
approx('seeded angle ~ -30deg (left-high: down AND right)', (dl.velocity as any).angle, -30, 1e-3);
// theta - 180 for highSide 'right': down-slope there points left and DOWN,
// i.e. -150deg, NOT +150 (which would be left and UP = up-slope).
approx('right-ramp seeded angle ~ -150deg (down AND left)', (out.find(o => o.id === 'down_right')!.velocity as any).angle, -150, 1e-3);
ok('both seeded angles have cos of OPPOSITE sign', Math.sign(Math.cos((dl.velocity as any).angle * DEG)) !== Math.sign(Math.cos((out.find(o => o.id === 'down_right')!.velocity as any).angle * DEG)), true);
ok('uphill author PRESERVED at 150deg', (out.find(o => o.id === 'uphill')!.velocity as any).angle, 150);
console.log(`  (bus during this expansion: ${getDiagnosticsSnapshot().length} message(s))`);
getDiagnosticsSnapshot().forEach(d => console.log(`    - ${d.message.slice(0, 95)}`));

// ------------------------------------------- D-F1 + D-F2 items 1–2 (2026-12-09)
console.log('\n== surfaces never mirror; containers never AUTO-face; flat seeds nothing ==');
const busKeys = () => getDiagnosticsSnapshot().map(d => d.key);
clearDiagnostics();
const sc = expandObjects([
  // F38: a ramp that authors facing:"left" must not mirror, and its rider is
  // posed from highSide exactly as if the field were absent (seeded -30deg).
  mk({ id: 'ramp_L', x: 11, y: 0, facing: 'left', ramp: { angle: 30, run: 18, highSide: 'left' }, width: undefined, height: undefined, svg: undefined } as any),
  mk({ id: 'rider_L', x: 8, seatOn: 'ramp_L' }),
  // Same for a bench, and a bench rider at rest seeds nothing (D-F1).
  mk({ id: 'bench_R', x: 0, y: 0, facing: 'right', bench: { y: 10, from: 20, to: 30 }, width: undefined, height: undefined, svg: undefined } as any),
  mk({ id: 'bench_rider', x: 25, seatOn: 'bench_R' }),
  // D-F1 on the ground.
  mk({ id: 'ground_rider', x: 40, seatOn: 'ground' }),
  // F39: a container moving left under auto stays unmirrored...
  { id: 'cup_auto', x: 5, y: 0, container: { innerWidth: 0.6, wallHeight: 0.6, mode: 'grounded', walls: 'right' }, velocity: { x: -4, y: 0 } } as any,
  // ...but an EXPLICIT facing on a container still wins (Bill, 2026-12-09).
  { id: 'cup_pinned', x: 15, y: 0, container: { innerWidth: 0.6, wallHeight: 0.6, mode: 'grounded' }, facing: 'left' } as any,
], env as any);
const sm = (id: string) => sc.find(o => o.id === id)?.mirrored;
ok('F38 ramp with facing:"left" does NOT mirror', sm('ramp_L'), false);
ok('F38 its rider is still posed down-slope (faces right)', sm('rider_L'), false);
approx('F38 rider seeded angle unchanged at -30deg', (sc.find(o => o.id === 'rider_L')!.velocity as any).angle, -30, 1e-3);
ok('bench with facing:"right" does not mirror', sm('bench_R'), false);
ok('ignored facing reported for the ramp', busKeys().includes('facing-ignored:ramp_L'), true);
ok('ignored facing reported for the bench ("right" included)', busKeys().includes('facing-ignored:bench_R'), true);
ok('F21 bench rider at rest faces right', sm('bench_rider'), false);
ok('F21 bench rider gets NO seeded velocity (flat seeds nothing)', sc.find(o => o.id === 'bench_rider')!.velocity, undefined);
ok('F20 ground rider at rest faces right', sm('ground_rider'), false);
ok('F20 ground rider gets NO seeded velocity', sc.find(o => o.id === 'ground_rider')!.velocity, undefined);
ok('F39 container moving left does NOT auto-face', sm('cup_auto'), false);
ok('F39 explicit facing:"left" on a container still mirrors', sm('cup_pinned'), true);
ok('no facing-ignored report for a container', busKeys().some(k => k.startsWith('facing-ignored:cup')), false);

// ------------------------------- D-F2 item 3 + the seed ranks last (2026-12-09)
console.log('\n== cross-rung disagreement is REPORTED; the ramp seed ranks below the forces ==');
clearDiagnostics();
const V = (x: number) => ({ x, y: 0 });
const dg = expandObjects([
  // F12's precedence pairs: the outcome is unchanged, and each one reports.
  mk({ id: 'vR_fL', x: 2, velocity: V(5), appliedForce: V(-50) }),
  mk({ id: 'vL_fR', x: 6, velocity: V(-5), appliedForce: V(50) }),
  mk({ id: 'fR_aL', x: 10, appliedForce: V(50), acceleration: V(-3) }),
  mk({ id: 'fL_aR', x: 14, appliedForce: V(-50), acceleration: V(3) }),
  mk({ id: 'vR_aL', x: 18, velocity: V(5), acceleration: V(-3) }),
  // Agreement and a pinned facing report nothing.
  mk({ id: 'agree', x: 22, velocity: V(-5), appliedForce: V(-50) }),
  mk({ id: 'pinned_dis', x: 26, velocity: V(5), appliedForce: V(-50), facing: 'right' }),
  // A ramp rider at rest pushed UP-slope (left-high ramp: up-slope is LEFT).
  mk({ id: 'ramp_up', x: 39, y: 0, ramp: { angle: 30, run: 18, highSide: 'left' }, width: undefined, height: undefined, svg: undefined } as any),
  mk({ id: 'pushed_up', x: 36, seatOn: 'ramp_up', appliedForce: { magnitude: 400, angle: 150 } }),
  // An AUTHORED zero-magnitude polar is authored, not seeded: it still outranks.
  mk({ id: 'authored_up', x: 42, seatOn: 'ramp_up', velocity: { magnitude: 0, angle: 150 }, appliedForce: V(50) }),
], env as any);
const dm = (id: string) => dg.find(o => o.id === id)?.mirrored;
const dkeys = busKeys();
ok('vR + fL faces RIGHT (velocity wins)', dm('vR_fL'), false);
ok('vL + fR faces LEFT (velocity wins)', dm('vL_fR'), true);
ok('fR + aL faces RIGHT (appliedForce wins)', dm('fR_aL'), false);
ok('fL + aR faces LEFT (appliedForce wins)', dm('fL_aR'), true);
ok('vR + aL faces RIGHT (velocity wins)', dm('vR_aL'), false);
ok('all five disagreements reported', ['vR_fL', 'vL_fR', 'fR_aL', 'fL_aR', 'vR_aL'].every(id => dkeys.includes(`facing-disagree:${id}`)), true);
ok('agreeing rungs report nothing', dkeys.includes('facing-disagree:agree'), false);
ok('a pinned facing reports nothing', dkeys.includes('facing-disagree:pinned_dis'), false);
ok('ramp rider pushed up-slope faces UP-slope (left)', dm('pushed_up'), true);
approx('...and its seeded velocity is still down-slope (-30deg)', (dg.find(o => o.id === 'pushed_up')!.velocity as any).angle, -30, 1e-3);
ok('...and the seed is not reported as a disagreement', dkeys.includes('facing-disagree:pushed_up'), false);
ok('authored {0, 150deg} outranks a +x force (faces left)', dm('authored_up'), true);
ok('...and that one IS a reported disagreement', dkeys.includes('facing-disagree:authored_up'), true);

console.log(`\n==== ${pass} passed, ${fail} failed ====`);
process.exit(fail === 0 ? 0 : 1);
