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

## Test matrix — F1–F39 (**RATIFIED** 2026-12-06, Bill — card A9; append-only)

Drafted 2026-12-06. **Coverage marks are measured, not assumed**: ✅ = asserted
by `verify.ts` (47 checks, re-run clean 2026-12-07; **77 since 2026-12-09**); ⬜ = not covered; ⚠️ =
covered-but-wrong, see the findings. 🔁 = re-measured against the LIVE deploy by
drive 3 (2026-12-08), appended to the row's original mark rather than replacing it;
❌ on a drive-3 note = still failing there. See Findings — 2026-12-08 (drive 3).

**The harnesses live IN THE REPO as of 2026-12-07 (card A11): `scripts/facing/`.**
They were out-of-repo in the agent memory dir until then, with absolute
`/Users/williamchurch/...` imports that ran on exactly one machine — which is
why the 2026-12-06 drive had no seam track and re-derived every property row
through the browser. All five now use relative imports and resolve their paths
from the file rather than the cwd, so they run from anywhere, including a fresh
clone on the VM:

```bash
npx tsx scripts/facing/verify.ts     # 47 seam checks — the property track
npx tsx scripts/facing/regress.ts    # which shipped sims change appearance
npx tsx scripts/facing/validate.ts   # Zod-parse every fixture (run FIRST on a new one)
npx tsx scripts/facing/mirror_stability.ts   # collider-mirror + empty-decomp census
python3 -I scripts/facing/chirality.py       # how much of the library is handed
```

See `scripts/facing/README.md`. The drive fixture is
`/simulation/facing-ramps`, authored so each rung is readable off the picture.

### 1. What determines the facing — the ladder

`resolveMirrored` walks these highest-first. Rungs 3–5 all read through
`authoredHeadingX`, so every one of them is polar-safe.

| ID | Rung | Case | Expected | Cov |
|---|---|---|---|---|
| F1 | 1. explicit pin | `facing: "right"` + `velocity.x: -6` | faces **right** while moving left | ✅ · 🔁 re-confirmed on live, drive 3 (2026-12-08) |
| F2 | 1. explicit pin | `facing: "left"` + `velocity.x: +6` | faces **left** while moving right | ✅ · 🔁 re-confirmed on live, drive 3 (2026-12-08) |
| F3 | 2. opt-out list | `arrow`, auto, moving left | ~~**never** flips~~ **flips** since 2026-12-15 (`arrow` left the list; see "LANDED 2026-12-15") | ✅ |
| F4 | 2. opt-out override | `alarm_clock` + explicit `facing: "left"` (was `arrow` until 2026-12-15) | author wins, flips | ✅ |
| F5 | 2. opt-out | `alarm_clock` / `large_analog_clock_face` in set; `ball` not | set membership | ✅ |
| F6 | 3. velocity | cartesian `x: -6` | faces left | ✅ · 🔁 re-confirmed on live, drive 3 (2026-12-08) |
| F7 | 3. velocity | polar `angle: 180` | faces left | ✅ · 🔁 re-confirmed on live, drive 3 (2026-12-08) |
| F8 | 3. velocity | polar **`magnitude: 0`** + angle | angle alone decides | ✅ |
| F9 | 3. velocity | `x: 0`, or vertical-only (`angle: 90`) | **no signal** → right | ✅ |
| F10 | 4. appliedForce | `-x` force, velocity silent | faces left | ✅ |
| F11 | 4. acceleration | `-x` accel, other two silent | faces left | ✅ |
| F12 | precedence | velocity ≻ appliedForce ≻ acceleration | each outranks the next | ✅ · 🔁 re-confirmed on live, drive 3 (2026-12-08) · ✅ **2026-12-09: a disagreement is now REPORTED** (`facing-disagree:<id>`, D-F2.3), outcome unchanged; all five pairs asserted by `verify.ts` |
| F13 | 5. default | bare sprite, nothing authored | faces **right** | ✅ · 🔁 re-confirmed on live, drive 3 (2026-12-08) |
| F14 | 4. polar forms | `appliedForce`/`acceleration` authored **polar** | angle decides | ✅ drive 2 |

### 2. Surface × motion

**The surface does not determine facing. Only the ramp does, and only as a side
effect** — which is the part of this matrix most worth keeping.

| ID | Surface | State | Expected | Cov |
|---|---|---|---|---|
| F15 | ramp `highSide: "left"` | seated, at rest | faces **right** (seeded −30°, cos > 0) | ✅ · 🔁 re-confirmed on live, drive 3 (2026-12-08) |
| F16 | ramp `highSide: "right"` | seated, at rest | faces **left** (seeded **−150°**, cos < 0) | ✅ · 🔁 re-confirmed on live, drive 3 (2026-12-08) |
| F17 | **the pair must disagree** | F15 vs F16 | `mirrored` differs — a `velocity.x` build makes both right | ✅ **the one test that matters** · 🔁 re-confirmed on live, drive 3 (2026-12-08) |
| F18 | ramp, uphill launch | explicit polar aimed uphill | faces **uphill**; author preserved at 150° | ✅ · 🔁 re-confirmed on live, drive 3 (2026-12-08) |
| F19 | flat, `seatOn: "ground"` | `x: -6` | faces left | ✅ |
| F20 | flat, `seatOn: "ground"` | **at rest** | faces right — no signal exists | ✅ drive 2 · ✅ seam-asserted 2026-12-09 (`verify.ts`: faces right, NO seeded velocity) — D-F1 |
| F21 | **bench**, `seatOn: "<bench>"` | **at rest** | faces right — **benches seed nothing** | ✅ drive 2 · ✅ seam-asserted 2026-12-09 (`verify.ts`: faces right, NO seeded velocity) — D-F1 |
| F22 | bench | `x: -6` | faces left (world-frame velocity) | ✅ drive 2 |
| F23 | airborne, no `seatOn` | at rest / falling vertically | faces right | ✅ drive 2 |

