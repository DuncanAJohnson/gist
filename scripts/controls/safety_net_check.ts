/**
 * Headless check of two runtime safety nets added 2026-12-11 after the VM
 * drive of SkoleGPT sims:
 *   1. a vector with a piece missing reads the missing piece as 0
 *      (src/lib/unitConversion.ts `completeVector`, applied in `expandObjects`
 *      and guaranteed again at the SI seam);
 *   2. a graph line too faint for the white card is drawn in a visible colour
 *      (src/lib/graphLineColor.ts `visibleLineColors`).
 * And one diagnostic from the same drive:
 *   3. a slider whose default disagrees with the value written on the object
 *      is reported (src/lib/objectExpansion.ts `checkSliderOverrides`).
 * And, 2026-12-12:
 *   4. the off-canvas check places an object where its position slider starts
 *      it (src/lib/offCanvas.ts `atControlPositions`).
 *   5. where a container starts: `seatOn` and `y` decide, as for any object;
 *      `mode` in an older file is still read (src/lib/containerExpansion.ts,
 *      `restsOnFloor`; rewritten 2026-12-28).
 *   6. the information box's seating and gravity lines (src/lib/simInfo.ts).
 *   7. the same facts reworded for the remix LLM (`buildRemixNotes`).
 * And, 2026-12-30:
 *   8. a seated object's collision shape touches the surface, at any size, tilt
 *      or facing (src/lib/objectExpansion.ts `seatedCentreHeight`).
 * Calls the shipped code. Run: npx tsx scripts/controls/safety_net_check.ts
 */
import { completeVector, scaleObjectToSI, angleUnitToRadians } from '../../src/lib/unitConversion';
import { expandObjects, checkSliderOverrides } from '../../src/lib/objectExpansion';
import { atControlPositions, findOffCanvasObjects } from '../../src/lib/offCanvas';
import { isAirSwitch, initialAirEnabled } from '../../src/lib/airSwitch';
import { resolveControlWrites } from '../../src/lib/controlWrites';
import { findSeating, describeSeating, describeGravity, buildRemixNotes } from '../../src/lib/simInfo';
import { clearDiagnostics, getDiagnosticsSnapshot } from '../../src/lib/diagnosticsBus';
import { registerImportedRenderable, getManifestItem, type ManifestItem } from '../../src/lib/renderableManifest';
import { scaleManifestColliderToShape, colliderReachBelow } from '../../src/physics/shapeHelpers';
import type { ShapeDescriptor } from '../../src/physics/types';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { visibleLineColors, parseColorOnWhite, contrastOnWhite, MIN_CONTRAST } from '../../src/lib/graphLineColor';
import type { ControlConfig, ExpandedObjectConfig, ObjectConfig } from '../../src/schemas/simulation';

let pass = 0, fail = 0;
function ok(label: string, got: unknown, want: unknown) {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g === w) { pass++; console.log(`  ok   ${label}  = ${g}`); }
  else { fail++; console.log(`  FAIL ${label}\n       got  ${g}\n       want ${w}`); }
}
function yes(label: string, cond: boolean, detail = '') {
  if (cond) { pass++; console.log(`  ok   ${label}${detail ? '  ' + detail : ''}`); }
  else { fail++; console.log(`  FAIL ${label}${detail ? '  ' + detail : ''}`); }
}
const quiet = <T,>(fn: () => T): T => {
  const w = console.warn; console.warn = () => {};
  try { return fn(); } finally { console.warn = w; }
};
const DEG = angleUnitToRadians('deg');
const any = (v: unknown) => v as never;

