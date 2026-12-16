# SVG generator — open items that belong to the other repo

**Open this doc when working in
`../physics_sim_icon_dev`** (a sibling of this repo; both live in
`/Users/williamchurch/Documents/CRCS/Tufts/GIST_Sim_Work/Two_REPOS--gist_and_sim_icon_dev_generator/`
since 2026-12-08)
(the generator; its roadmap is `Dev_Tasks.md`, the counterpart to gist's refactor
notes. A stale `physics_sim_icon_dev copy` also exists — ignore it.)

Opened 2026-12-06, out of the sprite-facing validation drive. Everything here was
found from the **gist** side and cannot be verified from gist — that is exactly
why it needs its own doc. Each item names what gist expects, what the generator
does today, and how to tell when it is done.

> ## 🎯 Bill's charge for this doc (2026-12-06 decision console, cards A2/A5/A7/B3)
>
> *"After this set of decisions, I need to bring to the SVG Gen repo clear
> rationale for necessary changes and new additions. We need to make sure that
> the two products — SVG Generator and GIST — talk the same language and use the
> same core algorithms where colliders are concerned."*
>
> **So this doc has a job beyond tracking: it is the rationale packet Bill carries
> into the other repo.** Two consequences for how to write in it:
>
> 1. **Every item states WHY in gist's terms before it states what to change.** A
>    generator-side reader has no access to gist's measurements, so an item that
>    says only "flip the ring" is unactionable and unarguable. SG1 is the model.
> 2. **"Same language, same core algorithms" is the standing goal, and SG1 is the
>    proof it is not yet true** — two repos, the same cap, the same library, the
>    same algorithm, and **different rings**, which went unnoticed for the
>    library's whole history precisely because both sides reported "zero
>    over-cap" while disagreeing with each other. Shared vocabulary is not
>    enough; the *inputs* have to match too.
>
> **Sequencing, decided:** gist lands the mirror-stability fix FIRST (card A6 —
> decompose once unmirrored, then mirror the parts). After that gist has exactly
> ONE ring, and most of this doc collapses to "match it", which is a far easier
> thing to ask of the other repo than "reproduce our transform pipeline."
>
> ## 2026-12-15: four entries copied by hand from the generator's database (Bill)
>
> Bill edited four sprites in the generator, where they are saved in its
> Supabase database, then downloaded the SVGs and colliders and inserted them
> by hand into gist's `public/renderables/`. No export was run. So the
> generator already holds these changes, and the next export should carry them:
> - `box`, `car`, `dynamics_cart`: polygon collider replaced by a `box`
>   collider (`center`, `width`, `height`).
> - `skier_side_view`: 11 fewer outline vertices.
> - `box.svg` redrawn; `car.svg` has its cabin moved back.
>
> gist's collider hash is now `4ad1febd88b95b23` (was `0d81875d80b49297`), and
> `npm run check` passes: largest part 12, no cell without a collider.
> **To check at the next export:** these four entries come out the same as the
> hand copies. If the hash moves, compare them first. Not checked from gist:
> the generator's database itself, and whether `exported_at` and the entries'
> `version` numbers in gist's manifest match it.
>
> ## ✅ HANDOFF CLOSED — SG1 + SG2 reported back and CONFIRMED from gist (2026-12-08)
>
> **The report is `../physics_sim_icon_dev/SG_Response_for_GIST.md`** (generator
> session 2026-12-07; generator-side record = `Dev_Tasks.md` Task 17). Read that
> for SG1/SG2 rather than this doc's item text, which is now history.
>
> **Both are done on both sides, and gist has verified it with its own
> instrument** — the step the response listed as the one thing still open:
>
> | gist's `scripts/facing/mirror_stability.ts` | before (246 items) | now (264 items) |
> |---|---|---|
> | over Planck's 12-vertex cap | 1 (`wooden_bucket` 13/13) | **0** |
> | entries decomposing to ZERO parts | 0 | **0** |
> | `--sweep` hazard cells | **439** of 185,150 | **0** of 201,020 |
> | mirror part-count / largest-part / area / CW-part deltas | 0 | **0** |
>
> `box` now censuses `1 part [6]` and `spike_prime_car` `6 parts max 8` — neither
> needs A8's hull fallback at any size in the grid. **The A8 guard stays**: it is
> the backstop for anything that still lands on ±ε after scaling, and the
> trigger was removed at the generator rather than made impossible.
> `scripts/facing/verify.ts` is 47/47 and `validate.ts` is at its recorded
> 4-fixture baseline, so the swap disturbed neither seam.
>
> **Library swap, for the record:** Bill replaced `public/renderables/` wholesale
> on 2026-12-08 from `physics-sim-svgs-2026-12-08_colinear_fix.zip`.
> gist now serves **264 items** (`exported_at 2026-12-08T01:32:35.046Z`,
> `export_mode: all_approved`, `manifest_version` still 2), verified **1:1 with
> its 264 SVGs, zero orphans either direction**, all 264 `status: approved`.
> Entry count 246 → 264, polygon colliders 175 → 190, so **part-profile and cell
> totals are NOT comparable across the changeover** — only the hazard and
> over-cap counts are.
>
> **Two gist-side consequences the response could not see — see the new
> § "Fallout from the 2026-12-08 swap" at the bottom of this doc:** the deleted
> `cup` sprite does break two local fixtures (the response's name-check
> attributed those hits to the container path; they are real `"svg": "cup"`
> references), and gist's answer to the response's Q1 is **yes, gist distorts
> aspect routinely**, which changes what an authoring-time gate can promise.
>
> **Status of the cards that point here:** A2 → SG3 (approved, hard override),
> A4 → SG2 + SG4 + SG5 (three rules accepted, two held), A5 (SG2 and SG3 do NOT
> wait on the certified-tier track), A7 → SG1 (fix the gate, not the sprite),
> B3 → SG1/SG5 (the invariant #7 amendment's consequences).

> ## ✅ 2026-12-08 (later): gist now GUARANTEES ≤12 per part — read this before SG5
>
> gist's `decomposePolygonShape` now cuts any convex part over 12 vertices into
> under-cap convex pieces after scaling (`splitOverCapRing`; lossless — same
> silhouette, area, mass). The hull fallback goes through the same cut. Measured
> with `scripts/facing/overcap_split.ts`: shipped library byte-identical across
> 199,962 cells; the pre-swap library goes 2,178 over-cap cells → 0.
>
> **What that changes for the generator, in one place so SG5 need not be re-read:**
>
> | Item | Before | Now |
> |---|---|---|
> | Over-cap part reaching Planck | possible under aspect distortion | impossible, by construction |
> | Generator's 12-vertex gate | gist's safety net | authoring hygiene; a miss is no longer a wrong collider |
> | ≤8 ratchet (SG5) | margin against the cap | no correctness role; optional tidiness |
> | Generator Task 18 (rotate / ladder / compound / swept warn) | headroom tooling | **parked by Bill 2026-12-08**, until after the MVP |
> | gist card A10, vertex census | owed | nothing left to catch |
> | gist card A10, `svg`-names-resolve check (SG7) | owed | **still owed** |
> | SG2 collinear filter | shipped, confirmed two-sided | unchanged: keep it |
> | SG3 `mirrorable` | wanted | **generator side delivered 2026-12-09**; gist does not read it yet (see SG3) |
>
> SG5's text below is history from here on. Where it says the guarantee is "not
> proposed as work" or that A10 is "what GIST owes", this block supersedes it.
>
> **Confirmed on live, 2026-12-08 (VM facing re-check against `b98c2bf`).** The
> re-traced `wooden_bucket` renders in all 14 variants (2 parts `[3, 8]`); `box` and
> `spike_prime_car` have colliders at every size tried; the split holds in a
> browser. **`exported_by` is still in the live `/renderables/manifest.json`**,
> holding an email address, publicly readable. That fix is the generator's
> export, followed by a fresh export here. Do not hand-edit the manifest.
> **✅ Fixed in the repo 2026-12-09:** the generator's re-export (exported
> 2026-12-09T16:56:53Z, `manifest_version` 3) drops `exported_by`; no value in the
> file contains `@`. It leaves the live site when the frontend is next deployed.

