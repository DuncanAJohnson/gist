import demo1611 from './demo1611.json';
import demo1646 from './demo1646.json';
import demo1649 from './demo1649.json';
import demo1650 from './demo1650.json';
import demo1651 from './demo1651.json';
import demo1710 from './demo1710.json';
import demo1711 from './demo1711.json';
import demo1733 from './demo1733.json';

// The eight simulations the demo set keeps as fallbacks. They were generated
// on the live site with SkoleGPT and saved in the simulation database as
// #1611 to #1733; the JSON files are copies of what was saved. The MVP has no
// database, so they ship inside the app at /simulation/demo-<number>.
//
// Each file is what the model wrote, faults included (#1649's box leaves the
// picture), with one edit made here on 2026-12-16: the two collisions, #1646
// and #1733, run on Planck and say so in their descriptions. Rapier bounces
// two flat-sided bodies apart at the wrong speed (the carts 2 to 8% fast);
// Planck gives the exact speeds and no spin.
export const DEMO_SIMULATIONS = {
  '1611': demo1611, // ramp, English: the box ends at the right edge
  '1646': demo1646, // collision, Danish: on Planck, exact speeds, no spin
  '1649': demo1649, // ramp, Danish: the box leaves the picture
  '1650': demo1650, // throw, English
  '1651': demo1651, // throw, Danish prompt, came out in English
  '1710': demo1710, // falling lesson after step 3
  '1711': demo1711, // falling lesson after step 5, four sliders
  '1733': demo1733, // collision, English: on Planck, gravity on, carts on the floor
} as const;

export type DemoSimulationId = keyof typeof DEMO_SIMULATIONS;
