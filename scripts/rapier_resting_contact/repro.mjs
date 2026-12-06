// Minimal reproduction: rapier2d — a body resting and sliding on a fixed cuboid
// floor loses nearly all of its horizontal velocity and stops dead.
// REGRESSION: correct on core 0.30 (rapier2d-compat 0.19.3),
//             broken on core 0.36 (rapier2d-compat 0.21.0).
// Non-monotonic in BOTH the timestep and numSolverIterations.
//
//   npm i @dimforge/rapier2d-compat@0.21.0
//   node repro.mjs
//
import RAPIER from '@dimforge/rapier2d-compat';

// A 10-part convex decomposition of one 2D sprite outline, 5.0 m x 2.4 m.
// Vertices are in the body's local frame, in metres.
const PARTS = [
  [[0.584372, 1.167], [-0.175176, 1.195125], [-0.205558, 1.18575]],
  [[1.070482, 0.28575], [1.465447, 0.426375], [1.678121, 0.62325], [1.647739, 0.792], [1.404683, 0.970125], [0.584372, 1.167], [-0.205558, 1.18575], [-1.086633, 1.07325], [-1.572744, 0.857625], [-1.603126, 0.538875], [-1.056252, 0.28575]],
  [[-1.481598, 0.192], [-2.15, 0.201375], [-2.453819, 0.117], [-2.484201, -0.38925], [-2.271528, -0.483], [-1.66389, -0.511125]],
  [[-1.056252, 0.28575], [-1.481598, 0.192], [-1.66389, -0.511125], [-1.390453, -0.604875]],
  [[-1.390453, -0.942375], [-1.66389, -1.0455], [-1.481598, -1.17675], [-0.327086, -1.17675]],
  [[-1.390453, -0.604875], [-1.390453, -0.942375], [-0.327086, -1.17675], [-0.144794, -1.111125], [-0.266322, -0.68925]],
  [[1.34392, -1.1955], [1.678121, -1.092375], [1.404683, -0.942375]],
  [[1.404683, -0.942375], [1.404683, -0.604875], [0.250171, -0.679875], [0.189407, -1.129875], [0.462844, -1.1955], [1.34392, -1.1955]],
  [[1.678121, -0.511125], [2.164231, -0.50175], [2.46805, -0.417375], [2.498432, 0.088875], [2.164231, 0.201375], [1.526211, 0.192]],
  [[1.526211, 0.192], [1.070482, 0.28575], [-1.056252, 0.28575], [-1.390453, -0.604875], [-0.266322, -0.68925], [0.250171, -0.679875], [1.404683, -0.604875], [1.678121, -0.511125]],
];

const MAX = 3;                       // CoefficientCombineRule.Max
const MASS = 1200, MU = 0.05, E = 0.8, V0 = 6;
const FRAME = 1 / 60;

async function run(hz, iters) {
  const world = new RAPIER.World({ x: 0, y: -9.81 });
  world.integrationParameters.numSolverIterations = iters;

  const mat = (cd, f, e) => {
    cd.setRestitution(e); cd.setFriction(f);
    cd.setRestitutionCombineRule(MAX); cd.setFrictionCombineRule(MAX);
    return cd;
  };

  // Fixed floor: a wide, thick cuboid whose top surface is at y = 0.
  const floor = world.createRigidBody(
    RAPIER.RigidBodyDesc.fixed().setTranslation(25, -1.25));
  world.createCollider(mat(RAPIER.ColliderDesc.cuboid(60, 1.25), 0, 0), floor);

  // Dynamic body: the compound above, seated so its lowest vertex starts
  // 4.5 mm above the floor, moving right at 6 m/s. Sleeping disabled.
  const lowest = Math.min(...PARTS.flat().map(v => v[1]));
  const bd = RAPIER.RigidBodyDesc.dynamic()
    .setTranslation(3, -lowest + 0.0045).setLinvel(V0, 0);
  bd.setCanSleep(false);
  const body = world.createRigidBody(bd);
  for (const poly of PARTS) {
    const f = new Float32Array(poly.length * 2);
    poly.forEach((v, i) => { f[i * 2] = v[0]; f[i * 2 + 1] = v[1]; });
    const cd = RAPIER.ColliderDesc.convexHull(f);
    mat(cd, MU, E);
    cd.setMass(MASS / PARTS.length);   // even split across parts
    world.createCollider(cd, body);
  }

  // 10 s of simulated time, substepping each 1/60 s frame up to `hz`.
  const sub = Math.max(1, Math.round(FRAME / (1 / hz)));
  let yLo = Infinity, yHi = -Infinity, wMax = 0;
  for (let frame = 0; frame < 600; frame++) {
    for (let i = 0; i < sub; i++) { world.timestep = FRAME / sub; world.step(); }
    const t = body.translation();
    yLo = Math.min(yLo, t.y); yHi = Math.max(yHi, t.y);
    wMax = Math.max(wMax, Math.abs(body.angvel()));
  }
  return { x: body.translation().x, vx: body.linvel().x, lift: yHi - yLo, wMax };
}

// With a constant friction deceleration of MU*g = 0.4905 m/s^2, v0 = 6 m/s does
// not reach rest within 10 s, so x(10) = 3 + 6*10 - 0.4905*100/2 = 38.47 m.
// A plain cuboid collider in this scene returns 38.47 m on both versions.
// (Rows reading ~39.3 m are the 4.5 mm initial drop buying a little
// friction-free flight; that is expected and is not what this report is about.)
const EXPECTED = 38.47;

await RAPIER.init();
console.log('expected x after 10 s = ' + EXPECTED.toFixed(2) + ' m   (x0 = 3 m, v0 = 6 m/s, a = -MU*g)');
console.log('');
console.log('  timestep   iters      x(10s)        vx     max lift   max |w|');
for (const [hz, iters] of [[60,8],[120,8],[240,8],[480,8],[960,8],[480,1],[480,2],[480,4],[480,16]]) {
  const r = await run(hz, iters);
  const bad = r.x < EXPECTED - 1 ? '   <-- LOST VELOCITY' : '';
  console.log(
    '  ' + String(hz).padStart(5) + ' Hz   ' + String(iters).padStart(5) +
    '   ' + r.x.toFixed(2).padStart(8) + ' m  ' + r.vx.toFixed(2).padStart(7) +
    '   ' + r.lift.toFixed(3).padStart(7) + ' m  ' + r.wMax.toFixed(2).padStart(7) + bad);
}
