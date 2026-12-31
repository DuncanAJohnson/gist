# Notes on the Ramps & Tracks Refactor

This is the environment-shapes doc the expanded generator charter promised
(Notes_on_Concave_Colliders_Refactor.md, Findings 2026-07-10, decision 5:
the generator becomes a tool for "custom compound shapes AND
environment/background shapes … opens its own doc when that work starts").
That work starts here, with the **ramp generator**.

## Background

**Curriculum drivers (Bill, 2026-08-05).** A ramp/inclined-plane generator
serves five threads at once:

1. **1D accelerated motion in a rotated coordinate system** — constant-a
   kinematics along the incline; first named customer of the parked
   rotated-basis door in vector-component decomposition (the schema describe
   string already says "a rotated basis (incline plane) is not yet
   supported").
2. **2D motion** — ramp-to-launch handoffs (incline → projectile).
3. **Newton's laws** — net force on a body on an incline; the FBD workstream's
   normal + friction forces (Goal-1 steps 3+5) get their canonical stage here.
4. **Friction** — breakaway at `tan θ = µ_s`, sliding at
   `a = g(sin θ − µ cos θ)`; the needed substrate for future static/kinetic-µ
   work (PHYSICS_SHAPES.md S0.1, S0.4).
5. **Work & energy** — GPE→KE conversion, `v = √(2gΔh)`, work along the
   surface (energy-chapter openers; precursor to Rung 1's S1.0/S1.3).

**Ramps vs tracks — the scoping line.** A straight incline needs no joints,
no chains, no curvature: it is one static convex triangle. The **track
generator** (rolling hills, coasters, loops — Rung 1) needs polyline/chain
surfaces, ghost-vertex handling, energy-drift measurement, and eventually the
contact-vs-path-constraint decision (PHYSICS_SHAPES.md Rung 1 shared-topic
box; J7). Tracks are a SEPARATE future slice; this doc holds the seat for it
but everything below is straight-incline scope.

## Recommended approach

A parametric factory, `makeRamp` in [src/lib/ramp.ts](src/lib/ramp.ts),
mirroring `makeOpenContainer`'s contract exactly: synthesize BOTH manifest
halves (flat-fill SVG sprite + `type:"polygon"` collider in the sprite's own
viewBox coordinates) from one right-triangle outline, register session-side
via `registerImportedRenderable`, return `{ object, dims }` where the object
fragment drops straight into a sim's `objects` array. The collider spans the
FULL viewBox, so the width × height box IS the physical extent and grounded
seating is exact (`centerY = groundLevel + rise/2`). The triangle is convex:
`decomposePolygonShape` returns a single 3-vertex part — trivially under
Planck's 12-vertex cap.

Plus `seatOnRamp(ramp, s, objHeight)` — the incline case of the
twice-recorded "seat this object on that surface" placement-helper seed
(concave note Findings 2026-07-10 decision 4 "generalizes to angled ramps";
2026-07-19 `container.angle` wishlist entry). It returns the flush pose
`{x, y, angle}` for a body resting `s` config-units down-slope from the
crest, offsetting the center by `objHeight/2` along the outward surface
normal and tilting to the signed surface angle. Works for boxes (face flush)
and circles (`objHeight/2` = radius) alike. Authors never hand-solve
trigonometry for a start pose again.

## Schema additions

**NONE in v1 — deliberately** (three-places rule: a capability in code but
not schema+prompt is "not landed", and that is the intended state). The
JSON-authoring slice is phase R3 below and mirrors container Phase 4: an
optional `ramp` field on ObjectConfig expanded at the ingestion seam
alongside `containerExpansion.ts`.

## Implementation touchpoints (v1, built 2026-08-05)

- [src/lib/ramp.ts](src/lib/ramp.ts) — `makeRamp` + `seatOnRamp`.
- [src/simulations/RampSlideSimulation.tsx](src/simulations/RampSlideSimulation.tsx)
  → `/simulation/ramp-slide` — S0.1 box on 30° incline, µ = 0.25 both
  surfaces; `a = g(sinθ − µcosθ) ≈ 2.78 m/s²` read off the speed graph.
- [src/simulations/RampEnergySimulation.tsx](src/simulations/RampEnergySimulation.tsx)
  → `/simulation/ramp-energy` — frictionless 35° incline, high side RIGHT
  (exercises the mirrored geometry), GPE→KE, foot speed `√(2gΔh) ≈ 5.9 m/s`.
- [src/App.tsx](src/App.tsx) — two routes.

## Phased rollout

> Status as of 2026-08-06 (see dated Findings for the full chronology):

- **R1 — factory + exhibits — 🟢 SHIPPED 2026-08-05** (headless-verified;
  first-drive name-collision bug fixed same day).
- **R2 — drive gate — 🟢 PASSED 2026-08-06** (folded into SO-B: drag-snap,
  resize re-seat, clamp; Bill).
- **R3 — JSON `ramp` + `seatOn` + ramp-dimension sliders — 🟡 LANDED in
  code 2026-08-06, deploy gate pending.** Three places moved together
  (schema + regenerated JSON schema + prompt pipeline + docs); seam =
  `objectExpansion.ts` (ramps → containers → seatOn riders + slider
  param-overrides). Gate rounds 1–2 passed via `modal serve` (velocity
  seeding + friction accessor fixes in round 1); ramp-dimension sliders +
  velocity-rides-the-ramp confirmed on local drive; round 3 serve-tested
  2026-08-06 evening (tilt-until-slip validated to ~1%; steepness remix
  exercised — surfaced the Max-rule masking finding, handled via the
  seat-friction-masked diagnostic, prompt HELD). 🟢 **SHIPPED 2026-08-06**
  — Bill ran `modal deploy` (working tree = final round-3 state); future
  dev drives are the ongoing validation surface (issues found there come
  back here as findings).
- **R4 — rotated-basis + FBD convergence.** Incline components (vₓ′/v_y′
  along/normal to surface) through the parked rotated-basis door; normal +
  friction force arrows once FBD steps 3+5 land — the incline is their
  canonical demo and the closure-gate stress test.
- **R5 — tracks.** Own workstream, likely its own doc section or file;
  chains/polylines on STATIC bodies (invariant #7 forbids them on dynamic
  bodies only), energy-drift harness first (PHYSICS_SHAPES Rung 1 box).
- **R6 — `bench` (flat lane / table / ledge) — 🟡 SCOPED 2026-09-15 (Bill),
  sequenced AHEAD of R4, R5 and wishlist §1 relative positioning.** The flat
  sibling of `ramp` and the THIRD `seatOn` target (ground · ramp · bench).
  Decisions BN1–BN8 + phasing BN-A…BN-D in Findings 2026-09-15. Eval bench:
  **B23** (PROPOSED). Evidence: sims #1474–1486.
  **BN-A BUILT + headless-verified 2026-09-15** (same session as scoping) —
  see the Findings entry; pending the BN-B drive gate (Bill).

## Design rationale (v1 decisions)

1. **Static, axis-aligned geometry — the angle lives in the triangle, not in
   body rotation.** The ramp body never rotates; the incline angle is baked
   into the synthesized outline. No seating arithmetic against a rotated
   rectangle, no rotated-collider edge cases. `isStatic: true` in the
   returned fragment (a future dynamic-wedge sim can override the field, but
   that's a two-body problem for a later curriculum slice).
2. **Parameterization: any two of `{angle, rise, run, slopeLength}`.**
   Teaching-natural — energy problems speak in rise (mgh), kinematics in
   slope length (d = L), geometry in rise-over-run. Angle is authored in
   DEGREES (the authoring-surface convention; env angleUnit default).
   Documented derivation priority; over-specified inputs warn when
   inconsistent (derived wins).
3. **Diorama-scoped angle clamp [5°, 80°]** (angle-authored path): below ~5°
   the triangle is a degenerate sliver, above ~80° it's a wall. Warn +
   clamp, mirroring the container wall-thickness clamp. The rise+run path
   warns without clamping (authored geometry is kept literally).
4. **Ramp friction defaults to 0** — the phantom-friction lesson, applied
   forward: both engines run the Max coefficient-combine rule, so static
   geometry with a nonzero default would silently out-friction every
   slipperier payload (the Phase-1 walls bug, avoided by construction).
   Recommended authoring: set the SAME µ on ramp and payload.
5. **Grounded-only in v1.** `centerY = groundLevel + rise/2`, always seated.
   A floating ramp isn't a curriculum object; no `mode` param until a sim
   needs one.
6. **`highSide: 'left' | 'right'`** with 'left' default (crest left, payload
   slides toward +x — reading direction). The mirrored case is real code
   (different outline, signed surface angle) and is exercised by the
   ramp-energy exhibit and the harness.
7. **`dims.surfaceAngle` is SIGNED RADIANS** — drop-in for raw
   `ObjectConfig.angle` (which is radians while factory `angle` is degrees;
   a known wrinkle inherited from the schema, noted in the API docs).
8. **Gist-staged, three places untouched** — same staging discipline as
   container v1.

## Out of scope (v1)

- Curved/multi-segment surfaces (tracks — R5).
- Dynamic wedges (block-on-sliding-wedge two-body problems).
- Flat crest platform / run-out ledge on the ramp itself (compose with a
  plain static box meanwhile). **2026-09-15: partly subsumed by R6 `bench`** —
  a ramp whose foot meets a bench's edge (or a bench whose edge feeds a ramp)
  is a composition of two synthesized static surfaces, no ramp-side ledge
  param needed.
- A friction slider — `controls[]` property paths cover kinematics only;
  a `friction` control is a separate controls-surface decision.
- ~~A live `ramp.angle` control~~ **BUILT same day** — see the
  "ramp-dimension sliders" findings entry below. (The physics note stands:
  stick/slide is fully emergent from the engines' Coulomb-cone solve — GIST
  scripts nothing; engines model a single µ (µs = µk), so the threshold
  measures one number and near-threshold behavior creeps rather than
  snaps.)
- Static vs kinetic µ split — engines carry a single friction coefficient;
  the split is its own future workstream (the ramp is its substrate).

## Open questions

- ✅ **Generalized seating — `seatOn: "<any object id>"` (raised 2026-08-14) —
  DISCUSSED AND MOVED OUT the same day. SUPERSEDED by "Object-to-object relative
  positioning," `GIST_Physics_Wishlist.md` §1.** The lead-off discussion
  happened; its outcome was that the idea does not belong to this workstream.
  Stacking promoted it, but the general case is *any* t = 0 pose expressed
  relative to another object — a rack of billiard balls, three rocks whose
  bottoms start level for a Galileo drop, two bodies whose centers of mass sit
  on one line for a top-down 1D collision, "two carts 3 m apart." Only the first
  of those is seating at all, and three of them derive ONE axis while leaving
  the other authored, which `seatOn` cannot express. Bill also invited a rename
  (`seatOn` implies support-contact). **All five design questions raised here
  migrated intact to the wishlist entry** — start-pose-vs-constraint, which
  surface for an irregular collider, ordering/chains/cycles, the collider-inset
  and initial-overlap hazard, and the field name — where they are joined by the
  ones the wider framing raised. Ramps keep `seatOn: "<ramp id>"` as shipped
  sugar regardless: it derives an ANGLE, which no alignment relation does.
- **Pair-friction disclosure shipped 2026-08-26 (bears on the held
  friction-representation question, T11).** ⇧-click info boxes
  (`InfoBoxes.tsx`, gesture in `EditOverlay.tsx`) show any two targets'
  µ / e and the pair's EFFECTIVE contact values under the max rule, naming
  which body governs — walls included (zero material). The hold is NOT
  resolved by this; it is made observable, which is the precondition. See
  `Notes_on_Applied_Forces_Refactor.md` Findings 2026-08-26.
- **Angle units at the JSON seam (R3).** The factory takes degrees; raw
  `ObjectConfig.angle` is radians; env `angleUnit` exists. When the `ramp`
  field lands, should its angle respect `angleUnit` (unit-preservation
  invariant #10 pull) or stay fixed-degrees like the rest of the authoring
  surface? Decide at R3 scoping.
- **Seating payloads from JSON.** `seatOnRamp` is TSX-only; a JSON-authored
  sim can't compute a flush pose. Options at R3: a `seatOn: <rampId>` +
  `s` param on payload objects (the placement-helper seed grown to a schema
  affordance), or leave JSON payloads to author x/y/angle directly. The
  slope-following `grounded` regime (concave note 2026-07-19 entry) is the
  same design space — decide them together.
- **Ramp + container composition** (wagon rolls down ramp into…): nothing
  blocks it today in TSX; worth a composed exhibit before R3 to catch
  interaction surprises.
- **How GIST represents friction to users and the LLM (HELD, Bill
  2026-08-06).** µ is physically a property of a surface PAIR; the engines
  fake it with per-body coefficients + the Max combine rule, and the
  authoring surface inherits that fiction — the remix drive showed the LLM
  reaching for "more friction" by raising the SURFACE's µ (0.6) over a
  slider-governed rider (0.4), silently deadening the slider below 0.6.
  Deliberately NOT patching the prompt further: the fix is a representation
  decision (pair-friction authoring? one-owner convention enforced at the
  seam? surface-µ read-only?) that belongs with the future static/kinetic
  pair-friction workstream. Interim: the `seat-friction-masked` diagnostic
  (below) makes the masking visible whenever it occurs.

  **UPDATE 2026-08-09 — hold RE-AFFIRMED, scope narrowed, instrument
  broadened, and the FORCING FUNCTION now named** (applied-forces session,
  item #5; full lay-out in `Notes_on_Applied_Forces_Refactor.md` Findings
  2026-08-09 item #5).
  - **Scope is narrower than it read.** Walls are created at friction 0 on
    BOTH engines (Rapier explicitly; Planck via `material.friction ?? 0`),
    and an unauthored object also gets 0 (`ObjectRenderer.tsx:44`
    destructuring default). Since both engines combine as Max,
    `max(0, mover's µ) = mover's µ` — **the one-owner convention is already
    the de-facto default.** The bug REQUIRES someone to author µ on another
    body. B5 (crate on a floor, friction switch) therefore needs no
    representation decision to be built.
  - **Instrument broadened (Bill's call): `checkFrictionSliderMasking`
    SHIPPED** (`objectExpansion.ts`, called from JsonSimulation inside the
    bus-cleared window). Fires `friction-slider-masked:<targetObj>` when a
    friction slider's target is out-µ'd by **ANY other object in the sim —
    explicitly not just static ones.** Bill's rationale: we cannot know at
    config time which bodies will touch, and guessing from geometry would be
    a contact inference the seam has no business making; the rule this
    encodes is a dev-facing EXPECTATION — *while exploring forces, the
    friction slider's value should be the operative µ for all object
    interactions in the scene.* The broad net deliberately sets the stage for
    the pair-friction discussion rather than pre-empting it. Distinguishes
    "dead from min to X" from "does NOTHING anywhere in its range"
    (µ ≥ slider max). This SUPERSEDES `seat-friction-masked` in coverage —
    that one only ever saw the declared seatOn pair — but both stay: seatOn
    is a real contact and reports the delta.
  - **FORCING FUNCTION (this is the part to schedule against): the
    representation question must be RESOLVED before G6-with-friction ships.**
    `PHYSICS_GRAPHS.md` G6 asserts *"E_total decays and the deficit equals
    work done by friction"* — a QUANTITATIVE claim the student checks against
    µ·N·d. If contact µ isn't the µ on the slider, that arithmetic simply
    fails, and G6 is flagged ⭐ the single most curriculum-central graph for
    ages 10–18. The subtler half: G6's dual duty as a SOLVER-DRIFT diagnostic
    on frictionless scenes assumes you can be certain a scene IS frictionless
    — under Max masking, authoring µ = 0 on the mover doesn't guarantee it,
    so numerical drift and unintended friction become indistinguishable.
    FBD step 5 (analytical friction needs a defensible contact µ) is the
    second forcing function; they should be resolved together.

  **UPDATE 2026-12-04 — hold CONTINUED (Bill), and the question gets its real
  shape: WHICH SIDE IS THE VARIABLE is a per-LAB choice, not a convention we
  can pick once.** Third instance logged (v3 BYO-LLM tilt-until-slip: board
  µ 0.45, roughness slider on the block over [0.05, 0.8] — dead across more
  than half its travel; `checkFrictionSliderMasking` caught it). Bill's
  instruction is explicit: **stay as we are** — the bus warns, we keep logging
  the instances that drive the decision, and we do NOT patch the prompt or the
  seam in the meantime.

  What this instance adds is the framing the earlier entries were missing. The
  one-owner convention ("author the surface at 0, put µ on the rider") is not
  neutral: it silently decides which side of the contact the LESSON is about,
  and the two canonical school labs want OPPOSITE sides.

  - **Vary the RIDER.** The sneaker-grip lab: one ramp, a set of shoes, which
    one grips best. Ramp surface is constant and relatively low µ; the shoe is
    the independent variable. One-owner fits perfectly — surface 0, slider on
    the rider.
  - **Vary the SURFACE.** The same sneaker on plywood, linoleum, concrete,
    compressed snow, ice. Now the surface is the independent variable and the
    rider is constant — and one-owner is exactly backwards: the author must put
    µ 0 on the shoe (physically absurd as a description of a shoe) to let a
    surface slider govern, and any µ left on the shoe deadens the bottom of
    that slider.

  Both are real, both are µ-max contacts, and the engines' per-body
  coefficients cannot say which one the author meant. So the open options list
  gains a fourth: alongside pair-friction authoring, a seam-enforced one-owner
  convention, and read-only surface µ, there is **declaring the variable** —
  the author names which side of the contact the slider owns (or the slider's
  `targetObj` already says it) and the seam zeroes the other half, instead of
  warning that it is masked. That turns `checkFrictionSliderMasking` from a
  complaint into a derivation, and it works for both labs without asking the
  teacher to understand the max rule at all.

  Noted, not decided. The forcing function is unchanged (resolve before
  G6-with-friction ships), and the instance register is now:
  remix drive 2026-08-06 (surface out-µ'd a slider-governed rider) ·
  BYO v3 2026-12-04 (board out-µ'd the lesson's own slider).

## Findings 2026-08-05 — v1 BUILT + headless-verified (factory, seat helper, two exhibits); pending Bill's drive (R2)

Scoped and built same-day, container-v1 style. All numbers from the tsx
harness (Planck-only; Rapier is drive-verified per adapter practice):

- **Geometry/seating:** all four param-pair resolutions agree; grounded
  seating exact; `seatOnRamp` pose matches hand trig to 1e-3 on both
  left-high and mirrored ramps.
- **Collider chain (the real runtime path):** registered manifest item →
  `scaleManifestColliderToShape` (per-entry viewBox) → `decomposePolygonShape`
  → ONE convex 3-vertex part. Over-cap guard silent, as constructed.
- **Planck dynamics, adapter-driven at 1/240 s:** frictionless 30° slide
  measured `a = 4.900` vs `g sinθ = 4.900`; µ = 0.25 measured `2.778` vs
  `2.778`; µ = 0.7 > tan 30° holds statically (|v| < 1e-4 after 1 s — Box2D's
  single-µ friction supports the stick regime); mirrored ramp slides −x at
  the same magnitudes; the block never penetrates the surface (normal-offset
  monitored every step).
- **Harness gotcha worth recording:** first run seemed to show a ~2 m/s²
  acceleration deficit — it was the HARNESS mis-reading the registered
  entry's `viewBox` (an `{width, height}` object, not an array), which sent
  `scaleManifestColliderToShape` to its 64×64 default and built an 18.4°
  mega-ramp. The measured `g sin(18.4°) = 3.10` matched the "wrong" value
  exactly — the physics was perfect on the wrong slope. Diagnostic pattern
  to remember: an incline behaving like a shallower incline means the
  collider scale, not the solver.
- **Three-places status:** schema ✅ untouched by design, prompt ✅ untouched
  by design, docs ✅ this file + RefactorRoadmap node. PHYSICS_SHAPES S0.1
  stays unchecked until the R2 drive passes.

### Findings 2026-08-05 (later) — first drive: cross-sim renderable name collision found + FIXED; stale-seat observation seeds the "pairing" design

**Bug (Bill's drive, screenshot evidence): ramp-slide rendered MIRRORED
(crest right, box floating mid-air, tilt "wrong"); ramp-energy perfect.**
Root cause was not coordinate spaces — it was a **renderable name
collision**: both exhibit sims called `makeRamp({ id: 'ramp' })` at module
scope, both modules are eagerly imported by `App.tsx`, so both registered
the name `ramp-ramp` at startup and the LATER import (ramp-energy) won —
the documented last-registration-wins semantic of
`registerImportedRenderable`. Ramp-slide then looked up the energy ramp's
high-side-RIGHT outline (sprite AND collider) stretched into its own
4.33×2.5 box; the box's seat pose (computed from the correct module-local
`dims`) hung over the mirrored collider and fell, tumbling. Everything in
the screenshot is that one cause; the seating math itself was right.
**Fix:** unique ids (`slideRamp`, `energyRamp`).

**Standing gotcha (applies to makeOpenContainer too):** module-level factory
calls in statically-imported TSX sims share ONE session-global renderable
namespace (`ramp-<id>` / `container-<id>`). Factory ids must be unique
ACROSS sims, not just within one. The container exhibits obeyed this by
accident (cup/box/wagon). The harness missed it because it used unique ids
per call — a same-name two-sim case is now a known hole in headless
coverage. Note: the JSON `container` path does NOT share this exposure the
same way (expansion runs per-mount, one sim at a time, and re-registers on
signature change); it is specifically the import-time TSX pattern.

**Second drive observation (expected, but it names the next design): the
seat pose is a one-shot config value.** Bill drag-stretched the energy ramp
longer → the seated ball was left embedded in the new geometry (screenshot
3). `seatOnRamp` output is baked x/y/angle; nothing re-derives it when the
ramp changes. This is the concrete motivation for the **pairing / `seatOn`**
design (Bill, same session): a declared object↔surface relation where y and
angle become DERIVED from authored x at expansion time — see the R3 open
question, now upgraded to a scoped design discussion.

### Findings 2026-08-05 (later still) — `seatOn` slice SCOPED (Bill's GO after the pairing discussion)

**The ratified frame (Bill):** `seatOn` is a **start-pose / edit-time
relation** — that scoping line is what earned the name. Friction pairing
(µ defined per surface PAIR — the physically honest model; engines' per-body
coefficient + combine rule is the fake) and joint pairing are **runtime-
persistent relations**: a different family, explicitly NOT built here. When
the second runtime-pair customer lands (J1 or pair-friction), that is the
moment to decide whether a general relations section subsumes `seatOn`.
Bill's pairing framing was always aimed at R3 (JSON authoring) — R1's
`seatOnRamp` TSX export stays as the primitive the seam calls internally.

**Decisions (SO1–SO7):**

1. **SO1 — Name + semantics.** `seatOn`, start-pose/edit-time only. At
   t > 0 physics is untouched — departure from the surface stays emergent
   contact physics (the Rung-1 lesson). No per-frame enforcement, ever.
2. **SO2 — Authoring shape.** On the RIDER object: `seatOn: "<rampId>"`
   (string, v1). The rider authors `x` only; `y` and `angle` are DERIVED.
   Authored `y`/`angle` alongside `seatOn` → derived-wins + diagnostics-bus
   entry (container `derived-wins` precedent). Velocity stays authored and
   world-frame (a "speed along slope" convenience is out of scope; noted).
   Door open to an object form `seatOn: {surface, …}` if params accrue.
3. **SO3 — Derivation timing.** At the expansion seam, on EVERY
   re-expansion (live config-state truth semantic, same family as the
   diagnostics bus). Two-pass ordering: surface objects (`ramp`, and
   `container` as today) expand first, riders seat second. Drag-snap falls
   out for free: the editor persists the dragged `x`, re-expansion
   re-derives `y`/`angle` — no snap logic in the editor. Ramp resize
   re-seats riders (kills the screenshot-3 class).
4. **SO4 — Off-span policy.** Seat x clamps into the surface span
   [crest.x, foot.x] + diagnostics-bus entry. Dragging past the foot parks
   the rider at the edge; removing `seatOn` frees it.
5. **SO5 — Seatable surfaces, v1.** Ramp objects only. Generalizing to
   arbitrary polygon tops / sloped ground is the slope-following +
   env-shapes future (same design space as the container 2026-07-19
   wishlist entry; decide together).
6. **SO6 — Seam architecture.** One expansion entry point orchestrating
   ordered passes (containers → ramps → seatOn riders → completeness
   check), generalizing `containerExpansion.ts`'s pattern (per-id signature
   cache, defensive drops, bus warnings) rather than a second parallel
   seam. Implementation naming (extend vs. new `objectExpansion.ts`)
   decided in-build.
7. **SO7 — Dangling references.** `seatOn` naming an unknown/renamed id →
   diagnostics-bus entry, rider passes through un-seated (authored y or
   drop-if-incomplete per existing rules). Interacts with the objectIdGuard
   rename backstop: a runtime-renamed duplicate id can orphan a `seatOn`
   ref — the bus entry is the surface for that, not silent failure.

**Phasing:**

- **SO-A — seam mechanics, gist-staged.** `ramp` + `seatOn` fields expanded
  at the seam; LOCAL JSON sims only (asLocalSimConfig casts — no runtime
  Zod, so local sims can carry the fields with schema/prompt untouched).
  Convert the two exhibits to JSON-authored living exhibits (CupCatch
  precedent). Headless: two-pass ordering, clamp, dangling-ref, cache.
- **SO-B — drive gate (Bill).** Drag-snap feel on both exhibits: drag the
  rider (x moves, snaps flush), resize the ramp (rider re-seats), drag past
  the foot (clamps + badge). Plus the outstanding R2 re-drive of ramp-slide
  post-collision-fix — one drive session covers both.
- **SO-C — three-places landing.** Schema (`ramp` on ObjectConfig +
  `seatOn`) + `generate:schema` + prompt teaching + docs, CC5-style gate
  (modal serve generate/remix, deploy, prod validation). Open question
  carried to SO-C scoping: `ramp.angle` units in JSON (fixed degrees vs
  `angleUnit`, invariant #10 pull).

### Findings 2026-08-05 (session close) — SO-A BUILT + headless-verified; exhibits converted to JSON living exhibits; pending the SO-B drive

Built same-session after the scoping:

- **[src/lib/objectExpansion.ts](src/lib/objectExpansion.ts)** — the unified
  seam entry point (`expandObjects`), three ordered passes: ramp-field
  expansion (delegates to makeRamp; per-id signature cache, derived-wins +
  not-static + synthesize-failed bus entries) → the existing container pass
  unchanged (still the completeness gate) → seatOn rider pass (`seatAtX`:
  x-preserving flush pose, off-span clamp + bus, dangling-ref bus with
  authored-y passthrough / no-y drop). JsonSimulation's expansion memo now
  calls `expandObjects` (one-line swap; dedupeObjectIds + bus-clear
  unchanged). `AuthorableExtras` in objectExpansion.ts is the ONE documented
  pre-schema typing site for `ramp`/`seatOn` (they ride the asLocalSimConfig
  cast until SO-C).
- **SO2 amendment (in-build):** authored y/angle on a seatOn rider are
  overridden SILENTLY, not bus-badged as originally scoped — the drag editor
  writes y back on every move, so a derived-wins badge would be permanent
  noise on any dragged rider. The bus reports only genuine problems
  (dangling ref, off-span clamp). Flagged for Bill's eyes; trivially
  flippable if the badge is wanted.
- **Exhibits converted** (CupCatch precedent): `rampSlide.json` +
  `rampEnergy.json` author `ramp` + `seatOn` compactly (riders author x
  only); the TSX wrappers are now 5-line JSON loaders, routes unchanged.
  `seatOnRamp` stays exported as the R1 TSX primitive.
- **Harness (22 checks, all green):** ramp-field expansion completeness;
  seatOn pose ≡ seatOnRamp on both orientations (x preserved exactly);
  silent y/angle override; off-span clamp + bus key; both dangling-ref
  behaviors + bus keys; signature-cache identity (repeat expansion reuses
  the registered entry, param change re-registers); **container rider on a
  ramp** (wagon-on-ramp: container expands first, then seats flush at the
  surface angle — the pass ordering is load-bearing and verified); and the
  actual rampSlide.json expanded through the seam into Planck slides at
  a = 2.778 vs 2.778 predicted.
- Tolerance note: `dims.surfaceAngle` is factory-rounded to 4 decimals
  (≤5e-5 rad ≈ 0.003°) — assert against it at 1e-4, not 1e-6.
- **Next:** SO-B drive (Bill) — drag-snap feel, ramp-resize re-seat,
  past-the-foot clamp + badge, plus the outstanding ramp-slide re-drive
  after the name-collision fix. SO-C stays gated on it.

### Findings 2026-08-06 — SO-B drive round 1: two edit-loop gaps found + FIXED (stale snapshot on run; ramp resize reverted by derived-wins)

Bill's first SO-B pass: **drag-snap works and is "exactly the UI I want"** —
but (1) running without Save started the rider from the RAW dragged pose,
and (2) resizing a ramp by its handles "didn't take" (move worked, resize
snapped back to the JSON values).

**Item 1 — stale initial snapshot.** `commitObjectEdit` wrote the raw
committed pose onto the live body and called `recaptureInitialSnapshot()`
IMMEDIATELY — before the commit's re-render ran the seam. The seam then
re-seated the rider and the ObjectRenderer rebuilt the body at the seated
pose (the snap Bill saw), but play/reset restored the pre-seam snapshot.
For ordinary objects commit == expansion output, so the immediacy was
invisible until seam-derived poses existed. **Fix:** commits also arm the
existing deferred-recapture flag (`pendingRecaptureRef`), which fires after
`siObjects` changes and the child ObjectRenderer effects rebuild bodies —
same one-commit-deferred pattern add/remove already used. General lesson:
**any commit whose expansion output can differ from the raw commit must
recapture AFTER the seam runs, not at commit time.**

**Item 2 — edit back-feed (`applyEditCommitToObject`,
[objectExpansion.ts](src/lib/objectExpansion.ts)).** The resize commit wrote
width/height onto the ramp object; next expansion's derived-wins reverted
them (correctly, by SO2's rules — the bug was the commit's shape, not the
seam's). The fix is the INVERSE mapping, and the full-viewBox contract makes
it exact: a ramp's AABB IS run × rise, so a handle resize back-feeds
`ramp.run = width, ramp.rise = height`, DROPS the now-stale
angle/slopeLength (angle becomes derived), keeps highSide/fill/stroke, and
never writes raw width/height/y. A pure move rewrites x only. Ordinary
objects take commits verbatim. `commitObjectEdit` routes every commit
through it, so Bill's "edit earns a win until saved" contract holds: the
resize lives in editedConfig's ramp PARAMS immediately (physics + riders
re-derive), and Save persists those params to JSON — the saved file stays in
compact authoring form.

Headless (soB harness, all green): move preserves params; resize back-feeds
+ drops stale members + keeps extras; re-expansion of the resized ramp lands
the new dims AND re-seats the rider flush at the new angle (the
screenshot-3 class exercised through the edit path). Build + lint at
baseline. **Awaiting SO-B round 2.**

### Findings 2026-08-06 (later) — SO-B drive PASSED (Bill); SO-C three-places LANDED in code same day; gate = modal serve + deploy (Bill)

**SO-B gate passed** ("my tests all look good now") — drag-snap, ramp
resize via the edit back-feed, run-uses-what-you-see. That opened SO-C,
landed the same session. Three places moved together:

- **Schema** — `RampConfigSchema` + `ramp` and `seatOn` on ObjectConfig
  ([src/schemas/simulation.ts](src/schemas/simulation.ts)), describe strings
  teaching the two-of-four param rule, static/ground-seated semantics, the
  Max-rule friction guidance (µ < tanθ slides / > sticks), and seatOn as a
  START POSE. width/height/y describes updated to name the new exception.
  `npm run generate:schema` re-emitted `simulation_schema.json` (+52 lines).
- **Prompt pipeline** ([gist_instructions.py](modal_functions/gist_instructions.py))
  — shared preamble (TWO exceptions now); SKELETON fragment: `"ramp": true`
  flag bullet + example row + constraint line ("the ONLY alternatives to a
  manifest name"); FILL OBJECTS: new item 3 (ramp params, sizing, friction
  knob, seatOn authoring — later items renumbered 4/5/6) + example output
  entries for a ramp and a seated rider; legacy "a 'ramp' should be
  isStatic:true" advice replaced (inclines are never manifest-svg
  triangles now); ROUTER: ramp/seatOn edits route to "objects" (the
  showVectors-misrouting lesson applied proactively); REMIX OBJECTS
  preserves `ramp`/`seatOn`; `objects_fill.py` stage reminder extended.
- **Docs** — `/docs/authoring-json` gains the `ramp` + `seatOn` section
  (field table + exhibits); RefactorRoadmap RT2 PASSED / RT3 landed;
  PHYSICS_SHAPES **S0.1 checked implemented** (stopping-distance variant
  still open).

**SO-C decision executed — `ramp.angle` respects `env.angleUnit`** (the
open question from scoping): one rule for every authored angle, matching
`velocity.angle`. The seam converts via `env.angleScale` (the same
`angleUnitToRadians` multiplier scaleObjectToSI uses) before calling
makeRamp (whose TSX API stays degrees); angleScale joined the ramp
signature cache AND the expansion memo deps. `ExpansionEnv` grew to
`ObjectExpansionEnv` (+ angleScale). Consequence for invariant #10's future
unit-migration list: `ramp.angle` is an angle-family dimensional field.

**Type cleanup:** `AuthorableExtras` (the pre-schema typing site) retired —
`ramp`/`seatOn` are real ObjectConfig fields now; objectExpansion and
applyEditCommitToObject read them typed, no casts.

Verified headless (4 harnesses, 61 checks green — incl. new deg/rad
equivalence: angle 30 @ deg ≡ π/6 @ rad, identical triangle); build + lint
at baseline; Python syntax checked. **Remaining gate (Bill, CC5 pattern):
`modal serve` generate + remix ("ball rolls down a ramp", "make the ramp
steeper"), then deploy (invariant #11: deploy bundles the working tree) and
prod validation. The stage checkboxes flip to SHIPPED only after that.**

### Findings 2026-08-06 (gate round 1) — generate + remix respond well; car-on-hill exhibit exposes two slider gaps, both FIXED

Bill's `modal serve` gate: **"Both generate and remix responded to the
prompt well"** — the car-on-a-hill generation authored a correct
`"ramp": true` skeleton, a two-param `ramp` object, and a `seatOn` rider.
Two control-slider gaps surfaced from the same exhibit:

**1 — "Initial Speed Along Incline" slider launched HORIZONTALLY.** The LLM
authored the rider's velocity as cartesian `{x:0, y:0}`, which carries no
direction; the held-polar machinery (which exists precisely so a magnitude
slider on a resting body keeps a direction) seeds only from POLAR-authored
velocities, so the slider fell back to atan2(0,0) = +X. **Fix (seam):
seatOn now seeds direction** — an absent or cartesian-zero velocity on a
seated rider is rewritten at expansion as polar zero aimed DOWN-SLOPE
(−θ for highSide left, θ−180° for right, emitted in the env angleUnit).
Explicit polar authors (any magnitude — up-slope launches included) and
non-zero cartesian velocities are untouched. Consequence: a
`velocity.magnitude` slider on a seated rider IS an "initial speed down the
incline" control with zero authoring — the LLM's existing output shape now
behaves correctly with no arithmetic asked of it.

**2 — the µ slider was a SILENT NO-OP.** The LLM invented
`property: "friction"` (not in the valid list); `setNestedValue` wrote
`body.friction` onto a wrapper property no engine consumed —
**PhysicsBody had no friction accessor.** Fix (adapters): `friction`
get/set added to the PhysicsBody contract and both engines — Rapier
iterates colliders (`setFriction`; contacts re-evaluate materials per
step); Planck iterates fixtures AND refreshes already-live contacts with
the max rule, because **Box2D stamps a contact's friction once at
contact-begin and keeps it for the contact's lifetime** — without the
refresh, a pre-play slider write never reaches a body already resting on
the surface (verified: µ written onto a live resting contact produces
a = 2.778 vs 2.778 analytical). `friction` is now IN the FILL CONTROLS
valid list, with the pairing rule taught: **for a µ slider, author the
ramp's friction 0 and bind the slider to the RIDER** — the Max combine
rule then makes the slider value the contact's µ across its whole range
(Bill's exhibit had ramp µ 0.15 + slider min 0: the bottom 0.15 of the
slider range would have silently done nothing).

Prompt additions (same session): FILL CONTROLS friction-slider bullet +
seated-rider speed-slider bullet (label "down the incline"; up-slope =
explicit polar author); FILL OBJECTS ramp item updated to the
slider-aware friction pattern. Harness #5 (7 checks green): all four
velocity-seeding cases + mirrored, and the live-contact friction write on
Planck. Build + lint at baseline. **Prompt + runtime changed → gate round
2 (re-serve both apps) before deploy.**

### Findings 2026-08-06 (gate round 2 + ramp-dimension sliders) — round 2 PASSED (velocity-along-ramp works); expansion-aware ramp sliders BUILT (three places)

**Gate round 2 passed** (Bill: "velocity along the ramp works with the
slider"). Bill's next ask — ramp dimensions on sliders — is the live-angle
seed from earlier the same day, now built as **expansion-aware controls**:

**Mechanism.** A slider bound to `ramp.angle` / `ramp.rise` / `ramp.run` /
`ramp.slopeLength` never touches a physics body. Its value flows into a
`rampOverrides` map (from controlValues) that
`applyRampControlOverrides` ([objectExpansion.ts](src/lib/objectExpansion.ts))
applies to the authored params AHEAD of `expandObjects` — re-expansion
re-synthesizes the triangle, re-registers the sprite, rebuilds the body,
re-seats riders, and re-aims their at-rest velocity; the replay cache
invalidates automatically because control values are already in the
frame-cache key, and `handleControlChange` short-circuits `ramp.*` paths
(no body write; arms the deferred snapshot recapture). `controlValues`
moved above the expansion memo (its new dependency).

**The companion rule (the one real design decision).** A triangle takes
exactly two params, so an override replaces its own param and keeps the
FIRST-AUTHORED remaining one (priority angle > rise > run > slopeLength);
others drop. The author picks the slider's invariant by choosing what to
author: `{angle, slopeLength}` + angle slider = a fixed-length board being
TILTED (tilt-until-slip); `{angle, rise}` + rise slider = a hill growing at
fixed slope. Taught in the schema describe string, FILL CONTROLS, the
router ("let students change the ramp angle" = controls + objects), and
`/docs/authoring-json`.

**Exhibit upgraded:** `/simulation/ramp-slide` is now the
**tilt-until-slip µ-determination demo** — 5 m board, µ = 0.4 both
surfaces, authored `{angle: 15, slopeLength: 5}`, Ramp-angle slider 5–45°.
Below atan(0.4) ≈ 21.8° the block holds; past it, a = g(sinθ − µcosθ).
Reading the breakaway angle IS measuring µ.

**Headless (harness #6, 12 checks green):** companion-rule cases; board
length invariant under an angle override (run = 5cos θ exactly); rider
re-tilt + velocity re-aim + x preservation; exhibit holds at 15° and slides
at 1.505 vs 1.505 analytical under a 30° override. All six harnesses green;
build + lint baseline; schema regenerated; Python syntax checked.

**Gate round 3 (Bill):** re-serve both apps; try "let students change the
ramp's steepness" as a remix on the car sim and a fresh tilt-until-slip
generation. Then deploy → SHIPPED flips.

### Findings 2026-08-06 (drive) — ramp sliders confirmed (angle + rise, separately); velocity now RIDES the ramp-angle change (slider re-application on seam rebuilds)

Bill's drive confirmed both ramp-dimension sliders work. New finding: an
initial velocity dialed in via the speed slider kept its OLD direction when
the ramp-angle slider then changed the slope — the along-incline speed must
**re-project onto the new surface**.

**Fix — a general mechanism, not a ramp special-case: seam rebuilds
re-apply slider values.** A seam-driven body rebuild (ramp slider, edit
commit, add/remove — anything that arms the deferred-recapture flag) spawns
bodies from config state, dropping slider-held state entirely (the speed
slider's magnitude included). The deferred-recapture effect now re-applies
every non-`ramp.*` slider to the rebuilt bodies BEFORE recapturing the
snapshot. Because the held-polar direction re-seeds to the CURRENT
down-slope on every expansion (declared earlier in the component, so it
runs first), re-application aims the kept speed down the NEW slope: tilt
the ramp and the velocity arrow re-tilts with it, magnitude preserved.
Implementation: the body-write half of handleControlChange extracted as
`applyControlToBody`, shared by live drags and the rebuild path; `ramp.*`
sliders are skipped in re-application (their values are already inside the
expansion that caused the pass — re-applying would re-arm the flag).

**Boundary kept:** an EXPLICITLY authored polar velocity (config
`{magnitude, angle}`) still means what it says — it does not re-aim with
the ramp (world-frame author intent, the SO2 velocity rule). It is the
slider-held, seam-seeded direction that rides. React-effect-order-dependent
behavior → verification is Bill's drive, not headless. Build + lint at
baseline.

### Findings 2026-08-06 (evening) — tilt-until-slip VALIDATED to ~1% (µ measured 0.404 vs 0.4); remix friction-masking finding → representation question HELD, `seat-friction-masked` diagnostic SHIPPED

**The instrument works.** Bill's drive: no slide at 21.5°, slow creep at
22° — tan(22°) = 0.404 against authored µ = 0.4. Reading the breakaway
angle measured µ to about a percent, with the near-threshold creep
behaving exactly as the single-µ Coulomb-solve analysis predicted.

**Remix finding — Max-rule masking in the wild.** "Steeper and more
friction" produced a friction slider (good) but satisfied "more friction"
by setting the RAMP's µ to 0.6 over the box's slider-governed 0.4: the
contact runs at max(0.4, 0.6) = 0.6 and the slider is dead below 0.6. The
taught pairing rule (surface 0, µ on the rider) exists in FILL CONTROLS,
but the remix path didn't honor it. **Decision (Bill): HOLD the prompt** —
this is a symptom of the deeper representation question (per-body µ
presenting as a pair property), now an Open question above, homed with the
future pair-friction workstream.

**Interim diagnostic SHIPPED:** `seat-friction-masked:<riderId>` in the
seat pass ([objectExpansion.ts](src/lib/objectExpansion.ts)) — fires when a
seatOn rider's effective friction (authored or the 0 default, matching
ObjectRenderer's body-creation default) is BELOW its surface's, reporting
the delta (Bill's formulation: rider − surface, e.g. 0.4 − 0.6 = −0.2),
the effective contact µ, and the escape route. Silent when equal (the
fixed-lesson same-µ pattern) or when the rider governs (slider pattern).
seatOn is the declared contact pair, so this is live config-state truth —
squarely the bus's ratified semantic; it re-derives per expansion, so
fixing the JSON clears the badge. Harness (6 checks) green; build + lint
baseline. Note: the badge reflects AUTHORED friction — a friction slider
moved at runtime doesn't re-evaluate it (config truth, not runtime events;
consistent with the bus semantic). **Drive-confirmed same evening:** Bill
sees the badge in the debug panel's Diagnostics box on the remix exhibit.

---

### Findings 2026-08-14 — `seatOn: "ground"` SHIPPED (the flat-ground twin)

`seatOn` was ramp-only. It now also takes the reserved literal `"ground"`,
resting an object on the top of the bottom wall (y = 0 — `Environment.tsx`
builds that wall at `bounds.minY − thickness/2` with `minY = 0`, so its top face
is exactly the origin, which is also `makeRamp`'s `groundLevel` default; the two
therefore agree by construction).

**Why the field exists — the cause was misdiagnosed first.** Sim #1434 ("seat
the sled on the ground") came back with `y: 0` and the sled buried 0.17 m
through the floor. First read blamed the collider-inset trap. **Wrong**:
measured insets are millimetres (sled 5.4 mm, dynamics_cart 24 mm), and
`y = height/2` would have been fine. The real cause is that **the schema teaches
the `y: 0` placeholder idiom** — for grounded containers, ramps, and `seatOn`
riders, "author 0, the runtime derives it" — and the model applied it to a plain
object, where nothing derives anything. Sim #1426 guessed `height/2` on the same
instruction and got away with it. Same instruction, two strategies, coin flip.

That diagnosis picked the fix: rather than adding a prompt rule that has to
out-argue an idiom the schema itself taught, make the `y: 0` the model already
writes **literally correct**, in the vocabulary it already reaches for.

**Behaviour**
- Reserved literal, checked BEFORE the ramp lookup — no object need be named
  `ground`. If a ramp IS named that it is shadowed, and the seam reports it
  (`seat-ground-shadowed`) rather than silently preferring one.
- No bottom wall → seats at y = 0 anyway and reports `seat-ground-no-bottom`,
  mirroring the grounded-container precedent (`containerExpansion.ts`).
- Unlike a ramp seat, it does NOT set `angle` — the ground is flat, so an
  authored tilt is the author's business. It is honoured in the EXTENT instead:
  `(w·|sin θ| + h·|cos θ|)/2`, so a tilted box rests on its corner rather than
  sinking. Degenerates to `height/2` at θ = 0 and 180°.
- Angle is read through `angleScale`, so a radians-authored sim seats correctly.

**SUPERSEDED 2026-12-30: seating is by collision shape** (`seatedCentreHeight` in
`objectExpansion.ts`). The expansion re-runs when the manifest arrives, before any
body is built, which answers the load-order objection below.

**Bounding box, not collider — a deliberate call.** Matches `seatAtX`, which
also uses `objHeight / 2`, so both seatOn targets place a body the same way. A
collider-flush seat would need the sprite's collider inset at the expansion
seam, but `expandObjects` runs in a JsonSimulation memo that can evaluate before
`BaseSimulation` finishes gating on `loadManifest()` — the seat would then
depend on load order (bbox first render, collider-aware later). **Invariant #8
closed exactly that class of race; not reopening it for a millimetre.** The
residual settles on the first step and is invisible at any real
`pixelsPerUnit`. Compare the 0.17 m burial it replaces.

**Three places:** schema (`seatOn` describe rewritten to lead with the ground
form; the `y` describe now states outright that `y: 0` puts an object half below
the floor) + regenerated · prompt (FILL OBJECTS gains the resting-on-the-floor
rule, and the incline bullet now cross-references it as the same field) ·
`/docs/authoring-json` (new subsection, including why bbox-not-collider).

**Verified headless** through `expandObjects`: flat box seats at `height/2`;
authored y overridden; an object WITHOUT `seatOn` is untouched (regression
guard — `y: 0` still buries it, which is correct, that is the authored value);
rotations at 45°/90°/180° match the extent formula; radians env; no-bottom-wall
still seats AND fires its diagnostic; unknown seatOn target keeps the old
behaviour and diagnostic. `tsc` clean, `npm run lint` at the known baseline.

**Not addressed:** the same y-is-the-center confusion applies to stacking
(sitting a box ON another box), which still requires hand arithmetic. Promoted
out of this aside into **Open questions → "Generalized seating"** (2026-08-14,
Bill's call) — it is next session's lead-off discussion, not a someday-maybe.

### Findings 2026-09-15 — `bench` SCOPED (R6): the flat sibling of `ramp`, third `seatOn` target — Bill ratified BN1–BN8

**Evidence — the Aristotle lane-stack drive, sims #1474–1486 (Bill, 2026-09-15).**
Prompt: *"Was Aristotle right? Please create three lab benches so students can
test Aristotle's claim about force and motion."* The LLM (#1474) built three
static `oak_plank` boxes 2.7 m wide — cart-length "benches" a cart leaves in a
second — with the carts and outputs wired correctly. The first remix (#1475,
*"extend three benches across the screen … start all three with 1 m/s"*) bound
**"all three" to the sentence's SUBJECT**: the benches got `velocity: {x: 1}`,
flipped to `isStatic: false`, and all six outputs were retargeted from the carts
to the benches (still wrong in #1486 — a remix-scope specimen, logged here, not
a prompt clause; see `no-prompt-edits-for-singletons`). The second remix (#1476,
*"anchor the benches, seat the carts, line up the X"*) did the half-extent
arithmetic RIGHT (cart y = bench y + 0.27 + 0.40) and preserved Bill's dragged
bench positions — the wishlist §1 "coin flip" landing heads. Bill then tried
`seatOn: "bench_a"` by hand (#1481 — hits the not-a-ramp dangling-ref branch,
`objectExpansion.ts` seatRiders; the cart passes through with no `y`), then
`seatOn: "ground"` (#1482 — floor, not bench), then branched back to #1479 and
finished by hand. Two remixes + ~9 hand edits to reach a three-lane scene.

**Why this is NOT object-to-object relative positioning (wishlist §1) — and why
Bill's reflection that `seatOn` is deliberately ramp-or-ground-only holds.** §1
lists the hazards of seating on an arbitrary sprite: no defined top surface, a
collider inset that is invisible against a floor but visible between two
bodies, the manifest-at-the-seam load-order race (invariant #8), and chains
needing dependency order. **A synthesized bench has none of them.** Like a
ramp, its collider is a rectangle GIST built itself, so its top face is known
exactly at the expansion seam with zero manifest dependency and zero inset on
the surface side; the rider's own bbox residual is the same millimetres ground
seating already accepts. That makes `bench` the natural **third seatable
surface family**: `"ground"` (plane at y = 0) · `"<rampId>"` (incline) ·
`"<benchId>"` (plane at an authored height, finite span with edges). Three of
§1's motivating scenes — parallel lanes, table-edge projectile, turtle-vs-hare
with gravity ON — turn out to be SURFACE cases, not pairwise ones, and move
here; §1 keeps the heterogeneous pairs (weights on a cart, the rack, "N m
apart", Galileo's level bottoms). Boundary recorded in the wishlist entry.

**What transfers from the ramp machinery unchanged:** factory → synthesized
sprite + rect collider, always static, `seatOn` derives `y` (never `angle` —
flat, like ground), off-span clamp + bus entry (SO4), `seat-friction-masked`
(the declared pair), re-seat on every re-expansion (drag-snap free), edit
back-feed via `applyEditCommitToObject`, and — later — an expansion-aware
slider on the ramp-dimension-slider precedent.

**Decisions (BN1–BN8, Bill 2026-09-15):**

1. **BN1 — Name: `bench`.** Bill's word, lab-flavored. The `.describe()` lists
   the synonyms the textbook register uses — *table, counter, shelf, ledge,
   platform, lane, frictionless surface, track* — so "marble rolls off a
   table" maps. **Teacher audience (Bill): the lingo goes in user-facing
   documentation** so a teacher can ask for a bench by name. That audience has
   no surface yet (`/docs/design-philosophy` follow-on #1, the `/about`
   capability register) — `bench` is its first concrete customer. **Bill
   2026-09-15: hold the note in the design-philosophy doc** (`/docs/design-
   philosophy` → Known follow-ons #1 now carries it); `/about` comes later, and
   bench is its first entry when it opens. Not optional: recorded as an
   affected audience.
2. **BN2 — Span: `from` / `to`** (x endpoints, configured units). Both omitted →
   full scene width (so "extend across the screen" is the DEFAULT, not a
   remix); one omitted → that end at the scene edge. The object's `x` is
   derived (author `x: 0` placeholder, the ramp/container idiom). A table EDGE
   is what the projectile author actually means — zero arithmetic. Dragging a
   bench translates `from`/`to` (and the height) through the edit back-feed;
   resizing writes `from`/`to`.
3. **BN3 — Vertical: `bench.y`, not `height`** (Bill). The lanes framing wins
   the name: in the Aristotle and turtle/hare scenes a bench IS a lane, and
   "lane y" reads better than "table height". **CONFIRMED by Bill
   2026-09-15: `bench.y` is the TOP-SURFACE height above the ground** — the number
   the physics uses (fall height, lane position) — and the slab hangs below it
   (thickness default TBD, diorama-scaled, ~0.5 in config units); the object's
   center `y` is derived, author `y: 0` placeholder. Rationale: an author
   thinking "the table top is 8 m up" must not have to add a thickness/2.
4. **BN4 — Friction default 0** — the ramp precedent and the
   idealization-by-omission stance (unstated = frictionless). Per-lane µ is
   authored explicitly (Aristotle: 0 / 0.02 / 0.5).
5. **BN5 — Slab only, always static.** Collider = the slab rectangle, no legs
   (a cup can sit under a table edge). `isStatic` is not emitted for benches
   (ramps precedent) — which makes the #1475 class ("start all three at
   1 m/s" un-anchoring the benches) structurally impossible. Synthesized
   sprite with a **default fill distinct from the floor** (Bill) so lanes read
   as furniture, not ground. A drawn-legs `style` is a possible later option,
   not v1.
6. **BN6 — Seating on a bench.** `seatOn: "<benchId>"` → `y` = surface +
   rider half-extent (the ground formula `(w·|sin θ| + h·|cos θ|)/2`, angle
   honoured in extent, never set), `x` authored, clamped into `[from, to]` +
   bus entry on clamp. Seam ordering: benches expand in the ramp pass's slot
   (both are synthesized static surfaces) BEFORE containers and riders, so a
   container can ride a bench (wagon on a table). Bench velocity seeding: NONE
   (flat — the ramp's down-slope seed has no analogue; authored velocity is
   world-frame as always).
7. **BN7 — Phasing.** **BN-A** seam + seat mechanics, local JSON exhibits
   (the Aristotle lane-stack rebuilt as a living exhibit; a marble-off-table
   → cup composition as the second), headless harness → **BN-B** drive gate
   (Bill: drag a bench, drag a rider along it and past its edge, resize span)
   → **BN-C** three-places landing (schema `bench` + regenerate, prompt
   teaching incl. the lanes pattern and the synonyms, `/docs` authoring-json +
   roadmap, PLUS the teacher-facing vocabulary from BN1), CC5-style gate
   (`modal serve` generate + remix → deploy → prod validation) → **BN-D**
   `bench.y` expansion-aware slider (ramp.* precedent: value → override map
   ahead of `expandObjects`; riders re-seat; joins the frame-cache key by
   construction — invariant #13). Bill: land the seat first, then tinker with
   `bench.y`.
8. **BN8 — Sequencing: AHEAD of wishlist §1 relative positioning, and ahead of
   R4/R5** (Bill). Smaller, better-bounded, unblocks three benchmark-shaped
   labs (lane stack, table-edge projectile, gravity-on turtle/hare) and the
   lane-stack specimen itself becomes **B23 (PROPOSED)** in `BENCHMARK_SIMS.md`.
   Relation to R5: a bench is the flat track segment; R5 may later compose
   bench + ramp segments rather than invent a flat primitive of its own.

**Diagnostics to decide at build (not decisions yet):** lane clearance — a
rider taller than the gap between its bench and the one above (or a bench
whose slab intersects another's) is live config-state truth the bus should
report; a bench with `from ≥ to`; a bench `y` at or below 0 (that is the
ground — say so). Not in scope: benches as a `container` "grounded" target
(containers seat on the floor or ride via `seatOn`, which BN6 already covers).

**Open sub-questions carried to BN-A/BN-C:** thickness default and whether it
is authorable; whether
`bench.from`/`bench.to` are slider-able alongside `bench.y` in BN-D (the
projectile lab wants the edge to move, arguably more than the height).

**CLAUDE.md:** invariant #1 currently reads *"`seatOn` takes a ramp id OR the
reserved literal `"ground"`"* — that sentence changes when R6 SHIPS (ground ·
ramp · bench), not at scoping.

### Findings 2026-09-15 (later) — BN-A BUILT + headless-verified (seam pass, bench seat, edit back-feed, two exhibits); pending the BN-B drive

**Built (SO-A playbook — local JSON sims only; schema + prompt untouched):**

- `src/lib/bench.ts` — `makeBench`: full-viewBox rectangle sprite + 4-vertex
  `type:"polygon"` collider, registered as `bench-<id>`. Params: `y` (TOP
  SURFACE height — BN3 as confirmed), `from`/`to` (default 0 / `sceneWidth`),
  `thickness` (default 1.5% of scene width — 0.54 at the Aristotle drive's
  36 m scene, which is what Bill hand-authored), µ 0 / e 0 defaults, fill
  `#c4915c` / stroke `#7c4a1e` (warm oak — distinct from the slate floor and
  the stone ramp). Throws on `to ≤ from` / non-positive thickness (seam drops
  + `bench-synthesize-failed`). `dims` carries surfaceY/from/to/length/
  thickness/center for the seat and the edit back-feed.
- `src/lib/objectExpansion.ts` — **pass 1b `expandBenchObjects`** in the
  ramp slot (ramps → benches → containers → riders), per-id signature cache,
  `BenchAuthoring` as the PRE-SCHEMA TYPING SITE (retired at BN-C, the
  `AuthorableExtras` precedent). Diagnostics: `bench-derived-wins` (authored
  width/height/svg or non-zero x/y — x is derived too, unlike ramps),
  `bench-not-static` (forced static), `bench-at-ground` (bench.y ≤ 0 — "that
  is the ground; use seatOn: 'ground'"), `bench-synthesize-failed`. **Seat
  pass:** `seatOn: "<benchId>"` → y = surfaceY + resting half-extent (the
  ground formula, angle honoured in extent, never set), x clamped into
  [from, to] + `seat-off-span`, friction masking via the now-shared
  `reportSeatFrictionMasking` (ramp + bench), NO velocity seeding, and the
  new **`bench-lane-clearance`** diagnostic (rider extent > gap to a bench
  above it over that x → "starts inside the upper slab"). Ground-shadow check
  covers a bench named `ground`; the dangling-ref message now says "not a
  ramp or bench object". `ObjectExpansionEnv.sceneWidth` added
  (JsonSimulation passes `SIMULATION_WIDTH / configPixelsPerUnit`).
- **Edit back-feed** (`applyEditCommitToObject`): move → translates
  `from`/`to` and `bench.y` by the drag delta (a full-width bench that is
  moved MATERIALIZES explicit from/to — the drag said "this span, here");
  resize → the committed box IS the slab: from/to from the box ends,
  thickness from its height, `y` from its top edge. Values rounded to 1e-4
  (drag coordinates like 36.16155786697357 were the #1476 specimen).
- **Exhibits:** `/simulation/aristotle-benches` (B23's scene: three
  full-width benches y = 24 / 15 / 6, µ 0.5 / 0.02 / 0 authored on bench AND
  cart — the pairing rule; three `dynamics_cart` riders at x = 3, v = 2 m/s,
  per-cart `appliedForce.x` sliders 0–8 N, friction/applied/net arrows,
  velocity graph) and `/simulation/marble-off-table` (bench `from: 0, to: 10,
  y: 6`, marble seated at x = 8 with vₓ = 3, grounded `container` cup at
  x = 12.9 with a `position.x` slider — the "predict where it lands" lab;
  the composition bench + seat + container works with zero hand arithmetic).

**Harness (out-of-repo, session scratchpad, `npx tsx` — 38 checks green):**
expansion (full-width default, from/to, one-end default, thickness default,
field preserved); all four authoring diagnostics; seat (y = surface + h/2,
90° extent, clamp + off-span, dangling ref, ground shadow, masked /
unmasked, lane clearance fires / silent when gap suffices / silent when the
upper bench is elsewhere in x); container-on-bench ordering; edit back-feed
(move, resize, full-width materialization); cache; both exhibits expand with
zero diagnostics; **Planck end-to-end on the Aristotle config** — after 0.25 s
the frictionless cart holds 2.0000 m/s, the µ = 0.5 cart decelerates at
**4.900 m/s² (µg exact)**, no penetration (cart y 6.415 ≥ 6.38). A 7-check
ramp regression (both ramp exhibits + masking) also green — the seat-pass
refactor did not move the ramp path. Lint = the known 4-item react-refresh
baseline; `vite build` passes; `tsc` clean apart from the da.ts baseline.

**Not built (deliberately):** the `bench.y` slider (BN-D — after the seat
lands, Bill's sequencing), the schema field / prompt / docs (BN-C), the
teacher vocabulary surface (held in DesignPhilosophy follow-on #1).

**NEXT — BN-B drive gate (Bill):** on `/simulation/aristotle-benches` drag a
cart along its bench (x moves, y snaps), drag one past a bench's end (clamps
+ badge), drag a bench up/down (riders re-seat — the lane-stack feel), resize
a bench's span; run it (frictionless cart never slows; push slider on the
µ 0.5 cart finds the balanced-force constant speed). On
`/simulation/marble-off-table` move the cup with its slider, change the
marble speed, confirm the landing matches range = v·√(2h/g) with h to the
cup rim. Then BN-C.

### Findings 2026-12-03 — BN-B drive PASSED (Bill); one seat failure found + FIXED: the seam's derived pose could not reach a body it did not change

**The gate is cleared.** Bill drove the bench scene via the BYO-LLM path (a
ChatGPT-authored three-lane cart scene pasted into GIST, not a repo exhibit —
see `BYO_LLM_Prompt.md`), then re-drove all three failure cases after the fix:
clean. BN-B → BN-C (three places + teacher-facing vocabulary).

**The symptom, as reported:** "mostly works with one intermittent seat failure.
If I drag the object a little bit up or left off the bench or right off the
bench then seating fails. The cart stays in its dragged location. When the sim
is run, the object runs from its dragged location."

**The bus is what made this diagnosable in one round** — the badge read:

> `seatRiders: "cart_rough" at x=-0.8118106696826917 is past the "lane_rough"`
> `bench span [0, 40] — seated at the nearest edge (x=0). Remove seatOn to place`
> `it freely.`

The seam asserting `x=0` while the body sat at `x=-0.81` localized the fault
instantly: **the config half of the seam was right all along; only the body was
stale.** (Ratified bus semantic earning its keep — live config-state truth,
reported whether or not anything downstream agrees.)

**Root cause — two sources of truth for a body's pose, and the seam only wins
when its answer CHANGES.** On drag commit, `commitObjectEdit` writes the raw
dragged pose straight into the live body
([src/components/JsonSimulation.tsx:1453](src/components/JsonSimulation.tsx#L1453)).
The seam then re-derives the seated pose correctly — but that pose reaches the
body ONLY through `ObjectRenderer`'s body-creation effect, keyed on
`[adapter, id, x, y, width, height, svg, angle, mass, isStatic]`
([src/components/simulation_components/objects/ObjectRenderer.tsx:162](src/components/simulation_components/objects/ObjectRenderer.tsx#L162)).
When the derived pose is IDENTICAL to the pre-drag one, those deps do not
change, no body is rebuilt, and nothing ever undoes the imperative write.
`recaptureInitialSnapshot()` then reads the body's live position, which is why
play started from the dragged pose and not the seat.

That maps exactly onto the three reported cases:

| Drag | Derived pose | Outcome |
|---|---|---|
| Along the bench | `x` changes → deps change | rebuilds, re-seats — the "mostly works" |
| Straight **up** | `y` re-derives to `surfaceY + half` = the y it already had; `x` unchanged | no rebuild → floats |
| Past an **end** | `x` clamps to `from`/`to` ([src/lib/objectExpansion.ts:451](src/lib/objectExpansion.ts#L451)) — identical if already clamped there | no rebuild → stays off |

**Why "intermittent" was the real tell, not noise.** The move commit is
unrounded — `computeMoveCommit` works from raw `clientX`
([src/lib/editGeometry.ts:186](src/lib/editGeometry.ts#L186)) — so a vertical
drag reproduces the bug only when the pointer moved ZERO whole horizontal
pixels. Nudge sideways while dragging up and it re-seats correctly. Likewise
the first drag past an end re-seats (the clamp result differs from the previous
x) and the SECOND one sticks (the clamped pose now repeats). Intermittency was
the signature of a value-identity condition, which is what pointed at the dep
array rather than at the seat math.

**NOT bench-specific — this was latent in SHIPPED R3.** Ramp riders and
`seatOn: "ground"` have the same hole, dating to SO-B (2026-08-06): for a ramp
rider the edit back-feed returns `{...obj, x: partial.x}` and never writes y at
all, so a zero-dx vertical drag off a ramp cannot rebuild either. It survived
three drives because ramp drags are naturally HORIZONTAL ("drag it up or down
the ramp" is the rampEnergy exhibit's own instruction). A flat surface with ends
is what invites the vertical drag and the drag-past-the-edge — the bench did not
introduce the bug, it made it reachable.

**The fix — seam re-pose in the deferred pass, one site.**
`pendingPoseSyncRef` ([src/components/JsonSimulation.tsx:548](src/components/JsonSimulation.tsx#L548))
carries the edited id into the existing deferred-recapture effect, which now
re-poses that body from `siObjects`
([src/components/JsonSimulation.tsx:1496](src/components/JsonSimulation.tsx#L1496))
**before** the slider re-application and before the recapture. The design rule
it follows: *emulate the rebuild*. On a real rebuild the body spawns at the seam
pose and sliders layer on top, so the sync runs first — a `position.x` slider
must still win over the spawn pose, exactly as it does on a rebuild.

Three deliberate narrowings, each avoiding a worse bug than the one fixed:

1. **Position only.** The commit's imperative write touches nothing else, so
   that is the entire surface of the staleness. It also keeps the fix away from
   `angle`, which `scaleObjectToSI` leaves in AUTHORING units
   ([src/lib/unitConversion.ts:169](src/lib/unitConversion.ts#L169)) — syncing
   it here would have planted a unit bug (invariant #10's polar/unit hazard
   class).
2. **Scoped to the edited id, not "every body".** The recapture flag is also
   armed by the add/remove and control paths; a blanket sync would teleport
   mid-flight bodies back to their start poses when an object is imported while
   paused mid-run.
3. **Idempotent.** When a rebuild DID happen the values already agree, so the
   ordinary drag-along-the-surface path is untouched.

Not a new invariant, but worth naming: this is the POSE analogue of invariant
#14's corollary (b) (the drag precedent — a force handed to the engine and the
same force stashed for its arrow must be computed at one site). One incident
does not earn a CLAUDE.md line, so none was added; if a third such split shows
up, "derived state reaches the engine by exactly one path" is the generalization
waiting to be written.

Verified: `tsc` and `npm run lint` at their known baselines (da.ts locale typing;
4 react-refresh context splits) — no new diagnostics. Behavioral verification is
Bill's re-drive, because the fault lives in React effect/body-ref wiring and no
headless harness can reach it. **UNCOMMITTED as of this writing — invariant #11
(both deploys bundle the working tree) applies.**

**Decision deferred (Bill, 2026-12-03): the clamped-x write-back.** After the
snap the config still holds the off-span `x: -0.81`, so the badge stays lit
until the rider is dragged back on-span, and config and picture disagree about
x. By SO2's own reasoning (a derived-wins badge would be permanent noise on any
dragged rider) the drag back-feed arguably should persist the CLAMPED x, leaving
the diagnostic for genuine authoring errors. Bill's ruling: **fine as-is for
now — "it's a debug bus message."** Revisit if/when bus text becomes
user-facing; see `GIST_Physics_System_Topics.md` → the diagnostics-bus entry,
where that graduation question now lives.

### Findings 2026-12-03 (later) — BN-C: `bench` three places LANDED; the pre-schema typing site is RETIRED

`bench` is now a real capability rather than a local-sim affordance. The five
audiences, with the judgment recorded for each (audience model —
`/docs/design-philosophy`):

1. **The contract** — `BenchConfigSchema` in
   [src/schemas/simulation.ts](src/schemas/simulation.ts) (`y` REQUIRED,
   optional `from`/`to`/`thickness`/`fill`/`stroke`, `thickness` positive) plus
   `bench: BenchConfigSchema.optional()` on `ObjectConfigSchema`.
   `npm run generate:schema` regenerated
   `modal_functions/simulation_schema.json` (never hand-edited — invariant #1).
   Four dependent describes also had to move, because they enumerate the fields
   the runtime DERIVES and were silently wrong for benches: `y` (the
   placeholder list), and `width`/`height`/`svg` ("REQUIRED unless `container`
   or `ramp`" → "`container`, `ramp` or `bench`").
2. **The LLM** — the same describe prose ships verbatim in the prompt, so it was
   written to the budget discipline (the schema block is ~13.4k tokens × 5–6
   stages): one paragraph on the field, one line per param, no worked example in
   the describe. `seatOn`'s describe gained the bench form as a THIRD target,
   stated before the ramp form it already carried.
   [modal_functions/gist_instructions.py](modal_functions/gist_instructions.py)
   took **13 edits** across every stage that can touch an object — intro ("TWO
   exceptions" → THREE), SKELETON (a bench bullet + the `"bench": true` flag in
   the example and in the flag constraint), FILL OBJECTS (a new numbered item 4
   with the authoring rules, the old 4/5/6 renumbered, plus the output example
   gaining a bench and a bench rider), and REMIX (re-run triggers for "raise the
   table" / "extend the benches", and the preserve lists). Teaching the
   multi-lane idiom explicitly was deliberate: the LLM's own failure in the
   drive (sims #1474–1486) was not bad geometry, it was not knowing the idiom
   existed and reaching for 2.7 m `oak_plank` sprites.
3. **The dev team** — a `bench` section in
   [src/pages/docs/AuthoringJson.tsx](src/pages/docs/AuthoringJson.tsx) beside
   `ramp` + `seatOn`: the top-surface semantic, the µ-0 max-rule reason, the
   field table, the clamp and lane-clearance behaviours, the multi-lane idiom,
   both living exhibits, and why a bench is safe where seating on an arbitrary
   sprite is not (the §1 hazards it dodges). Plus this note and the roadmap.
4. **The teacher** — ALREADY SERVED, no write: the vocabulary requirement and
   its synonym list (table, counter, shelf, ledge, lane, track) have been held
   at `/docs/design-philosophy` → Known follow-ons #1 since 2026-09-15, naming
   `bench` as the register's first customer. Re-recording it here would have
   been a second copy to go stale.
5. **The student** — unaffected: a bench carries no label, readout or arrow.

**`BenchAuthoring` RETIRED** (the SO-A `AuthorableExtras` precedent closing as
designed): the local interface and the `BenchAuthorable` cast are gone from
[src/lib/objectExpansion.ts](src/lib/objectExpansion.ts) — `obj.bench` now types
straight off `ObjectConfig`, with `BenchConfig` re-exported there for the
factory/harness call sites. **CLAUDE.md invariant #1 updated at ship, as BN8
specified:** the seam is now FOUR ordered passes (ramp → bench → container →
riders) and `seatOn` takes a ramp id, a bench id, or `"ground"` — three surface
families.

**Verification — 23 checks green, and the claim is written to be RE-DERIVABLE**
(the lesson from BN-A's lost harness). Entry point: `expandObjects` with
`{sceneMin: 60, sceneWidth: 80, hasBottomWall: true, angleScale: π/180}`.
Expected values: on `src/simulations/aristotleBenches.json`, zero diagnostics,
three benches whose `y + height/2` equals `bench.y` EXACTLY (24, 15, 6), each
`isStatic` with a synthesized `bench-<id>` svg, and three carts at
`bench.y + height/2`; on `src/simulations/marbleOffTable.json`, zero
diagnostics, `width === to − from`, surface at `bench.y`. A synthetic rider at
x = −3 on a `[0, 10]` bench clamps to x = 0 and fires `seat-off-span`. NEW at
BN-C: `BenchConfigSchema` accepts `{y: 6, from: 2, to: 14}`, REJECTS a bench
with no `y` and a negative `thickness`, and the whole Aristotle exhibit now
validates against `SimulationConfigSchema` — the authorings a cast used to carry
are contract-legal. That parse is HARNESS-ONLY: nothing runs Zod at runtime
(invariant #1), so it proves the contract, not the load path. `tsc` and lint at
their known baselines.

**NOT in BN-C, by the BN7 phasing:** BN-D, the `bench.y` expansion-aware slider
(the `ramp.*` precedent — a lane that can be raised live). The prompt's slider
section deliberately says nothing about `bench.*` paths yet, because the control
does not exist; adding the prose first is the three-places failure mode in
reverse. **Deploy note:** the prompt change is live the moment Bill runs
`modal deploy` from this tree (invariant #11) — the schema and prompt travel
together whether or not that was the intent of the deploy.

### Findings 2026-12-03 (later still) — BN-D: `bench.y` / `.from` / `.to` sliders BUILT; three places landed; one open sub-question CLOSED

**The open sub-question is answered: `from`/`to` ARE slider-able, alongside `y`**
(Bill, 2026-12-03). The BN-A/BN-C carry-over asked whether they should be, noting
that "the projectile lab wants the edge to move, arguably more than the height" —
which the marble exhibit now bears out. `thickness` stays OUT: it is cosmetic by
construction (the top surface is at `bench.y` regardless), so a slider on it
would change the picture and teach nothing.

**Built — `applyBenchControlOverrides` in `objectExpansion.ts`**, the flat twin
of `applyRampControlOverrides`, applied in `JsonSimulation`'s expansion memo
*outside* `expandObjects` (ramp overrides → bench overrides → seam), with a
`benchOverrides` memo mirroring `rampOverrides` and a `bench.`-prefixed
short-circuit in `handleControlChange`. The contract is the ramp contract: the
slider never writes a body, the value overrides the authoring param ahead of the
seam, `makeBench` re-synthesizes the slab, riders re-seat. **Invariant #13 needs
nothing new** — `controls: controlValues` is already in `handlePlay`'s
frame-cache key, so a bench slider invalidates cached frames for free.

**The structural difference from ramps, and it is the interesting part: NO
COMPANION RULE.** A triangle is over-determined by four interdependent params, so
a ramp override has to drop the others and keep exactly one first-authored
companion — which is why the author picks the slider's invariant by choosing what
to author. A bench's three params are INDEPENDENT (surface height, left end,
right end), so an override replaces only itself and nothing else moves. One less
concept in the prompt, and the FILL CONTROLS bullet says so explicitly rather
than leaving the reader to infer that the ramp ceremony does not apply.

**Two guards, because a slider reaches states authoring rarely does:**

1. **Span collapse.** `makeBench` throws on `to <= from`, and the seam then DROPS
   the bench — taking its riders' seat target with it, i.e. a lane that vanishes
   mid-drag and riders that fall to the floor. A moved end is therefore clamped to
   keep a minimum span (1% of scene width), holding whichever end the slider did
   NOT move (`from` wins if both moved), and the clamp is reported as
   `bench-span-collapsed`. The authoring fix is in the message: raise the
   slider's min/max.
2. **`bench.y <= 0` needed nothing** — `expandBenchObjects` runs that check
   OUTSIDE its signature cache, so a height slider dragged to the floor
   re-reports `bench-at-ground` on every expansion by construction. Worth
   recording as a property of where the authoring checks were placed at BN-A,
   not as new work.

**Also closed: a silent no-op that predates benches.** `applyRampControlOverrides`
no-ops when its target carries no `ramp` field — correct, but silent, which is
the `friction`-slider-with-no-accessor and `body.mass = X` failure class: the
slider renders, the student drags it, nothing moves. New `checkSurfaceControlTarget`
(controls-aware, beside `checkFrictionSliderMasking` / `checkForceControlTarget`
in the expansion memo) reports `surface-control-wrong-target` and
`surface-control-unknown-target` for BOTH `ramp.*` and `bench.*` sliders, naming
the surfaces in the scene to point at instead. Covering ramps was a one-line
generalization of the bench check and the hole was identical, so it did not earn
its own slice.

**Exhibit — `/simulation/marble-off-table` is now the full projectile lab.**
Added "Table height — top surface (m)" (`bench.y`, 2–12, step 0.1, default 6) and
"Table edge x (m)" (`bench.to`, 8.5–14, step 0.1, default 10). The edge slider's
min is 8.5 deliberately: the marble sits at x = 8, so a lower min would clamp the
rider onto the span at t = 0 (valid, badged, but a confusing opening pose for a
student). Graph floor moved −12 → −16, because a 12 m table drops the marble 11 m
and v_y reaches −14.7 m/s, which the old range clipped. `aristotle-benches` (B23)
is deliberately UNCHANGED — it is the eval bench for the multi-lane idiom and a
height slider would muddy what it tests.

**Three places landed with the build:** the control `property` describe in
`simulation.ts` gained the three bench paths (+ regenerated
`simulation_schema.json`); `gist_instructions.py` took 3 edits — the FILL CONTROLS
valid-path list, a new Bench-dimension-sliders bullet, and the REMIX router,
where "let students raise the table / move the edge" is a CONTROLS edit that,
unlike the ramp case, needs NO objects re-run (independent params again);
`AuthoringJson.tsx` gained the slider + guard paragraphs; roadmap node RT7
updated. Teacher audience: unchanged from BN-C (the vocabulary register at
`/docs/design-philosophy` follow-on #1 already covers bench language; a slider
label is authored per-sim, not a capability name).

**Verification — 31 checks green, written RE-DERIVABLE.** Entry point:
`applyBenchControlOverrides(objects, overrides, sceneWidth)` → `expandObjects`
with `{sceneMin: 15, sceneWidth: 20, hasBottomWall: true, angleScale: π/180}`
(the marble scene: 800×600 at pixelsPerUnit 40). Expected values: a `y: 9`
override on a `{y: 6, from: 0, to: 10, thickness: 0.4}` bench puts the top
surface at exactly 9, leaves thickness 0.4, and re-seats the rider to 9.3 with
zero diagnostics; `to: 13.5` gives width 13.5 and center x 6.75; `from: 6` on a
full-scene bench gives width 14 and center 13 (the far end still defaults to the
scene edge); `to: 3` on a `[5, 10]` bench clamps to `[5, 5.2]` and fires
`bench-span-collapsed` WITHOUT `bench-synthesize-failed`; `from: 12` on `[0, 10]`
clamps to `[9.8, 10]`; `y: 0` fires `bench-at-ground`; an override aimed at a
non-bench object leaves it untouched and fires `surface-control-wrong-target`;
`to: 7` clamps the x = 8 rider to x = 7 at y = 6.3 with `seat-off-span`. On the
shipped exhibit, all five slider extremes (default, y 2, y 12, to 8.5, to 14)
expand with ZERO diagnostics, surface = the slider value, rider = surface + 0.3;
and range = v·√(2h/g) lands at 13.03 m (h = 5) and 14.49 m (h = 11), both inside
the cup slider's 10.5–19 travel. `tsc` and lint at their known baselines.

**BN-D drive round 1 (2026-12-03) — the bench sliders are clean; the drive found
an UNRELATED 16-week regression.** Bill ran a BYO-LLM marble-off-the-table sim
(ChatGPT, v2 spec — see `BYO_LLM_Prompt.md`) in Chrome and DuckDuckGo. No bench
diagnostic, no seat failure, no error from the slider path in either browser —
but both consoles showed `setNestedValue: "velocity.x" is READ-ONLY` on load and
on every commit, and the marble's SPEED slider did nothing. Not a BN-D fault:
the force-path read-only guard added 2026-08-14 tested `VECTOR_KINDS`, which
includes the writable `velocity` and `acceleration` kinds, so every CARTESIAN
velocity/acceleration slider has been swallowed since — 7 of our exhibits
included, among them this lab. Fixed by scoping the guard to a derived
`READ_ONLY_VECTOR_KINDS` (the `force-*` subset) in `vectorTheme.ts`; full record
in [Notes_on_Applied_Forces_Refactor.md](Notes_on_Applied_Forces_Refactor.md)
→ Findings 2026-12-03. **The BN-D gate itself is therefore still OPEN pending a
re-drive with a working speed slider.**

**BN-D drive round 2 (2026-12-03, Bill) — bench sliders CONFIRMED; one coherence
hole found at the drag⇄slider boundary and fixed.** Confirmed working: the
table-height slider moves slab and rider TOGETHER, and the velocity slider bites
once the read-only-guard regression above is fixed (vector arrow and initial
velocity both correct).

**Bill's thickness observation is CORRECT BEHAVIOUR, and worth recording as
such:** dragging a slab's BOTTOM handle down leaves the top surface where it is
and stretches the slab downward. That is BN3 doing its job — the edit back-feed
derives `bench.y` from the committed box's TOP edge
(`y: partial.y + partial.height / 2`), so a bottom-edge drag is a purely
COSMETIC thickness change and the physics surface never moves. The top handle is
the one that moves the surface. Measured: authored `{y: 9, thickness: 0.45}` +
a bottom-handle drag to height 1.45 → `{y: 9, thickness: 1.45}`, surface still
exactly 9, bottom 8.55 → 7.55.

**The hole it exposed — a slider silently out-voted the drag.** A `bench.*`
slider overrides its param AHEAD of the seam, so any value the back-feed wrote
was replaced by the stale slider value on the next expansion. Measured, with a
`bench.y` slider at 9: a TOP-handle drag correctly wrote `bench.y: 10`, the
override put it back to 9, and the slab grew DOWNWARD (bottom 8.55 → 7.55)
instead of rising — the drag's y was discarded while its thickness survived.
Same with a `bench.to` slider at 10: dragging the right end to 13 wrote
`to: 13` and the slider discarded it, edge stayed at 10.

**Fix — "drag wins, slider follows", which is just the `position.x` rule
extended.** `commitObjectEdit` already re-syncs a slider bound to
`position.x`/`position.y` on the dragged object (both the config `defaultValue`
and the live `controlValues`). It now does the same for `bench.y`/`.from`/`.to`,
reading the values out of the back-fed object (they are not recoverable from
the raw commit `partial`). Deliberately NOT clamped to the slider's min/max,
matching that precedent: the honest value wins and the thumb pins at the end of
its travel rather than the drag being silently half-undone.

**Bench behaviour drive-CONFIRMED 2026-12-04 (Bill):** the top-handle drag now
raises the surface with the slider thumb following it, and a whole-body drag
moves the span sliders too.

**RAMPS FIXED THE SAME WAY 2026-12-04 (Bill: "yes — let's fix the ramps as
well").** The hole was the same and dated to R3 SHIPPED (2026-08-06): a ramp
resize back-feeds `run`/`rise`, and a `ramp.*` slider then overrode it on the
next expansion. Two wrinkles benches do not have, and both are handled:

1. **A ramp slider cannot just read back a stored param**, because the resize
   back-feed DROPS `angle` and `slopeLength` and writes `run`/`rise`. Each of
   the four paths is therefore re-derived from the dragged triangle:
   `run` → width, `rise` → height, `slopeLength` → `hypot(run, rise)`,
   `angle` → `atan2(rise, run) / angleScale` (radians → the env angleUnit the
   author wrote `ramp.angle` in, per the SO-C decision).
2. **Sync ONLY params the back-feed actually changed** — which is what makes
   the ramp case safe at all. A ramp MOVE writes x and leaves the ramp params
   untouched, so an unconditional sync would reset a `ramp.rise` slider to the
   authored rise every time the ramp was dragged sideways. The bench path was
   tightened to the same rule, which also makes a bottom-handle thickness drag
   correctly leave a `bench.y` slider alone.

**Verified — 12/12, and re-derivable.** For each of three authoring styles
({angle, slopeLength}, {angle, rise}, {run, rise}) × each of the four slider
paths: prime the factory cache, back-feed a resize commit of AABB 4 × 3, derive
the slider value as above, re-apply through `applyRampControlOverrides`, and
re-expand — the resulting AABB is **exactly 4 × 3 in all twelve cases**, i.e.
the synced slider reproduces the dragged triangle rather than fighting it. The
`ramp.angle` value lands at 36.8699° = atan(3/4) every time. The move case
back-feeds `{run: 6, rise: 2}` unchanged, so no slider is reset. Bench smoke
re-run 31/31; `tsc`, lint, build at known baselines.

**NEXT — the BN-D drive gate (Bill):** on `/simulation/marble-off-table` drag the
table-height slider (slab and marble rise together; cup stays), run it at a
couple of heights and check the landing against range = v·√(2h/g) with h to the
cup rim; drag the edge slider (launch point moves; marble stays on the surface);
then drag the marble itself to confirm the BN-B pose fix still holds with a
surface that moves under it. If that passes, R6 is done and the next item is R4
(rotated-basis components + FBD on an incline) or wishlist §1.

---

### Findings 2026-12-04 — R6 COMPLETION AUDIT: BN-D drive PASSED; code-complete and drive-complete, ONE gate left (the pipeline has never seen `bench`)

**BN-D's drive gate is CLOSED (Bill, 2026-12-03/04).** On
`/simulation/marble-off-table`: the height slider moves slab and marble
together; a bottom-handle drag changes thickness while the top surface stays
put (BN3 doing its job); a top-handle drag and a whole-body drag both write
back into the sliders, which follow instead of reverting; the velocity slider
bites again. On a ramp scene: "I could make the general shape by dragging the
shape handles and then refine with the slider" — drag for the gesture, slider
for the precision, on both surface families.

**Where BN7's phasing stands:**

| Phase | State |
|---|---|
| BN-A seam + seat mechanics + exhibits + harness | SHIPPED, committed `0319041` |
| BN-B drive gate | PASSED 2026-12-03; seat-staleness bug found + fixed (latent in R3 too), committed `c58a2be` |
| BN-C three places + teacher vocabulary; `BenchAuthoring` retired | LANDED 2026-12-03, committed `c58a2be` |
| BN-C's CC5-style gate (`modal serve` generate + remix → deploy → prod) | **NOT RUN** |
| BN-D `bench.y` / `.from` / `.to` sliders, three places | BUILT 2026-12-03, **uncommitted** |
| BN-D drive gate | **PASSED 2026-12-04** |

**The one real gap: GIST's own pipeline has never been asked to author a
bench.** Every validation R6 has — 31 seam checks, 23 BN-C checks, two local
exhibits, two Bill drives, a BYO-LLM run — is hand-authored JSON, a headless
harness, or JSON pasted from an outside chat. None of it exercises
`gist_instructions.py` through `sim_pipeline/`'s staged generation, and none of
it touches remix. R3 did run this gate (Findings 2026-08-06: "Both generate and
remix responded to the ramp vocabulary"); BN7 asks for the same at BN-C and
there is no entry for it. It is the only line in the phasing table with no
record, and it is Bill's to run (`modal serve`, per invariant #11 — `modal
deploy` would ship the working tree as-is).

Worth saying plainly because the BYO-LLM experiment makes it easy to feel
covered: a cold ChatGPT emitting good `bench` JSON from a hand-written spec is
evidence about THAT spec, not about the deployed prompt. They are different
texts, different models and different plumbing, and only one of them is what a
teacher using GIST actually hits today.

**Also outstanding, smaller:**
- **14 files uncommitted** — BN-D, the `velocity.*` read-only regression fix,
  the drag⇄slider coherence fix for both families, the ⇧-click declared
  contact, and the docs. They are three or four separable commits.
- **B23 stays PROPOSED** in `BENCHMARK_SIMS.md` — editable until Bill ratifies
  it, frozen the moment the tag comes off (invariant #6). The lane-stack
  exhibit it describes has existed since BN-A.
- **Deferred by choice, not blocking:** the clamped-x write-back (a rider
  clamped onto a shortened span keeps its authored `x` in the config); whether
  the interaction box should say if a pair is CURRENTLY in contact; the
  friction-representation hold (Open questions, updated 2026-12-04 with the
  vary-the-rider / vary-the-surface framing).

**Verdict: R6 is done as a BUILD.** What remains is a deployment-side gate and
a commit, not design or code. The side quests this work surfaced — Safari 27.2
(closed upstream), the 16-week `velocity.*` no-op, ramp drag⇄slider parity, the
one-click contact box — are all closed and documented in their own homes.

---

### Findings 2026-12-04 (later) — BN-C's pipeline gate RAN: two SEAM findings from the remix specimens (the prompt half lives elsewhere)

Bill deployed generate + remix and exercised `bench` through GIST's own pipeline
for the first time. **The prompt-side defects are recorded in
`GIST_LLM_Context_and_Prompting.md` §3.8, with the convergence direction they
feed in §6.7 — not duplicated here.** Two findings belong to this workstream
because they are seam behaviour, not prompt behaviour. Bill's call is NOTE, not
fix; neither is actioned.

**1. `ramp-derived-wins` is a FALSE POSITIVE on `y`, and fires on every
schema-conformant ramp.** The check (`objectExpansion.ts:93`) reports when a
ramp object "also authors width/height/svg/y". But `y` is REQUIRED on every
object by the schema, and the schema's own `.describe()` tells the author to
write `y: 0` as a placeholder on exactly these objects — so obeying the contract
trips the warning. Both remix specimens fired it and nothing else; it was the
only entry on the bus.

Why we never saw it: our local exhibits (`rampSlide.json`, `rampEnergy.json`)
OMIT `y` entirely, which the frontend tolerates because nothing parses at
runtime (invariant #1). The LLM, reading the schema, writes the required field —
so this fires for generated sims and stays silent for hand-authored ones.
**The bench pass does not have this bug** (it accepts the documented `x: 0`,
`y: 0` placeholders silently), so ramp and bench disagree about the same idiom.

The cost is not the message, it is the surface: the ⚠ badge is a disclosure we
are asking teachers to trust (and that `checkFrictionSliderMasking` depends on
being read). A warning that fires on correct authoring trains people to ignore
it.

**FIXED SAME DAY (Bill: "let's address the ramp-derived-wins false positive").**
Not a new rule — a BACKPORT: the bench pass has exempted the documented `0`
placeholder since BN-A and even says so in a comment; the ramp pass predates it
(R3/SO-C) and never got it. Both now share one helper, `derivedWinsFields`,
which also made the message name the fields actually authored instead of
reciting `width/height/svg/y` whatever the cause — so the bus says
*"also authors width, y"* and adds that `y: 0` is fine.

Rule: `y` (and `x`, where the surface derives it) is exempt AT 0 only. A
non-zero `y` on a ramp is still reported, because it means the author believes
they are placing the object.

**The blind spot is closed too.** `rampSlide.json` and `rampEnergy.json` omitted
`y` entirely — legal only because nothing parses at runtime (invariant #1) — so
our own exhibits never wrote the field the schema REQUIRES, and could not have
caught this. Both now author `y: 0`, the documented idiom, and expand to
identical geometry with an empty bus. **General lesson worth carrying: a local
exhibit that is more minimal than the contract is a test that cannot fail the
way real input does.** Every defect here reached us through LLM output for
exactly that reason.

Verified 12/12 on a dedicated harness — placeholder silent, omitted silent,
`y: 5` fires, `y: 0` + `width` fires on width only, ramp `x` never fires (a ramp
derives no x), `isStatic:false` untouched, bench behaviour unchanged in all
three of its cases, and the message names only the offending fields. The remix
specimen that found this now expands with an EMPTY bus. Re-ran the existing
harnesses at 31/31 (bench seam) and 12/12 (ramp drag⇄slider); all four local
exhibits clean; `tsc`, lint, build at baseline.

**2. There is no "is it on screen?" check anywhere at the seam.** Remix A put a
44 m bench and its rider into a 25 m scene; the rider's AABB is x[29.38, 30.63],
entirely outside the canvas, and the bus said nothing. Every existing geometric
diagnostic is RELATIONAL (rider vs. span, bench vs. bench, bench vs. ground) —
none is absolute. The seam already knows `sceneWidth`, and `sceneMin` gives it
the height, so an off-canvas report is config-state truth by the bus's own
semantic. It would have caught this instantly, and would have caught the BYO v2
off-scene landing too (`BYO_LLM_Prompt.md` run log). Parked as a candidate
check, not built.

---

### Findings 2026-12-04 (off-canvas) — the ABSOLUTE geometric check SHIPPED, with the first non-DEV diagnostic surface GIST has ever had

Finding 2 of the entry above ("there is no 'is it on screen?' check anywhere at
the seam") was parked as a candidate. Bill elevated it the same day: *"I
definitely want to elevate the off-canvas check and then associated UI element
so teachers and me/Ethan/Duncan see that an LLM generated objects off canvas."*
Built and verified; **not driven yet** — the drive gate is Bill's.

**What shipped.** `src/lib/offCanvas.ts` is the one site:
`findOffCanvasObjects(objects, sceneWidth, sceneHeight)` returns the objects
whose AABB does not intersect the scene rect at all, each with the side it
escaped, the overshoot, its box, and a marker anchor clamped into the scene;
`describeOffCanvas` is the shared wording. Three consumers read it and none
computes its own geometry — `checkOffCanvas` at the seam (diagnostics bus),
`synthesizeOffCanvasMarkerRenderables` (the on-canvas markers), and
`OffCanvasNotice` (the strip). That is invariant #14's drag precedent applied to
a check rather than a force: a marker that disagreed with its own warning would
be worse than no marker, and there is nothing here to disagree.

**Two design questions ANSWERED as the parked entry proposed, and the reasoning
is worth keeping.** (a) **ENTIRELY off-canvas only.** A bench running past both
edges is idiomatic and a projectile is supposed to leave the scene, so reporting
"partly" would fire on correct authoring — which is exactly how
`ramp-derived-wins` trained people to ignore the ⚠ badge until it was fixed
hours earlier. Measured consequence on the fixture: a bench spanned `18..62` in
a 25 m scene is **silent** (84% off-screen, but some of it is visible) while its
rider at x = 30 reports. (b) **t = 0 config check**, which is what keeps it
inside the bus's ratified "live config-state truth, never past events" semantic.
It runs after the seat pass, on settled ids and derived geometry — checking
earlier would judge a rider's `y: 0` placeholder.

**The new thing here is the SURFACE, and it is a deliberate non-answer to the
bus-graduation question.** The ⚠ badge is hard-gated on `DEV`
(`AdvancedDebugPanel`: `showDiagnostics = DEV && …`), so **no one driving
production has ever seen a seam diagnostic** — the bus has been a dev tool
wearing a teacher-facing mask. Bill's ask needed a non-DEV surface, and the two
cheap options were both wrong: un-gating the badge would ship dev-voiced text
("checkOffCanvas: …") to teachers AND expose every other producer at once, which
is the graduation decision deferred on 2026-12-03. So `OffCanvasNotice` is a
purpose-built surface in a teacher register, and **the bus keeps its dev voice
and its DEV gate unchanged.** One diagnostic graduated; the question of whether
the others should did not get answered by accident. Chosen by Bill over
notice-only and over un-gating the badge.

**The markers needed no new rendering machinery.** A triangle is the existing
`shape` primitive with `sides: 3`, whose first vertex sits at angle −π/2
(straight up on screen), so pointing it outward is just the side's world angle
through `w2c.angle` (which negates for the y-flip): right = −π/2, left = +π/2,
above = 0, below = π. No new visual type, no `RenderLayer` change, `zIndex: 50`
(above the loupe's 40 — an object you cannot see is not a detail to layer
underneath). Sized in PIXELS via the live `pixelsPerMeter`, so it reads the same
in a 2 m scene and a 60 m one and does not balloon with the zoom slider.

**Why the notice names `environment.pixelsPerUnit` as the fix rather than
offering a button:** `ScaleSlider` floors at the declared scale
(`safeMin = Math.max(defaultValue, …)` — "zooming out never shrinks the play
area"), so an off-canvas object is **unreachable through the UI entirely**.
Bill's call was report-only this round rather than breaking that floor, so the
message has to carry the remedy. Worth remembering that the floor is the reason
this check matters at all: without it a user could just zoom out and see the
problem for themselves.

**`sceneHeight` is now an explicit `ObjectExpansionEnv` field.** The parked
entry said `sceneMin` gives the height; it does not — `sceneMin` is
`min(width, height)`, equal to the height only because the canvas is 800 × 600.
Leaning on that would have silently inverted the check the day the canvas got
taller than it is wide. Also added `unitLabel` (optional) so bus messages read
in the author's own units.

**Zoom-invariant by construction:** the scene extent is hoisted to component
scope in `JsonSimulation` from `configPixelsPerUnit`, NOT the live
`pixelsPerUnit`. Zooming in makes the canvas larger than the play area and
scrollable (see the existing note at that site), so a zoom-anchored check would
clear its own report as the user zoomed.

**Verification — 54 checks across three harnesses, written RE-DERIVABLE.** Scene
frame throughout is the remix specimen's: 800 × 600 at `pixelsPerUnit` 32 →
**25 × 18.75 m**. Geometry (32): the specimen reproduced exactly — `x: 30`,
`width: 1.25` → AABB x[29.375, 30.625], overshoot **4.375**, side right, anchor
clamped to x = 25; a box whose `maxX` is exactly 0 is silent (touching is not
outside); partly-off is silent; the full-width `18..62` bench is silent; above
and below both report with anchors clamped to 18.75 and 0; off on two axes picks
the larger overshoot (right 14.5 beats above 5.75); NaN x or width is skipped
rather than called off-canvas; a degenerate scene reports nothing. Markers (16):
radius = 11 px / 32 ppm = **0.34375 m**, every marker inset one radius inward so
it lands inside the scene rect, all four angles correct, config→SI scaling
applied (a cm scene puts the anchor at 0.25 m). Seam (6): **all four shipped
exhibits expand with a completely EMPTY bus** — the regression half, and the
whole reason to prefer "entirely" — while the specimen reports
`off-canvas:stray_block` and nothing else. `tsc` clean (74 `da.ts` errors, the
known baseline, zero elsewhere), lint at the known 4, `vite build` ✓.

**Fixture: `/simulation/off-canvas-demo`** (`offCanvasDemo.json` + wrapper +
route) — deliberately broken, reproducing the specimen's geometry plus a stray
box above the top edge so both marker directions show at once, with a visible
bench and rider as the silent control. Expanded poses confirmed headless:
`lane` y 4.8 / `rider` y 5.5 (silent), `wide_bench` x 40 w 44 (silent, partly
visible), `stray_block` x 30 (reports right), `stray_above` y 25 (reports
above). Its own description says to delete it once the check has a home in the
benchmark set.

**Deliberately NOT landed: the prompt half.** This is a diagnostic, not an
LLM-authorable capability, so the three-places rule does not apply — no schema
change, no `gist_instructions.py` edit. The prompt-side defect (remix has no
idea how big the world is; §6.1's skeleton gate has no remix analogue) stays on
Bill's note-don't-fix hold, recorded in
`GIST_LLM_Context_and_Prompting.md` §3.8/§6.7.

**NEXT — the drive gate (Bill):** load `/simulation/off-canvas-demo` and check
that the amber strip names both strays with their directions, that two triangles
pin to the right and top edges pointing outward, that the visible bench and
rider raise nothing, that canvas clicking/position-picking still works under the
strip (it is `pointer-events-none`), and that zooming in does not clear the
report. Then the real test: a generated or remixed sim that puts something
off-canvas.

**DRIVEN 2026-12-04 on sim #1529 — and the drive FALSIFIED the premise this
check was built on. Bill's call: LEAVE IT AS BUILT.**

The subject was a BYO-LLM ask for "6 random objects that start either off the
left side or off the right side" and converge (full record:
`BYO_LLM_Prompt.md` → v3-spec · sim #1529). All six objects are entirely
off-canvas at t = 0, the check reports all six — **and all six are ENTERING the
scene, arriving in 0.27–0.43 s** (measured: gap ÷ inward speed, exact here
because gravity is vertical by construction so horizontal motion is unaffected,
and there is no drag in the scene).

So "a body with no visible pixels at t = 0 is almost never intended" — the
premise in `offCanvas.ts`'s docstring, inherited from the parked entry — is
**wrong**. Entering from off-stage is a legitimate authoring idiom, and the
strip calls a correct sim broken, which is the very failure mode the
"entirely-only" rule was chosen to avoid. The fixture could never have shown
this: it only contains stranded objects.

**Bill's decision, and the reasoning is the part to carry:** no change. *"The
scale of the sim world and scale of our view into the sim world has been and
will continue to be a topic of discussion. The current warning system is fine.
We are still operating with dev users only."* Two consequences worth stating
plainly. (a) While the audience is dev-only, a report on EVERY off-canvas
object — intentional or not — is useful input to the scene-scale-vs-view-scale
discussion, not noise; the cost of a false positive is paid by people who can
read it. (b) The teacher-register framing of `OffCanvasNotice` is therefore
**premature rather than wrong** — it is built and harmless, and it stops being
premature the day real teachers arrive. Revisit trigger: non-dev users, or that
scale discussion reaching a conclusion.

**The discriminator, recorded so it is cheap later and nobody re-derives it:**
stranded vs entering is the SIGN OF VELOCITY ALONG THE INWARD NORMAL, and it is
still t = 0 config-state truth, so it needs no runtime and no change to the bus
semantic. `inward = side === 'left' ? vx : side === 'right' ? -vx : …`; positive
means it arrives, and `overshoot / inward` is an exact ETA for a left/right
escape. The remix specimen's stranded rider was `seatOn` a bench AT REST — zero
velocity, never arrives — which is precisely the contrast the two cases draw.
For a top/bottom escape, or with air resistance enabled, the ETA would be a
guess and should be withheld. If the surface is ever split, the shape Bill
declined today was: neutral note for entering, amber warning for stranded,
markers kept in both (they show where things fly in FROM, which is useful in
#1529).

**Also still unverified from the original drive list:** whether canvas
position-picking still works under the strip (it is `pointer-events-none`, but
that was never exercised — #1529 has no picking step). Marker crowding is not a
concern here: the six objects sit at distinct y (7, 9, 12 left; 7.5, 9.5, 12.5
right), so the markers do not overlap.

### Findings 2026-12-04 (final) — R6 SHIPPED: the frontend deploy ran and closed the invariant-#11 split

The last line of the BN7 phasing table is now filled. Bill deployed `bill_dev`
by CLI snapshot (`vercel --prod -m commit=619fdc37`) from a clean tree and
drove the production site: **passed**.

**What this closed.** The 2026-12-04 Modal deploy had shipped the BN-D prompt
text while the live frontend still dated from late August, so the deployed
backend was teaching `bench.*` slider paths that the deployed frontend would
throw on (`bench.y` fell past the then-committed `ramp.`-only short-circuit into
`setNestedValue`). Backend and frontend now agree. Four `src/` commits went out
together — `8fb58fa`, `0319041` (BN-A), `c58a2be` (BN-B fix + BN-C three
places), `608872f` (BN-D + the four side-quest fixes) — plus `619fdc37`
(react-router-dom 7.18.1 → 7.18.7, closing 7 advisories; a pre-deploy tooling
audit found the CLI unauthenticated after the Sept→Dec gap and the patch was
taken in the same pass).

**Verification method, which is the transferable part.** Production `VITE_` vars
are stored SENSITIVE, so `vercel env pull` returns every one as `""` — it cannot
confirm them, and read naively it looks like a disaster. The deploy was verified
by GREPPING THE LIVE BUNDLE for the four endpoint hosts (and for the literal
`VITE_SUPABASE_URL`, whose presence would mean an empty inline). Recorded in
`CLAUDE.md` invariant #11, because the existing "a green build proves nothing"
sentence needed the companion clause.

**R6 phase table, closed:** BN-A ✅ · BN-B ✅ · BN-C ✅ · pipeline gate ✅ ·
BN-D ✅ · BN-D drive ✅ · frontend deploy ✅. Next is R4 (rotated-basis
components + FBD on an incline) or wishlist §1 relative positioning.

### Findings 2026-12-19 — a surface slider moved after a run recorded the wrong start (VM O36), and all controls are now locked from Play until Reset

**Stage:** shipped on `mvp_handoff` (`f9c9d22`, `dbb79f3`; Bill drove both
there). Applied to `bill_dev` from a patch on 2026-12-19, gated and driven on
a local build by the GIST session, and committed and pushed the same day at
Bill's word. **Not deployed:** the live site has it after the next
`vercel --prod`.
Reply note with every number: `../Handoff_Note_from_gist_2026-12-19_slider_lock_and_table_slider.md`.

**The failure (O36).** On `marble-off-table`: Play, let the run finish, move
Table edge, Play. The second run started with the marble in the cup. A
`ramp.*` or `bench.*` slider rebuilds the geometry and arms
`pendingRecaptureRef`; after a run the bodies sit where the run left them, so
`recaptureInitialSnapshot()` took those poses as t = 0 for every body the
rebuild does not move. A change to the table's height hid it, because that
re-seats the marble. It is the failure `applyConfigInPlace` already documents,
and the 2026-08-06 "stale snapshot on run" finding above is its older cousin.
Reproduced on the unpatched `bill_dev` build on 2026-12-19: x = 12.50 m at
10 s, where a fresh run at that edge gives 17.87 m.

**Fix 1.** `handleUserControlChange` in `src/components/JsonSimulation.tsx`
wraps the Controls panel's `onChange`. For an expansion control, when the sim
is not at initial conditions, it calls `resetRunToInitialConditions` first.
**It wraps only the user's event.** Play and Reset call `handleControlChange`
for the same controls mid-sequence, and a reset on that path would null the
recording buffer during precompute. Do not move the reset into
`handleControlChange`.

**Fix 2 (Bill's idea, 2026-12-19).** Fix 1 made a surface slider reset the
picture when touched while every other slider waited for the next Play. One
rule for all controls removes the difference:
`controlsLocked = isRunning || !simAtInitialConditions`, the rule object
editing already follows (`editModeActive`). It replaces `disabled={isRunning}`
on `ControlRenderer`. `controlsLocked` does not read `pickingPosition`: that
flag claims one canvas click for Import Experimental Data and has nothing to
do with the Controls panel. Fix 1 stays as a guard behind the lock.

- **The hint.** "Press ⟲ to change these settings." under the Controls title
  (`controls.lockedHint` in `en.ts` and `da.ts`; the Danish is a model's
  draft, M7). Always rendered, `invisible` while unlocked, so the sliders do
  not shift. `data-testid="controls-locked-hint"`, `data-state` `locked` or
  `unlocked`.
- **The time bar.** After Reset the recorded run is still loaded, so the time
  bar moves the bodies with no Play. `onSeek` now sets
  `simAtInitialConditions` to false for any frame above 0, and only Reset
  sets it back. This also locks object editing while the picture is scrubbed
  off the start.

**Audiences.** Contract: unaffected. LLM: unaffected; the prompt's "REBUILDS
live" for `ramp.*` and `bench.*` sliders is still true at t = 0, which is the
only time a slider can now move. Dev team: this entry and the comments at
`controlsLocked` and `handleUserControlChange`. Teacher: the hint, and one
sentence of `/docs/facing#falling` step 5 ("The sliders are greyed out from
the moment you press Play. Press ⟲ before you move them."). Student: the hint.

**What it changes for anyone driving a sim.** A slider or switch cannot be
moved at a pause or after a run; press ⟲ first. Every VM result on sliders
after a run from before this date was measured without the lock.

**Measured on a local `bill_dev` build, 2026-12-19** (patched, against an
unpatched build of `b9bc403` side by side; 1600 x 1000, Rapier):
- `marble-off-table` at 10.00 s: fresh page 13.30 m; Table edge 11.4 after
  Reset 17.87 m, vx -0.30 m/s; Table edge back to 10 after Reset 13.30 m.
- Every sequence both builds can perform gives byte-identical graph data on
  both: fresh Play, Reset then Play, a slider set before Play, a slider set
  after Reset, on `marble-off-table` and `bowling-ball-and-feather` (air on
  and off).
- **Seen and not caused by this work:** a run after Table edge has been moved
  out and back to 10 differs from a fresh-page run in the sixth decimal from
  t = 1.77 s (the marble reaching the cup), on both builds. The readout at
  10 s is the same to two decimals. Not chased.

**A scripted event gets through the lock.** The lock is the `disabled`
attribute, and React still runs the handler for a dispatched `input` event.
After a finished run, a scripted Table edge change ran fix 1's guard: the
world went back to t = 0, the controls unlocked, and the next Play ended at
15.88 m (Marble speed 5, edge 11.4), not in the cup. A person cannot do this;
the VM toolkit's `setSlider` can, so a VM prompt must say to press ⟲ first
and to test the lock by reading `disabled`.

**Left open, on both branches:** the Debug Mode *Air resistance* menu is
disabled only while a run is playing. Changed after a run, it flips the
locked Air resistance switch and the next Play uses it with no Reset. The
data equals a normal air-off run, so nothing is wrong in the numbers; the
page shows a greyed-out switch changing. `/docs/facing#falling` sends
teachers to that menu. Not changed: the handoff allowed wording fixes only.
*(Closed, and the hint reworded, on 2026-12-20: see the next finding.)*

### Findings 2026-12-20 — Debug Mode's Air resistance menu follows the lock, and the hint names Reset

**Stage:** shipped on `mvp_handoff` (`789913b`; Bill drove it there on
2026-12-19). Applied to `bill_dev` from a patch on 2026-12-20, gated and
driven on a local build by the GIST session. Reply note:
`../Handoff_Note_from_gist_2026-12-20_air_menu_lock_and_hint.md`.

- **The menu.** `airResistanceDisabled` in `src/components/JsonSimulation.tsx`
  reads `controlsLocked` where it read `isRunning`. This closes "Left open"
  in the finding above. **Only this menu (Bill's scope):** engine, timestep,
  solver iterations, position iterations and the debug force keep their
  only-while-running rule, because none is tied to a control a teacher sees.
- **The hint** is now "Press Reset (⟲) to change these settings." and, in
  Danish, "Tryk på Reset (⟲) for at ændre disse indstillinger." (a model's
  draft, M7; "Reset" is kept because the button's tooltip is untranslated).
  The glyph alone was too small to read.

**Audiences.** Contract and LLM: unaffected. Teacher: the hint; the guide
needed no edit (`#falling` step 4 already says "Reset, Air Resistance on,
press Play"). Dev team: this entry and the comment at the prop.

**Measured on a local `bill_dev` build, 2026-12-20** (beside a build of
`62406d8`; 1600 x 1000, Rapier): on `bowling-ball-and-feather` the menu and
the switch are enabled and move together on a fresh page and after Reset, and
both are disabled during a run, at a pause, after the run and with the time
bar off the start. `marble-off-table`, which has no air switch, locks the
menu the same way, and a run with the menu on differs from one with it off.
Four runs compared across the two builds are byte-identical. The hint takes
two lines at 1024 and 1280 px in both languages, and no control leaves the
panel.

**Left open:** a sim with no controls has no Controls panel, so it has no
hint. After a run its Air resistance menu is greyed out with nothing nearby
that says why. Not measured on such a sim; read from the code
(`controls.length > 0` wraps the panel).
