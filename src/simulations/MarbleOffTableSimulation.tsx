import JsonSimulation from '../components/JsonSimulation';
import { asLocalSimConfig } from './localSimConfig';
import marbleOffTableConfig from './marbleOffTable.json';

// Table-edge projectile — the second `bench` living exhibit (ramps & tracks
// R6, BN-A 2026-09-15). The table is a `bench` with an explicit `from`/`to`
// span so it has an EDGE at x = 10; the marble is `seatOn` it and leaves the
// edge at constant vₓ; the cup is a grounded `container`. Composition of two
// synthesized surfaces + one seat, no hand arithmetic in the JSON.
function MarbleOffTableSimulation() {
  return <JsonSimulation config={asLocalSimConfig(marbleOffTableConfig)} localJsonEdit />;
}

export default MarbleOffTableSimulation;