> **Division of labor (settled 2026-08-07, unchanged):** gist single-sources
> decomposition *for physics*; the generator runs the same decomposition
> *for verdict only*. The generator prevents bad colliders from shipping; gist's
> dev warn is the backstop. See the `cross-repo-collider-vocabulary` memory for
> the full name-mapping table (`MAX_CONVEX_VERTICES` ↔
> `PLANCK_MAX_POLYGON_VERTS`, `planckReadiness` ↔ `warnOnOverCapParts`, …).

---

## SG1 — ⚠️ THE GATE MEASURES THE WRONG RING (found 2026-12-06, highest priority)
> **✅ DECIDED 2026-12-06 (Bill, card A7): fix the GATE, not the sprite.** *"Yes,
> fix the gate and write a clear prompt here that takes A7 in light of A6 landing
> into account. There should be some repo cross talk on this one."* The hand-fix
> is one manifest entry, but it treats the symptom — the gate would pass the next
> one too. One line here closes all 28 disagreements at once. **Sequence behind
> gist's card A6** (see the caveat at the end of this item).

**The export invariant held. It just guards a ring gist never builds.**

`planckReadiness` (`src/lib/colliderSchema.js:306`) decomposes the collider's
**raw SVG coordinates**, untransformed:

```js
const ring = verts.map(([x, y]) => [x, y]); // copy — makeCCW mutates
polyDecomp.makeCCW(ring);
const parts = polyDecomp.quickDecomp(ring);
```

gist decomposes the ring **after `mapV`** (`shapeHelpers.ts:128-131`), which
centres it, **flips y**, scales to the authored size, and optionally mirrors x:

```ts
const mapV = (vx, vy) => ({ x: (vx - halfX) * sx * mx, y: (halfY - vy) * sy });
```

`quickDecomp` is orientation- and scale-sensitive, and **the y-flip reverses the
ring's handedness**. So the generator's verdict corresponds to gist's *mirrored*
collider, not its unmirrored one. Measured over all 175 polygon entries in the
shipped manifest:

| | count |
|---|---|
| entries where generator and gist (unmirrored) **disagree** on part count or largest part | **28 of 175** |
| entries the generator **passes** that are **over cap** in gist | **1** — `wooden_bucket` |

```
wooden_bucket
  GENERATOR (raw SVG ring):   9 parts [6,5,4,3,4,3,5,4,10]  → max 10   PASS ✅
  GIST      (mapV ring):     10 parts [4,3,3,4,3,4,3,4,5,13] → max 13   OVER CAP
  GIST      (mapV, mirrored): 9 parts [6,5,4,3,4,3,5,4,10]  → max 10
                              ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ identical to the generator's
```

That last line is the proof of mechanism, not a coincidence: the generator's raw
ring and gist's **mirrored** ring have the same handedness, so they decompose
identically. Before the facing feature existed there was only the unmirrored
path — **the one the gate has never measured.**

**Fix:** apply the same y-flip before decomposing (reversing the ring is
equivalent), so the gate measures what gist actually builds. One line, and it
makes the 28 disagreements go away.

**Caveat — do not fix this in isolation.** gist has a companion change in flight
(`Notes_on_Facing_Refactor.md` drive-2 finding 6, decision card **A6**):
decompose ONCE unmirrored, then mirror the parts, which makes the two
orientations identical by construction. **If A6 lands first, the gate only ever
has one ring to match and SG1 collapses to "match the unmirrored ring."** Check
gist's `shapeHelpers.ts` before writing this patch.

**Done when:** running `planckReadiness`'s decomposition over the shipped
manifest reproduces gist's numbers for all 175 entries, in whichever
orientation(s) gist builds by then.

---

## SG2 — drop exactly-collinear vertices before export (root-caused 2026-12-06)
> **✅ ACCEPTED 2026-12-06 (Bill, cards A4 + A5): "no exactly-collinear vertices"
> is a ratified budget rule, and it does NOT wait on the certified-collider
> track.** It is small, root-caused, and useful whether or not a tier is ever
> built. gist is landing its own empty-result guard (card A8) in parallel — that
> guard is the backstop, this filter removes the trigger library-wide.

**gist can end up handing an engine a body with NO COLLIDER, and this is the
cause.** `poly-decomp`'s `quickDecomp` returns `[]` for two shipped outlines at
many sizes; `decomposePolygonShape` passes the empty array straight through as
`{type:'compound', parts: []}`. On Planck the body falls through the floor
(measured: y = −74.64 m at t = 4 s); on Rapier it hangs motionless at spawn
height. No error, no warning.

Both bad outlines carry **exactly one perfectly-collinear vertex** on a short
bevel — a 45° chamfer authored as two segments instead of one:

```
box: [[18.88,0.38],[60.63,0.38],[60.63,42.38],[45.13,58.13],
      [3.13,58.13],[3.13,16.13],[18.63,0.63]]
                                 ^^^^^^^^^^^^ cross product EXACTLY 0,
                                 edge length 0.354 = 0.25·√2
```

