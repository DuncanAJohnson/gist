# Engine-upgrade instruments (2026-12-09)

Built for the Rapier 0.19.3 → 0.21.0 bump and extended for Planck 1.4.2 → 1.5.1
(`Notes_on_Engine_Upgrades_Refactor.md`).
Every script goes through the SHIPPED adapters, not the raw engines, and runs
one child process per scene (`../rapier_resting_contact/README.md`, trap 3).

| script | what it checks | correct result |
|---|---|---|
| `contact_force_probe.ts` | resting 2 kg box, N/(m·g) read via `getContactForces()`, iters 1/2/4/8/16 at 60 and 480 Hz | 1.0000 everywhere |
| `closure_and_sleep_check.ts` | invariant #14 closure (m·Δv/Δt vs gravity + N + f + applied) and sleep on 4 scenes; `ENGINE=planck` for Planck | residual ≈ 0, asleep 0/600 |
| `applied_force_creep.ts` | static-friction creep and breakaway under an applied force, both engines, `force` vs `impulse` delivery | holds below breakaway; a = (frac − 1)·µg above |
| `substep_grid_checks.ts` | per (Hz × iterations) cell: tunnelling (fixed and dynamic wall), e = 1 bounce retention, cost per frame | see step 3 below |
| `planck_com_check.ts` | each engine's local centre of mass and inertia vs the exact values, every polygon collider × 2 facings, decomposed parts, with and without a `mass` override | ≈ 0 (Planck ≥ 1.4.3, Rapier without `mass`) |
| `tipping_census.ts` | every polygon collider released at rest at 7 tilts; final resting angle on each engine; `--compare A.tsv B.tsv` diffs two runs | disagreement only where the engines genuinely differ |
| `bounce_threshold_check.ts` | `rapier` / `rapier_wbt` / `planck`: a slow landing dies, an e = 1 bounce survives, a rolling ball still rebounds off a wall, `body.restitution` reads the authored value | see the bounce-threshold section below |
| `resting_census_adapter.ts` | the 189-sprite resting-contact census of `../rapier_resting_contact/census_ab.ts`, driven through `createPhysicsAdapter` (swaps engine KINDS, not modules); same output format, scored by `score.py`; `SEAT=collider` for flush | plain `rapier` reproduces `census_ab.ts` exactly |
| `cart_inertia_check.ts` | two `dynamics_cart`s head-on (elastic 1 into 1, 3 into 1; inelastic 3 into 1), with and without `inertia: 1e10`, both engines: v after, KE kept, tilt, lift | see "Rapier against Planck" below; today neither engine gives the analytic result |
| `mass_setter_check.ts` | `body.mass = X` reads back on a compound | 5 → 2 → 8 exactly |
| `o9d5_drive.mjs` | the engine switcher reloads the page cleanly (was: the O9 trap) + D5 blank page, in a browser (needs an out-of-repo Playwright) | every switch a clean full reload; D5 still blanks (open) |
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

**2026-12-10: the switcher reloads the page, so this table is history for the dropdown.**
The VM found that a trapped switch is not harmless: the next Rapier world in the same page
fails (`recursive use of an object…`) and the page blanks, live 3/3 and `5ae21c8` 3/3, with
traps on 4/6 and 3/6 switches on its harness. The dropdown now navigates to
`?engine=<kind>` and `o9d5_drive.mjs` checks that instead. Production build of the change,
`facing-ramps`, 6 switches per row, 0 writes:

| URL | ▶ between switches | clean full reloads | `rapier_wbt` listed |
|---|---|---|---|
| `?nosave=1` | no | 6/6 | no |
| `?nosave=1` | yes | 6/6 | no |
| `?simdebug=1&nosave=1&colliders=1` | no | 6/6 | yes |
| `?simdebug=1&nosave=1&colliders=1` | yes | 6/6 | yes |

"Clean" = a new document, no page error, not blank, the select shows the engine asked for,
and every other query parameter is still in the URL. Also checked: `?engine=rapier_wbt`
lists it, and switching from there to Planck on a URL without `?simdebug` removes it; after
an in-place Tweak JSON edit a confirm appears (cancel keeps the edit and the engine, accept
reloads), and with no edit there is no confirm. D5: still blank, 3/3.

## Step 3 — substep defaults on 0.21.0 (2026-12-09)

Grid: `precomputeTimestepHz` 60/120/240/480 × `solverIterations` 2/4/8.
Census = `../rapier_resting_contact/census_ab.ts` per cell (raw files in
`../rapier_resting_contact/results_2026-12-09/substep_grid/`, scored with
`score.py`); the rest from `substep_grid_checks.ts`
(`results_2026-12-09_substep_grid_021.txt`, and `_019.txt` for the 0.19.3 rows).

