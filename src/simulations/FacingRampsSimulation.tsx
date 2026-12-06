import JsonSimulation from '../components/JsonSimulation';
import { asLocalSimConfig } from './localSimConfig';
import facingRampsConfig from './facingRamps.json';

// Drive fixture for sprite facing, Feature A (2026-12-05). Five `truck`
// sprites (collider chirality 0.69) exercising one rung of the facing ladder
// each, arranged so the verdict is readable off the picture: the two ramp
// trucks must face OPPOSITE ways even though both are at rest with zero
// velocity magnitude. Both facing right = the `velocity.x` bug. See
// facingRamps.json's description for the per-truck expectations.
function FacingRampsSimulation() {
  return <JsonSimulation config={asLocalSimConfig(facingRampsConfig)} localJsonEdit />;
}

export default FacingRampsSimulation;
