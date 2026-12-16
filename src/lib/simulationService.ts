/**
 * Saved simulations, kept in this browser's localStorage.
 *
 * The MVP has no simulation database. Every generated, remixed, tweaked or
 * hand-edited simulation is written here under a number, and
 * `/simulation/<number>` reads it back. A saved simulation therefore exists
 * only in the browser that made it: its address does not open on another
 * computer, and clearing the site's data removes it.
 *
 * Layout, three kinds of key:
 *  - `gist.sim.<id>`     one full record (`SimulationRecord`)
 *  - `gist.sims.index`   the list shown on the home page (`SimulationListItem[]`)
 *  - `gist.sims.nextId`  the next number to hand out. It only goes up, so a
 *                        deleted simulation's address is never given to another.
 *
 * The functions are async and keep the signatures of the database version they
 * replaced, so their callers did not have to change.
 */

export interface SimulationRecord {
  id: number;
  created_at: string;
  json: any;
  from_AI: boolean;
  parent_id: number | null;
  title: string | null;
  description: string | null;
  user_prompt: string | null;
}

export interface SimulationListItem {
  id: number;
  title: string | null;
  description: string | null;
  created_at: string;
  parent_id: number | null;
}

const INDEX_KEY = 'gist.sims.index';
const NEXT_ID_KEY = 'gist.sims.nextId';
const simKey = (id: number) => `gist.sim.${id}`;

/** The browser refused the write because its storage for this site is full. */
export class StorageFullError extends Error {
  constructor() {
    super('Browser storage is full. Delete saved simulations on the home page and try again.');
    this.name = 'StorageFullError';
  }
}

/** No simulation with this number is saved in this browser. */
export class SimulationNotFoundError extends Error {
  constructor(id: number) {
    super(`Simulation ${id} is not saved in this browser.`);
    this.name = 'SimulationNotFoundError';
  }
}

function isQuotaError(e: unknown): boolean {
  const err = e as { name?: string; code?: number } | null;
  return (
    !!err &&
    (err.name === 'QuotaExceededError' ||
      err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      err.code === 22 ||
      err.code === 1014)
  );
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch (e) {
    if (isQuotaError(e)) throw new StorageFullError();
    throw new Error(
      `This browser did not let GIST save the simulation: ${e instanceof Error ? e.message : String(e)}`,
    );
  }
}

function readIndex(): SimulationListItem[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(INDEX_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    // An unreadable index is treated as empty. The records themselves are
    // untouched and still open by address.
    return [];
  }
}

function nextId(index: SimulationListItem[]): number {
  const stored = parseInt(localStorage.getItem(NEXT_ID_KEY) ?? '', 10);
  const highest = index.reduce((m, s) => Math.max(m, s.id), 0);
  return Math.max(Number.isFinite(stored) ? stored : 1, highest + 1);
}

/**
 * Saves a new simulation and returns its number.
 * @param json - The simulation JSON configuration
 * @param fromAI - Whether this simulation was created by AI
 * @param parentId - The simulation this one was made from (null for a new one)
 * @param userPrompt - The prompt the user typed (null for pasted or tweaked JSON)
 */
export async function createSimulation(
  json: any,
  fromAI: boolean,
  parentId: number | null,
  userPrompt: string | null,
): Promise<number> {
  const index = readIndex();
  const id = nextId(index);
  const record: SimulationRecord = {
    id,
    created_at: new Date().toISOString(),
    json,
    from_AI: fromAI,
    parent_id: parentId,
    title: json?.title || null,
    description: json?.description || null,
    user_prompt: userPrompt,
  };
  const item: SimulationListItem = {
    id,
    title: record.title,
    description: record.description,
    created_at: record.created_at,
    parent_id: parentId,
  };

  write(simKey(id), JSON.stringify(record));
  try {
    // Counter before list: if the counter is the write that does not fit, the
    // list must not already name a record that is about to be removed.
    write(NEXT_ID_KEY, String(id + 1));
    write(INDEX_KEY, JSON.stringify([...index, item]));
  } catch (e) {
    // Do not leave a record the list does not know about.
    localStorage.removeItem(simKey(id));
    throw e;
  }
  return id;
}

/** Returns the simulation JSON saved under this number. */
export async function getSimulation(id: number): Promise<any> {
  const raw = Number.isFinite(id) ? localStorage.getItem(simKey(id)) : null;
  if (raw === null) throw new SimulationNotFoundError(id);
  try {
    return (JSON.parse(raw) as SimulationRecord).json;
  } catch {
    throw new SimulationNotFoundError(id);
  }
}

/** Every simulation saved in this browser, newest first. */
export async function listSimulations(): Promise<SimulationListItem[]> {
  return readIndex().sort((a, b) => b.id - a.id);
}

/** Removes one saved simulation. Its number is not reused. */
export async function deleteSimulation(id: number): Promise<void> {
  const index = readIndex();
  // Pin the counter before the index shrinks, so the number cannot come back.
  write(NEXT_ID_KEY, String(nextId(index)));
  localStorage.removeItem(simKey(id));
  write(INDEX_KEY, JSON.stringify(index.filter((s) => s.id !== id)));
}
