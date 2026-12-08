/** Which shipped local sims change appearance under Feature A? */
import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';
import { expandObjects } from '../../src/lib/objectExpansion';
import { getDiagnosticsSnapshot, clearDiagnostics } from '../../src/lib/diagnosticsBus';

// Resolved from this file, not the cwd, so the harness runs from anywhere.
const DIR = fileURLToPath(new URL('../../src/simulations', import.meta.url));
const DEG = Math.PI / 180;
let changed = 0, total = 0, busTotal = 0;

for (const f of fs.readdirSync(DIR).filter(f => f.endsWith('.json')).sort()) {
  const cfg = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
  const e = cfg.environment ?? {};
  const ppu = e.pixelsPerUnit ?? 10;
  const angleScale = (e.angleUnit ?? 'deg') === 'deg' ? DEG : (e.angleUnit === 'rot' ? 2 * Math.PI : 1);
  clearDiagnostics();
  let out;
  try {
    out = expandObjects(cfg.objects ?? [], {
      angleScale,
      sceneWidth: 800 / ppu,
      sceneHeight: 600 / ppu,
      sceneMin: Math.min(800, 600) / ppu,
      unitLabel: e.unit ?? 'm',
      hasBottomWall: (e.walls ?? []).includes('bottom'),
      airResistanceEnabled: e.airResistance?.enabled === true,
    } as any);
  } catch (err) {
    console.log(`  !! ${f}: threw ${(err as Error).message.slice(0, 70)}`);
    continue;
  }
  total++;
  const bus = getDiagnosticsSnapshot().length;
  busTotal += bus;
  const flipped = out.filter(o => o.mirrored);
  if (flipped.length) {
    changed++;
    console.log(`  ~ ${f}  (bus ${bus})`);
    for (const o of flipped) console.log(`      MIRRORED  ${o.id}  svg=${o.svg}`);
  }
}
console.log(`\n${total} sims expanded; ${changed} contain a mirrored object; ${total - changed} render byte-identical.`);
console.log(`bus messages across all sims: ${busTotal}`);