console.log('\n1. completeVector');
const whole = { x: 3, y: 4 };
yes('whole cartesian is returned by reference', completeVector(whole).vector === whole);
const wholePolar = { magnitude: 5, angle: 30 };
yes('whole polar is returned by reference', completeVector(wholePolar).vector === wholePolar);
ok('{x: 10}', completeVector(any({ x: 10 })), { vector: { x: 10, y: 0 }, missing: ['y'] });
ok('{y: -2}', completeVector(any({ y: -2 })), { vector: { x: 0, y: -2 }, missing: ['x'] });
ok('{magnitude: 5}', completeVector(any({ magnitude: 5 })), { vector: { magnitude: 5, angle: 0 }, missing: ['angle'] });
ok('{angle: 30}', completeVector(any({ angle: 30 })), { vector: { magnitude: 0, angle: 30 }, missing: ['magnitude'] });
ok('{x: 1, magnitude: 5} (mixed: cartesian wins)', completeVector(any({ x: 1, magnitude: 5 })), { vector: { x: 1, y: 0 }, missing: ['y'] });
ok('{} is the zero vector', completeVector(any({})), { vector: { x: 0, y: 0 }, missing: ['x', 'y'] });
ok('{x: 10, y: null}', completeVector(any({ x: 10, y: null })), { vector: { x: 10, y: 0 }, missing: ['y'] });
ok('undefined stays undefined', completeVector(undefined), { missing: [] });

console.log('\n2. the SI seam never emits NaN (cm sim, so the scale shows)');
const base = { id: 'a', x: 0, y: 0, width: 1, height: 1, svg: 'box' };
const si = (extra: object) => scaleObjectToSI({ ...base, ...extra } as ExpandedObjectConfig, 0.01, DEG);
ok('velocity {x: 10} in cm', si({ velocity: { x: 10 } }).velocity, { x: 0.1, y: 0 });
ok('acceleration {y: -5} in cm', si({ acceleration: { y: -5 } }).acceleration, { x: 0, y: -0.05 });
ok('appliedForce {magnitude: 200} in cm', si({ appliedForce: { magnitude: 200 } }).appliedForce, { x: 2, y: 0 });
ok('whole velocity unchanged', si({ velocity: { x: 3, y: 4 } }).velocity, { x: 0.03, y: 0.04 });

console.log('\n3. expandObjects completes the vector and reports it (the #1603 carts)');
const env = {
  angleScale: DEG, sceneWidth: 20, sceneHeight: 15, sceneMin: 15, unitLabel: 'm',
  hasBottomWall: true, airResistanceEnabled: false,
} as never;
const carts = [
  { ...base, id: 'cart_a', x: 5, y: 1, velocity: { x: 10 } },
  { ...base, id: 'cart_b', x: 15, y: 1, velocity: { x: -5 } },
  { ...base, id: 'still', x: 10, y: 5, velocity: { x: 1, y: 2 } },
] as unknown as ObjectConfig[];
clearDiagnostics();
const out = quiet(() => expandObjects(carts, env));
ok('cart_a velocity', out.find((o) => o.id === 'cart_a')?.velocity, { x: 10, y: 0 });
ok('cart_b velocity', out.find((o) => o.id === 'cart_b')?.velocity, { x: -5, y: 0 });
yes('a whole vector keeps its reference', out.find((o) => o.id === 'still')?.velocity === (carts[2] as { velocity: unknown }).velocity);
ok('bus keys', getDiagnosticsSnapshot().map((d) => d.key).filter((k) => k.startsWith('partial-vector')),
  ['partial-vector:cart_a.velocity', 'partial-vector:cart_b.velocity']);
yes('the authored config is not rewritten', JSON.stringify((carts[0] as { velocity: unknown }).velocity) === '{"x":10}');
yes('cart_b faces left (mirrored)', out.find((o) => o.id === 'cart_b')?.mirrored === true);

