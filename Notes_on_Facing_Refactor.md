# Notes on the Sprite-Facing Refactor (Feature A)

Opened 2026-12-06, retroactively: the work landed on 2026-12-05 across schema,
prompt and the in-app docs, but had no refactor-note home — the one audience of
the five that was missing. This note is that home, and its main cargo is the
**test matrix (F1–F38) below**, which is the thing the next session needs.

**Status: SHIPPED to the working tree, UNCOMMITTED, and NOT YET DRIVEN.**
The derivation is verified by harness (47/47 checks); the *picture* has never
been looked at. Facing is the one feature in this note that still owes a drive.

## Background

Every sprite in the manifest is authored facing **right** — Bill's authoring
convention, asserted 2026-12-05, and he authored all 246. So an object whose
motion is leftward renders as though travelling backwards: a `truck` with
`velocity.x: -8` drives in reverse, visibly, before the sim even starts.
29% of the library is clearly-to-strongly chiral (IoU census, `chirality.py`),
so this is a library-wide presentation defect, not a per-sim authoring slip.

## Recommended approach — one derived boolean, two consumers

`src/lib/facing.ts` → `resolveMirrored` is called ONCE per object at the
expansion seam; the result rides on `ExpandedObjectConfig.mirrored` (derived,
never authored) and is read by BOTH the sprite draw
(`renderables/visuals/Renderable.ts`, `ctx.scale(-1, 1)`) and the collider build
(`scaleManifestColliderToShape`, `mirrorX`). Picture and physics cannot disagree
because there is one boolean, not two mirrored artifacts — the same discipline as
invariant #14's drag precedent.

Full rationale lives in the `facing.ts` module header and in
`src/pages/docs/AuthoringJson.tsx` → "Sprite facing". Not restated here.

## Schema additions

- `ObjectConfig.facing: z.enum(['auto', 'left', 'right']).optional()`
  (`src/schemas/simulation.ts`), with the generated
  `modal_functions/simulation_schema.json` regenerated.
- `ExpandedObjectConfig.mirrored?: boolean` — derived, documented as never
  authored.

## Implementation touchpoints

- `src/lib/facing.ts` — NEW. `resolveMirrored`, `authoredHeadingX`,
  `NATIVE_FACING`, `NON_FLIPPING_SPRITES`.
- `src/lib/objectExpansion.ts` — the facing pass, after `seatRiders`.
- `src/physics/shapeHelpers.ts` — `scaleManifestColliderToShape(..., mirrorX)`.
- `src/components/simulation_components/objects/ObjectRenderer.tsx` — passes
  `mirrored` into the collider build; `mirrored` joins the rebuild dep list.
- `renderables/synthesize.ts`, `renderables/types.ts`,
  `renderables/visuals/Renderable.ts` — `flipX` on the visual.
- `src/simulations/facingRamps.json` + wrapper + route
  (`/simulation/facing-ramps`) — the drive fixture.

## Design rationale — the two load-bearing subtleties

**1. Reading `velocity.x` is the bug, and it is silently half-correct.**
`seatRiders` seeds a directionless ramp rider with
`{magnitude: 0, angle: downSlopeAngleRad}`. The magnitude is ZERO, so every
component form reads 0, while the ANGLE carries the only copy of the direction.
A `velocity.x` implementation therefore points BOTH ramp trucks right, and
**"both trucks face right" is the exact bug signature.** Hence
`authoredHeadingX`, which takes the angle's cosine regardless of magnitude.
This is invariant #10's polar hazard in a form **GIST manufactures itself**, so
on ramp sims the polar case is guaranteed, not occasional.

**2. The pass order is pinned from both sides.** Facing must resolve AFTER
`seatRiders` (to see the seeded angle) but BEFORE `scaleObjectToSI` (which turns
`{magnitude: 0, angle: θ}` into `{x: 0, y: 0}` and DESTROYS the angle).

