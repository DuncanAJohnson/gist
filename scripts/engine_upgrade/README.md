# Engine-upgrade instruments (2026-12-09)

Built for the Rapier 0.19.3 → 0.21.0 bump (`Notes_on_Engine_Upgrades_Refactor.md`).
Every script goes through the SHIPPED `RapierAdapter`, not raw Rapier, and runs
one child process per scene (`../rapier_resting_contact/README.md`, trap 3).

| script | what it checks | correct result |
|---|---|---|
| `contact_force_probe.ts` | resting 2 kg box, N/(m·g) read via `getContactForces()`, iters 1/2/4/8/16 at 60 and 480 Hz | 1.0000 everywhere |
| `closure_and_sleep_check.ts` | invariant #14 closure (m·Δv/Δt vs gravity + N + f + applied) and sleep on 4 scenes | residual ≈ 0, asleep 0/600 |
| `mass_setter_check.ts` | `body.mass = X` reads back on a compound | 5 → 2 → 8 exactly |
| `o9d5_drive.mjs` | O9 trap + D5 blank page in a browser (needs an out-of-repo Playwright) | — (both are open, debug-panel only) |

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
| held on 20° ramp, µ 0.6 (f = 6.71 N) | 0.000%, f 6.710 | 0.000%, f 6.710 |
| pushed at half breakaway, flat (f = 4.905 N) | **4.23%**, f 4.187 | **0.000%**, f 4.905 |

Never asleep in any scene, either engine: the global `setCanSleep(false)` still
holds after core 0.35's sleep rewrite.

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
perfectly and breaks away at 1.1 with the exact kinetic acceleration. Candidate
fix, a separate change: not part of the upgrade commit.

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