**Resting-contact census, % lost velocity (dead stops in brackets):**

| Hz \ iters | 2 | 4 | 8 |
|---|---|---|---|
| 60 | 12.2 (3.2) | 8.5 (7.9) | **2.1 (1.1)** |
| 120 | 4.2 (3.7) | 6.9 (6.9) | 13.2 (11.6) |
| 240 | 13.2 (11.1) | 9.5 (8.5) | 5.8 (4.8) |
| 480 | 3.7 (3.2) | 9.0 (7.9) | 5.3 (3.2) — SHIPPED |

Non-monotonic in both knobs, as on 0.19. The cells that beat 480 × 8 do it by
RESHUFFLING, not by fixing: 480 × 2 fixes 8 of the shipped 10 and newly loses 5
others. "Long" climbs with Hz (≈20% at 60 → ≈63% at 480), consistent with finer
steps keeping more of the e = 0.8 seat-drop bounce.

**Bounce, e = 1 ball from 2 m, height left after 10 s (8 iterations):**

| Hz | 60 | 120 | 240 | 480 |
|---|---|---|---|---|
| 0.21.0 | 103.1% (gains energy) | 97.6% | 96.7% | **98.2%** |
| 0.19.3 | 120.3% | 87.7% | 104.5% | **0.2% (dies)** |

At 480 Hz on 0.21.0: iterations 2 / 4 / 8 give 96.2 / 97.5 / 98.2%.

**Tunnelling, 5 cm ball, 2 cm wall, 5 start offsets (through / 5):**
- FIXED wall: 0.21.0 is 0/5 in every cell, 20–100 m/s. 0.19.3 (8 iterations)
  tunnelled at every Hz, e.g. 3/5 at 50 m/s at 480 Hz. Core 0.35+ default CCD.
- DYNAMIC heavy slab (not covered by default CCD), 0.21.0, iterations make no
  difference: 60 Hz 3/3/5 at 20/50/100 m/s; 120 Hz 2/2–3/3–4; 240 Hz 0/1/3;
  480 Hz 0/1/1.

**Cost, 30 library sprites in a box, ms per recorded frame (this Mac):**

| Hz \ iters | 2 | 4 | 8 |
|---|---|---|---|
| 60 | 0.15 | 0.18 | 0.21 |
| 120 | 0.22 | 0.27 | 0.33 |
| 240 | 0.35 | 0.41 | 0.56 |
| 480 | 0.60 | 0.69 | **1.01** |

Planck, same scene: 0.84 / 1.50 / 2.89 ms at 120 / 240 / 480 Hz × 8. A 10 s
precompute at 480 × 8 is ~0.6 s of Rapier stepping here; budget several times
that on a Chromebook.

**Reading.** No cell beats 480 × 8 on the census by more than reshuffling noise;
60 × 8 has the best census but gains energy on a bounce and tunnels into moving
bodies 3/5 at 20 m/s; 480 × 8 has the best bounce retention and the least
dynamic tunnelling. Both knobs also drive Planck, so a change would need a Planck
re-check. Recommendation: keep 480 × 8.

## Planck 1.4.2 → 1.5.1 (2026-12-09)

**Centre of mass on decomposed parts** (`results_2026-12-09_planck_com_142.txt`, `_151.txt`).
189 colliders × 2 facings, native aspect, larger side 1 m, so the error is a fraction of extent:

| | median | p90 | worst | > 1% |
|---|---|---|---|---|
| Planck 1.4.2 | 2.10% | 7.21% | 19.13% | 285/378 |
| Planck 1.5.1 | 0.00% | 0.00% | 0.04% | 0/378 |
| Rapier 0.21, density | 0.00% | 0.01% | 0.23% | 0/378 |
| Rapier 0.21, `mass` set | 9.63% | 23.93% | 37.58% | 308/378 |

The last row is Rapier's even split of a `mass` override across parts. It is not a
Planck effect, and it is unchanged by this bump.

**Tipping census** (`results_2026-12-09_tipping_compare.txt`; raw cells in the two `.tsv`
files). 7 tilts × 2 facings × 189 sprites per mode. Disagree = final angles more than 10°
apart, counted only where both bodies settled:

| | density | `mass` set |
|---|---|---|
| Planck 1.4.2 vs Rapier 0.21 | 241 / 2389 (79 sprites) | 566 / 2320 (117) |
| Planck 1.5.1 vs Rapier 0.21 | 92 / 2505 (42) | 511 / 2418 (107) |

