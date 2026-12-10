# Engine-upgrade instruments (2026-12-09)

Built for the Rapier 0.19.3 → 0.21.0 bump (`Notes_on_Engine_Upgrades_Refactor.md`).
Every script goes through the SHIPPED adapters, not the raw engines, and runs
one child process per scene (`../rapier_resting_contact/README.md`, trap 3).

| script | what it checks | correct result |
|---|---|---|
| `contact_force_probe.ts` | resting 2 kg box, N/(m·g) read via `getContactForces()`, iters 1/2/4/8/16 at 60 and 480 Hz | 1.0000 everywhere |
| `closure_and_sleep_check.ts` | invariant #14 closure (m·Δv/Δt vs gravity + N + f + applied) and sleep on 4 scenes; `ENGINE=planck` for Planck | residual ≈ 0, asleep 0/600 |
| `applied_force_creep.ts` | static-friction creep and breakaway under an applied force, both engines, `force` vs `impulse` delivery | holds below breakaway; a = (frac − 1)·µg above |
| `mass_setter_check.ts` | `body.mass = X` reads back on a compound | 5 → 2 → 8 exactly |
| `o9d5_drive.mjs` | O9 trap + D5 blank page in a browser (needs an out-of-repo Playwright) | — (both are open, debug-panel only) |
| `applied_force_drive.mjs` | `appliedForce` in the real app: hold below breakaway, and no stale force after a slider returns to 0 | crate stays at 1.00 m; velocities match baseline |

## Results, 2026-12-09

**Contact force** (`results_2026-12-09_*.txt`):

| build | iters 1 | 2 | 4 | 8 | 16 |
|---|---|---|---|---|---|
| 0.19.3 with `corr` (shipped) | 1.0000 | 1.0000 | 1.0000 | 1.0000 | 1.0000 |
| 0.21.0 with `corr` left in | 0.5000 | 0.6667 | 0.8000 | 0.8889 | 0.9412 |
| 0.21.0, `corr` deleted | 1.0000 | 1.0000 | 1.0000 | 1.0000 | 1.0000 |

Same at 60 and 480 Hz. Resting sink 1.27 mm → 0.086 mm (stiffer contact).

**Closure and sleep** (480 Hz × 8):

| scene | 0.19.3 | 0.21.0 |
|---|---|---|
| rest, flat | 0.000% residual | 0.000% |
| slide down 20° ramp, µ 0.1 (a = 2.435 analytic) | 0.063%, a 2.435 | 0.062%, a 2.435 |
| held on 20° ramp, µ 0.6 (f = 6.71 N) | 0.000%, f 6.710 | **4.63% worst, 3.3% mean**, f 6.710 † |
| pushed at half breakaway, flat (f = 4.905 N) | **4.23%**, f 4.187 | **0.000%**, f 4.905 |

Never asleep in any scene, either engine: the global `setCanSleep(false)` still
holds after core 0.35's sleep rewrite.

† **Corrected 2026-12-09, after `987b053`.** That commit's copy of this table said
0.000% for 0.21.0 here. That number came from a first run on a short (8 m) ramp,
before the scene was lengthened, and was not re-run. On the final scene the
per-frame reading jitters on EVERY frame (mean 3.3% of mg, about 0.65 N against
6.7 N of friction) while the averaged forces are exact. Flat contacts are clean.
Open; see `Notes_on_Applied_Forces_Refactor.md` → Findings 2026-12-09.

**Static-friction creep under `appliedForce` — a regression on 0.21.0.** Box on
flat ground, µ 0.5, force delivered the way the app does it (impulse F·dt before
each step, `handlePreStep`). Displacement after 10 s:

| load / breakaway | 0.19.3 | 0.21.0 impulse | 0.21.0 `addForce` |
|---|---|---|---|
| 0.25 | 0.06 mm, holds | 0.70 mm, creeps 0.07 mm/s | 0.00 mm |
| 0.5 | 0.46 mm, holds | 5.90 mm, creeps 0.59 mm/s | 0.00 mm |
| 0.9 | 26.5 mm | 27.7 mm | 0.00 mm |
| 0.5 at 60 Hz | 0.80 mm, holds | 47 mm | 0.03 mm |

Gravity on a ramp at 0.61 of breakaway holds on 0.21.0 (0.06 mm), so the leak
is the impulse delivery, not static friction as such. Delivering the force as an
engine-integrated force (Rapier `addForce`, the way gravity is delivered) holds
perfectly and breaks away at 1.1 with the exact kinetic acceleration.

**FIXED in the next commit (2026-12-09): `PhysicsBody.setAppliedForce`.** The app
now sets the force, and each adapter keeps it (Rapier `addForce`, persistent;
Planck re-applied before each `world.step()`). `applied_force_creep.ts`, 10 s:

| load / breakaway | Rapier impulse | Rapier force | Planck impulse | Planck force |
|---|---|---|---|---|
| 0.25 | 0.70 mm | 0.00 mm | 0.00 mm | 0.00 mm |
| 0.5 | 5.90 mm | 0.00 mm | 0.00 mm | 0.00 mm |
| 0.9 | 27.70 mm | 0.00 mm | 0.00 mm | 0.00 mm |
| 0.5 at 60 Hz | 47.19 mm | 0.03 mm | 0.02 mm | 0.02 mm |
| 1.1, kinetic a (0.491) | 0.491 | 0.491 | 0.491 | 0.491 |

Planck's two paths are byte-identical, so Planck trajectories do not move.
Closure through the new path: `results_2026-12-09_closure_after_addforce.txt`.

In the real app (`applied_force_drive.mjs`, dev builds, 0 errors, 0 DB writes):
`appliedForce2D` (35 N against a 39.2 N breakaway) crept **1.00 → 1.04 m** in 10 s
on Rapier before the fix and holds at **1.00 m** after; Planck holds in both. On
`aristotleBenches`, pushing a cart 8 N, resetting and returning the slider to 0
gives end velocities identical to the never-pushed baseline (0, 0.04, 2 m/s), so a
persistent force does not outlive its slider.

**O9 / D5** (`o9d5_drive.mjs`, route `facing-ramps`, 0 DB writes):

| build | O9 trap | D5 |
|---|---|---|
| live, 0.19.3 (prod) | 1/18 | blank, `world not initialized` |
| local prod build, 0.21.0 | 1/18 | blank, same |
| dev, 0.19.3 (`600445c` copy) | 8/30 | blank, same |
| dev, 0.21.0 | **16/18** | blank, same |

No change in production builds. Under dev (StrictMode) the trap becomes much more
frequent on 0.21.0, consistent with the VM's unmeasured reading that a Rapier
world is torn down while still in use. Not fixed here.
