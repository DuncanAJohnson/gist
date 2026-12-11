/**
 * Headless check of the control-write rule (2026-12-11): a toggle on a numeric
 * property switches between 0 and the value the property would otherwise have
 * (its slider's value, else the authored value). Calls the shipped code in
 * src/lib/controlWrites.ts. Run: npx tsx scripts/controls/toggle_check.ts
 */
import { resolveControlWrites, authoredControlValue } from '../../src/lib/controlWrites';
import { scaleObjectToSI, unitToMeters, angleUnitToRadians, unitScaleFor } from '../../src/lib/unitConversion';
import type { ControlConfig, ExpandedObjectConfig } from '../../src/schemas/simulation';

let pass = 0, fail = 0;
function ok(label: string, got: unknown, want: unknown) {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g === w) { pass++; console.log(`  ok   ${label}  = ${g}`); }
  else { fail++; console.log(`  FAIL ${label}\n       got  ${g}\n       want ${w}`); }
}
function approx(label: string, got: number | undefined, want: number, eps = 1e-9) {
  if (got !== undefined && Math.abs(got - want) <= eps) { pass++; console.log(`  ok   ${label}  = ${got}`); }
  else { fail++; console.log(`  FAIL ${label}\n       got  ${got}\n       want ${want}`); }
}

const DEG = angleUnitToRadians('deg');
function world(unit: 'm' | 'cm', objs: Partial<ExpandedObjectConfig>[]) {
  const scale = unitToMeters(unit);
  const si = objs.map((o) => scaleObjectToSI(
    { x: 0, y: 0, width: 1, height: 1, svg: 'box', ...o } as ExpandedObjectConfig, scale, DEG));
  const authored = (id: string, prop: string) =>
    authoredControlValue(si.find((o) => o.id === id), prop, scale, DEG);
  /** config-unit value written to (id, prop), and the SI value the body gets. */
  const write = (controls: ControlConfig[], values: Record<string, number | boolean>, id: string, prop: string) => {
    const w = resolveControlWrites(controls, values, authored).find((x) => x.targetObj === id && x.property === prop);
    return w && { value: w.value, si: w.value * unitScaleFor(prop, scale, DEG) };
  };
  return { write };
}
const slider = (label: string, targetObj: string, property: string, defaultValue: number): ControlConfig =>
  ({ type: 'slider', label, targetObj, property, min: 0, max: 100, step: 0.01, defaultValue });
const toggle = (label: string, targetObj: string, property: string, defaultValue = true): ControlConfig =>
  ({ type: 'toggle', label, targetObj, property, defaultValue });

console.log('\n== toggle alone on friction, authored 0.4 ==');
{
  const w = world('m', [{ id: 'crate', friction: 0.4 }]);
  const t = toggle('Friction', 'crate', 'friction');
  ok('on  -> authored 0.4', w.write([t], { Friction: 1 }, 'crate', 'friction')?.value, 0.4);
  ok('off -> 0', w.write([t], { Friction: 0 }, 'crate', 'friction')?.value, 0);
  ok('on, stored as boolean true (what the Toggle component sends)', w.write([t], { Friction: true }, 'crate', 'friction')?.value, 0.4);
  ok('off, stored as boolean false', w.write([t], { Friction: false }, 'crate', 'friction')?.value, 0);
  ok('no stored value -> defaultValue (on)', w.write([t], {}, 'crate', 'friction')?.value, 0.4);
}

console.log('\n== toggle alone, property not authored: the body default ==');
{
  const w = world('m', [{ id: 'crate' }]);
  ok('friction on -> 0 (ObjectRenderer default)', w.write([toggle('F', 'crate', 'friction')], { F: 1 }, 'crate', 'friction')?.value, 0);
  ok('restitution on -> 0.8 (ObjectRenderer default)', w.write([toggle('R', 'crate', 'restitution')], { R: 1 }, 'crate', 'restitution')?.value, 0.8);
  ok('restitution off -> 0', w.write([toggle('R', 'crate', 'restitution')], { R: 0 }, 'crate', 'restitution')?.value, 0);
}

