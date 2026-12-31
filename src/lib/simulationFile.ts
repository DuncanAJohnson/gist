/**
 * A simulation as a file (M10): how teachers share, since saves stay in one
 * browser. Export writes the same text Edit JSON shows; Import reads a file or
 * pasted text and saves it as a new simulation in this browser. Edit JSON uses
 * the same check before it saves.
 *
 * `findBlockingProblem` refuses only what opens as a BLANK PAGE, and the bad
 * file would already be saved by then. Each rule was found by opening a broken
 * file in the built site (2026-12-30). It is deliberately looser than the
 * schema: GIST fills in many missing parts, and a file that works for the
 * sender must work for the receiver (4 of 180 working simulations made by the
 * model fail the full schema). Checked by scripts/mvp/simulation_file_check.ts.
 */
import { findDuplicateObjectIds } from './objectIdGuard';
import { UNIT_TO_METERS } from './unitConversion';

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** What would stop this simulation from opening, in a few words, or null. */
export function findBlockingProblem(sim: unknown): string | null {
  if (!isRecord(sim)) return 'the text is not a simulation';
  for (const key of ['title', 'description']) {
    if (typeof sim[key] === 'object' && sim[key] !== null) return `"${key}" is not text`;
  }

  const env = sim.environment;
  if (!isRecord(env)) return '"environment" is missing';
  if (env.unit != null && !Object.keys(UNIT_TO_METERS).includes(String(env.unit))) {
    return `"unit" is "${String(env.unit)}"; it can be ${Object.keys(UNIT_TO_METERS).join(', ')}`;
  }
  if (env.gravity != null && typeof env.gravity !== 'number') return '"gravity" is not a number';
  if (env.walls != null && !Array.isArray(env.walls)) return '"walls" is not a list';

  if (!Array.isArray(sim.objects)) return '"objects" is not a list';
  if (!sim.objects.every(isRecord)) return 'one of the "objects" is empty';
  const duplicates = findDuplicateObjectIds(sim.objects);
  if (duplicates.length > 0) return `two objects have the same "id": ${duplicates.map((d) => `"${d}"`).join(', ')}`;

  // Left out is fine; present but not a list of { ... } is not.
  for (const key of ['controls', 'outputs', 'graphs']) {
    const list = sim[key];
    if (list === undefined) continue;
    if (!Array.isArray(list) || !list.every(isRecord)) return `"${key}" is not a list`;
    for (const item of list) {
      if (typeof item.label === 'object' && item.label !== null) return `a "label" in "${key}" is not text`;
      if (key === 'controls' && typeof item.property !== 'string') return 'a control has no "property"';
      if (key === 'outputs' && !(Array.isArray(item.values) && item.values.every(isRecord))) return 'a group in "outputs" has no "values"';
      if (key === 'graphs' && !(Array.isArray(item.lines) && item.lines.every(isRecord))) return 'a graph has no "lines"';
    }
  }
  return null;
}

/** Parses the text of a simulation file. Throws a SyntaxError when it is not JSON. */
export function parseSimulationText(text: string): unknown {
  // Some editors put an invisible byte-order mark at the start of a file.
  return JSON.parse(text.replace(/^\uFEFF/, '').trim());
}

/** "Cart Collision: 1/2" becomes "Cart Collision 1 2.json". */
export function simulationFileName(title: unknown): string {
  const name = (typeof title === 'string' ? title : '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
    .replace(/^[. ]+|[. ]+$/g, '');
  return `${name || 'simulation'}.json`;
}

/** Saves the simulation to the teacher's downloads as a file. */
export function downloadSimulation(sim: { title?: unknown }): void {
  const url = URL.createObjectURL(new Blob([JSON.stringify(sim, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = simulationFileName(sim.title);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