console.log(`\n4. graph line colours (threshold ${MIN_CONTRAST})`);
const c = (s: string) => contrastOnWhite(parseColorOnWhite(s)!);
// Every line colour in the 39 specimens of VM drive 2026-12-12-skolegpt.
const DRIVE: [string, boolean][] = [
  ['#ffffff', true], ['#cccccc', true], ['#d2b48c', true],
  ['#f5a623', false], ['#ff6bff', false], ['#10b981', false], ['#3498db', false],
  ['#e74c3c', false], ['#8B4513', false], ['#3b82f6', false], ['#ef4444', false],
  ['#333333', false], ['#FF0000', false], ['#444444', false], ['#4a90e2', false],
];
for (const [hex, changes] of DRIVE) {
  const drawn = visibleLineColors([hex])[0];
  yes(`${hex} ${changes ? 'is swapped' : 'is kept'}`, changes ? drawn !== hex : drawn === hex,
    `contrast ${c(hex).toFixed(2)}${changes ? ' -> ' + drawn : ''}`);
}
for (const s of ['white', 'WHITE', '#fff', 'rgb(255, 255, 255)', 'rgba(0,0,0,0.05)', 'transparent', 'yellow', '#ffffff80']) {
  yes(`"${s}" is swapped`, visibleLineColors([s])[0] !== s, `-> ${visibleLineColors([s])[0]}`);
}
ok('an unreadable colour is left alone', visibleLineColors(['var(--line)', 'hsl(0 0% 100%)', undefined]), ['var(--line)', 'hsl(0 0% 100%)', null]);
const two = visibleLineColors(['#ffffff', '#ffffff']);
yes('two white lines get two different colours', two[0] !== two[1], JSON.stringify(two));
const three = visibleLineColors(['#ffffff', 'white', '#fff', '#cccccc']);
yes('four faint lines get four different colours', new Set(three).size === 4, JSON.stringify(three));
const withBlue = visibleLineColors(['#3498db', '#ffffff']);
yes('a white line beside a blue one is not drawn blue', withBlue[0] === '#3498db' && withBlue[1] !== '#2563eb', JSON.stringify(withBlue));
const withRed = visibleLineColors(['#ffffff', '#e74c3c']);
yes('a white line beside a red one is not drawn red', withRed[0] !== '#dc2626' && withRed[1] === '#e74c3c', JSON.stringify(withRed));
yes('every replacement is itself readable', visibleLineColors(Array(6).fill('#ffffff')).every((x) => c(x!) >= 3.5));
const input = ['#ffffff', '#3498db'];
visibleLineColors(input);
ok('the input array is not modified', input, ['#ffffff', '#3498db']);

console.log('\n5. checkSliderOverrides (the slider wins; say so when the object disagrees)');
const slider = (label: string, targetObj: string, property: string, defaultValue: number): ControlConfig =>
  ({ type: 'slider', label, targetObj, property, min: 0, max: 100, step: 0.01, defaultValue });
function overrides(objects: object[], controls: ControlConfig[], unit: 'm' | 'cm' = 'm'): string[] {
  const authored = objects as unknown as ObjectConfig[];
  clearDiagnostics();
  return quiet(() => {
    const expanded = expandObjects(authored, env);
    checkSliderOverrides(authored, expanded, controls, unit === 'cm' ? 0.01 : 1, DEG);
    return getDiagnosticsSnapshot().map((d) => d.key).filter((k) => k.startsWith('slider-overrides'));
  });
}
const ball = { ...base, id: 'ball', x: 5, y: 3 };
ok('position.y slider 5 on an object written at y 3', overrides([ball], [slider('Height', 'ball', 'position.y', 5)]), ['slider-overrides:ball.position.y']);
ok('same slider agreeing with the object', overrides([ball], [slider('Height', 'ball', 'position.y', 3)]), []);
ok('seated object: position is derived, not reported', overrides([{ ...ball, y: 0, seatOn: 'ground' }], [slider('Height', 'ball', 'position.y', 5)]), []);
ok('friction slider, object does not write friction', overrides([ball], [slider('Mu', 'ball', 'friction', 0.3)]), []);
ok('friction slider 0.3, object written at 0.5', overrides([{ ...ball, friction: 0.5 }], [slider('Mu', 'ball', 'friction', 0.3)]), ['slider-overrides:ball.friction']);
ok('velocity.x slider 4, object written {x: 10, y: 0}', overrides([{ ...ball, velocity: { x: 10, y: 0 } }], [slider('Speed', 'ball', 'velocity.x', 4)]), ['slider-overrides:ball.velocity.x']);
ok('velocity.magnitude slider 5, object written {x: 3, y: 4}', overrides([{ ...ball, velocity: { x: 3, y: 4 } }], [slider('Speed', 'ball', 'velocity.magnitude', 5)]), []);
ok('velocity.x slider 10 in a cm sim, object written {x: 10, y: 0} (scaled once)', overrides([{ ...ball, velocity: { x: 10, y: 0 } }], [slider('Speed', 'ball', 'velocity.x', 10)], 'cm'), []);
const ramp = { id: 'ramp', x: 5, y: 0, ramp: { angle: 45, length: 6 } };
ok('ramp.angle slider 30, ramp written at 45 (remix R7)', overrides([ramp], [slider('Ramp Angle', 'ramp', 'ramp.angle', 30)]), ['slider-overrides:ramp.ramp.angle']);
ok('ramp.angle slider 45, ramp written at 45', overrides([ramp], [slider('Ramp Angle', 'ramp', 'ramp.angle', 45)]), []);
ok('ramp.height slider, ramp does not write height', overrides([ramp], [slider('Ramp Height', 'ramp', 'ramp.height', 2)]), []);
ok('slider on an object that does not exist', overrides([ball], [slider('Height', 'nobody', 'position.y', 5)]), []);