Unchanged on 1.5.1: Planck closure and sleep (`results_2026-12-09_closure_planck142.txt`
vs `_151.txt`, identical), Planck applied-force creep (byte-identical), collider hash
`0d81875d80b49297`, `verify.ts` 77/77.

**Rapier compound mass split** (candidate re-measured 2026-12-09; LANDED 2026-12-10 as one
shared `setDensity`). Rapier COM with `mass` set: median 9.63% → 0.00%, worst 37.58% →
0.23%. Tipping, Planck 1.5.1 vs Rapier, `mass` mode: 511 → **92 / 2502** (43 sprites),
the same as density mode; 91 on the landed code. Raw: `results_2026-12-10_tipping_rapier0.21.0_shipped.tsv`.
Caveat: density and mass bodies share one world, and the candidate moved 5 density
cells. All 5 were unsettled, through contact ordering against the shared floor.

The tipping census runs about 85 s for both engines (8 child processes at a time).
`--engines planck` re-runs one engine only. Compare its output against the earlier
two-engine file.

## Bounce threshold and `rapier_wbt` (2026-12-10)

`rapier_wbt` is `RapierAdapter` with a 1 m/s restitution velocity threshold, as Planck
has (Box2D `velocityThreshold`). It is an experimental engine kind, kept out of the schema
and prompt; reach it with `?engine=rapier_wbt`. Design and the Rapier behaviour that shaped it:
`Notes_on_Engine_Upgrades_Refactor.md` → Findings 2026-12-10, item 3.

```bash
npx tsx scripts/engine_upgrade/bounce_threshold_check.ts                          # ~20 s
npx tsx scripts/engine_upgrade/resting_census_adapter.ts rapier_wbt out.txt       # ~4 min
SEAT=collider npx tsx scripts/engine_upgrade/resting_census_adapter.ts rapier_wbt out.txt
python3 scripts/rapier_resting_contact/score.py out.txt
ENGINE=rapier_wbt npx tsx scripts/engine_upgrade/substep_grid_checks.ts cost 480 8
```

**`bounce_threshold_check.ts`** (480 Hz × 8):

| scene | `rapier` | `rapier_wbt` | `planck` |
|---|---|---|---|
| drop-0.8: 2 m, e = 0.8 | 15 bounces, chatters to a 1 mm apex | 8 bounces, last 52 mm, then dead | 9 bounces, last 52 mm |
| drop-1.0: e = 1, last apex (≈ 2.000) | 1.965 m | 1.965 m | 2.092 m |
| wall-3: 3 m/s into a wall, e = 0.8 | −2.400 m/s | −2.400 m/s | −2.400 m/s |
| readback: `body.restitution` resting | 0.8 | 0.8 | 0.8 |

**⚠️ The `rapier_wbt` column of drop-0.8 holds only near g = 9.81, which this script uses
(VM finding R1, 2026-12-10).** At g = 9.8, the value in every fixture except
`facingRamps.json`, the same drop gives identical bounces on `rapier` and `rapier_wbt`
(15 vs 15 on Bill's Mac through the shipped adapter, run by the orchestration session;
15 vs 8 at 9.81). The VM's sweep: the threshold works at 9.81, 9.815 and
9.82 and does nothing at 9.78, 9.79, 9.80, 9.805 and 9.83. So a pass here does not show
that the threshold works in GIST's sims. **`rapier_wbt` is parked until after the MVP for
this reason** (Bill, 2026-12-10), with the page blanking on in-session switches and the
3.4× cost. If it is picked up again, give this script a g parameter and run it at 9.8 first.

**Resting census through the adapter** (`results_2026-12-10_census_adapter_*.txt`, 189 sprites):

| engine | seat | clean | lost | dead | long |
|---|---|---|---|---|---|
| `rapier` (ships) | bounding box (ships) | 33.3% | 5.3% | 0.5% | 61.4% |
| `rapier_wbt` | bounding box | **82.5%** | 3.7% | 3.2% | 13.8% |
| `rapier` | flush | 68.8% | 2.1% | 1.1% | 29.1% |
| `rapier_wbt` | flush | **95.8%** | 1.6% | 1.1% | 2.6% |

The `rapier` rows reproduce `../rapier_resting_contact/census_ab.ts` exactly.

These rows are at g = 9.81. The VM re-ran the bounding-box census at g = 9.8 with a copy of
the script (not in this repo): `rapier_wbt` clean 147 (77.8%), lost 15, dead 13, long 27;
`rapier` clean 63 (33.3%), lost 5, dead 5, long 121. So the seated-sprite benefit mostly
survives at 9.8, but lost and dead stops roughly double.

