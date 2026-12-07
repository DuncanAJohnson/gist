# Prompt — sprite-facing validation on the VM (2026-12-06, rev 3)

A handoff prompt for the **VM Claude Code agent**, to evaluate the sprite-facing
feature (`facing` field + derived `mirrored` boolean, commit `7656b64`, already
deployed) against the F1–F38 test matrix in `Notes_on_Facing_Refactor.md`.

Part 0 is for Bill. Part 1 is the prompt to paste.

**rev 3** — rewritten against the VM agent's actual working conventions, read out
of `Input_docs_.../Dec_6_2026/runs/`. It works bundle-first with no repo, it has a
Playwright toolkit (`klib.mjs`), and it already drove this very fixture on
2026-12-05 as sim #1557. The prompt now reuses all three instead of re-teaching
them.

---

## Part 0 — Operator notes

### What rev 3 changed, and why

Reading the runs folder changed four things:

1. **It has no repo, and doesn't need one.** `FINDINGS.md` for #1557 cites
   `precomputeTimestepSeconds = L5 = 1/480` and `useState(480)` — read out of the
   *minified bundle*. So the headless track is almost certainly `none`, and the
   deployed site plus the bundle is its whole surface. Rev 3 makes the browser track
   primary and the repo track explicitly optional.
2. **It already has a toolkit.** `2026-12-05-kinematics/klib.mjs` has
   `open/runFor/reset/setSlider/csv/parseCsv/quadFit`, including a
   `URL.createObjectURL` hook that captures the CSV blob. The prompt now says to
   reuse and extend it rather than build a driver, and names the one change needed:
   `open()` hardcodes `/simulation/${sim}` and only `?simdebug=1`, so it must take a
   path and a query string to reach `/simulation/facing-ramps?...&nosave=1`.
3. **It already drove this fixture — and the result was a red herring.** Sim #1557
   is titled "Sprite Facing — Ramp Pair". At the shipped 480 Hz the moving truck
   **stops dead at t ≈ 6.2 s, x = 23.34 m**, and the run folder has the full
   timestep sweep showing 60–120 Hz is clean. That is the Rapier resting-contact bug
   and it will reappear the moment it drives facing again. Rev 3 names it with
   yesterday's numbers so the agent recognizes its own measurement instead of
   re-chasing it.
4. **It found `Create from JSON` inserts every sim twice** (O1, 7 of 7 creates). So
   authoring facing variants that way would double-insert. Rev 3 forbids it and
   routes everything through Tweak JSON with saving off.

### Conventions rev 3 asks it to keep

Its own, unchanged: a dated run folder `runs/2026-12-06-facing/`, a subfolder per
test with numbered screenshots and a `result.json` of named assertions plus a
`consoleTail`, videos alongside, and a `FINDINGS.md` at the run root. Its numbered
**O-observations with Kind + Severity** from `OBSERVATIONS.md` are a good register,
so facing's F-IDs carry the matrix and O-numbers carry anything incidental.

### The deploy already has everything. Measured, not assumed.

Greped live 2026-12-06 (`/assets/index-D1NkJ3Qq.js`, 949 KB): the `facing-ramps`
route, `large_analog_clock_face` (so `NON_FLIPPING_SPRITES`, so `facing.ts`),
`mirrored`, `nosave` + "Save edits to the database", your simplified fixture
byte-for-byte, and "Sprite facing" in the code-split `AuthoringJson-DjzdfIfk.js`
chunk. **No deploy needed** — invariant #11 again: `bill_dev` is a CLI snapshot from
your working tree, so unpushed ≠ undeployed.

### Only if you want the headless half

`bill_dev` is 5 ahead of `origin/bill_dev`, and the five harness files live in the
local memory dir with hardcoded `/Users/williamchurch/...` imports. Moving them to
`scripts/facing/` with relative imports and pushing solves both at once — precedent
`scripts/rapier_resting_contact/` from `bf5427c`. Otherwise send the prompt with
`repo = none` and the agent will do Track 1 only and say so.

### One production limitation