console.log('\n6. the off-canvas check uses the position slider (scene 20 x 15)');
const offIds = (objs: object[], controls: ControlConfig[], values: Record<string, number> = {}) =>
  findOffCanvasObjects(atControlPositions(objs as never[], controls, values), 20, 15).map((o) => o.id);
const high = { ...base, id: 'ball', x: 5, y: 50 };
const hSlider = slider('Height', 'ball', 'position.y', 5);
ok('written at y 50, no slider: off canvas', offIds([high], []), ['ball']);
ok('written at y 50, height slider default 5: in view', offIds([high], [hSlider]), []);
ok('same, slider dragged to 40: off canvas', offIds([high], [hSlider], { Height: 40 }), ['ball']);
ok('written at y 3, slider default 40: off canvas', offIds([{ ...high, y: 3 }], [slider('Height', 'ball', 'position.y', 40)]), ['ball']);
ok('a slider on another property moves nothing', offIds([high], [slider('Mu', 'ball', 'friction', 0.3)]), ['ball']);
ok('position.x slider default 30: off the right', offIds([{ ...high, y: 3 }], [slider('X', 'ball', 'position.x', 30)]), ['ball']);
const untouched = [{ ...high, y: 3 }];
yes('no position control: the same array comes back', atControlPositions(untouched as never[], [slider('Mu', 'ball', 'friction', 0.3)], {}) === (untouched as never));
function offBus(objects: object[], controls: ControlConfig[]): string[] {
  clearDiagnostics();
  return quiet(() => {
    expandObjects(objects as unknown as ObjectConfig[], { ...(env as object), controls } as never);
    return getDiagnosticsSnapshot().map((d) => d.key).filter((k) => k.startsWith('off-canvas'));
  });
}
ok('seam report, y 50 with no slider', offBus([high], []), ['off-canvas:ball']);
ok('seam report, y 50 under a slider at 5', offBus([high], [hSlider]), []);

console.log('\n7. where a container starts: seatOn and y decide, like any object (Bill, 2026-12-28)');
function cy(obj: object): string[] {
  clearDiagnostics();
  return quiet(() => {
    expandObjects([obj] as unknown as ObjectConfig[], env);
    return getDiagnosticsSnapshot().map((d) => d.key).filter((k) => k.startsWith('container-y-ignored'));
  });
}
const hoop = { id: 'hoop', x: 10, y: 8, container: { innerWidth: 4, wallHeight: 1 } };
const inMode = (mode: string, over: object = {}) => ({ ...hoop, ...over, container: { ...hoop.container, mode } });
const start = (obj: object, extra: object[] = [], over: object = {}) =>
  quiet(() => expandObjects([...extra, obj] as unknown as ObjectConfig[], { ...(env as object), ...over } as never)).find((o) => o.id === 'hoop')!;
