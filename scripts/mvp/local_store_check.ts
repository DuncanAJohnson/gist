/**
 * Headless check of the browser save (src/lib/simulationService.ts), the one
 * place the MVP keeps a teacher's simulations. Calls the shipped code against
 * a stand-in for localStorage with a size limit, so a full store can be
 * provoked. Run: npx tsx scripts/mvp/local_store_check.ts
 */
import {
  createSimulation,
  getSimulation,
  listSimulations,
  deleteSimulation,
  StorageFullError,
  SimulationNotFoundError,
} from '../../src/lib/simulationService';

/** localStorage with a character budget, throwing what browsers throw. */
class MemoryStorage {
  private map = new Map<string, string>();
  constructor(public limit = Infinity) {}
  private size(skip?: string) {
    let n = 0;
    for (const [k, v] of this.map) if (k !== skip) n += k.length + v.length;
    return n;
  }
  getItem(k: string) { return this.map.has(k) ? this.map.get(k)! : null; }
  setItem(k: string, v: string) {
    if (this.size(k) + k.length + v.length > this.limit) {
      const e = new Error('The quota has been exceeded.');
      e.name = 'QuotaExceededError';
      throw e;
    }
    this.map.set(k, v);
  }
  removeItem(k: string) { this.map.delete(k); }
  keys() { return [...this.map.keys()].sort(); }
}
const fresh = (limit?: number) => {
  const s = new MemoryStorage(limit);
  (globalThis as any).localStorage = s;
  return s;
};

let pass = 0, fail = 0;
function ok(label: string, got: unknown, want: unknown) {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g === w) { pass++; console.log(`  ok   ${label}  = ${g}`); }
  else { fail++; console.log(`  FAIL ${label}\n       got  ${g}\n       want ${w}`); }
}
async function thrown(fn: () => Promise<unknown>): Promise<string> {
  try { await fn(); return 'nothing'; } catch (e) { return (e as Error).name; }
}

const sim = (title: string, extra: object = {}) =>
  ({ title, description: `${title} described`, environment: { gravity: 9.8 }, objects: [{ id: 'a' }], ...extra });

console.log('== save and open ==');
{
  fresh();
  const a = await createSimulation(sim('Ramp'), true, null, 'a box on a ramp');
  const b = await createSimulation(sim('Throw'), false, a, null);
  ok('first save is number 1', a, 1);
  ok('second save is number 2', b, 2);
  ok('a save opens as the JSON that was saved', await getSimulation(a), sim('Ramp'));
  const list = await listSimulations();
  ok('the list is newest first', list.map((s) => s.id), [2, 1]);
  ok('a list entry carries title, description and parent', [list[0].title, list[0].description, list[0].parent_id], ['Throw', 'Throw described', 1]);
  const rec = JSON.parse((globalThis as any).localStorage.getItem('gist.sim.1'));
  ok('the record keeps the prompt and the from-AI flag', [rec.user_prompt, rec.from_AI, rec.parent_id], ['a box on a ramp', true, null]);
  ok('a save with no title lists as null', (await createSimulation({ objects: [] }, false, null, null), (await listSimulations())[0].title), null);
}

console.log('\n== not saved here ==');
{
  fresh();
  ok('an unknown number', await thrown(() => getSimulation(7)), 'SimulationNotFoundError');
  ok('an address that is not a number', await thrown(() => getSimulation(NaN)), 'SimulationNotFoundError');
  (globalThis as any).localStorage.setItem('gist.sim.3', '{not json');
  ok('a damaged record', await thrown(() => getSimulation(3)), 'SimulationNotFoundError');
  ok('the error is the exported class', new SimulationNotFoundError(1) instanceof Error, true);
}

console.log('\n== delete ==');
{
  const s = fresh();
  await createSimulation(sim('A'), true, null, null);
  await createSimulation(sim('B'), true, null, null);
  await createSimulation(sim('C'), true, null, null);
  await deleteSimulation(3);
  ok('the deleted one leaves the list', (await listSimulations()).map((x) => x.id), [2, 1]);
  ok('the deleted one no longer opens', await thrown(() => getSimulation(3)), 'SimulationNotFoundError');
  ok('its record is gone from storage', s.keys(), ['gist.sim.1', 'gist.sim.2', 'gist.sims.index', 'gist.sims.nextId']);
  ok('its number is not handed out again', await createSimulation(sim('D'), true, null, null), 4);
  await deleteSimulation(1); await deleteSimulation(2); await deleteSimulation(4);
  ok('the list can be emptied', await listSimulations(), []);
  ok('numbers continue after the list is emptied', await createSimulation(sim('E'), true, null, null), 5);
  await deleteSimulation(99);
  ok('deleting an unknown number changes nothing', (await listSimulations()).map((x) => x.id), [5]);
}

console.log('\n== a full browser store ==');
{
  const s = fresh(2500);
  const big = sim('Big', { filler: 'x'.repeat(600) });
  const saved: number[] = [];
  let error = 'nothing';
  for (let i = 0; i < 20 && error === 'nothing'; i++) {
    try { saved.push(await createSimulation(big, true, null, null)); }
    catch (e) { error = (e as Error).name; }
  }
  ok('a save that does not fit is reported as full', error, 'StorageFullError');
  ok('some saves fitted first', saved.length > 0 && saved.length < 20, true);
  ok('the failed save left no record behind', s.keys().filter((k) => k.startsWith('gist.sim.')).length, saved.length);
  ok('the list still matches the records', (await listSimulations()).map((x) => x.id), [...saved].reverse());
  ok('every earlier save still opens', (await Promise.all(saved.map((id) => getSimulation(id)))).every((j) => j.title === 'Big'), true);
  await deleteSimulation(saved[0]);
  ok('after deleting one, a save fits again', await thrown(() => createSimulation(big, true, null, null)), 'nothing');
  ok('the message tells the teacher what to do', new StorageFullError().message.includes('Delete saved simulations'), true);
}

console.log('\n== full at every possible moment ==');
{
  // The store can run out at any of the three writes of a save. One case is
  // easy to miss: the counter going from 9 to 10 needs one more character.
  let listedButGone = 0, lostEarlier = 0;
  for (let limit = 300; limit <= 6000; limit++) {
    fresh(limit);
    const saved: number[] = [];
    try { for (let i = 0; i < 14; i++) saved.push(await createSimulation(sim('S'), true, null, null)); }
    catch { /* full: expected at most limits */ }
    const listed = (await listSimulations()).map((x) => x.id);
    for (const id of listed) if ((await thrown(() => getSimulation(id))) !== 'nothing') listedButGone++;
    for (const id of saved) if (!listed.includes(id)) lostEarlier++;
  }
  ok('at no store size does the list name a simulation that will not open', listedButGone, 0);
  ok('at no store size does a finished save drop out of the list', lostEarlier, 0);
}

console.log('\n== a damaged list ==');
{
  const s = fresh();
  await createSimulation(sim('A'), true, null, null);
  await createSimulation(sim('B'), true, null, null);
  s.setItem('gist.sims.index', '{not json');
  ok('an unreadable list shows as empty', await listSimulations(), []);
  ok('the records still open by address', (await getSimulation(2)).title, 'B');
  ok('the next save does not reuse a number', await createSimulation(sim('C'), true, null, null), 3);
  s.removeItem('gist.sims.nextId');
  ok('with the counter lost, the list sets the next number', await createSimulation(sim('D'), true, null, null), 4);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
