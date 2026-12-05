import JsonSimulation from '../components/JsonSimulation';
import { asLocalSimConfig } from './localSimConfig';
import offCanvasDemoConfig from './offCanvasDemo.json';

// Drive fixture for the off-canvas check (2026-12-04). Deliberately broken:
// it reproduces the remix specimen that motivated the check — a bench spanned
// 18..62 in a 25 m scene with its rider entirely past the right edge — plus a
// stray box above the top edge, so the notice strip and both edge-marker
// directions can be seen at once. See offCanvasDemo.json's description.
function OffCanvasDemoSimulation() {
  return <JsonSimulation config={asLocalSimConfig(offCanvasDemoConfig)} localJsonEdit />;
}

export default OffCanvasDemoSimulation;