const seatedY = start({ ...hoop, y: 0, seatOn: 'ground' }).y;
const half = (start(hoop).height as number) / 2;
yes('seatOn ground rests its bottom on the floor', Math.abs(seatedY - half) < 1e-9);
ok('no seatOn, y 8: starts at 8 (the #1635 hoop)', start(hoop).y, 8);
ok('no seatOn, y 0 (every older file): on the floor', start({ ...hoop, y: 0 }).y, seatedY);
ok('no seatOn, y that would put it part-way into the floor: on the floor', start({ ...hoop, y: half / 2 }).y, seatedY);
ok('older file, mode grounded, y 8: on the floor', start(inMode('grounded')).y, seatedY);
ok('older file, mode free, y 8: starts at 8', start(inMode('free')).y, 8);
ok('mode free and no floor: keeps any y', start(inMode('free', { y: 0 }), [], { hasBottomWall: false }).y, 0);
ok('mode free with seatOn ground: seatOn wins', start(inMode('free', { seatOn: 'ground' })).y, seatedY);
ok('mode on the object, y 8 (the #1639 hoop): starts at 8', start({ ...hoop, mode: 'free' }).y, 8);
const shelf = { id: 'shelf', x: 0, y: 0, bench: { y: 3, from: 5, to: 15 } };
ok('seatOn a table: on its top', start({ ...hoop, y: 0, seatOn: 'shelf' }, [shelf]).y, 3 + half);
yes('tilted on the floor: rests on its corner, not through the floor', start({ ...hoop, y: 0, angle: 30 }).y > half + 0.5);
ok('one default friction, on the floor and in the air', [start({ ...hoop, y: 0 }).friction, start(hoop).friction], [0.7, 0.7]);
ok('isStatic is kept, and is false when not written', [start({ ...hoop, isStatic: true }).isStatic, start(hoop).isStatic], [true, false]);
ok('ignored-y report: only for mode grounded', [cy(hoop), cy(inMode('grounded')), cy(inMode('grounded', { y: 0 })), cy(inMode('free'))], [[], ['container-y-ignored:hoop'], [], []]);

console.log('\n8. the information box: seating and gravity lines');
const seats = (objs: object[], controls: ControlConfig[] = []) =>
  findSeating(objs as unknown as ObjectConfig[], controls).map(describeSeating);
ok('seatOn ground', seats([{ ...base, id: 'crate', seatOn: 'ground' }]), ['"crate" starts sitting on the floor.']);
ok('seatOn a ramp id', seats([{ ...base, id: 'block', seatOn: 'ramp1' }]), ['"block" starts sitting on "ramp1".']);
ok('no seatOn', seats([{ ...base, id: 'ball' }]), []);
ok('seatOn ground under a height slider (drive P1)', seats([{ ...base, id: 'ball', seatOn: 'ground' }], [slider('Height', 'ball', 'position.y', 25)]),
  ['"ball" is set to sit on the floor, but its height slider decides where it starts.']);
const seatsIn = (objs: object[]) => findSeating(objs as unknown as ObjectConfig[], [],
  quiet(() => expandObjects(objs as unknown as ObjectConfig[], env)) as unknown as ObjectConfig[]).map(describeSeating);
ok('container at y 0', [seats([{ ...hoop, y: 0 }]), seatsIn([{ ...hoop, y: 0 }])], [['"hoop" starts sitting on the floor.'], ['"hoop" starts sitting on the floor.']]);
ok('container at y 8, with and without mode free', [seats([hoop]), seatsIn([hoop]), seatsIn([inMode('free')])], [[], [], []]);
ok('container with seatOn a table: names the table, not the floor', seatsIn([shelf, { ...hoop, y: 0, seatOn: 'shelf' }]), ['"hoop" starts sitting on "shelf".']);
ok('ramps and benches are not listed', seats([ramp, { id: 'court', x: 0, y: 0, bench: { y: 0 } }]), []);
ok('gravity 9.8 m', describeGravity(9.8, 'm'), 'Gravity is 9.8 m/s².');
ok('gravity 0', describeGravity(0, 'm'), 'Gravity is off (0 m/s²). Nothing falls.');
ok('gravity 980.665 cm', describeGravity(980.665, 'cm'), 'Gravity is 980.7 cm/s².');

console.log('\n9. notes sent with a remix request (the #1639 hoop)');
const notesFor = (objs: object[], controls: ControlConfig[] = [], ignored: { id: string; y: number }[] = []) =>
  buildRemixNotes({
    gravity: 9.8, unitLabel: 'm', seating: findSeating(objs as unknown as ObjectConfig[], controls),
    offCanvas: findOffCanvasObjects(objs as never[], 20, 15), ignoredContainerY: ignored, sceneWidth: 20, sceneHeight: 15,
  });