**"Long" in the browser:** on #1557 plain Rapier 0.21 runs about 1.3% long on a slide (VM,
2026-12-10), with no stall and no visible rocking. The `rapier` rows' 33% clean therefore
overstates what a teacher sees.

**Cost per recorded frame**, 30 sprites piled in a box, 480 Hz × 8: `rapier` 0.90 ms,
`rapier_wbt` 3.06 ms, `planck` 2.71 ms. On `rapier_wbt` the e = 1 bounce retention (98.2%)
and tunnelling rows of `substep_grid_checks.ts` match plain `rapier`.

**Re-run on any Rapier bump.** The threshold depends on undocumented behaviour: when Rapier
combines a contact's restitution (at contact creation and when its points regenerate, not on
a steady contact). If a bump changes that, drop-0.8 on `rapier_wbt` goes back to chattering
and the census falls toward the `rapier` rows.

## Rapier against Planck by situation (VM drive, 2026-12-10)

The second VM drive compared the two engines on `5ae21c8` at 480 Hz × 8 with its own
headless runner (`probes/hl.mts`, outside this repo, beside Bill's copy of the report at
`../../VM_Agent_Testing_of_GIST/2026-12-10-rapier-vs-planck/`). The full tables are in
`Notes_on_Engine_Upgrades_Refactor.md` → Findings 2026-12-10 (second VM drive), and the
teacher page `/docs/facing#engines` quotes them. **After an engine bump, re-check that page.**
The rows most likely to move:

| check | Rapier 0.21.0 | Planck 1.5.1 | in this repo? |
|---|---|---|---|
| Elastic `ice_block` collision, 1 kg into 1 kg: KE kept (1.000) | 0.917 | 1.000 | no (VM scene `r2-ice-e1-1into1`) |
| Ball e 0.8 onto a 1 kg box on the floor: effective e | 0.530 | 0.800 | no (`x-ballonbox-eb0.8-ep0.8-m1`) |
| Box on the floor: gap under the collider | −0.06 mm | 15.0 mm | no (`r3-rest-100`) |
| Ball e 0.8 from 2 m: bounces over 1 cm (11) | 11 | 9 | `bounce_threshold_check.ts` drop-0.8 is close (g 9.81) |
| e = 1 ball: apex change per bounce | −0.68% | +0.65% | `bounce_threshold_check.ts` drop-1.0 |
| 20 cm ball rolling, 30° ramp, µ 0.5: error in a | −0.08% | −1.69% | no (`r6-baseball-30deg-mu0.5`) |
| Cost per frame, 30 sprites (VM) | 1.43 ms | 3.86 ms | `substep_grid_checks.ts cost` (0.90 / 2.71 on Bill's Mac) |
| Tipping census: cells where the engines disagree | 92 of 2505 | | `tipping_census.ts`; the VM reproduced the baseline exactly |

Substep rate (120 / 240 / 480 Hz) flips none of the verdicts; only the e = 1 drift moves
(at 120 Hz Planck is exact and Rapier loses 0.2% per bounce).

**`cart_inertia_check.ts`** (`results_2026-12-10_cart_inertia.txt`), v after for cart A, cart B:

| scene (analytic) | engine | `inertia` unset | `inertia: 1e10` |
|---|---|---|---|
| elastic 1 into 1 (0, 2) | `rapier` | 0.154, 1.846; tilt 8.0°; lift 21.6 mm | identical |
| | `planck` | 0.122, 1.878; 8.3°; 23.8 mm | 0.018, 1.982; 0.0°; 3.7 mm |
| elastic 3 into 1 (1, 3) | `rapier` | 1.102, 2.690; 18.6°; 47.4 mm | identical |
| | `planck` | 1.090, 2.731; 19.2°; 53.6 mm | 1.014, 2.958; 0.0°; 8.5 mm |
| inelastic 3 into 1 (1.5, 1.5) | `rapier` | 1.455, 1.634; 4.6°; 13.7 mm | identical |
| | `planck` | 1.458, 1.627; 4.6°; 13.7 mm | 1.500, 1.500; 0.0°; 2.0 mm |

The unset rows reproduce the VM's velocities and tilts. Rapier never reads `inertia`. If
Rapier ever honours it, the `rapier` column should move toward Planck's. **Rapier's rows
depend on wall creation order** (bottom-first gives 0.173, 1.828 and 9.2° for the first
scene); the script uses the VM's order. Planck does not care.
