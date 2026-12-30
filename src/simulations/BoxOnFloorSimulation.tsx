import JsonSimulation from '../components/JsonSimulation';
import { asLocalSimConfig } from './localSimConfig';
import boxOnFloorConfig from './boxOnFloor.json';

// The example on the Welcome page and in the tour (Bill, 2026-12-29). Their
// screenshots and numbers are of this file: after changing it, run
// scripts/mvp/guide_shots.mjs again and check the numbers on both pages.
// The file is what SkoleGPT wrote on 2026-12-29 for the prompt in the Welcome
// page's first picture, unedited (the first of three runs, all alike).
// By hand, at the values it opens with: a = µg = 0.3 × 9.8 = 2.94 m/s², it
// stops after 15 / 2.94 = 5.1 s and 15² / (2 × 2.94) = 38.3 m.
function BoxOnFloorSimulation() {
  return <JsonSimulation config={asLocalSimConfig(boxOnFloorConfig)} localJsonEdit />;
}

export default BoxOnFloorSimulation;