**The asymmetry F20–F22 expose, and a question for Bill.**
`objectExpansion.ts:491-492` declines to seed velocity on a flat surface — *"nothing
to aim along on a flat surface."* So a **ramp** rider gets its facing for free
and a **bench or ground** rider never does. That is defensible (there is no
direction to infer) but it is undeclared, untested, and it means "seated at
rest" behaves differently across two of the three `seatOn` families.

### 3. Collider class — what the mirror does to the body

| ID | Collider | Manifest count | Expected | Cov |
|---|---|---|---|---|
| F24 | `polygon` (concave → compound) | 175 | mirrors via `mapV`; `makeCCW` renormalizes winding | ✅ **LANDED 2026-12-06** — decomposition is now mirror-stable by construction (`mirrorShapeX`); census 18→0 / 19→0 · 🔁 drive 3: 263/263 sprite pairs an exact part-for-part reflection on live (max error 0.1 mm) |
| F25 | `circle` | 29 | mirror-**identical** | ✅ |
| F26 | `box`, centered | 12 | → `rectangle`, its own reflection | ✅ drive 2 |
| F27 | **`box`, off-center** | **30** | mirrored centre + reversed winding | ⚠️ see finding · ❌ drive 3: still CW when mirrored, 30/30 on live (D7); fix = delete the reverse, see drive-1 finding 1 · ✅ **FIXED 2026-12-09**: the reverse is deleted (VM `proposed.patch`), 30 → 0 CW. The *Expected* column above was the bug: the corners are built around the mirrored centre, so they stay CCW. Asserted by `verify.ts` (F27 rows) and `mirror_stability.ts` (box census) |
| F28 | unknown name → rectangle fallback | 0 nulls today | no mirror needed | ⬜ · ❌ **drive 3 (O1): the collider falls back but NO artwork is drawn** — `svg: "ball"` is an invisible body with a rectangle collider; the warning is a bare `console.warn`, outside the bus · ✅ **FIXED 2026-12-09:** an unknown name now draws a plain grey rectangle of the body's own footprint (the collider's shape) and reports `unknown-svg:<id>` on the bus. Checked in a browser on dev (`twoBoxes` with `boxB` served as `ball`): grey box drawn, badge 1. No headless harness can see a draw |
| F39 | **container** (synthesized open-container compound) | — | **never mirrors** — containers are excluded from auto facing (decision 2026-12-06) | ⬜ new row, asserts the exclusion · ❌ drive 3: still mirrors (wall on the wrong side, ±0.4615 m), as expected until D-F2 lands · ✅ **LANDED 2026-12-09**: never under `auto`; an EXPLICIT `facing` still flips it (Bill, 2026-12-09); asserted by `verify.ts` |

### 4. Invariants to assert (properties, not scenarios)

