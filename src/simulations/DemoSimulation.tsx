import JsonSimulation from '../components/JsonSimulation';
import { asLocalSimConfig } from './localSimConfig';
import { DEMO_SIMULATIONS, type DemoSimulationId } from './demoSimulations';

// `key` forces a fresh mount when one demo address is opened from another:
// all eight routes render this same component, and JsonSimulation resyncs
// from `config` only when a saved simulation's number changes.
function DemoSimulation({ id }: { id: DemoSimulationId }) {
  return <JsonSimulation key={id} config={asLocalSimConfig(DEMO_SIMULATIONS[id])} localJsonEdit />;
}

export default DemoSimulation;