In exact arithmetic the cross product is 0; after `mapV` scales it, the value
lands on ±ε and `quickDecomp` branches on that sign. Dense sweep — 175 polygon
sprites × widths 0.4→6.0 m in 0.05 steps × both orientations = **39,550 cells**:

| | |
|---|---|
| zero-part results | **68 (0.172%)** |
| sprites affected | **2 of 175** — `box`, `spike_prime_car` |
| `box` bad widths | **39 of 113** |
| `spike_prime_car` bad widths | **29 of 113** |
| `feather` (control, min \|cross\| = 12.19) | 0 — never fails |

So: rare per cell, confined to two outlines, but those two detonate at roughly a
third of plausible authoring sizes. `box` ships in gist's `twoBoxes` local sim.

**Fix:** a 3-point collinearity filter on collider outlines at export. **A
collinear vertex carries no shape** — removing it costs the collider nothing and
removes the trigger for the whole library, permanently. Treat it as a validation
rule (block or auto-clean), not a warning.

**Note the generator already anticipated this failure mode** and gist did not:
`planckReadiness` returns
`"Planck: decomposition produced no parts — verify in gist's dev build."`
That branch exists in the generator and has no counterpart guard in gist. gist is
adding one (card **A8**); this item removes the need for it to ever fire.

**Done when:** no exported collider outline contains a vertex whose cross product
with its neighbours is zero (or within a stated tolerance), and the 39,550-cell
sweep returns 0 zero-part results.

---

## SG3 — `mirrorable: false` as a manifest field
> **✅ APPROVED 2026-12-06 (Bill, cards A2 + A5): add the flag, and it is a HARD
> OVERRIDE.** *"We can push on the SVG generator to include mirror-able or
> similar manifest element."* Two refinements from the decision:
> - `mirrorable: false` **beats an explicit authored `facing`** and reports on
>   the diagnostics bus. A backwards clock face is never what an author meant,
>   and this is the one case where the library knows better than the author.
> - **`arrow` must NOT carry the flag.** It needs no opt-out: rung 3–5 silence
>   already lands it at "faces right", and gist's F4 lets an explicit pin win —
>   which for `arrow` is correct and probably wanted. Only the "mirroring is
>   never valid" sprites get it, which is exactly the conflation this item exists
>   to split.
>
> Like SG2, this does not wait on the certified-collider track.
>
> **✅ GENERATOR SIDE DELIVERED 2026-12-09; gist does not read it yet.** The
> re-export (2026-12-09T16:56:53Z, `manifest_version` 3) carries `mirrorable` on
> all 263 entries. **18 are `false`:** `alarm_clock`, `large_analog_clock_face`,
> `milk_carton`, and `billiard_ball_1`–`15` (all fifteen). `arrow` is `true`, as
> required above. Nothing else in any entry changed; the SVGs are untouched,
> the collider hash is `0d81875d80b49297`, and every fixture `svg` name resolves.
> (The first export of the day left out `large_analog_clock_face` and
> `billiard_ball_7`; Bill re-exported.)
> **What gist still owes:** read `mirrorable` in `resolveMirrored` in place of
> `NON_FLIPPING_SPRITES`, as a hard override that beats an explicit `facing` and
> reports on the bus. That changes behaviour beyond the old list: the billiard
> balls and `milk_carton` stop auto-flipping, and an explicit `facing` no longer
> flips any of the 18. So it is its own planned change, with `verify.ts` rows
> and the `/docs/facing` teacher page updated alongside (that page currently says
> arrows and clock faces "are left alone"; after the change, arrows keep today's
> behaviour (never auto-flip, flip when pinned), and the 18 numbered or lettered
> sprites never flip at all, pinned or not).
> **2026-12-15:** `NON_FLIPPING_SPRITES` now holds exactly the 18 names, copied
> by hand, so the billiard balls and `milk_carton` no longer auto-flip. `arrow`
> was taken off the list the same day (Bill): it auto-flips with its motion.
> `verify.ts` fails if the list and the manifest's `mirrorable: false` names
> differ in either direction. Reading the field, and the hard override of an explicit `facing`, are
> still owed.

gist's facing feature mirrors a sprite **and its collider** together from one
derived boolean. Three sprites must never mirror because mirroring is not merely
unhelpful but *wrong*: text and numerals come out backwards. Today that is a
hardcoded list in gist TypeScript (`NON_FLIPPING_SPRITES`: `arrow`,
`alarm_clock`, `large_analog_clock_face`), which **conflates two different
reasons**:

| Sprite | Real reason | Should an authored `facing:"left"` win? |
|---|---|---|
| `arrow` | has no motion to infer from | **yes** — mirroring points it left, which is correct |
| `alarm_clock` | mirroring is never valid | **no** — numerals reverse |
| `large_analog_clock_face` | mirroring is never valid | **no** — same |

