# Rapier resting-contact instability — evidence dossier

**Status: NOT FILED UPSTREAM. Internal evidence only. Decision pending (Bill).**
**Update 2026-12-09:** GIST now ships Rapier 0.21.0 (`987b053`), the version this dossier measured as the fix. The shipped census went from 54.5% to 5.3% lost velocity. Since the upgrade is the remedy, an upstream report would now be only about the residual.
Written 2026-12-05. This is the measurement record behind
`Notes_on_Engine_Upgrades_Refactor.md` → "Resting-contact residual" (the former
parking-lot entry "A resting body bleeds speed to a dead stop on Rapier at the shipped
substep defaults", moved 2026-12-10) and that note's findings. It is deliberately written in
bug-report form so it *could* become an upstream issue, but **it is not one, and
the filename is not a decision** — see "Why this was not filed" at the end.

Reproduction scripts: `scripts/rapier_resting_contact/` (see the README there).

---

## What this documents

Sim #1557 showed a truck sliding across a flat floor stopping dead 22 m short of
the only other object in the scene, on the deployed build. There is no obstacle:
the body rocks on its own contact and bleeds velocity. The investigation below
establishes that the cause is Rapier's contact solver at GIST's shipped substep
defaults, that it affects most of the sprite library rather than one sprite, that
Planck is unaffected, and that upgrading Rapier fixes ~94% of it.

Two of this session's own hypotheses were falsified along the way and are recorded
in that entry (now in the engine note) rather than here: that collider decomposition was the
cause, and that the failure was a clean regression between core versions.

---

## Summary

In 2D, a dynamic body resting and sliding on a fixed cuboid floor can lose **all** of its
horizontal velocity within a couple of seconds instead of decelerating at `µ·g`. There is
no second body and no obstacle: the body rocks on its own contact, lifting several tens of
centimetres, and bleeds 0.5–0.7 m/s per jolt until it stops.

The behaviour is **non-monotonic in both the timestep and `numSolverIterations`**, which is
why I think this is a solver instability rather than an accuracy limit. In the attached
repro on **core 0.36 / `rapier2d-compat` 0.21.0**, a 10-part convex compound travelling at
6 m/s with `µ = 0.05` should be at 38.47 m after 10 s. It arrives there at 60 Hz, 240 Hz,
480 Hz and 960 Hz — but stops dead at **22.59 m at 120 Hz**, and at **1.65 m at 480 Hz with
`numSolverIterations = 4`** (the library default).

A plain `cuboid` collider in the identical scene returns 38.47 m on every combination, so
the scene, the friction coefficient and the stepping loop are not themselves at fault.

## Reproduction

`repro.mjs` is self-contained — it needs only `@dimforge/rapier2d-compat` and embeds the
collider vertices, so there is no asset to fetch.

```
npm i @dimforge/rapier2d-compat@0.21.0
node repro.mjs
```

It builds a fixed cuboid floor with its top surface at `y = 0`, drops a 1200 kg, 5.0 × 2.4 m
body (a 10-part convex decomposition of a sprite outline) so its lowest vertex starts 4.5 mm
above the floor, gives it `linvel = (6, 0)`, and steps 10 s of simulated time while
substepping each 1/60 s frame up to the requested rate. `restitution = 0.8`,
`friction = 0.05`, both with `CoefficientCombineRule.Max`; the floor is `0/0`. Sleeping is
disabled. It then prints a small sweep.

### Observed — core 0.36 (`rapier2d-compat` 0.21.0)

```
expected x after 10 s = 38.47 m   (x0 = 3 m, v0 = 6 m/s, a = -MU*g)

  timestep   iters      x(10s)        vx     max lift   max |w|
     60 Hz       8      38.73 m     1.13     0.008 m     0.17
    120 Hz       8      22.59 m    -0.00     0.560 m     2.21   <-- LOST VELOCITY
    240 Hz       8      39.11 m     1.16     0.008 m     0.19
    480 Hz       8      39.29 m     1.18     0.008 m     0.23
    960 Hz       8      39.40 m     1.20     0.008 m     0.23
    480 Hz       1      39.50 m     1.21     0.008 m     0.17
    480 Hz       2      39.36 m     1.19     0.008 m     0.18
    480 Hz       4       1.65 m     0.00     0.847 m     2.91   <-- LOST VELOCITY
    480 Hz      16      39.13 m     1.20     0.092 m     0.86
```

### Observed — core 0.30 (`rapier2d-compat` 0.19.3), for contrast

```
     60 Hz       8      38.55 m     1.11     0.009 m     0.19
    120 Hz       8      38.47 m     1.10     0.009 m     0.20
    240 Hz       8      38.48 m     1.10     0.009 m     0.18
    480 Hz       8       8.66 m     0.00     0.848 m     1.85   <-- LOST VELOCITY
    960 Hz       8      11.37 m     0.00     1.088 m     1.94   <-- LOST VELOCITY
    480 Hz       1      38.41 m     1.10     0.009 m     0.18
    480 Hz       2      38.52 m     1.11     0.009 m     0.19
    480 Hz       4      16.41 m    -0.00     0.435 m     1.18   <-- LOST VELOCITY
    480 Hz      16      21.49 m     0.00     0.345 m     1.38   <-- LOST VELOCITY
```

**0.36 is clearly better** — two bad cells instead of four, and in this particular scene it
is correct at the combination we happen to use (though see point 4: that is not robust). But the instability has not gone away; the unstable cells have
*moved*. I mention 0.30 only to show the direction of travel, not to report a regression.

The rows reading ~39.3 m are the 4.5 mm initial drop buying a little friction-free flight
before contact. That is expected and is not what this report is about; with the body seated
exactly flush, both versions return 38.47/38.48 m.

## Why I believe this is numerical, not physical

1. **Non-monotonic in the timestep.** A converging solution does not get correct, then wrong,
   then correct again as `dt` shrinks. On 0.36: 60 ✓, 120 ✗, 240 ✓, 480 ✓, 960 ✓.
2. **Non-monotonic in `numSolverIterations`.** On 0.36 at 480 Hz: 1 ✓, 2 ✓, 4 ✗, 8 ✓, 16 ✓.
   On 0.30 the same sweep is 1 ✓, 2 ✓, 4 ✗, 8 ✗, 16 ✗.
3. **Equal total substep counts disagree.** On 0.30, holding `substeps × iterations` = 64:
   60 Hz × 64 → 38.49 m, 120 × 32 → 38.46, 240 × 16 → 38.19, 480 × 8 → 5.64, 960 × 4 → 14.25.
   Same amount of solver work, order-of-magnitude different answers.
4. **A sub-micron change to the geometry rearranges which cells fail.** The repro's vertices
   are printed to 6 decimal places, a maximum perturbation of **496 nanometres**. Feeding the
   solver the unrounded vertices instead moves the failures from {120 Hz/8, 480 Hz/4} to
   {60 Hz/8, 240 Hz/8, 480 Hz/1, 480 Hz/4} — and in the 240 Hz/8 cell the body ends at
   **−1.72 m**, having been kicked backwards past where it started:

   ```
   full-precision vertices, core 0.36, same scene
     timestep   iters      x(10s)        vx     max lift   max |w|
        60 Hz       8      22.39 m    -0.00     0.498 m     2.07   <-- LOST VELOCITY
       120 Hz       8      39.03 m     1.16     0.008 m     0.17
       240 Hz       8      -1.72 m     0.00     0.647 m     1.92   <-- LOST VELOCITY
       480 Hz       8      39.31 m     1.19     0.008 m     0.23
       480 Hz       1      21.23 m     0.00     0.652 m     1.61   <-- LOST VELOCITY
       480 Hz       4      15.37 m     0.00     0.626 m     1.60   <-- LOST VELOCITY
   ```

   A 0.5 µm geometry change producing a 40 m trajectory change is what convinces me this is
   an instability rather than an accuracy limit.
5. **A flat cuboid is exact.** 38.47/38.48 m on every combination, matching the analytic
   `µ·g` result to 2 decimal places.
6. **Between jolts the physics is right.** Deceleration between jolts measures 0.50–0.63 m/s²
   against `µ·g` = 0.4905; the error is entirely impulsive. Fitted whole-run `µ` is 0.088
   against an authored 0.05.
7. **Box2D does not do this.** The identical geometry, mass, `µ` and restitution run through
   planck.js (Box2D port) slide cleanly on all of the shapes I tested, including the ones
   that fail worst here. Mentioned only as evidence that the geometry is tractable.

Lowering `restitution` to 0 removes the artifact on both versions, so the trigger appears to
be the initial bounce; but a 4.5 mm drop onto a floor seems a reasonable thing for a scene to
contain, and `e = 0.8` a reasonable coefficient.

## Scope

I ran 173 different convex-decomposed sprite colliders through one scene (5.0 × 2.4 m,
1200 kg, `µ = 0.05`, `e = 0.8`, `v₀ = 6` m/s, 480 Hz, 8 iterations), scoring a run as wrong if
it ends more than 1 m short of the analytic 38.47 m:

| | lost velocity |
|---|---|
| core 0.30 (`rapier2d-compat` 0.19.3) | **97 / 173 (56%)** |
| core 0.36 (`rapier2d-compat` 0.21.0) | **8 / 173 (5%)** |

So 0.36 fixes this for 91 of the 97 affected shapes. The 8 that remain are
`alarm_clock`, `astronaut`, `crater_asteroid`, `globe_bulb`, `gps_satellite`,
`incandescent_bulb`, `open_umbrella`, `red_blood_cell` — the repro uses `astronaut`.
Part count does not predict which shapes are affected (single convex colliders fail too);
the one correlate I found is how much of the collider's bottom is a contiguous flat run.

## Environment

- `@dimforge/rapier2d-compat` 0.21.0 (core 0.36) and 0.19.3 (core 0.30), 2D, f32
- Node.js on macOS (arm64)
- `numSolverIterations` as swept above; all other `IntegrationParameters` at their defaults
- Sleeping disabled on every body (`setCanSleep(false)`)

## What I am not claiming

I have not identified the mechanism in the solver and I am not proposing a patch. I also do
not know whether this is the same underlying issue as #1070 (per-substep separation measured
from a rotating body-fixed anchor) — that report is 3D, ball-specific, and sub-millimetre,
and the anchor machinery it describes postdates 0.30, whereas this reproduces on both. The
shared feature is a body whose contact points are re-evaluated per substep while it rotates
slightly.

---

## Why this was not filed (2026-12-05, Bill)

Drafted, verified against both engine versions, and then **held**. The reasons are
worth keeping, because they are the test for whether it is ever ready:

1. **The headline claim would be about core 0.36, which GIST has never run** —
   only a scratch harness has. Filing against a version we have not adopted is
   thin ground.
2. **Two claims in earlier drafts of this very document were wrong** and were only
   caught by testing them: that unrelated wall colliders moved the failing cell
   (they do not), and that `astronaut` was a clean regression (in the standalone
   scene core 0.36 is correct at 480 Hz / 8 iterations). A third unverified
   assumption in a public report is a real risk.
3. **No minimal repro exists.** Five synthetic shapes — single cuboid, two coplanar
   cuboids, two offset by 1 mm, three cuboids, and a single convex polygon with a
   shallow curved bottom — are all clean on *both* versions. The failure needs real
   irregular geometry, so the repro has to embed 10 literal polygons.
4. **The honest summary is "0.36 fixes 91 of 97 cases"**, which reads more like a
   thank-you than a bug report.

Per the upstream-triage stance (search for external chatter first; fix on our end
only if the diff is independently better), the search was done and found nothing
matching. The mitigations ranked in that entry stand on their own and do not
depend on filing this or on upgrading.