const hoopNotes = notesFor([inMode('grounded')], [], [{ id: 'hoop', y: 8 }]);
ok('gravity comes first', hoopNotes[0], 'environment.gravity is 9.8 m/s².');
yes('grounded container: names mode free inside container, and isStatic',
  hoopNotes.length === 2 && hoopNotes[1].includes('"container": {"innerWidth":4,"wallHeight":1,"mode":"free"}') && hoopNotes[1].includes('"isStatic": true directly on the object'));
yes('grounded container: says the written y has no effect', hoopNotes[1].includes('its y of 8 has no effect'));
yes('grounded container at y 0: same note without the y clause',
  notesFor([{ ...hoop, y: 0 }])[1].includes('"mode":"free"') && !notesFor([{ ...hoop, y: 0 }])[1].includes('has no effect'));
ok('free container: gravity only', notesFor([{ ...hoop, container: { ...hoop.container, mode: 'free' } }]).length, 1);
yes('grounded container, height unknown: y is the centre, h plus half its height',
  hoopNotes[1].includes("CENTRE, not of its bottom") && hoopNotes[1].includes('h plus half its height'));
const floorHoop = { ...hoop, y: 0 };
const hoopExpanded = quiet(() => expandObjects([floorHoop] as unknown as ObjectConfig[], env));
const hoopTall = buildRemixNotes({
  gravity: 9.8, unitLabel: 'm', seating: findSeating([floorHoop] as unknown as ObjectConfig[], [], hoopExpanded),
  offCanvas: [], ignoredContainerY: [], sceneWidth: 20, sceneHeight: 15,
})[1];
const hoopH = hoopExpanded[0].height as number;
yes('grounded container, height from the expansion: the note carries the half-height (VM O5)',
  hoopH > 0 && hoopTall.includes(`set y to h + ${Math.round(hoopH * 50) / 100} `));
const ballNote = notesFor([{ ...base, id: 'bowl', x: 5, height: 4, seatOn: 'ground' }])[1];
yes('seatOn, 4 m tall: bottom at 3 m means y = 5', ballNote.includes('set y to h + 2 ') && ballNote.includes('means y = 5)'));
yes('seatOn: says to remove seatOn', notesFor([{ ...base, id: 'crate', x: 5, seatOn: 'ground' }])[1].includes('remove seatOn'));
const sliderNote = notesFor([{ ...base, id: 'ball', x: 5, seatOn: 'ground' }], [slider('Height', 'ball', 'position.y', 5)])[1];
yes('seatOn under a height slider: names the slider', sliderNote.includes('position.y slider'));
yes('seatOn with no height slider: no slider sentence',
  !notesFor([{ ...base, id: 'crate', x: 5, seatOn: 'ground' }])[1].includes('defaultValue'));
yes('object out of view: says to move it inside', notesFor([{ ...base, id: 'lost', x: 500, y: 5 }])[1].includes('Move it inside the scene'));

console.log('\n10. the model\'s air-resistance switch (B19, #1652)');
const airSw = { type: 'toggle', label: 'Air Resistance', targetObj: 'environment', property: 'airResistance.enabled', defaultValue: false };
yes('a toggle on environment / airResistance.enabled is the air switch', isAirSwitch(airSw));
yes('a slider on the same path is not', !isAirSwitch({ ...airSw, type: 'slider' }));
yes('a toggle on an object is not', !isAirSwitch({ ...airSw, targetObj: 'ball' }));
yes('another environment property is not', !isAirSwitch({ ...airSw, property: 'gravity' }));
ok('no switch: the environment decides (on)', initialAirEnabled(true, []), true);
ok('no switch: the environment decides (unset)', initialAirEnabled(undefined, []), false);
ok('switch off, environment on: the switch is the starting setting', initialAirEnabled(true, [airSw]), false);
ok('switch on, environment off: the switch is the starting setting', initialAirEnabled(false, [{ ...airSw, defaultValue: true }]), true);
yes('the switch writes nothing to a body',
  resolveControlWrites([airSw] as unknown as ControlConfig[], { 'Air Resistance': 1 }, () => undefined).length === 0 &&
  resolveControlWrites([airSw] as unknown as ControlConfig[], { 'Air Resistance': 0 }, () => undefined).length === 0);