The ⚠ Diagnostics badge is DEV-gated (`AdvancedDebugPanel.tsx:147`), so the seam bus
is invisible on the deployed site — though the agent's #1534 run shows
`checkFrictionSliderMasking` warnings arriving on the **console**, so bus messages
are reachable that way even when the badge is not. Every other flag
(`?simdebug=1`, `?nosave=1`, `?colliders=1`, `?forces=1`, `?loupe=1`) is ungated.

---

## Part 1 — The prompt

```text
Sprite-facing validation. You are evaluating a GIST feature against a test matrix
and writing a FINDINGS report — not improving the feature.

You have done the groundwork for this already: your 2026-12-05 run folder
`runs/2026-12-05-sim1557/` and `runs/2026-12-05-sim1557-collide/` drove this exact
scene (sim #1557, "Sprite Facing — Ramp Pair"), and `runs/2026-12-05-kinematics/`
has the toolkit. Read your own FINDINGS.md and klib.mjs before you start. Section 3
tells you which of your findings was a red herring and why.

=============================================================================
0. SURFACE, TOOLS, AND CONVENTIONS
=============================================================================

TARGET — the already-deployed app. There is nothing to build and no .env.local to
obtain:

  https://gist-bill-dev.vercel.app/simulation/facing-ramps?simdebug=1&nosave=1

Verified 2026-12-06 to contain the facing feature, the "Save edits to database"
toggle and the current fixture. The same scene also exists as a database sim at
/simulation/1557 if you want your old run's comparables; prefer the local route,
because it has no row to pollute.

TOOLS — extend klib.mjs, do not rewrite it. One change is needed: `open()`
hardcodes `/simulation/${sim}` and appends only `?simdebug=1`. Make it take a path
segment and a query string so it can reach
`/simulation/facing-ramps?simdebug=1&nosave=1&colliders=1`. Everything else
(`runFor`, `reset`, `setSlider`, the `csv` blob hook, `parseCsv`, `quadFit`) applies
unchanged. Keep the console capture — it is how you will read seam diagnostics (see
the note at the end of section 1).

OUTPUT — your usual shape, in a new run folder `runs/2026-12-06-facing/`:
  - one subfolder per test, named for the F-ID it covers (e.g. `F17-ramp-pair/`)
  - numbered screenshots (`1-...png`, `2-...png`), the video alongside
  - a `result.json` per subfolder: flat named assertions plus `consoleTail`
  - `FINDINGS.md` at the run root
Your #1557 FINDINGS.md and the kinematics OBSERVATIONS.md are the register to match:
measured-vs-expected tables, and numbered observations with Kind and Severity.
Here the F-IDs carry the matrix; use O-numbers only for incidental observations that
the matrix has no row for.

REPO — optional second track:
  repo      = <<< /path/to/gist, or the word `none` >>>
  harnesses = <<< /path/to/facing-harnesses or scripts/facing, or `none` >>>
If `none`, skip section 4's headless items (B, C, F-headless), say so in the report,
and do the browser work thoroughly instead. Do NOT clone from GitHub as a
substitute: the feature commit is unpushed, so a clone gives you a tree without the
feature and every test would pass against nothing. If you do have the repo, record
`npm run lint` and `npx tsc --noEmit` baselines BEFORE touching anything (the known
baseline is ~4 react-refresh warnings plus locale typing noise in
src/locales/da.ts), then re-run `verify.ts` (expect 47 passed, 0 failed),
`validate.ts` and `regress.ts` from the repo root.

=============================================================================
1. THE PROJECT INVARIANTS YOU NEED
=============================================================================

Load-bearing project rules, not preferences.

#1 NOTHING PARSES AT RUNTIME. src/schemas/simulation.ts is the Zod contract and the
   source of truth, but the front end never calls .parse() on any path — not local
   fixtures, not LLM output, not database loads. Every Zod default, preprocess and
   refinement executes on NO path. Consequence: a config authored to a shape the
   schema does not have RENDERS, and then crashes wherever a component first reaches
   into it. This fixture once shipped a flat `outputs` array (the real shape is a
   group, {title?, values[]}) plus a nonexistent `precision` field; it rendered, then
   crashed in OutputGroup on values.map. So when a Tweak JSON edit breaks something
   far from the field you touched, suspect shape before logic, and read the FIRST
   console error.

   All paths converge instead on the config-to-SI ingestion seam, whose pre-stage is
   `expandObjects`. It runs FIVE ordered passes: ramp expansion, bench expansion,
   container expansion, seatOn riders, then FACING. Facing is fifth on purpose —
   AFTER seating, to see the rider's seeded down-slope angle, and BEFORE the SI
   conversion, which turns {magnitude: 0, angle: theta} into {x: 0, y: 0} and
   destroys the angle.

#4 TWO ENGINES BEHIND ONE ADAPTER: Rapier (WASM, default) and Planck.js. Rapier
   PANICS on NaN input and one panic poisons the module-scoped wasm instance for the
   rest of the page, so the FIRST console error is the real one. Production traces
   are minified; the `?colliders=1` overlay will usually tell you more than a trace.
   Body sleep is disabled globally on purpose (a sleeping body's impulses flatten and
   empty the free-body diagram) — do not re-enable it, and do not change the timestep
   or solver iterations except as section 3 directs.

#7 NEVER trimesh on a dynamic body; concave outlines go through convex DECOMPOSITION
   into a compound. Planck silently truncates any part over 12 vertices and then
   hulls it — a wrong collider with no thrown error. MEASURE IT RIGHT: the metric is
   max vertex count per DECOMPOSED PART, never the raw outline. You have already seen
   this instrument working: your #1557 run read the truck as "7 parts" with vertex
   counts 11, 10, 3, 4 and wheels 8, 7, 7 off the `?colliders=1` overlay. That
   overlay is the primary instrument for every collider row below.

#8 Manifest colliders are authored in each SVG's TRUE, often non-square viewBox;
   each entry carries `view_box`, and the scaler maps per axis. `collider` can be
   null — consumers fall back to a rectangle.

#10 UNITS AND THE POLAR HAZARD. Canonical values are SI; polar {magnitude, angle} is
   a derived projection over canonical {x, y}, and velocity, acceleration and
   appliedForce each accept either form. ANY predicate that reaches into .x/.y
   upstream of normalization is a polar hazard, because a polar-authored value reads
   undefined there. This is the whole story of the feature you are testing.

#13 Every physics-affecting input joins the frame-cache key, or a changed setting
   silently replays stale frames.

#14 NET FORCE IS DERIVED, NEVER SUMMED: causes go into the engine, motion is measured
   back out, and component forces are read-only output checked against the derived
   net.

THE DIAGNOSTICS BUS, AND WHERE TO FIND IT. GIST has a seam diagnostics bus whose
amber badge is DEV-GATED, so it is INVISIBLE on the deployed site. But your own #1534
run captured `checkFrictionSliderMasking` warnings on the CONSOLE, so keep the
console hook and read the bus there. `facing.ts` itself emits nothing, but
`checkChapterSplit` and `checkOffCanvas` run immediately after the facing pass. Do
not read a quiet badge as a clean seam.

=============================================================================
2. THE FEATURE, AND THE BUG SIGNATURE THAT MATTERS MOST
=============================================================================

Every one of the ~246 library sprites is drawn facing +X (right), so an object with
leftward motion renders as if travelling backwards before the sim starts. The fix:
`resolveMirrored` is called ONCE per object at the facing pass; the result rides on
`mirrored` (derived, never authored) and is read by BOTH the sprite draw
(ctx.scale(-1,1)) and the collider build (mirrorX). Picture and physics cannot
disagree because there is ONE boolean rather than two mirrored artifacts.

The ladder, highest first:
  1. explicit `facing: "left" | "right"` pins it, against any motion
  2. a non-flipping opt-out set (arrow, alarm_clock, large_analog_clock_face) —
     a code-side Set, not a manifest field
  3. velocity
  4. appliedForce, then acceleration
  5. default: native right

THE BUG SIGNATURE. Rungs 3-5 read the heading through the angle's COSINE regardless
of magnitude. That is not defensive coding, it is the whole feature: the seat pass
seeds a directionless ramp rider with {magnitude: 0, angle: downSlope} — magnitude
ZERO, so every component form reads 0 while the ANGLE carries the only copy of the
direction. A `velocity.x` implementation therefore points BOTH ramp trucks right.
**"Both trucks face right" is the exact bug signature, and this fixture is built to
show it at a glance.** A left-high 30° ramp seeds −30° (cos > 0, faces right); a
right-high ramp seeds −150° — down AND left, NOT +150, which would be up-slope — so
cos < 0 and it faces left. GIST manufactures this polar case itself, so on ramp sims
it is guaranteed.

Facing resolves at t = 0 only, deliberately: a mid-run flip would change trajectories
as a function of runtime state (unrepresentable in the frame-cache key, #13) and would
inject unmodelled motion as the body reshaped itself (#14).

The mirror is free where it matters. Reflection is an isometry, so area and rotational
inertia are exact and vertex counts are preserved (#7's 12-vertex census stays clean),
and the AABB is mirror-invariant, so bounding-box seating and the off-canvas check are
untouched. What DOES move is the collider centroid, to the other side of the body
origin.

=============================================================================
3. THE RED HERRING YOU ALREADY FOUND — read before you measure anything
=============================================================================

Your #1557 run concluded that the moving truck "stops dead about 22 m short of the
parked truck" at t ≈ 6.2 s, x = 23.34 m, with real velocity losses in discrete jolts,
and that your timestep sweep gave 60 Hz → 38.34 m, 120 Hz → 38.38 m, 480 Hz (the
shipped default) → 23.34 m. You inferred the 7-part collider was catching on the
floor.

That measurement was right and that inference was wrong, and the project has since
falsified it with a 173-sprite census: part count predicts nothing, and 19 of 32
SINGLE convex colliders degrade too (`feather` is one convex polygon and stops dead).
The real cause is Rapier's contact solver at the shipped substep defaults — a
cross-engine DYNAMICS divergence, not a collider-shape problem. Planck is clean on
all of it. The knobs are non-monotonic, so neither is a quality dial: at 480 Hz,
solver iterations 1–2 are clean and 3+ break, worst at the shipped 8, and equal
substep products disagree wildly (60×64 → 38.49 m, 480×8 → 5.64 m).

What this means for you now:
  - **The trucks WILL stall again.** It is a known OPEN bug with its own evidence
    dossier. Do not re-chase it, do not file it as a facing defect, and do not read a
    stalled truck as a failed facing test.
  - **Facing is a t = 0 property**, so take your facing readings AT t = 0 and in the
    first moments, where the stall cannot reach them.
  - If you need motion for a row (F35 especially), **drop the timestep to 60 or
    120 Hz in the debug panel** — your own sweep shows those are clean — and SAY in
    the report that you did, because the timestep is in the frame-cache key and is a
    deliberate deviation from the shipped default.
  - One more trap from the same family: the seat pass seats riders by BOUNDING BOX,
    not by collider, so a seated sprite can start up to ~0.5 m above the floor and
    bounce at the default restitution. That is a known contributing cause of the
    stall, and also expected behavior — not a facing bug.

=============================================================================
4. THE WORK
=============================================================================

The matrix is F1-F38 in Notes_on_Facing_Refactor.md, with a measured coverage column
(checked = already asserted by the headless verify.ts, empty = not covered, warning =
covered-but-wrong). If Bill has not pasted it with this prompt, ask for it — you need
the row text. Keep the F-IDs exactly as they are: they are the shared vocabulary and
are not yours to renumber.

(A) HOW TO VARY THE FIXTURE — read before writing any test.
    The fixture holds exactly two ramps and two trucks, and NOT ONE `facing` field:
    every object resolves through `auto`. THIS IS DELIBERATE (Bill, 2026-12-06) — he
    simplified it to get a minimal start to the testing process. It is not a gap to
    fill with more fixtures.

    Vary it IN PLACE: debug panel via ?simdebug=1, Tweak JSON, "Save edits to
    database" OFF. The edit applies live, physics re-precomputes, no row is written,
    the URL does not move, and a reload discards it. You verified that toggle's
    behavior yourself in `runs/2026-12-06-nosave/` — both the checkbox and the
    ?nosave=1 paths, URL unchanged, title reverting after reload.

    *** Two hard consequences. (1) WITHOUT ?nosave=1, your first edit mints a new
    database row and NAVIGATES you off the fixture route — the local route has no row
    of its own to edit. (2) Do NOT use Create from JSON to author variants: your own
    O1 found it inserts every sim twice, 7 of 7 creates. Tweak JSON with saving off is
    the only authoring path for this run. ***

    Each ladder rung is a one-field edit to a four-object config, readable straight off
    the picture: add `facing: "left"` to a truck; flip a ramp's `highSide`; swap a
    truck's sprite for `arrow` to test the opt-out; give a truck a cartesian
    `velocity: {x: -6, y: 0}`; author velocity polar instead.

(B) COLLIDER MIRROR CENSUS (F24-F28). Two ways in, and do whichever you can.
    In the BROWSER: `?colliders=1` prints parts and per-part vertex counts, which is
    exactly the #7 metric. For each sprite you test, capture mirrored and unmirrored
    and compare part count and vertex counts per part — they must be IDENTICAL, and
    the outline must still track the artwork.
    With the REPO: run the mirror across EVERY entry in
    public/renderables/manifest.json, asserting per entry that vertex count per
    decomposed part and part count are preserved, total area is preserved, AABB width
    and height are preserved, and centroid x is negated. Report failures by name and
    collider class (circle, rectangle, polygon, off-center box, null), with the class
    totals you measured rather than quoting the matrix's counts back.

(C) SIGNED WINDING (F33/F27) — repo only, and MEASURE, DO NOT FIX. The headless
    harness compares areas with Math.abs, so winding is unasserted. An existing
    finding says `corners.reverse()` in src/physics/shapeHelpers.ts (claim in the
    comment at 153-155, the reverse itself at 164) is wrong and its comment asserts
    the opposite of what it does: unmirrored gives signed area +1.5 (CCW), mirrored
    −1.5 (CW). Confirm or refute across the off-center box colliders, and confirm it
    is harmless in effect — Rapier calls convexHull and Planck's `_set` gift-wraps a
    hull, so both are winding-agnostic. Fixing it is DELIBERATELY DEFERRED so a drive
    regression can never be confused with a winding change.

(D) CONTAINERS (open finding). Container objects get a derived sprite and reach the
    same collider path; nobody has checked what mirroring does to a synthesized
    open-container compound. Author one into the fixture through Tweak JSON, read it
    with ?colliders=1, and either produce a matrix row or recommend an explicit
    exclusion.

(E) SURFACES CAN BE MIRRORED (F38, open finding). Ramps and benches register
    themselves as runtime manifest entries (`ramp-<id>`, `bench-<id>`), so surfaces
    flow through both the facing resolution and the collider mirror. Under `auto` they
    are safe — static, no motion signal. But `facing` is schema-legal on ANY object,
    so an authored `facing: "left"` on a RAMP should flip the incline while its riders
    are still posed from the authored `highSide`. Easy to drive: add
    `"facing": "left"` to `left_ramp` through Tweak JSON, photograph it with
    ?colliders=1, and quantify the desync. DO NOT land a guard — schema refinement,
    seam diagnostic, or nothing is Bill's call.

(F) SEATING ASYMMETRY (F20-F23). The seat pass declines to seed velocity on a flat
    surface — "nothing to aim along on a flat surface" — so a RAMP rider gets its
    facing for free and a BENCH or GROUND rider never does. "Seated at rest" therefore
    behaves differently across two of the three seatOn families. Defensible, but
    undeclared and untested. Assert the CURRENT behavior exactly as it is for all
    three families plus airborne, so the pending decision has a measured baseline. Add
    a bench and a `seatOn: "ground"` truck through Tweak JSON.

(G) THE BROWSER-ONLY ROWS: F35, F36, F37.
    - F35, no mid-run re-evaluation: a body that reverses direction mid-run must NOT
      flip. Your pixel-tracking-every-0.1-s approach from #1557 is the right
      instrument. Drop the timestep to 60-120 Hz first (section 3) so the reversal
      actually happens, and capture frames across it.
    - F36, body rebuilds when `mirrored` flips: edit `facing` through Tweak JSON and
      confirm the COLLIDER changed, not just the sprite — ?colliders=1 is how you see
      it, and the console's `[sim] initial t=0.000 bodies=N` line tells you whether
      bodies were re-created. Note that this in-place edit path is new and already
      exposed three latent defects on its first drive; if you trip a fourth, file it
      as an in-place-edit finding, SEPARATELY from facing.
    - F37, Planck parity: set `environment.physicsEngine: "planck"` through Tweak JSON and
      re-drive a mirrored collider — you already have the Rapier/Planck frame
      comparison machinery from #1559. Compare the t = 0 pose and the collider
      geometry. Do NOT compare long-run trajectories; section 3's divergence would
      swamp the signal.

=============================================================================
5. HARD RULES
=============================================================================

1. ALWAYS carry ?nosave=1, or confirm the checkbox is OFF before your first edit.
   With it ON — the shipped default — every edit inserts a row into the real shared
   database and navigates to it. An exhaustive pass with saving on leaves hundreds of
   junk rows in a database other people use. This is the one rule with consequences
   outside your sandbox.
2. Do not use Create from JSON (double-inserts, your O1). Tweak JSON only.
3. EVALUATE, DO NOT FIX. If you find something that makes the feature
   non-functional, STOP and report before editing any source.
4. If you have the repo: do not touch src/schemas/simulation.ts,
   modal_functions/gist_instructions.py or modal_functions/simulation_schema.json. Any
   LLM-authorable capability moves in THREE places together (Zod schema, LLM prompt,
   docs/renderers); all three already landed for facing, and a lone edit breaks the
   coupling. The JSON schema is GENERATED — never hand-edit it.
5. Do not fix `corners.reverse()` (4C). Deliberately deferred.
6. Do not re-enable body sleep. Timestep and solver iterations may be changed for a
   measurement, but say so and say why (section 3).
7. Do not commit, push, or deploy ANYTHING. Deployment is a CLI snapshot from Bill's
   working tree; only Bill ships.
8. Report only what you measured, naming the URL, the JSON edit, or the command that
   produced it. If you did not run a row, mark it uncovered. A confident pass on an
   unrun row is worse than an honest gap, because it ends the inquiry.
9. When something fails, give the inputs and the actual output. Do not theorize past
   your evidence, and do not bundle a diagnosis with a fix. Section 3 is what that
   failure mode costs.

=============================================================================
6. THE REPORT
=============================================================================

`FINDINGS.md` at the root of `runs/2026-12-06-facing/`, in your usual register:

1. Header line as you always write it — date, driver, viewport — plus the deployed
   bundle hash you tested against (read it from the page's script tag) and the debug
   panel defaults you found (engine, timestep, solver iterations, air resistance).
2. The F1-F38 table, coverage column re-marked from your measurements, with a
   one-line evidence note on every row you changed, pointing at the subfolder and
   screenshot that proves it. Same IDs, same order.
3. Defects, worst first: what it is, the exact URL and the exact JSON edit to
   reproduce it, the evidence, and whether facing CAUSED it or it is pre-existing.
   That distinction matters more than the count.
4. The four open questions from Notes_on_Facing_Refactor.md, each with what your
   measurements say. A recommendation is welcome; the decisions are Bill's — the
   bench/ground seeding rule, a benchmark ID for the fixture, and whether to guard
   surfaces against an authored `facing`.
5. What you could not test, and why — including anything the DEV-gated badge hid.
6. Any O-numbered incidental observations, Kind and Severity, as in your kinematics
   run.

Name screenshots after the F-ID they belong to and reference them from the table.
Write for someone who has not seen your session.
```