The second reason is a **property of the sprite**, and the generator is the only
thing that knows it — it drew the numerals. Proposed shape, along the lines of
the `view_box` bake (invariant #8, manifest_version 2):

```json
{ "name": "large_analog_clock_face",
  "view_box": [0, 0, 64, 64],
  "mirrorable": false,
  "physical_properties": { "collider": { ... } } }
```

Keeping it in gist TypeScript means two repos holding one fact with no
enforcement, and a list that cannot be censused. gist's side of this is decision
card **A2** (recommendation: `mirrorable: false` beats even an explicit
`facing`, and reports on the diagnostics bus).

**Done when:** every entry that must not mirror carries the flag, gist reads it
in place of the hardcoded list, and a census can answer "does any sim pin a
non-mirrorable sprite?"

---

## SG4 — the flush, flat footprint (the strongest physics win available in art)
> **✅ ACCEPTED 2026-12-06 (Bill, card A4)** as one of the three "strong" budget
> rules — the measured one: a flush, flat footprint takes the resting-contact
> census from **36% → 60%** and also kills the 0.19 m interpenetration class the
> facing drive found. It does **not** fix the resting-contact instability itself
> (that is the engine bump); it fixes the bounding-box seating drop that triggers
> a bounce at the e = 0.8 default.

gist seats objects by **BOUNDING BOX, not collider** (invariant #1 — deliberately,
because a collider-flush seat would need the manifest at a seam that can run
before `loadManifest()` resolves). Consequence: every sprite whose collider
floats inside its bounding box is **dropped onto the floor at t = 0** and bounces
at the `e = 0.8` default under the MAX combine rule.

Measured across the sprite library: drop median **11 mm**, max **557 mm**.
Seating flush to the collider instead recovers the resting-contact census from
**36% → 60% clean** — so the same win is available by moving the art instead of
the seam, and that way it does not fight invariant #1.

**Rule:** the collider's lowest point sits at the bounding-box bottom, and the
footprint is a flat **segment** (proposed ≥30% of width), not a point or a curve.

⚠️ **This does not fix the resting-contact instability itself**, and nothing in
art can. The 173-sprite census falsified shape-class reasoning outright: part
count predicts nothing (single-part 59% / one-footprint 62% / lobed 67%
degraded), 19 of 32 single-convex colliders degrade, and `feather` — one convex
polygon — stops dead. A 496 nm vertex change moves failures 40 m. That defect's
fix is the Rapier core bump (56% → 5%) plus the substep defaults. SG4 removes a
*contributing trigger*, which is a real but bounded win. Do not oversell it.

**Done when:** exported colliders report their bbox-bottom gap, and the tier (if
built) requires it to be zero.

---

## SG5 — the per-part vertex budget — ✅ DECIDED 2026-12-08 as a RATCHET
> **✅ DECIDED 2026-12-08 (Bill): ≤8 vertices per part, for NEWLY AUTHORED AND
> RE-TRACED colliders only — not a library-wide sweep.** Bill re-traces the three
> measured offenders by hand; everything else is left alone. See **"SG5 priced"**
> below for the measurement this rests on, and **"The decision"** at the end of it
> for what each repo owes.
>
> Accepted in principle 2026-12-06 (cards A4 + B3), **deferred 2026-12-07** so the
> number could come from the measured distribution rather than from derived
> headroom, and settled 2026-12-08 once SG1+SG2 landed and that distribution could
> actually be measured. The deferral was right: the measurement changed the shape
> of the rule from a sweep into a ratchet.
>
> One rule travels with it, from B3 (the invariant #7 amendment):
> - **Measure per DECOMPOSED PART, never the raw outline.** 128 outlines exceed
>   12 vertices with zero parts over; the outline count is not the metric.
>
> ~~**Measure in BOTH mirror orientations**~~ — **DELETED 2026-12-08, as this item
> always said it should be.** gist's card A6 landed (`c883b43`), so part counts and
> per-part vertex counts are mirror-invariant by construction and one orientation
> is provably enough. The clause is gone rather than maintained. **Its replacement
> is not symmetric, and that is the live lesson:** A6 bought orientation-invariance
> but NOT scale-invariance, so **a census must now state the ASPECT RATIO it was
> run at** — see "SG5 priced".

Once SG1 is fixed, the cap check is measuring the right ring — but gist currently
builds **two** rings per sprite (mirrored and not), and they decompose
differently in **18 of 175** entries, with the largest part differing in **19**:

| Sprite | unmirrored | mirrored |
|---|---|---|
| `open_umbrella` | 6 parts, max 8 | 5 parts, max **12** ← exactly at the cap |
| `wooden_bucket` | 10 parts, max **13** | 9 parts, max 10 |
| `fire_truck` | 5 parts, max 9 | 5 parts, max **11** |
| `runner` | 12 parts | 13 parts |
| `arrow` | 10 parts, max 7 | 11 parts, max 6 |
| `ambulance` | 4 parts | 3 parts |
| `recliner_side` | 6 parts, max 9 | 6 parts, max 6 |

So **a census is two censuses** until gist's A6 lands. Proposed budget for a
certified tier (gist's wishlist §15; **not ratified** — decision card **A4**):

| Rule | Confidence |
|---|---|
| **≤8 vertices per decomposed part** (headroom under the cap of 12) | strong — derived |
| **flat flush footprint** (SG4) | strong — measured |
| **no exactly-collinear vertices** (SG2) | strong — root-caused |
| no text or handed detail → `mirrorable: true` (SG3) | strong |
| drawn facing right | existing generator invariant |
| single convex part preferred, ≤3 parts | **weak — arbitrary**, do not adopt yet |
| COM over the footprint | **untested** |

The last two are guesses wearing numbers. Adopting them would repeat exactly the
shape-class reasoning the census falsified. gist's recommendation is to take the
first four and let the rest earn their way in.

---

## SG6 — the open question SG1 answers, and the one it doesn't

SG1 explains *how* `wooden_bucket` shipped over-cap: the gate measured the other
ring. What it does **not** answer is whether the approved-only export path is
otherwise sound — i.e. whether anything has ever reached a manifest with
`status !== "approved"`. The export invariant (✖P → `fix` status; "Download
approved" filters `status === "approved"`) is what makes a downstream census read
zero, and it is worth re-confirming once, now that we know the verdict feeding it
was computed on the wrong ring for the whole library's history.

**Related gist-side state, for context when you come back to this:**
- Invariant #7's "the library is currently clean" claim was **amended 2026-12-06**
  — a census is now recorded as a *dated measurement*, not a property.
- `warnOnOverCapParts` is **DEV-gated** in gist (`import.meta.env.DEV`), so a
  production build warns about nothing. gist's recommendation (card **A10**) is a
  build-time census rather than a runtime warning, because an over-cap collider
  is a *library* defect, not a scene defect.
- Vocabulary drift to watch: the generator's internal type name is `convex`;
  gist's manifest_version 2 name is `polygon`. Same union member, same shape.

---

# Fallout from the 2026-12-08 library swap (gist side)

Measured in gist on 2026-12-08, after Bill replaced `public/renderables/`
wholesale. **SG1 and SG2 are closed** (see the ✅ block at the top). What follows
is the residue: two things the generator's response flagged for gist to check,
two it asked gist to answer, and one it could not see at all.

## SG7 — RESOLVED 2026-12-08: `cup` is a BUILDABLE, not a renderable

**The response's name-check was wrong on this one point, and it was the one it
flagged for a second look.** `SG_Response_for_GIST.md` §0/§Q4 reports the `cup`
grep hits as "substring noise from the `ball-into-cup` routes, the runtime
container-synthesis path which derives its own collider." They are not. Two
hand-authored fixtures carry a literal manifest reference:

```
src/simulations/ballIntoCupArc.json   "svg": "cup"   (also id/targetObj "cup")
src/simulations/ballIntoCupDrop.json  "svg": "cup"
```

Neither object has a `container` field, so neither takes the synthesis path —
they take the manifest path, and the entry is now absent.

**How it degrades — silently, and in the one way that matters.** `cup` is simply
unknown to `getManifestItem`, so `ObjectRenderer` takes its `!item` branch: a
`console.warn` and a **plain rectangle collider**. The sprite then 404s, because
`getRenderablePath` still resolves `/renderables/cup.svg`. So the two Phase-0
concave regression fixtures — `ballIntoCupArc` is the "crowd-pleaser" that tips
and tumbles — now place a **solid box** where the concave catcher should be. The
sim loads, nothing throws, and the ball can no longer land *in* anything. **A
fixture whose whole purpose is concavity has quietly lost its concavity**, which
is the same class of invisible disagreement SG1 was.

The scale here is the point: these are 2 of gist's 18 local fixtures, and they
are the only two that exercise a dynamic concave compound from the manifest.

**Do NOT fix this by hand-dropping `cup.svg` back into `public/renderables/`.**
The swap's best new property is that the directory is **1:1, 264 files / 264
entries, zero orphans** — the response rightly calls that "a cheap invariant to
keep", and a hand-dropped file re-creates exactly the orphan class it just
retired (a file with no entry, hence no collider and no `view_box`). It would
also still render as a rectangle, since the collider comes from the manifest, so
it would restore the picture and not the physics — the worst of the three
outcomes.

### ✅ Bill's resolution (2026-12-08) — and it is better than any of the three
### options this item originally listed

**"Cups are not entities from renderables but rather buildables as containers."**
`cup` should never have been a manifest sprite in these fixtures. The `container`
field already synthesizes exactly this — a U profile that catches and carries,
with its sprite, concave collider, width, height and svg all derived at the
expansion seam. So the fix is not to bring `cup` back from the generator; it is
to author the fixtures the way the capability has worked since the Phase-1
container factory shipped 2026-07-15. **These two fixtures are Phase-0 relics**
(`ballIntoCupArc`'s own description still says "Phase 0 concave-collider test"),
written before the container path existed, and they were the last two things in
gist still reaching for a `cup` sprite.

**`cup` therefore stays deleted, and the 264-item 1:1 library is unchanged.**

**Three places checked, and the prompt side needed NO edit** — it already says
this, in both of its voices:

- `gist_instructions.py` already tells the model: *"an object may instead carry a
  `container` field (open cup / box / wagon — a U or L profile that can catch and
  carry other bodies). Its sprite, concave collider, and bounding box are
  synthesized from the container parameters — omit width/height/svg."*
- `ContainerConfigSchema`'s own describe already reads *"Open-container synthesis
  parameters (cup / open box / wagon)"*, and `walls: "both"` is documented as
  *"U profile (cup / open box)"*.

So the LLM was never being told to reach for a `cup` sprite. **Only the two
hand-authored fixtures were stale** — which is the three-places rule working as
intended: the capability landed in schema + prompt + renderer, and the fixtures
were simply never migrated.

**SHIPPED — both fixtures re-authored to the container form**, matching the
pattern `marbleOffTable.json` has used all along:

```json
{ "id": "cup", "x": 58, "y": 0,
  "container": { "innerWidth": 10, "wallHeight": 8, "mode": "grounded" },
  "mass": 1, "restitution": 0.1, "friction": 0.5, "showVectors": ["velocity"] }
```

Verified through the shipped `expandObjects` seam — the derived poses nearly
reproduce the authored originals, so neither demo's behaviour should shift:

| fixture | authored before | derived now |
|---|---|---|
| `ballIntoCupArc` | 14 × 11 at y 4.5 | **12.4 × 9.2 at y 4.6** |
| `ballIntoCupDrop` | 0.9 × 0.9 at y 0.34 | **0.744 × 0.672 at y 0.336** |

`validate.ts` parses both, all 18 fixtures now resolve every `svg` name against
the manifest, and `mode: "grounded"` additionally FIXED a latent authoring bug
the old form carried: `ballIntoCupArc`'s cup was authored `y: 4.5` with
`height: 11`, so its center put its floor **1 m below the ground plane** —
invariant #1's y-is-the-CENTER trap, sitting in a shipped fixture. Seating now
derives it.

**Standing lesson, and the reason this item is kept rather than deleted:** the
breakage was real, but the *right* fix was not "restore the deleted asset" — it
was to notice the fixtures were two releases behind the capability. A missing
asset is worth asking whether the asset should exist at all.

**Deleted alongside it, confirmed unreferenced anywhere in gist** (checked by
quoted-name grep across `src/`, `modal_functions/`, `scripts/`, and the input
docs, then by resolving every `svg` field in all 18 local sims against the new
manifest): `barrel`, `autumn_leaf`, `striped_ball`, and the eight `*_cat`
variants. The response's reading of those is correct — `barrel`'s hits were
`barrelwithhoops`. **All twelve, `cup` included, are still recoverable from
`public/renderables_pre_facing_work/`**, Bill's pre-swap copy of the directory.

> **Standing check, now cheap and worth keeping:** resolve every `svg` field in
> `src/simulations/*.json` against the manifest after any library swap. Nothing
> in gist does this today — `validate.ts` Zod-parses the fixtures but the schema
> knows nothing about the manifest, so a sprite name that no longer exists parses
> green. That is the gap this item fell through.

## Answer to the response's Q1 — **yes, gist distorts aspect, routinely**

This is the question the response calls "the one that changes the contract", and
it asks whether gist's independent `w`/`h` sweep reflects real usage or is only a
stress grid. **It reflects real usage.** Measured over every sprite
instantiation in gist's own hand-authored fixtures:

| | aspect-preserving (≤1%) | distorted |
|---|---|---|
| all 33 sprite instantiations | 16 | **17** |
| the 15 on a **polygon** collider | 4 | **11** |

Worst offenders are ordinary, not pathological: `dynamics_cart` ×1.167 in
`aristotleBenches`, `truck` ×1.153 in `facingRamps`, `box` ×1.10–1.14 in
`twoBoxes` / `offCanvasDemo`. These are Bill's deliberate fixtures, not grid
cells.

**And in LLM-generated sims — the real population — it is worse, structurally.**
The objects stage instructs the model to "keep the svg's natural aspect ratio"
(`modal_functions/sim_pipeline/objects_fill.py:57`), but the manifest block the
model receives is **names and display names only** — `manifest_names_block()` in
`sim_pipeline/_context.py` deliberately omits vertices, colliders *and*
`view_box` to keep tokens low. **The model is told to preserve a ratio it is
never shown.** So generated `width`/`height` cannot systematically respect native
aspect, and most production instantiations are mildly distorted by construction.

**Two consequences, both for Bill rather than the generator:**

- **The generator's gate is exact for almost nothing in production**, through no
  fault of its own — §1 of the response is right that no authoring-time
  transform can predict a non-similarity scale. So **the vertex budget has to be
  a contract with headroom, not a measurement**. That is a materially better
  argument for **SG5 (≤8 per part)** than the mirror argument A6 retired, and it
  is the reasoning Bill deferred SG5 waiting for. **SG5 was re-opened and DECIDED
  on this basis 2026-12-08** — as a ratchet (≤8 for new work, hand re-trace the
  three measured offenders), not a library-wide sweep.
- **Separately, gist owes the prompt a decision.** Bill's instruction was *"drop
  `view_box` from instruction if it has no benefit"*, with the reasoning *"if we
  already seat on the sprite's bounding box then we don't need `view_box`."*
  **⚠️ Two different things are being collapsed here, and the distinction is
  load-bearing — see the box below.** The seating half is right; `view_box` itself
  is NOT droppable. What is droppable is *sending the aspect instruction to the
  LLM*, and the SG5 measurement above has since shown that instruction has a
  **physics** benefit, not just a cosmetic one. Recommended: **reword rather than
  drop** (below). Still Bill's call, and still not a prompt edit to make on a
  singleton.

> ### ⚠️ `view_box` is NOT droppable — it has two unrelated jobs
>
> **Job 1 — seating: `view_box` is not involved.** Bill is correct that seating
> uses the object's authored bounding box (`width`/`height`), per invariant #1.
> Nothing in `seatOn` reads `view_box`.
>
> **Job 2 — collider mapping: `view_box` is REQUIRED, and this is invariant #8.**
> Manifest colliders are authored in each SVG's **true, often non-square**
> viewBox coordinates, and `scaleManifestColliderToShape(collider, w, h,
> vb.width, vb.height, name, mirrored)` maps them **per-axis**.
> `ObjectRenderer.tsx` passes `item.viewBox?.width/height` for exactly this
> reason, and its own comment says why: *"Map using the sprite's true authoring
> viewBox so non-square (rescaled) sprites don't sink."* **Absent, the mapper
> defaults to 64 × 64** — so every non-square sprite would get a collider
> stretched against its art. This is not hypothetical: `wooden_bucket`'s
> `view_box` is `[0, 0, 49.95, 64]`, and 2026-07-16's Option-B bake exists
> precisely so gist reads `view_box` **per entry** instead of re-fetching each
> SVG. Removing it from the manifest would silently mis-map colliders library-wide
> and undo that bake.
>
> **So: drop or reword the PROMPT INSTRUCTION if it earns nothing. Keep
> `view_box` in the manifest and in the mapper.** The two were never the same
> decision.

**Recommendation on the instruction itself — reword, don't delete.** The current
text ("keep the svg's natural aspect ratio") is unsatisfiable *as precision*,
because the model is never shown the ratio. But it is not worthless: the model
has world knowledge, and it is what currently keeps a truck from being authored
square. Deleting it outright would let proportions drift to arbitrary — and SG5
above shows aspect distortion can push a collider **over the Planck cap**, so
drifting proportions is now a correctness risk and not only an ugly picture.

Three options, cheapest first:

1. **Reword to what the model can actually do** — e.g. *"give each object
   plausible real-world proportions; do not stretch a sprite to fill a space."*
   Keeps the benefit, removes the false precision, costs no tokens.
2. **Make it satisfiable** — add one ratio per entry to `manifest_names_block()`
   (`- truck — Truck (w:h 1.8)`). ~264 short tokens against a manifest block that
   is only ~4% of the prompt budget, and the only option that lets the model
   *actually* hit native aspect.
3. **Delete it outright.** Cheapest, and the one Bill's instruction literally asks
   for.

### ⭐ FINAL RECOMMENDATION — option 1, reword; do NOT surface `view_box` to the LLM

**The SG5 decision is what settles this, and it settles it against option 2.**
The instruction was carrying two different burdens:

- a **correctness** burden (distortion can push a part over Planck's cap), and
- a **plausibility** burden (don't author a square truck).

**SG5 + A10 take the correctness burden off the prompt entirely**, and put it
where it belongs — a build-time gate that sweeps `w` × `h` and fails on any cell
over 12. That is a guarantee; a prompt instruction is at best a tendency.
**Never ask the prompt to enforce what a gate can enforce**, especially when the
model cannot even see the number it is being asked to respect.

What remains is the plausibility burden, and the model handles that from world
knowledge alone — it knows a truck is wider than it is tall. So reword to the
achievable claim and spend nothing. **Option 2 is declined on cost-for-benefit,
not on principle:** per-entry ratios would be real information, but their only
unique benefit was exactness, and exactness is now A10's job. Revisit option 2
only if generated sims turn out to look *badly* proportioned in practice — which
is measurable from the sim corpus and has never been measured.

**Option 3 is declined** because it drops the plausibility benefit for no saving
over option 1 — both cost zero tokens, and one of them still shapes the output.

**Scope when actioned:** two places plus a regeneration, because schema-describe
and prompt are ONE audience under the five-audience model:
`modal_functions/sim_pipeline/objects_fill.py:57`, `ObjectConfig.height`'s
describe in `src/schemas/simulation.ts`, then `npm run generate:schema`.
**Held, not landed** — it is a prompt edit, and prompt edits do not get made on
the strength of a singleton.

**Note the second home:** the same unsatisfiable instruction also lives in the
schema, at `ObjectConfig.height`'s describe — *"pick to match the SVG's natural
aspect ratio given `width`."* Schema-describe and prompt are ONE audience under
the five-audience model, so whichever option wins must change **both**, plus a
`npm run generate:schema`.

## SG5 priced — measured 2026-12-08, and ≤8 is NOT what the evidence buys

Bill's read is *"we are all arguing yes we need the ≤8 to give us headroom,
right?"* **The headroom half is right and now has real evidence behind it. The
≤8 half is not what the measurement supports** — it is a 64%-of-the-library
re-trace bought to fix an exposure of three sprites.

Measured through the SHIPPED `scaleManifestColliderToShape` over all 190 polygon
entries (largest decomposed part, at native aspect, w = 2.6 m):

| largest part | entries |  | cap | entries over it |
|---|---|---|---|---|
| 4–8 verts | 69 | | **> 8** | **121 of 190 (63.7%)** |
| 9–10 verts | 38 | | > 10 | 83 of 190 (43.7%) |
| **11–12 verts** | **83** | | > 12 | **0** |

**The distribution is gate-shaped, and that is the real finding.** Nothing
exceeds 12 and 83 of 190 sit at exactly 11–12 — the library has been coarsened
until it *just* passed a 12-vertex gate, so **it currently has almost no headroom
by construction.** That is a structural argument for a lower target, independent
of any single sprite.

**But the measured exposure is three sprites.** Sweeping `w` and `h`
independently (0.5–6 m, step 0.25, both orientations, 201,020 cells) — the
documented lesson about never deriving the second dimension from aspect:

```
largest part seen anywhere                      : 13
entries exceeding the 12 cap in >= 1 cell       : 3 of 190
   dress_shoe   max 13, 592 cells   first fails at aspect distortion x1.34
   cactus       max 13, 374 cells   first fails at x1.41
   pumpkin      max 13, 262 cells   first fails at x2.08
```

**This is a NEW hazard class, and it is the scale twin of the mirror bug A6
fixed.** A6 made the census orientation-invariant; **it is still not
SCALE-invariant.** `dress_shoe` and `cactus` measure comfortably under 8 at
native aspect and cross the Planck cap only when stretched — so "the library is
clean" is clean *at one aspect ratio*, exactly as it used to be clean *in one
orientation*. And x1.34 is **not a stress-grid artifact**: real fixtures already
reach x1.17, and LLM-authored sims cannot aim at native aspect at all (see Q1).
Three sprites would silently get a Planck-truncated collider — invariant #7's
named hazard, no thrown error.

**Recommended, as a ratchet rather than a sweep:**

1. **Re-trace the three** that actually cross. Cheap, targeted, removes today's
   entire measured exposure.
2. **Adopt ≤8 as the target for newly authored and re-traced colliders only.**
   Free — it costs nothing today, and it stops the gate-shaped pile at 11–12
   from growing. This is the headroom Bill is after, bought forward instead of
   retroactively.
3. **Make it enforced, not spot-checked:** gist's card **A10** build-time census
   should sweep `w` × `h` independently and fail on a part over 12 in ANY cell,
   not just at native aspect. Without that, a clean census is a dated claim about
   one instantiation — which is how all three of these hid.
4. **Do NOT mass re-trace the 121** unless a fourth sprite crosses from the
   11–12 pile. The art is Bill's, re-tracing coarsens silhouettes, and 118 of the
   121 are not implicated by any measurement.

### ✅ The decision (Bill, 2026-12-08)

**"I'll manually retrace the 3 and we'll adopt ≤8 for newly authored."** The
ratchet, not the sweep. The library-wide option is declined — for the record its
honest cost was **121 re-traces (64%)** for ≤8, or **83 (44%)** for ≤10, against
margin that has not been observed to matter outside those three.

**What the GENERATOR owes** (this doc's purpose — carry this over):

1. **Re-trace these three to ≤8.** Bill does these by hand. The target is a
   **largest decomposed part of ≤8 verts at every aspect ratio**, not a vertex
   count on the outline — these are multi-part compounds, so coarsening the
   outline is the lever and part count is the consequence. Native-aspect readings
   are given because **two of the three already read ≤8 there** — that is the
   whole point of the item:

   | sprite | outline verts | at native aspect | worst over the sweep | first fails at |
   |---|---|---|---|---|
   | `dress_shoe` | 18 | 4 parts, max **8** | max **13** (592 cells) | distortion **×1.34** |
   | `cactus` | 30 | 6 parts, max **8** | max **13** (374 cells) | **×1.41** |
   | `pumpkin` | 28 | 8 parts, max **9** | max **13** (262 cells) | **×2.08** |

   View boxes, since all three are non-square and that is what makes the per-axis
   map distort them: `dress_shoe` `[0,0,64,43.08]`, `cactus` `[0,0,61.44,64]`,
   `pumpkin` `[0,0,64,55.96]`.

   ⚠️ **Verify a re-trace by sweeping, not at native aspect.** All three pass a
   native-aspect check today. The gating measurement is
   `scripts/facing/mirror_stability.ts --sweep`, or A10 once it exists.

2. **Target ≤8 for new and re-traced colliders**, in auto-coarsen and the
   coarseness slider's default landing spot. A warn at 9–12 rather than a block is
   the right strength: 83 of 190 existing entries live there legitimately and must
   not start failing.
3. **Do NOT mass re-trace**, and do not let a bulk tool quietly coarsen the
   11–12 pile. The art is Bill's.

### ✅⚠️ Re-trace VERIFIED 2026-12-08 — cap goal met, ≤8 target NOT met

Bill re-traced `pumpkin` and `cactus` and deleted `dress_shoe` outright
(*"I didn't like it anyway"*). Measured on the delivered fragments
(`pumpkin.zip` / `cactus.zip`) through the shipped
`scaleManifestColliderToShape`, swept `w` × `h` independently, both orientations,
1,058 cells per sprite:

| | outline | native aspect | worst part anywhere | cells over **12** | cells over **8** |
|---|---|---|---|---|---|
| `pumpkin` before | 28 | 8 parts, max 9 | **13** | **262** | 918 |
| `pumpkin` after | **15** | 4 parts, max **11** | **11** | **0** ✅ | 840 |
| `cactus` before | 30 | 6 parts, max 8 | **13** | **374** | 374 |
| `cactus` after | **14** | 4 parts, max **6** | **10** | **0** ✅ | 438 |

**✅ The goal this item was opened for is MET.** Both sprites are now under
Planck's 12-vertex cap at **every** aspect ratio swept — 262 → 0 and 374 → 0.
The silent-truncation hazard is gone, which was the correctness concern.
Neither outline carries a collinear vertex (smallest |cross| 32.1 and 21.2
against a library minimum of 0.0166), so SG2 stays clean and the A8 fallback is
not engaged. No manifest fields are lost relative to the live entries, so both
fragments are safe to merge as-is.

**⚠️ The ≤8 ratchet target is NOT met, and coarsening cannot get there.**
Largest parts are **11** (`pumpkin`) and **10** (`cactus`). Two readings got
*worse*, which is the instructive part:

- `pumpkin`'s native-aspect largest part went **9 → 11**.
- `cactus`'s first over-8 failure moved **earlier**, ×1.41 → ×1.23, and its
  over-8 cell count rose 374 → 438.

**The mechanism, and it is a genuine non-monotonicity.** Coarsening the outline
removes vertices but also removes the places `quickDecomp` can cut, so **part
count collapses and each surviving part absorbs more vertices** — `pumpkin`
8 parts → 4, `cactus` 6 → 4. Against a *max-verts-per-part* metric, a coarser
trace is not reliably better and here was measurably worse at native aspect.
**Outline coarseness is the wrong lever for a per-part budget.** This is the same
family as the resting-contact and `box`-scale findings: the knob is
non-monotonic, so it is not a quality dial.

**Consequence for SG5, and it is worth taking seriously before more re-tracing:**

1. **Accept both as shipped.** 11 and 10 are *correct and safe* — ≤8 was
   headroom, never correctness, and the cap violation is what was real. Asking
   Bill to re-trace these again would be asking him to coarsen art further for a
   metric that just moved the wrong way.
2. **≤8 is a HEURISTIC at authoring time, not a guarantee** — and it cannot be
   made one there, for exactly Q1's reason: the generator cannot know the authored
   `w`/`h`, so no authoring-time budget survives an arbitrary non-similarity
   scale. A generator-side ≤8 buys margin and nothing stronger. **Keep the
   ratchet; stop expecting it to be a gate.**
3. **If a real per-part guarantee is ever wanted, it belongs in gist**, not the
   generator: split any decomposed part over budget *after* scaling, in
   `decomposePolygonShape` — the one place that runs at the actual instantiated
   size. A convex part of n verts always splits into parts of ≤8, and it changes
   no silhouette, so it is lossless where re-tracing is not. ~~**Not proposed as
   work**~~ — **✅ SHIPPED 2026-12-08**, splitting at the 12 cap (see the block
   at the top of this doc). The re-tracing treadmill is retired.
4. **A10 still earns its keep** regardless: it is what would have caught all
   three of these, and it is what will catch the next one.

### `dress_shoe` — deleted from Supabase, still on gist's disk (two loose ends)

Bill deleted it from the generator's DB rather than re-tracing. Nothing in gist
references it — no fixture, no source (the only hits are inside the
`scripts/rapier_resting_contact/results_2026-12-05/` census *output* files, which
are data, not references). So the deletion is safe. Two things follow:

- ✅ **CLOSED on gist's side the same day, by hand rather than by export.** Both
  loose ends below were live when this section was written and are now done:
  `dress_shoe` is gone from `public/renderables/manifest.json` AND its
  `dress_shoe.svg` is deleted from disk, in the swap commit `3e367c3`. So the 592
  over-cap cells are gone, and the 1:1 property holds at **263 manifest entries /
  263 SVGs**, not 264/264 — that is the number to cite for the shipped library.
  Recorded because the reasoning stands for next time: **a generator DB delete
  does not close a gist-side hazard**, and an export that drops an entry orphans
  its SVG unless the file is deleted in the same step. SG7's standing check is a
  file-vs-manifest diff; run it after any export.
- Minor, for whoever next reads the resting-contact baselines: that census covered
  the whole library, so its denominator changes once `dress_shoe` leaves. Not a
  regression — just don't read it as one.

> **SUPERSEDED 2026-12-08:** the split in `decomposePolygonShape` makes the
> paragraph below moot on the vertex side. Kept as the record of why.

**What GIST owes:** card **A10** — a build-time census that sweeps `w` × `h`
**independently** and fails on any part over 12 in ANY cell. Native-aspect-only
is how all three of these hid, and an aspect-derived second dimension is still
one dimension. The instrument already exists in substance
(`scripts/facing/mirror_stability.ts --sweep`); A10 is about making it a gate
rather than a thing someone remembers to run. **Until A10 lands, ≤8-for-new-work
is a convention, not a guarantee** — and the three sprites above are the proof
that the difference is not academic.

## Answer to Q3 — the `wooden_bucket` repair is free to accept

**Bill 2026-12-08: the re-trace was his own deliberate simplification** — *"I
intentionally deleted a bunch of vertices to make the collider simpler."* So this
was an authoring decision, not an automated coarsen, which settles the response's
second sub-question outright: the silhouette change is intended, not a
side-effect to be weighed. Recorded because the response offered to restore the
original 28-vertex outline from `svg_versions` — **do not**.

`28 verts → 9`, `10 parts (max 13) → 2 parts (max 8)`, area **+2.4%**, and gist's
census now reads **0 over cap**. The response asks whether any benchmark sim's
recorded results would shift. **No.** `wooden_bucket` appears nowhere in
`src/`, `modal_functions/`, or any fixture — only in gist's own prose
(`CLAUDE.md`, `GIST_Physics_Wishlist.md`, and the two refactor notes). No B-ID
touches it, so the frozen-prompt concern does not arise and the +2.4% is
unobservable. **Accepted.**

On the response's second half of Q3 — keep the authored 28-vertex outline and let
the engine cope? **No.** Planck truncating silently to a wrong collider is
precisely invariant #7's named hazard, and the engines would disagree with each
other (Rapier re-hulls, Planck truncates), which is worse than a slightly coarse
fixture in both engines. Authoring-time safety was the right call.

## Q5 — ✅ RATIFIED by Bill 2026-12-08: stays at EXACT-ZERO

The response asks whether gist wants exact-zero removal or a stated minimum cross
product, and notes the number has to come from gist. **Recommend staying at
exact-zero**, on the evidence already in hand: the library's gap is wide (10
vertices at exactly 0, next-smallest 0.0166), removal at exact-zero is provably
lossless, and A8's hull fallback remains the backstop for anything that still
lands on ±ε after gist's scaling. A minimum-cross-product rule deletes real
geometry, and nothing yet measured shows it buying anything. **If** the certified
tier (wishlist §15) later wants a margin, the number should come from a sweep of
*post-scaling* cross products at authored sizes — which nobody has run, and which
is the only thing that would make the rule evidence-based rather than a guess.

## Q4a — the 16 hairline OOB readings are accepted as non-defects

0.00–0.04 units of 64 (≤0.06%), below anything physical, and gist seats by the
**sprite's** bounding box rather than the collider's (invariant #1), so none of
it reaches the simulation. Recorded here only so a future gist-side exact
comparison does not read them as a regression.

## Still open, and still gist's: card A10 — now only its names-resolve half

> **Narrowed 2026-12-08.** The over-cap census this section argues for is no
> longer needed: gist splits over-cap parts at load, so there is nothing for it
> to find. What remains of A10 is the SG7 standing check — every `svg` name in
> `src/simulations/*.json` resolves against the manifest, and files and entries
> stay 1:1 — which no instrument runs today.

The response's closing point stands and is worth repeating where gist will see
it: gist only ever experiences SG1's gate as "exports no longer carry over-cap
colliders", and its own engine-side backstop `warnOnOverCapParts` is **DEV-gated**,
so a production build warns about nothing. Today's green census is **a dated
spot-check, not a property** — and SG7 above is the proof that a library swap can
regress something no instrument was watching. **A10 (a build-time census) is what
makes it durable**, and it should now also assert the `svg`-names-resolve check
from SG7's standing-check box.
