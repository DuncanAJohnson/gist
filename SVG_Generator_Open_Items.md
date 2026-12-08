# SVG generator — open items that belong to the other repo

**Open this doc when working in
`/Users/williamchurch/Documents/CRCS/Tufts/GIST_Sim_Work/physics_sim_icon_dev`**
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
> ## 📬 OPEN HANDOFF — generator-side work exists and has NOT been reported back
>
> **As of 2026-12-07, Bill had a Claude session in the generator repo work on
> SG1 and SG2.** That work is ready to report back and was deliberately deferred
> to a later session. **Nothing in gist has heard its result yet**, so until then:
>
> - **Do not assume SG1 or SG2 is done**, and do not re-derive their fixes from
>   scratch — ask for the report first.
> - **Do not assume they are undone either.** The generator may already flip the
>   ring (SG1) and filter collinear vertices (SG2), in which case gist's side of
>   both is a re-measurement, not a fix.
> - **The measurement that settles it, now cheap and in-repo:**
>   `npx tsx scripts/facing/mirror_stability.ts`. If SG2 landed, the hazard count
>   in `--sweep` drops from 439 cells toward 0 and `box`/`spike_prime_car` stop
>   needing the hull fallback. If SG1 landed, the generator's `planckReadiness`
>   verdict should match gist's canonical (unmirrored) numbers for all 175
>   entries — `wooden_bucket` is the specimen to check first, since the repos
>   disagreed on exactly it.
> - **One thing changed on gist's side in the meantime that affects both:** card
>   A6 landed (`c883b43`), so **gist now has exactly ONE ring**. SG1 was
>   explicitly sequenced behind this, and its fix therefore collapses to "match
>   the unmirrored ring" rather than "reproduce our transform pipeline." If the
>   generator work predates that commit, re-read SG1's caveat before accepting it.
>
> **Status of the cards that point here:** A2 → SG3 (approved, hard override),
> A4 → SG2 + SG4 + SG5 (three rules accepted, two held), A5 (SG2 and SG3 do NOT
> wait on the certified-tier track), A7 → SG1 (fix the gate, not the sprite),
> B3 → SG1/SG5 (the invariant #7 amendment's consequences).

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

## SG5 — the per-part vertex budget, measured in BOTH orientations
> **✅ ACCEPTED 2026-12-06 (Bill, cards A4 + B3): ≤8 vertices per part**, with
> headroom under Planck's 12 for mirror and scale jitter. Two rules travel with
> it, and both come from B3 (the invariant #7 amendment — *"the library is
> currently clean" is no longer true*):
> - **Measure per DECOMPOSED PART, never the raw outline.** 128 outlines exceed
>   12 vertices with zero parts over; the outline count is not the metric.
> - **Measure in BOTH mirror orientations** — until gist's card A6 lands, at
>   which point one orientation is provably enough and this clause can be deleted
>   rather than maintained. That is the cheapest consequence of A6 and worth
>   noting here so the budget does not outlive its reason.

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
