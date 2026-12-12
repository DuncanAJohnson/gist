/**
 * Zod-parse every local fixture. The runtime never parses (invariant #1), so
 * nothing otherwise catches an exhibit authored to a shape the schema does not
 * have — which is how facingRamps.json shipped a flat `outputs` array and a
 * `precision` field that does not exist. Use the schema as a fixture linter.
 */
import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';
import { SimulationConfigSchema } from '../../src/schemas/simulation';

// Resolved from this file, not the cwd, so the harness runs from anywhere.
const DIR = fileURLToPath(new URL('../../src/simulations', import.meta.url));
let bad = 0;
for (const f of fs.readdirSync(DIR).filter(f => f.endsWith('.json')).sort()) {
  const raw = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
  const r = SimulationConfigSchema.safeParse(raw);
  if (r.success) { console.log(`  ok   ${f}`); continue; }
  bad++;
  console.log(`  FAIL ${f}`);
  for (const i of r.error.issues.slice(0, 8)) {
    console.log(`         ${i.path.join('.') || '(root)'}: ${i.message}`);
  }
}
console.log(`\n${bad === 0 ? 'all fixtures parse' : `${bad} fixture(s) do not parse`}`);
// A non-zero exit on failure, so `npm run check` (scripts/check.ts) can gate on it.
process.exit(bad === 0 ? 0 : 1);
