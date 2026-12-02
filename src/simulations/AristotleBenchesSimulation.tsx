import JsonSimulation from '../components/JsonSimulation';
import { asLocalSimConfig } from './localSimConfig';
import aristotleBenchesConfig from './aristotleBenches.json';

// B23 (PROPOSED) — the lane-stack living exhibit for the `bench` element
// (ramps & tracks R6, BN-A 2026-09-15). Three `bench` objects expand at the
// ingestion seam (src/lib/objectExpansion.ts) into full-width static slabs
// whose TOP surface sits at bench.y; each cart is `seatOn` its bench, so its
// y is derived and only x is authored. Same x, different y, gravity on — the
// pattern that replaces "turn off gravity" for side-by-side experiments.
function AristotleBenchesSimulation() {
  return <JsonSimulation config={asLocalSimConfig(aristotleBenchesConfig)} localJsonEdit />;
}

export default AristotleBenchesSimulation;