console.log('\n11. a seated object\'s collision shape touches the surface (Bill, 2026-12-30)');
// Last on purpose: before this line no picture is loaded, as on a page whose manifest has not arrived.
const seat = (o: object, extra: object[] = []) =>
  quiet(() => expandObjects([...extra, { ...base, x: 10, y: 0, ...o }] as unknown as ObjectConfig[], env)).find((e) => e.id === (o as { id: string }).id)!;
const crate = { id: 'crate', svg: 'box', width: 3.75, height: 3.75, seatOn: 'ground' };
ok('before the manifest loads: the picture box is seated', seat(crate).y, 1.875);
const library = JSON.parse(fs.readFileSync(fileURLToPath(new URL('../../public/renderables/manifest.json', import.meta.url)), 'utf8')).items as ManifestItem[];
for (const item of library) registerImportedRenderable(item, '');
/** Lowest point of the engine's own shape, turned by `a`, measured along the surface normal. */
const low = (s: ShapeDescriptor, a: number): number =>
  s.type === 'circle' ? -s.radius
    : s.type === 'rectangle' ? -(Math.abs(s.width * Math.sin(a)) + Math.abs(s.height * Math.cos(a))) / 2
      : s.type === 'polygon' ? Math.min(...s.vertices.map((v) => v.x * Math.sin(a) + v.y * Math.cos(a)))
        : Math.min(...s.parts.map((p) => low(p, a)));
const shapeOf = (name: string, w: number, h: number, m: boolean) => {
  const it = getManifestItem(name)!;
  return quiet(() => scaleManifestColliderToShape(it.physical_properties.collider!, w, h, it.viewBox?.width, it.viewBox?.height, name, m));
};
let worst = 0, compared = 0;
for (const it of library) {
  const col = it.physical_properties.collider;
  if (!col) continue;
  for (const [w, h] of [[1, 1], [3.75, 2], [0.3, 0.9]]) for (const m of [false, true]) {
    const s = shapeOf(it.name, w, h, m);
    for (const a of [0, 0.5, -1.2, Math.PI]) {
      worst = Math.max(worst, Math.abs(low(s, a) + colliderReachBelow(col, w, h, getManifestItem(it.name)!.viewBox?.width, getManifestItem(it.name)!.viewBox?.height, a, m)));
      compared++;
    }
  }
}
yes('reach agrees with the engine\'s shape: every picture, 3 sizes, both facings, 4 tilts', worst < 1e-9 && compared > 5000, `${compared} compared, worst ${worst.toExponential(1)}`);
const gapOf = (e: ExpandedObjectConfig, surface = 0) => (e.y as number) + low(shapeOf(e.svg, e.width, e.height, e.mirrored === true), ((e.angle ?? 0) as number) * DEG) - surface;
yes('box on the floor: no gap (it was 36 mm)', Math.abs(gapOf(seat(crate))) < 1e-9, `y ${seat(crate).y.toFixed(4)}`);
yes('the same, tilted 20 degrees', Math.abs(gapOf(seat({ ...crate, angle: 20 }))) < 1e-9);
yes('a car facing left, tilted: the mirrored shape is the one that touches', Math.abs(gapOf(seat({ ...crate, svg: 'car', width: 4, height: 2, angle: 15, velocity: { x: -3, y: 0 } }))) < 1e-9);
yes('on a table: no gap', Math.abs(gapOf(seat({ ...crate, seatOn: 'shelf' }, [shelf]), 3)) < 1e-9);
const slope = { id: 'slope', x: 10, y: 0, ramp: { angle: 30, rise: 5 } };
const picture = { ...crate, svg: 'no_such_picture', seatOn: 'slope' };
const onRamp = seat({ ...crate, seatOn: 'slope' }, [slope]), before = seat(picture, [slope]);
// To a micrometre: a ramp rounds its own dimensions. Both sit at x 10, so the centres differ along the vertical by (difference in reach) / cos 30.
yes('on a ramp: its shape is on the slope, not its picture',
  Math.abs((before.y - onRamp.y) * Math.cos(30 * DEG) - (1.875 + low(shapeOf('box', 3.75, 3.75, false), 0))) < 1e-6);
ok('a picture not in the library: the picture box, as before', seat({ ...crate, svg: 'no_such_picture' }).y, 1.875);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
