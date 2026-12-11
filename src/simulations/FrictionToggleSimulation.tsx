import JsonSimulation from '../components/JsonSimulation';
import { asLocalSimConfig } from './localSimConfig';
import frictionToggleConfig from './frictionToggle.json';

// The only local fixture with a toggle (2026-12-11). A friction slider and a
// friction toggle on one object: the toggle switches the skier between µ = 0
// and the slider's value (src/lib/controlWrites.ts). The slope-angle slider is
// there to force a rebuild with the toggle off.
function FrictionToggleSimulation() {
  return <JsonSimulation config={asLocalSimConfig(frictionToggleConfig)} localJsonEdit />;
}

export default FrictionToggleSimulation;
