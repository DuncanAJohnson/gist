/**
 * Headless check of simulation files (src/lib/simulationFile.ts, M10): every
 * built-in simulation survives export and import, the import refuses what
 * opens as a blank page, and it does not refuse what GIST can open.
 * The two lists below were sorted by opening broken files in the built site on
 * 2026-12-30. Three entries were not opened: the same id twice (the older rule
 * in objectIdGuard.ts), the missing lists, and the unknown field. Run: npx tsx scripts/mvp/simulation_file_check.ts
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { findBlockingProblem, parseSimulationText, simulationFileName } from '../../src/lib/simulationFile';

let pass = 0, fail = 0;
function ok(label: string, cond: boolean, detail = '') {
  if (cond) { pass++; console.log(`  ok   ${label}`); }
  else { fail++; console.log(`  FAIL ${label}  ${detail}`); }
}

const dir = fileURLToPath(new URL('../../src/simulations/', import.meta.url));
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json'));
const read = (f: string) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));

console.log('== every built-in simulation, out and in ==');
for (const f of files) {
  const sim = read(f);
  const back = parseSimulationText(JSON.stringify(sim, null, 2));
  ok(f, JSON.stringify(back) === JSON.stringify(sim) && findBlockingProblem(back) === null, String(findBlockingProblem(back)));
}

type Edit = (sim: any) => void;
const after = (edit: Edit) => { const sim = read('boxOnFloor.json'); edit(sim); return findBlockingProblem(sim); };

console.log('\n== refused: each of these opens as a blank page ==');
const REFUSED: Record<string, Edit> = {
  'no environment': (s) => { delete s.environment; },
  'an unknown unit': (s) => { s.environment.unit = 'items'; },
  'walls as text': (s) => { s.environment.walls = 'bottom'; },
  'gravity as text': (s) => { s.environment.gravity = '9.8'; },
  'objects not a list': (s) => { s.objects = { a: 1 }; },
  'an empty object': (s) => { s.objects.push(null); },
  'the same id twice': (s) => { s.objects.push({ ...s.objects[0] }); },
  'controls not a list': (s) => { s.controls = {}; },
  'controls null': (s) => { s.controls = null; },
  'a control with no property': (s) => { delete s.controls[0].property; },
  'outputs null': (s) => { s.outputs = null; },
  'an output group with no values': (s) => { delete s.outputs[0].values; },
  'a graph with no lines': (s) => { delete s.graphs[0].lines; },
  'a title that is not text': (s) => { s.title = { a: 1 }; },
  'a description that is not text': (s) => { s.description = { a: 1 }; },
  'a label that is not text': (s) => { s.controls[0].label = { a: 1 }; },
};
for (const [name, edit] of Object.entries(REFUSED)) { const p = after(edit); ok(`${name}: ${p}`, p !== null); }
ok('text that is JSON but not a simulation', findBlockingProblem([]) !== null && findBlockingProblem('x') !== null && findBlockingProblem(null) !== null);

console.log('\n== not refused: GIST opens these ==');
const ACCEPTED: Record<string, Edit> = {
  'no unit, walls or gravity': (s) => { s.environment = {}; },
  'no controls, outputs or graphs': (s) => { delete s.controls; delete s.outputs; delete s.graphs; },
  'a velocity with only x': (s) => { s.objects[0].velocity = { x: 5 }; },
  'an unknown picture': (s) => { s.objects[0].svg = 'nope'; },
  'an unknown kind of control': (s) => { s.controls[0].type = 'button'; },
  'a field GIST does not know': (s) => { s.objects[0].colour = 'red'; },
  'a number as the title': (s) => { s.title = 5; },
};
for (const [name, edit] of Object.entries(ACCEPTED)) { const p = after(edit); ok(name, p === null, String(p)); }

console.log('\n== text and file names ==');
ok('a byte-order mark and blank lines are ignored', JSON.stringify(parseSimulationText('\uFEFF\n {"a":1}\n')) === '{"a":1}');
const name = (t: unknown, want: string) => ok(`${JSON.stringify(t)} -> ${want}`, simulationFileName(t) === want, simulationFileName(t));
name('Cart Collision', 'Cart Collision.json');
name('Kasse på en rampe', 'Kasse på en rampe.json');
name('Speed: 1/2 "fast"?', 'Speed 1 2 fast.json');
name('../..', 'simulation.json');
name('', 'simulation.json');
name(undefined, 'simulation.json');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