console.log('\n== slider + toggle on one property, BOTH array orders ==');
{
  const w = world('m', [{ id: 'skier', friction: 0.5 }]);
  const s = slider('mu', 'skier', 'friction', 0.35);
  const t = toggle('Friction on', 'skier', 'friction');
  for (const [name, controls] of [['slider first', [s, t]], ['toggle first', [t, s]]] as const) {
    ok(`${name}: on  -> slider 0.35 (not authored 0.5, not 1)`, w.write([...controls], { mu: 0.35, 'Friction on': 1 }, 'skier', 'friction')?.value, 0.35);
    ok(`${name}: off -> 0`, w.write([...controls], { mu: 0.35, 'Friction on': 0 }, 'skier', 'friction')?.value, 0);
    ok(`${name}: slider dragged to 0.2 while OFF -> still 0`, w.write([...controls], { mu: 0.2, 'Friction on': 0 }, 'skier', 'friction')?.value, 0);
    ok(`${name}: back on -> the dragged 0.2`, w.write([...controls], { mu: 0.2, 'Friction on': 1 }, 'skier', 'friction')?.value, 0.2);
    ok(`${name}: exactly one write for the property`,
      resolveControlWrites([...controls], { mu: 0.2, 'Friction on': 1 }, () => undefined).length, 1);
  }
}

console.log('\n== slider alone: unchanged ==');
{
  const w = world('m', [{ id: 'a', mass: 3 }]);
  ok('mass slider writes its value', w.write([slider('m', 'a', 'mass', 7)], { m: 7 }, 'a', 'mass')?.value, 7);
}

console.log('\n== isStatic toggle: unchanged, 1 or 0 ==');
{
  const w = world('m', [{ id: 'a', isStatic: false }]);
  const t = toggle('Pin', 'a', 'isStatic', false);
  const on = resolveControlWrites([t], { Pin: 1 }, () => undefined)[0];
  const off = resolveControlWrites([t], { Pin: 0 }, () => undefined)[0];
  ok('on  -> 1, flagged boolean', [on.value, on.boolean], [1, true]);
  ok('off -> 0, flagged boolean', [off.value, off.boolean], [0, true]);
  ok('default false, no stored value -> 0', w.write([t], {}, 'a', 'isStatic')?.value, 0);
}

console.log('\n== units: velocity.x toggle in a cm sim, scaled ONCE ==');
{
  const w = world('cm', [{ id: 'cart', velocity: { x: 50, y: 0 } }]);
  const t = toggle('Moving', 'cart', 'velocity.x');
  const on = w.write([t], { Moving: 1 }, 'cart', 'velocity.x');
  approx('on: config value 50 cm/s', on?.value, 50);
  approx('on: body gets 0.5 m/s (not 0.005, not 50)', on?.si, 0.5);
  approx('off: 0', w.write([t], { Moving: 0 }, 'cart', 'velocity.x')?.si, 0);
}
{
  const w = world('cm', [{ id: 'cart', velocity: { magnitude: 200, angle: 60 } }]);
  approx('polar-authored velocity, .x toggle on: 100 cm/s', w.write([toggle('M', 'cart', 'velocity.x')], { M: 1 }, 'cart', 'velocity.x')?.value, 100, 1e-9);
  approx('.magnitude toggle on: 200 cm/s', w.write([toggle('M', 'cart', 'velocity.magnitude')], { M: 1 }, 'cart', 'velocity.magnitude')?.value, 200, 1e-9);
  approx('.angle toggle on: 60 deg', w.write([toggle('M', 'cart', 'velocity.angle')], { M: 1 }, 'cart', 'velocity.angle')?.value, 60, 1e-9);
  approx('position.x toggle on: authored x', world('cm', [{ id: 'c', x: 120 }]).write([toggle('M', 'c', 'position.x')], { M: 1 }, 'c', 'position.x')?.value, 120, 1e-9);
}

console.log('\n== out of scope, left alone ==');
{
  const w = world('m', [{ id: 'r' }]);
  ok('ramp.* control produces no body write', resolveControlWrites([slider('a', 'r', 'ramp.angle', 20), toggle('t', 'r', 'bench.y')], { a: 20, t: 1 }, () => 1).length, 0);
  ok('toggle on, unknown object: nothing written', w.write([toggle('t', 'ghost', 'friction')], { t: 1 }, 'ghost', 'friction'), undefined);
  ok('toggle off, unknown object: 0 (body lookup fails later, harmlessly)', w.write([toggle('t', 'ghost', 'friction')], { t: 0 }, 'ghost', 'friction')?.value, 0);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
