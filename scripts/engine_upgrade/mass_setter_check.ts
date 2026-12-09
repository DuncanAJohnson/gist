// Re-verifies RapierPhysicsBody's `mass` setter on the installed Rapier (2026-12-09,
// engine upgrade): set a 5 kg box to 2 kg and 8 kg, read back rigid mass.
//   npx tsx scripts/engine_upgrade/mass_setter_check.ts
import { RapierAdapter } from '../../src/physics/rapier/RapierAdapter';
(async () => {
  const a = new RapierAdapter({ gravity: { x: 0, y: -9.81 } });
  await a.init();
  const b = a.createBody({ id: 'b', position: { x: 0, y: 1 }, shape: { type: 'compound', parts: [
    { type: 'rectangle', width: 1, height: 1 }, { type: 'circle', radius: 0.3 } ] } as any, mass: 5 });
  const r: string[] = [`created ${b.mass.toFixed(4)}`];
  b.mass = 2; r.push(`set 2 -> ${b.mass.toFixed(4)}`);
  b.mass = 8; r.push(`set 8 -> ${b.mass.toFixed(4)}`);
  console.log(r.join('  |  '));
})();