| ID | Property | Why it matters | Cov |
|---|---|---|---|
| F29 | AABB width/height unchanged | seating + off-canvas stay untouched | ✅ |
| F30 | area preserved | isometry → inertia exact | ✅ |
| F31 | vertex count preserved | Planck 12-cap census stays clean (inv #7) | ✅ **LANDED 2026-12-06** — now true PER DECOMPOSED PART, the metric inv #7 uses, and by construction rather than by luck; measured 0/175 in both orientations · 🔁 drive 3: per-part counts identical both facings, 263/263 on live |
| F32 | centroid x flips sign | the actual physics difference | ✅ |
| F33 | **signed** winding preserved | engines want CCW | ✅ **asserted 2026-12-06** by `scripts/facing/mirror_stability.ts` (shoelace sign per part, not `Math.abs`): 0 of 175 mirrored entries contain a CW part |
| F34 | every object carries a resolved boolean | no `undefined` leaks downstream | ✅ **headless only** — the browser cannot distinguish `undefined` from `false` (`flipX: e.mirrored === true`), so drive 2 could not see it; `verify.ts` asserts `typeof === 'boolean'` on every object, and that is sufficient |
| F35 | **no mid-run re-evaluation** | t = 0 only (inv #13, #14) | ✅ drive 2 — measured over a played run · 🔁 re-confirmed on live, drive 3 (2026-12-08) |
| F36 | body rebuilds when `mirrored` flips | the `ObjectRenderer` dep-list entry | ✅ drive 2 · 🔁 re-confirmed on live, drive 3 (2026-12-08) |
| F37 | **Planck parity** on a mirrored collider | inv #4 — Planck is the parity check | ✅ drive 2 — via the debug ENGINE select, NOT a config field (drive-2 finding 5) · 🔁 re-confirmed on live, drive 3 (2026-12-08) |
| F38 | **a surface never mirrors** | see finding | ⚠️ holds under `auto`, **FALSE under an authored `facing`** — measured: 60° rider/surface mismatch, 0.19 m interpenetration at t = 0, no diagnostic. Closed by the 2026-12-06 decision below · ❌ drive 3: unchanged to the millimetre (−60°, −0.192 m, no message), as expected until D-F2 lands · ✅ **LANDED 2026-12-09**: a ramp or bench never mirrors and an authored `facing` is reported (`facing-ignored:<id>`); asserted by `verify.ts` |

---

## Findings — 2026-12-06 (drive 1: pre-drive harnesses + code read)

**1. `corners.reverse()` is wrong, and its comment asserts the opposite
(F27/F33).** `shapeHelpers.ts:153-164` says the reverse keeps the polygon CCW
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
compound was not checked. Needs a row or an explicit exclusion. **ANSWERED
2026-12-06 (Bill): explicit exclusion — containers never auto-face.** See
Decisions below; the assertion is new row F39.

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

## Findings — 2026-12-06 (drive 2: the VM validation run)

Source: `Input_docs_for_local_testing_eval_brainstorming_etc/Dec_6_2026/runs/2026-12-06-facing/`
(`findings.md` + an offline `index.html` report with five canvas clips). 43 drives
against the deployed bundle at `/simulation/facing-ramps?simdebug=1&nosave=1`,
**0 database writes** — the agent aborted and counted every non-GET to Supabase
and `modal.run` rather than trusting `?nosave=1` alone. Facing was measured off
the `CanvasRenderingContext2D` transform determinant at each `drawImage`
(−1 = mirrored) and collider geometry off the `?colliders=1` overlay. **34 of 38
rows measured; 9 newly covered.** The agent had no repo (its checkout is at
`65b8297`, before the feature), so everything below is bundle-only evidence.

**6. The mirror is not decomposition-stable, and F31's ✅ was measured on the
wrong metric.** Reflection preserves the OUTLINE's vertex count, which is what
`verify.ts` asserted. But `scaleManifestColliderToShape` mirrors the outline and
*then* decomposes it (`shapeHelpers.ts:170-175`), and `quickDecomp`'s output
depends on the outline's orientation. Re-measured against the repo's own
`decomposePolygonShape` over all 175 `polygon` entries: **part count differs
mirrored vs unmirrored in 18 entries, and the largest part's vertex count differs
in 19** (the drive reported 17/18 — the delta is three sprites it excluded).
Confirmed specimens: `open_umbrella` 8 → 12 vertices (**exactly at Planck's
cap**), `arrow` 10 → 11, `runner` 12 → 13, `fire_truck` 9 → 11, `helicopter`
14 → 13, `ambulance` 4 → 3 parts, `recliner_side` 9 → 6.

This also makes `scaleManifestColliderToShape`'s own doc comment false where it
claims "VERTEX COUNTS are preserved, so the Planck 12-vertex cap census stays
clean (invariant #7)" (`shapeHelpers.ts:110-111`). **Structural fix, ~10 lines:
decompose ONCE unmirrored, then negate x and reverse winding per part.** Part
count and per-part vertex counts become invariant by construction, which is what
the comment already promises; it also means a sprite needs certifying once
rather than twice. NOT YET FIXED.

**7. One manifest collider is already over Planck's 12-vertex cap.**
`wooden_bucket` decomposes unmirrored to 10 parts with one of **13 vertices** —
silent truncation then hulling on Planck, a wrong collider with no thrown error.
Independent of facing; it falsifies the "library is currently clean" half of
invariant #7 (amended in `CLAUDE.md` 2026-12-06) and is recorded in
`Notes_on_Concave_Colliders_Refactor.md`. **ROOT-CAUSED later the same day, and
it is not a leaky gate:** the generator's `planckReadiness` decomposes the RAW
SVG ring while gist decomposes the `mapV`-transformed one, and the y-flip
reverses handedness — so the export gate has been validating gist's **mirrored**
collider all along (its verdict for `wooden_bucket` is byte-identical to gist's
mirrored result; 28 of 175 entries disagree between the repos). Fix is one line
in the generator, and it shrinks if finding 6 lands first.
`SVG_Generator_Open_Items.md` → SG1. The irony worth keeping: mirrored, the
same sprite drops to 9 parts / max 10, so **the mirror accidentally fixes the
only over-cap collider in the library.**

> **SUPERSEDED — the diagnosis below is wrong; kept as the record.** The engine
> rejected nothing: `quickDecomp` returned an EMPTY parts array at the fixture's
> rounded height (`box` at 2.6 × 2.364), so the body had no collider at all. The
> narrowing below missed it because it tried round sizes, not the fixture's
> (the false-green lesson under "LANDED — A6 + A8"). Fixed by A8 (`c883b43`), with
> the trigger removed upstream (SG2), and **confirmed fixed on live by drive 3,
> 2026-12-08** (as D2).

**8. Two sprites get their collider REJECTED by the engine, and it is not a
facing bug.** `box` and `spike_prime_car` show "0 parts" in the `?colliders=1`
overlay and then misbehave per engine — Planck free-falls to y = −74.64 m by
t = 4 s, Rapier sits motionless at y = 4.00 m. Narrowed against the repo: both
produce clean descriptors (`box` → a single 7-vertex polygon; `spike_prime_car`
→ a 6-part compound `[7,7,3,7,6,9]`), identically at w = 0.5/1/2/2.6/4/8,
deterministic across alternating mirrored/unmirrored calls, with no in-place
mutation of the manifest array and no name-keyed cache on the collider path; the
deployed manifest is byte-identical to the tree (338,279 bytes, 246 entries).
The overlay renders *engine truth*, so "0 parts" means **the engine rejected the
collider** — the fault is downstream of the shape descriptor, in the adapter or
the engine. Parked: `parking_lot.md` 2026-12-06. One loose thread: the drive
reports mirrored `spike_prime_car` as 7 parts where the descriptor gives 6, so
overlay part counts and descriptor part counts are not interchangeable.

**9. `environment.engine` does not exist, and nothing says so.** The drive's
prompt (mine) told it to switch engines by authoring
`environment.engine: "planck"`. The real field is `environment.physicsEngine`
(`simulation.ts:310`). The wrong key is **silently ignored** — the sim stays on
Rapier with no warning anywhere, which is invariant #1 working as designed and
exactly the class the ingestion-boundary parking-lot item is about. The drive
routed around it via the debug panel's ENGINE select, which is how F37 got
measured.

**10. F34 stays ✅.** The drive downgraded it to ⬜ on correct reasoning about
its own instrument — the browser reads `flipX: e.mirrored === true`, so
`undefined` and `false` are indistinguishable from outside. `verify.ts` already
asserts `typeof o.mirrored === 'boolean'` across every expanded object, which
settles the property. A blind instrument is not a lost row; the mark now says
"headless only".

**What could not be tested, and why it matters.** No repo on the VM meant no
`verify.ts`/`regress.ts` track, so every property row (F29–F37) was re-derived
through the browser rather than asserted at the seam. If the harnesses moved to
`scripts/facing/` with relative imports (precedent: `scripts/rapier_resting_contact/`,
commit `bf5427c`) the next drive could run both tracks and cross-check them.

## Decisions — 2026-12-06 (Bill)

**D-F1. A flat surface seeds nothing, and that is now DECLARED.** Ground and
bench riders infer no facing, because there is no direction to infer; seeding one
would invent motion the author did not write. Ramp riders get theirs for free
only as a side effect of `seatRiders` seeding a down-slope angle. Closes open
question 2. The asymmetry across the three `seatOn` families is intentional, not
an oversight — **which is precisely why it has to be stated in the `facing`
`.describe()` rather than left emergent**, since that is where an author or the
LLM would look for it.

**D-F2. The inference ladder takes the conservative branch: explicit statements
and library facts beat inference, and inference never silently overrides another
authored world-frame statement.** Rungs 3–5 (velocity → appliedForce →
acceleration) are *assumptions* — good ones, but assumptions — and the author
always has the explicit `facing` field as the escape hatch, which is what makes
it safe to narrow them. Four paths close:

1. **A surface's own `facing` is ignored** (drive-1 finding 2 / F38). Ramp and
   bench orientation is derived from `highSide` / `from` / `to`; an authored
   `facing` is a second, conflicting statement. Ignore it on expansion-derived
   surfaces and report on the diagnostics bus, on the `ramp-derived-wins:`
   precedent. Makes F38 true by construction. Closes open question 4.
2. **Containers never auto-face.** `walls: "right"` *is* a world-frame facing
   statement; auto facing would silently overrule it, and a `walls: "right"`
   wagon moving left ends up with its wall at the front. Closes drive-1 finding
   3; asserted by new row F39.
3. **Cross-rung disagreement is reported, not silently resolved.** Velocity says
   left while `appliedForce` says right (a decelerating body) — the outcome does
   not change (velocity is the better proxy for which way a thing is going), but
   the disagreement goes on the bus.
4. **The opt-out list's two reasons get separated.** `NON_FLIPPING_SPRITES`
   currently conflates "has no motion to infer from" (`arrow` — where mirroring
   is correct and probably wanted, which is why F4 lets an explicit pin win)
   with "mirroring is never valid" (`alarm_clock`,
   `large_analog_clock_face` — text and numerals come out backwards, and an
   explicit pin should NOT win). The second is a property of the sprite, so it
   belongs in the manifest as a `mirrorable: false` flag emitted by the SVG
   generator, not a hardcoded list in TypeScript. **This is the one part of D-F2
   that is not implementable inside gist alone** — it crosses into the generator
   repo, and it is the facing-side hook for the certified-collider-tier idea
   (`GIST_Physics_Wishlist.md` §15).

**RATIFIED 2026-12-06 (Bill, card A1): the appliedForce and acceleration rungs
stay.** *"Agreed!"* Deleting them would make a body that starts at rest and is
pushed leftward face right — a confidently wrong answer with no author error to
point at, which is worse than the assumption it replaces. The conservative
principle in D-F2 is about inference not overriding *statements*; nothing is
overridden in rungs 3–5, because there the author said nothing else. Close the
conflicts, keep the rungs.

**Where D-F1 and D-F2 have to land (audience model).** ~~Both are **DECIDED, NOT
LANDED** — nothing below is in code yet.~~ **LANDED 2026-12-09**, items 1–3 of
D-F2 and all of D-F1, in every row below except the generator's `mirrorable`
(item 4, SG3). See "LANDED 2026-12-09" below.

| Audience | D-F1 (flat seeds nothing) | D-F2 (conservative ladder) |
|---|---|---|
| **The contract** (`simulation.ts` structure) | unaffected — no new field | unaffected for 1–3; item 4 needs a manifest-schema field (`mirrorable`), which is the generator's contract, not the sim schema's |
| **The LLM** (`.describe()` + `gist_instructions.py`) | **required** — the `facing` describe currently says a ramp rider faces down-slope but is silent on bench/ground | **required** — "a `facing` on a ramp or bench is ignored" is authorable-and-wrong, so the prompt must say it |
| **The dev team** (`/docs`, refactor notes) | this entry | this entry; `RefactorRoadmap.tsx` when the work starts |
| **The teacher** | unaffected — invisible at authoring level | unaffected, with one caveat: items 1–3 add bus messages, and the bus is DEV-gated |
| **The student** | unaffected | unaffected |

## Ratified — 2026-12-06 decision console (Bill)

All 16 cards answered: **15 decided, 1 deferred** (A3, above), 0 discuss-live.
Capture: `Decision_Console_2026-12-06/copied_markdown_from_answers.txt` — the
console's file write-back produced 0-byte files and the verdicts were recovered
from `localStorage`; this section is the record, that file is only the capture.

**Ratifications with no change to what is written above:** B1 (D-F1, flat
surfaces seed nothing — closes open question 2), B2 (D-F2 items 1–3 — closes
open question 4 and drive-1 finding 3), B3 (the invariant #7 amendment — see
`Notes_on_Concave_Colliders_Refactor.md`), B4 (F34 stays ✅, *headless only* —
keep the parenthetical permanently; the provenance is the useful part).

**A2 — the `mirrorable` flag is approved, and it is a HARD OVERRIDE.** Bill:
*"we can push on the SVG generator to include mirror-able or similar manifest
element."* `mirrorable: false` beats an explicit authored `facing` and reports on
the bus — a backwards clock face is never what an author meant, and it is the one
case where the library genuinely knows better than the author. `arrow`-style
entries stay OUT of the flag: they need no opt-out, because rung 3–5 silence
already lands them at "faces right", and F4 lets an explicit pin win. This is the
facing workstream's only cross-repo dependency → `SVG_Generator_Open_Items.md`
SG3.

**A6 — the mirror-stability fix lands NOW, standalone.** Bill: *"Makes good
sense as stated. All win. No down-side!"* Decompose ONCE unmirrored, then negate
x and reverse winding per part (drive-2 finding 6; site
`shapeHelpers.ts:170-175`). Not bundled with wishlist §15 and not waiting on the
Rapier bump: it is small, it halves every future census, and it turns the false
doc comment at `shapeHelpers.ts:110-111` into a true one. **Land it in the same
commit as the A8 zero-part guard** — both are `shapeHelpers.ts` correctness.

**B4 carries a standing instruction, wider than this card.** Bill: *"lets predict
other issues like this because I'll rely on the VM's in-browser testing heavily
as we move toward MVP."* F34 was marked ⬜ by a blind instrument, not by a failing
property — the browser reads `flipX: e.mirrored === true`, so it cannot
distinguish `undefined` from `false`. **Before writing the next drive prompt,
enumerate which matrix rows that drive's instrument is structurally incapable of
settling, and say so in the prompt** rather than discovering it in the results.
Seam properties need the seam track (`verify.ts`); the browser track measures
pictures. This is also the argument for card A11.

### LANDED 2026-12-06 — A6 + A8, one `shapeHelpers.ts` commit

Both fixes are in the tree, with the instrument that measures them
(`scripts/facing/mirror_stability.ts`, README alongside).

**A6 — `mirrorShapeX`.** The polygon path now decomposes the CANONICAL
(unmirrored) ring and reflects the resulting PARTS (negate x, reverse winding per
part). Part count and per-part vertex counts are mirror-invariant **by
construction**, so a sprite is certified once rather than twice, and the false
doc comment at `shapeHelpers.ts:110-111` is now true — it had asserted the
clean-census property for ~7 months while the code did the opposite.

**A8 — the empty-decomposition guard.** `quickDecomp` returning `[]` no longer
falls through as `{type:'compound', parts: []}`. It falls back to the outline's
convex hull and reports on the diagnostics bus.

| Check (all 175 `polygon`/`convex` entries, both orientations) | Pre-fix | Post-fix |
|---|---|---|
| part count differs mirrored vs unmirrored | 18 | **0** |
| largest part differs | 19 | **0** |
| total area preserved by the mirror | ✅ | ✅ |
| mirrored entries containing a **CW** part (F33) | unasserted | **0** |
| final shapes with no collider | 2 sprites | **0** |
| `quickDecomp` returned empty (the hazard itself) | — | **439 of 185,150 cells (0.237%)**, still only `box` + `spike_prime_car` |

**A/B against pre-fix code** (`git stash` on the one file, per-part vertex dumps,
diffed): **unmirrored output is byte-identical across 525 cells** — existing sims
untouched, the regression that actually mattered — and **mirrored output changes
in exactly 18 sprites by part count and 19 by largest part**, naming the same
specimens this note already cited. The predicted numbers and the measured ones
agree exactly.

**Three things worth carrying forward.**

1. **The first version of the harness was a FALSE GREEN, and the reason is this
   project's own lesson.** It swept width only and derived height from each
   sprite's aspect ratio — reporting zero zero-part cells — while the documented
   `box` failure sits at the fixture's *rounded* height 2.364, not the exact
   aspect height 2.3636. Neighbouring cells, opposite answers. **Sweep `w` and
   `h` independently**, or the instrument certifies a library that still breaks.
   The sensitivity class reproduced itself inside the tool built to check it.
2. **The guard did not remove the hazard; it made it survivable.** Those are
   counted separately on purpose. The trigger still wants removing at the
   generator (SG2) — 439 reachable cells is not "fixed".
   > **✅ CLOSED 2026-12-08.** The generator removed the trigger at its DB write
   > boundary; gist re-measured the sweep at **0 of 199,962 cells**. The guard
   > stays as the backstop.
3. **`wooden_bucket` now reads `13/13` where it used to read `13/10`, and that is
   the fix working.** The mirror used to *accidentally* hide the only over-cap
   collider in the library; with one canonical decomposition nobody can conclude
   "it's fine when it faces left." It still needs SG1 plus a re-authored outline.
   > **✅ BOTH DONE 2026-12-08.** SG1 landed upstream (one y-flip, now that A6
   > gave gist a single ring) and Bill re-traced the outline by hand to 2 parts /
   > max 8. The library's over-cap count is **0**. Full record:
   > `Notes_on_Concave_Colliders_Refactor.md` → Findings 2026-12-08;
   > cross-repo close-out: `SVG_Generator_Open_Items.md`.

**Deliberately NOT touched:** `corners.reverse()` on the off-center `box` branch
(drive-1 finding 1 / D7). It stays in "Decisions deferred" — it does not go
through decomposition, so A6 does not reach it, and bundling a winding change
with this commit would blur a future drive regression.

### Work order that falls out of these verdicts

1. ~~**`shapeHelpers.ts`, one commit** — A6 mirror-stability + A8
   empty-decomposition guard.~~ ✅ **DONE 2026-12-06**, see above.
2. ~~**A11** — move the facing harnesses to `scripts/facing/`.~~ ✅ **DONE
   2026-12-07**, on the `scripts/rapier_resting_contact/` precedent (`bf5427c`).
   All five instruments are in-repo with relative imports and cwd-independent
   paths (verified by running each from outside the repo), so the next drive can
   run the seam track and cross-check the browser track. `validate.ts` came
   along and is NOT facing-specific — it is a Zod fixture linter for the whole
   `src/simulations/` tree, and the thing to run first on any new exhibit.
3. ~~**The LLM audience** — the `facing` `.describe()` + `gist_instructions.py`
   clauses for D-F1 and D-F2 (the audience table above).~~ ✅ **DONE
   2026-12-09**, with the code it describes; see "LANDED 2026-12-09". Reaches
   model-authored sims on the next `modal deploy`.
4. **Cross-repo** — SG1/SG2/SG3 in `SVG_Generator_Open_Items.md`, sequenced
   behind step 1 (see A7 there).

## Findings — 2026-12-08 (drive 3: the re-check against live)

Source: `GIST_Sim_Work/VM_Agent_Testing_of_Gist/2026-12-08-facing-recheck/`, a
sibling of the `Two_REPOS…` folder and outside both repos (`findings.md` plus an
offline `index.html`; `proposed.patch` beside them). It had three targets: the
live bundle `index-CKvsrOSN.js`, a local dev build of a copy at `b98c2bf`, and the
seam harnesses run on that copy. Live and `b98c2bf` were the same build: Bill
deployed `b98c2bf` on 2026-12-08, the bundle name matches a local build, and the
VM found `splitOverCapRing` in the minified code. **0 sims created and 0 write
attempts**: all 94 `writes` fields are empty, which the orchestration session
spot-checked. This is the first drive to run both tracks together, browser and
seam, which is what A11 was for.

**Verdict: every commit since drive 2 does what it claims, and nothing
regressed.** Every headline facing row passed on live and on dev, both as a
picture and as a resolved value (the 🔁 marks in the matrix).

The drive used the VM's own Dec 6 defect IDs. Here they are mapped to this note:

| VM ID | Here | Drive 3 (measured) |
|---|---|---|
| D1 `wooden_bucket` | drive-2 finding 7 | ✅ **closed on live.** All 14 variants render (both engines × both facings × static, dynamic, pinned, moving, wide, seated): 2 parts `[3, 8]`, an exact reflection |
| D2 `box`, `spike_prime_car` with no collider | drive-2 finding 8 | ✅ **closed on live.** 4 sizes each, including the fixture's 2.6 × 2.364, both facings, both engines: every body has a collider and rests on the floor (gap −0.004 to +0.026 m). Positive control: the pre-swap manifest served through a client-side route override made `collider-empty-decomp` fire, and **the A8 hull held in production** (the car's 13-vertex hull was split `[7, 8]`) |
| D6 mirrored decomposition | drive-2 finding 6 | ✅ **closed on live.** Browser census: 263/263 pairs are an exact part-for-part reflection, max vertex error 0.1 mm |
| D7 mirrored off-centre box is CW | drive-1 finding 1 | ❌ unchanged, 30/30. The VM's one-line `proposed.patch` deletes the reverse; in its copy that took the CW count 30 → 0 with `verify.ts` still 47/47 and the polygon hash unchanged |
| D4 / D3 | F38 / F39 | ❌ unchanged to the millimetre, as expected until D-F2 lands |
| D5 | not recorded here before | ❌ still present. Changing `environment.physicsEngine` through Tweak JSON blanks the page with `RapierAdapter: world not initialized (call init() first)`. Debug-panel only |
| O1 | F28 | ❌ still present. An unknown `svg` gets a rectangle collider and **no artwork**, and a `console.warn` that never reaches the bus |

**The over-cap split works in a browser.** The VM served the pre-swap library at
the documented crossings (`dress_shoe` ×1.34, `cactus` ×1.41, `pumpkin` ×2.08,
which its own `quickDecomp` run reproduced exactly). The largest part was 8, the
outline unchanged (IoU ≥ 0.9999), no `collider-overcap` fired, and the bodies
rested on both engines. **The seam track matched every baseline**: `verify.ts`
47/47, `overcap_split.ts` `0d81875d80b49297`, `mirror_stability.ts --sweep` all
zeros, `regress.ts` 18 / 3 mirrored / 2 bus messages, and `validate.ts` the 4 known
failures with no fifth.

**Which diagnostics reach a user on live.** The VM measured this three ways:
whether the call site is DEV-gated, whether the message string survives in the
production bundle, and whether it fires when triggered on live.

- `collider-overcap` is DEV-gated and stripped from production. It is now also
  **unreachable in any build**, because `splitOverCapRing` runs first. It is an
  assertion on the split, not a report on the library.
- `collider-empty-decomp` and `checkOffCanvas` **reach the console on live**:
  `reportDiagnostic` calls `console.warn` unconditionally. Only the badge is
  DEV-gated.
- The unknown-sprite warning reaches the console on live but **never enters the
  bus in any build**, so no badge shows it even in dev.

So "every seam diagnostic is invisible in production" is true for a user who never
opens the console, and false for the console. That is what makes the VM's console
harvest a real instrument on live.

**Corrections and loose ends from the drive.**
- The VM's Dec 6 report said `checkChapterSplit` printed nothing. It did: the
  Dec 6 F11, F12 and F14 logs carry it. This note never repeated the claim, so
  nothing here changes. It is recorded so the Dec 6 report is not cited for it.
- O9 (new, low severity): an intermittent, non-fatal `unreachable` page error at
  the debug panel's Rapier → Planck switch. It hit 4 of 6 times on dev and 0 of 6
  on live in a targeted repro, plus **one occurrence on live** during the drive
  itself (the D2 Planck clip), so it is not dev-only. Not attributed. It is
  recorded against the Rapier upgrade in `Notes_on_Engine_Upgrades_Refactor.md`.
  **2026-12-10:** not harmless after all (a later Rapier world blanks the page), and
  closed for the dropdown by making the switcher reload the page; see that note.
- The `--sweep` ran in 4 s on the VM. It runs in 3.1 s on Bill's Mac (measured
  2026-12-09), so the "~2 min" in the harness README was stale, not a short run.
- **For the next drive prompt (B4):** the VM's `klib.runFor` exits early during a
  slow Planck precompute, so fix it before reuse. The draw-call recorder keys
  sprites on `drawImage`, so any fallback that draws with `fillRect` will still
  read as "no sprite draw". Predict that in the prompt.
- `exported_by` is still in the live manifest; that is the generator's to fix
  (parent `CLAUDE.md`, open item 8).

## LANDED 2026-12-09 — D-F1, D-F2 items 1–3, D7, and O1

Planned with Bill on 2026-12-09 after drive 3, and done as separate changes,
each followed by the four harnesses. Final numbers: `verify.ts` **77/77** (was 47);
`overcap_split.ts` `0d81875d80b49297` (unchanged throughout); `mirror_stability.ts
--sweep` all zeros, with the new box line at 0; `regress.ts` 18 sims / 3 mirrored /
15 byte-identical / 2 bus messages, the same as before every step. So **no shipped
fixture changes appearance or gains a message.**

**1. O1, unknown sprite.** An unknown `svg` now draws a plain grey rectangle of the
body's own footprint, the same shape as its fallback collider, and reports
`unknown-svg:<id>` on the bus. The rectangle is decided at DRAW time
(`visuals/Renderable.ts`), because synthesis and the seam can run before the
manifest gate. Checked in a browser on dev (`twoBoxes` with `boxB` served as
`ball`, nothing on disk changed): grey box drawn, badge "⚠ Diagnostics (1)".
Known gap, shared with A8's `collider-empty-decomp`: the bus clears on every
re-expansion, but `ObjectRenderer` only reports again when it rebuilds that body.
This closes contract item F ("falls back to a rectangle and reports it") for the
picture as well as the collider.

**2. Surfaces and containers (D-F2 items 1–2, plus D-F1's assertions).**
`resolveMirrored` gains a rung 0: a `ramp` or `bench` never mirrors, whatever it
authors, and `checkFacingIgnored` reports an explicit `facing` on one (any value,
`"right"` included). A container never mirrors under `auto`. **An explicit `facing`
on a container still flips it. That is Bill's call (2026-12-09), widening the
original decision:** teachers read and edit the JSON, a container is just another
object to them, and the same affordance should work on it. Dropping `auto` is what
saves the headaches. D-F1 needed no code (flat seating never seeded a velocity);
it is now asserted.

**3. Cross-rung disagreement, and the seed ranks last (D-F2 item 3 plus
option A).** Planning found the one place the decided design did not fit the code:
`seatRiders` writes a down-slope velocity into a ramp rider that authored none, and
the ladder read it as authored. A cart pushed UP-slope by `appliedForce` therefore
faced down-slope, and a naive disagreement check would have reported a conflict
nobody wrote. **Bill chose option A:** the seed is GIST's inference, so it now
ranks below `appliedForce` and `acceleration` (rung 4½, `facingRungs` in
`facing.ts`). It still decides when nothing else is authored, so F15–F17 are
unchanged. The seam tells a seeded velocity from an authored one by reference,
because `seatRiders` keeps the authored object whenever it does not seed, so no
marker field was added. `checkFacingDisagreement` reports `facing-disagree:<id>`
when two AUTHORED rungs point opposite ways under `auto`, leaving the outcome as
the ladder decides. An authored `{magnitude: 0, angle}` is authored, so it still
outranks and can be one side of a disagreement.

**4. The LLM audience.** The `facing` `.describe()` (with
`simulation_schema.json` regenerated; the diff is that one string) and
`gist_instructions.py` §7 now say: flat surfaces infer nothing; a pushed ramp
rider faces the push; surfaces never mirror; containers never auto-face but can be
pinned; and velocity decides a disagreement. **Model-authored sims see it only
after a `modal deploy`** (invariant #11), which is Bill's to run. The BYO prompt
has no facing text, so nothing changed there.

> **Deploy state, end of 2026-12-09.** Bill ran `modal deploy` for
> `generate_simulation.py` and `remix_simulation.py` from a clean tree at
> `b0a6d64`, so **the LLM audience is live**. **The frontend is NOT deployed yet**
> (`vercel --prod` still pending): the live bundle is `index-CKvsrOSN.js` =
> `b98c2bf`. Until it ships, the two halves disagree in one way a model-authored
> sim can hit. The prompt now says a container never auto-faces, but the LIVE
> resolver still auto-faces one, so a container authored moving left mirrors its
> wall to the other side on gist-bill-dev. Surfaces are safe either way, because
> the prompt now tells the model not to put `facing` on one. O1's grey rectangle
> and `/docs/facing` are also frontend-only. **Ship the frontend next.**

**5. D7.** The VM's one-line patch, applied unchanged: no `corners.reverse()` on
the off-centre box branch. `mirror_stability.ts` gained a box census, which read
**30** mirrored CW boxes before the patch and **0** after; `verify.ts` gained F27
rows. Neither engine is affected today (both build a hull), so this is
correctness of the descriptor, not of a trajectory.

**6. A teacher-facing page, `/docs/facing` (`src/pages/docs/Facing.tsx`).** At
Bill's request, the first docs page written for a teacher rather than the dev
team, and deliberately scoped to this one feature: what facing is, the rules in
plain language, which objects never turn on their own, and how to pin a facing
in a prompt or in the JSON. It is the seed of a future teacher guide, **not** that
guide. Change it whenever the facing rules change: it is the teacher audience's
copy of the ladder.

**Still open on this track:** `mirrorable` (SG3, the generator's), F28's badge
staleness above, D5, O9, live flip-on-reversal (open question 1), and a benchmark
home (open question 3).

## LANDED 2026-12-15 — the opt-out list covers every `mirrorable: false` name, by hand

**What was decided (Bill).** `NON_FLIPPING_SPRITES` in `src/lib/facing.ts` now
holds `milk_carton` and `billiard_ball_1` to `billiard_ball_15` as well as
the two clocks: 18 names, the manifest's `mirrorable: false` set exactly. The cause was #1762 on live, where a
10 ball moving left was drawn with its numeral backwards. This is the small
fix, chosen over the full SG3 (read `mirrorable` from the manifest, as a hard
override of an explicit `facing`), which stays after the MVP. The rungs are
unchanged: an explicit `facing: "left"` still mirrors a listed sprite.

**`arrow` left the list the same day (Bill).** It is `mirrorable: true`, and
the sprite is an archery arrow: shot to the left, it should point left. On
the list it flew tail-first unless the author pinned it, and the prompt tells
the model never to pin an arrow. This is where the 2026-12-06 decisions
pointed (decision 4 above and A2: `arrow` "needs no opt-out"). What changes:
an `arrow` with a leftward velocity, applied force or acceleration now
mirrors at t = 0; with no motion it faces right as before; an explicit
`facing` still wins. What is lost: an arrow used as a still pointer that also
carries a leftward motion cue now turns; the author pins it with
`facing: "right"`. **The prompt lost one sentence to match (Bill):** "Never set it on an
`arrow` — the runtime already refuses to auto-flip sprites whose left/right
orientation carries meaning" is deleted from `gist_instructions.py`. Nothing
replaces it: the runtime handles the 18 without the model's help. It takes
effect at the next Modal deploy of generate and remix; until then the
deployed prompt still carries the sentence, which only stops the model
pinning an arrow. **Why the rule existed:** both reasons recorded on
2026-12-06 ("direction is the meaning", "has no motion to infer from")
describe a pointing arrow. The sprite is an archery arrow, a projectile. The
name was most likely read without the picture. Vector arrows (`showVectors`)
are unrelated: they have no sprite and no `facing`.

**Driven on live by Bill, 2026-12-15** (frontend `b9bc403`): sims he
generated and remixed drew the arrow pointing along its motion, and billiard
balls did not flip with the direction of their velocity. Sim numbers not
recorded. Not driven: an arrow on a ramp, Planck.

**What keeps the hand copy honest.** `verify.ts` (86 checks, was 77) reads
`public/renderables/manifest.json` and fails if the set and the manifest's
`mirrorable: false` names differ in either direction. So a library export that adds one fails
`npm run check` until the name is added.

**Audiences.** Contract: unaffected. LLM: one sentence about `arrow` deleted from the
prompt (below); the model's `facing` field means what it did. Dev
team: this entry, the comment on the set, and the SG3 entry in
`SVG_Generator_Open_Items.md`. Teacher: `/docs/facing` now names clock
faces, billiard balls and the milk carton as left alone (Bill said yes the
same day). Student: the numerals now read correctly.

**Seen and not seen.** On a local build a 3 ball moving right and a 10 ball
moving left both read the right way round. No fixture uses any of the sixteen
names. Planck and a saved live sim were not driven. Pictures and method:
`../Handoff_Note_from_gist_2026-12-15_no_mirror_list.md`.

## Open questions

1. **Live flip-on-reversal** — display-only, facing precomputed per frame so
   scrubbing stays deterministic. Wanted, or is a t = 0 pose the right
   pedagogical object? (A car that visibly reverses direction mid-sim is a
   different teaching claim from one that starts pointed the right way.)
2. ~~**Should a bench/ground rider infer anything?**~~ **ANSWERED 2026-12-06
   (Bill): no — and declare it.** See Decisions below.
3. **A benchmark home.** No B-ID yet; `facingRamps.json`'s own description says
   to delete the fixture once facing has one. B-IDs are append-only and frozen
   once defined, so this needs Bill. **DEFERRED 2026-12-06 (Bill, card A3), with
   a reason that is a general rule and not a delay:** *"The benchmark prompt needs
   to overlap with a good pedagogical prompt. This is the diorama rationale — what
   we decide is in service of the benefit of GIST to science/STEM classrooms."*
   So a B-ID is not minted to cover a feature; it is minted when a prompt teaches
   something a classroom wants. Facing has no such prompt yet, and inventing one
   to retire a fixture would invert invariant #6 (curriculum leads capability).
   **Keep `facingRamps.json` either way** — with `?nosave=1` it is the fastest way
   to vary facing in place, which is a different job from a frozen benchmark.
4. ~~**Guard surfaces against an authored `facing`**~~ **ANSWERED 2026-12-06
   (Bill): guard it** — the conservative branch. See Decisions below.

## Decisions deferred

- ~~Fixing `corners.reverse()` (finding 1)~~ — **done 2026-12-09**, in its own
  change after drive 3 re-measured it (D7). See "LANDED 2026-12-09".
- Any manifest-side chirality metadata (see Out of scope).