**3. t = 0 only, deliberately.** The mirror is baked at body creation. A mid-run
flip would change trajectories as a function of runtime state — unrepresentable
in the frame-cache key (invariant #13) — and would inject unmodelled impulses as
the body reshaped itself (invariant #14). A live flip-on-reversal would have to
be DISPLAY-ONLY, with facing precomputed per frame so scrubbing stays
deterministic. Not built; see Open questions.

**4. The mirror is free where it matters.** Reflection is an isometry, so area
and rotational inertia are exact and **vertex counts are preserved** (Planck's
12-cap census stays clean, invariant #7); the **AABB is mirror-invariant**, so
bounding-box seating (invariant #1) and the off-canvas check are untouched. What
does move is the collider centroid, to the other side of the body origin —
physically correct for a mirrored chiral body.

**5. Not derived from the artwork, the way Scratch does it.** Scratch mirrors in
the drawable's model matrix and hit-tests the costume's alpha channel, so the
flip is free and exact. Unavailable to us: per-pixel testing yields a boolean,
never a contact manifold with a normal, so it cannot feed a rigid-body solver.
We copied the discipline, not the mechanism.

## Out of scope

- Live flip-on-reversal (display-only; see Open questions).
- A manifest-side `facing` or chirality field. `NON_FLIPPING_SPRITES` is a
  GIST-side list on purpose: the manifest is generated upstream in
  physics_sim_icon_dev, so a new field would have to be authored 246 times to be
  trustworthy, and the cross-repo vocabulary seam is a known friction point.
- Vertical facing (up/down). The library convention is horizontal only.

---

## Test matrix — F1–F38 (PROPOSED; Bill ratifies ID sets)

Drafted 2026-12-06. **Coverage marks are measured, not assumed**: ✅ = asserted
by `verify.ts` (47 checks, preserved at
`~/.claude/projects/-Users-...-gist/memory/facing-harnesses/`, re-run clean
2026-12-06); ⬜ = not covered; ⚠️ = covered-but-wrong, see the findings.

Run `npx tsx <harness-dir>/verify.ts` from the repo root. The drive fixture is
`/simulation/facing-ramps`, authored so each rung is readable off the picture.

### 1. What determines the facing — the ladder

`resolveMirrored` walks these highest-first. Rungs 3–5 all read through
`authoredHeadingX`, so every one of them is polar-safe.

| ID | Rung | Case | Expected | Cov |
|---|---|---|---|---|
| F1 | 1. explicit pin | `facing: "right"` + `velocity.x: -6` | faces **right** while moving left | ✅ |
| F2 | 1. explicit pin | `facing: "left"` + `velocity.x: +6` | faces **left** while moving right | ✅ |
| F3 | 2. opt-out list | `arrow`, auto, moving left | **never** flips | ✅ |
| F4 | 2. opt-out override | `arrow` + explicit `facing: "left"` | author wins, flips | ✅ |
| F5 | 2. opt-out | `alarm_clock` / `large_analog_clock_face` in set; `ball` not | set membership | ✅ |
| F6 | 3. velocity | cartesian `x: -6` | faces left | ✅ |
| F7 | 3. velocity | polar `angle: 180` | faces left | ✅ |
| F8 | 3. velocity | polar **`magnitude: 0`** + angle | angle alone decides | ✅ |
| F9 | 3. velocity | `x: 0`, or vertical-only (`angle: 90`) | **no signal** → right | ✅ |
| F10 | 4. appliedForce | `-x` force, velocity silent | faces left | ✅ |
| F11 | 4. acceleration | `-x` accel, other two silent | faces left | ✅ |
| F12 | precedence | velocity ≻ appliedForce ≻ acceleration | each outranks the next | ✅ |
| F13 | 5. default | bare sprite, nothing authored | faces **right** | ✅ |
| F14 | 4. polar forms | `appliedForce`/`acceleration` authored **polar** | angle decides | ⬜ polar proven on the helper, not on these rungs |

### 2. Surface × motion

**The surface does not determine facing. Only the ramp does, and only as a side
effect** — which is the part of this matrix most worth keeping.

| ID | Surface | State | Expected | Cov |
|---|---|---|---|---|
| F15 | ramp `highSide: "left"` | seated, at rest | faces **right** (seeded −30°, cos > 0) | ✅ |
| F16 | ramp `highSide: "right"` | seated, at rest | faces **left** (seeded **−150°**, cos < 0) | ✅ |
| F17 | **the pair must disagree** | F15 vs F16 | `mirrored` differs — a `velocity.x` build makes both right | ✅ **the one test that matters** |
| F18 | ramp, uphill launch | explicit polar aimed uphill | faces **uphill**; author preserved at 150° | ✅ |
| F19 | flat, `seatOn: "ground"` | `x: -6` | faces left | ✅ |
| F20 | flat, `seatOn: "ground"` | **at rest** | faces right — no signal exists | ⬜ |
| F21 | **bench**, `seatOn: "<bench>"` | **at rest** | faces right — **benches seed nothing** | ⬜ |
| F22 | bench | `x: -6` | faces left (world-frame velocity) | ⬜ |
| F23 | airborne, no `seatOn` | at rest / falling vertically | faces right | ⬜ |

**The asymmetry F20–F22 expose, and a question for Bill.**
`objectExpansion.ts:482` declines to seed velocity on a flat surface — *"nothing
to aim along on a flat surface."* So a **ramp** rider gets its facing for free
and a **bench or ground** rider never does. That is defensible (there is no
direction to infer) but it is undeclared, untested, and it means "seated at
rest" behaves differently across two of the three `seatOn` families.

### 3. Collider class — what the mirror does to the body

| ID | Collider | Manifest count | Expected | Cov |
|---|---|---|---|---|
| F24 | `polygon` (concave → compound) | 175 | mirrors via `mapV`; `makeCCW` renormalizes winding | ✅ |
| F25 | `circle` | 29 | mirror-**identical** | ✅ |
| F26 | `box`, centered | 12 | → `rectangle`, its own reflection | ⬜ trivial |
| F27 | **`box`, off-center** | **30** | mirrored centre + reversed winding | ⚠️ see finding |
| F28 | unknown name → rectangle fallback | 0 nulls today | no mirror needed | ⬜ |

### 4. Invariants to assert (properties, not scenarios)

| ID | Property | Why it matters | Cov |
|---|---|---|---|
| F29 | AABB width/height unchanged | seating + off-canvas stay untouched | ✅ |
| F30 | area preserved | isometry → inertia exact | ✅ |
| F31 | vertex count preserved | Planck 12-cap census stays clean (inv #7) | ✅ |
| F32 | centroid x flips sign | the actual physics difference | ✅ |
| F33 | **signed** winding preserved | engines want CCW | ⚠️ nothing asserts it — `verify.ts` uses `Math.abs` |
| F34 | every object carries a resolved boolean | no `undefined` leaks downstream | ✅ |
| F35 | **no mid-run re-evaluation** | t = 0 only (inv #13, #14) | ⬜ design claim, untested |
| F36 | body rebuilds when `mirrored` flips | the `ObjectRenderer` dep-list entry | ⬜ |
| F37 | **Planck parity** on a mirrored collider | inv #4 — Planck is the parity check | ⬜ |
| F38 | **a surface never mirrors** | see finding | ⬜ |

---

## Findings — 2026-12-06

**1. `corners.reverse()` is wrong, and its comment asserts the opposite
(F27/F33).** `shapeHelpers.ts:152-164` says the reverse keeps the polygon CCW
"for the engines." Measured: unmirrored gives signed area **+1.5 (CCW)**,
mirrored gives **−1.5 (CW)**. The reasoning does not hold for that branch — it
mirrors only the *centre* and then re-derives corners in a fixed CCW order, so
the list is already CCW and the reverse breaks it. **Harmless in effect**:
Rapier calls `ColliderDesc.convexHull`, and Planck's `_set` gift-wraps a hull
(`planck.js` dist, `_set`), so both are winding-agnostic. But it is dead code
with a false justification on 30 manifest sprites, and F33 means deleting it
would fail no test. **Cleanup, not a fire.** NOT YET FIXED.

**2. A ramp or bench can be mirrored, and would desync its own riders (F38).**
`makeRamp`/`makeBench` register themselves as runtime manifest entries
(`ramp-<id>`, `bench-<id>`), so surfaces flow through both `resolveMirrored` and
the collider mirror. Under `auto` they are safe — static, no motion signal, and
`regress.ts` confirms no surface mirrors across all 18 local sims. But `facing`
is schema-legal on *any* object, so an authored `facing: "left"` on a ramp would
flip the incline while `seatRiders` still poses riders from the authored
`highSide`. The generated names cannot go in `NON_FLIPPING_SPRITES` (they are
dynamic); a guard on `isStatic`, or on "carries a `ramp`/`bench` field", would do
it. OPEN.

**3. Container objects are unaccounted for.** They get a derived `svg` and reach
the same collider path; what mirroring does to a synthesized open-container
compound was not checked. Needs a row or an explicit exclusion. OPEN.

**4. No visible regression in the shipped library.** `regress.ts`: of 18 local
sims, only `rampEnergy` (`cannonball`) and `twoBoxes` (`box`) gain a mirror, and
both sprites are chirally neutral.

**5. `validate.ts` is the harness that should have run first.**
`facingRamps.json` originally shipped with `outputs` as a flat array (the real
shape is a GROUP, `{title?, values[]}`) plus a nonexistent `precision` field.
Nothing parses at runtime (invariant #1), so it RENDERED and then crashed in
`OutputGroup` on `values.map`. Zod-parse every new fixture before driving it.
Four fixtures still fail to parse and run fine anyway (pre-existing, left
alone): `appliedForce1D`/`appliedForce2D` lack `description`,
`rampEnergy`/`rampSlide` omit `objects.1.y` on a `seatOn` rider.

## Open questions

1. **Live flip-on-reversal** — display-only, facing precomputed per frame so
   scrubbing stays deterministic. Wanted, or is a t = 0 pose the right
   pedagogical object? (A car that visibly reverses direction mid-sim is a
   different teaching claim from one that starts pointed the right way.)
2. **Should a bench/ground rider infer anything?** See the F20–F22 note. A
   declared "no signal → native facing" is probably the answer, but it should be
   declared rather than emergent.
3. **A benchmark home.** No B-ID yet; `facingRamps.json`'s own description says
   to delete the fixture once facing has one. B-IDs are append-only and frozen
   once defined, so this needs Bill.
4. **Guard surfaces against an authored `facing`** (finding 2) — worth a schema
   refinement, a seam diagnostic, or nothing?

## Decisions deferred

- Fixing `corners.reverse()` (finding 1) — deliberately not bundled with the
  facing drive, so a drive regression cannot be confused with a winding change.
- Any manifest-side chirality metadata (see Out of scope).
