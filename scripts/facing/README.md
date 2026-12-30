# Facing / collider-mirror instruments

Preserved for the same reason as `scripts/rapier_resting_contact/`: an
out-of-repo harness evaporates while the prose claim it supported stays in the
docs looking verified. These call the **shipped** `shapeHelpers.ts`, so they
measure the repo rather than a copy of its logic.

## `mirror_stability.ts`

```bash
npx tsx scripts/facing/mirror_stability.ts            # census at w = 2.6 m
npx tsx scripts/facing/mirror_stability.ts --sweep    # + independent w x h sweep (~3 s; measured 2026-12-09)
```

The instrument behind decision cards **A6** (mirror stability) and **A8**
(empty-decomposition guard), 2026-12-06. Six checks over all 175
`polygon`/`convex` manifest entries, in both orientations:

| Check | Pre-fix | Post-fix |
|---|---|---|
| part count differs mirrored vs unmirrored | 18 | **0** |
| largest part differs | 19 | **0** |
| total area not preserved by the mirror | 0 | 0 |
| mirrored entries containing a CW part | — (unasserted) | **0** |
| entries decomposing to zero parts | 2 | **0** |
| over Planck's 12-vertex cap | 1 (`wooden_bucket`) | 1 (`wooden_bucket`) |

`wooden_bucket` is NOT fixed by A6 and is not expected to be — see the caveat
below. The winding row is new: `verify.ts` compared areas with `Math.abs`, so
F33 (signed winding preserved) had nothing asserting it.

### Two things this harness learned the hard way

**1. A width-only sweep is a false green.** The first version derived height
from each sprite's aspect ratio and reported **zero** zero-part cells — while
the documented `box` failure sits at the fixture's *rounded* height (2.364), not
the exact aspect height (2.3636). Those two cells are neighbours and they
disagree. Sweep `w` and `h` **independently** or the instrument will certify a
library that still breaks. This is the sensitivity class
(`GIST_Physics_System_Topics.md`) reproducing itself inside the tool built to
check it.

**2. Count the hazard and the leak separately.** The sweep reports
`quickDecomp returned EMPTY` (the hazard, still real: **439 of 185,150 cells,
0.237%**, confined to `box` and `spike_prime_car`) apart from
`final shapes with NO collider` (**0** — what the guard promises). Collapsing
the two would make the guard look like it removed the hazard. It did not; it
made the hazard survivable, and the trigger still wants removing at the
generator (`SVG_Generator_Open_Items.md` → SG2).

### `wooden_bucket`, and why the fix makes one number look worse

Pre-fix it decomposed to a 13-vertex part unmirrored and a clean 10 mirrored, so
the census read `13/10` and the mirror *accidentally* hid the only over-cap
collider in the library. Post-fix there is one canonical decomposition, so it
reads `13/13`. **That is the fix working**: the sprite was always over the cap,
and a reader can no longer conclude "it's fine when it faces left." It needs the
real fix — the generator's gate (SG1) plus a re-authored outline.

### Box census — added 2026-12-09 (F27 / D7)

Off-centre `box` colliders are built as 4-corner polygons and skip
decomposition, so the polygon census above never saw them. The census now
counts them in both orientations: **42 box entries, 30 off-centre; CW unmirrored
0, CW mirrored 0.** Before the D7 fix the mirrored count was **30**: the
`corners.reverse()` turned every one clockwise.

### Current baseline — 2026-12-08, re-run on the post-swap library

The table above is the **A6/A8 baseline on the old 175-entry library**; keep it,
it is what those cards were decided against. The library was replaced wholesale
the next day, so the numbers to compare a future run against are these — re-run
from this repo on the shipped manifest:

```
189 polygon/convex entries (was 175), w = 2.6 m
  part/largest/area/CW/zero-part        : 0 0 0 0 0
  over Planck's 12-vertex cap           : 0      (was 1, wooden_bucket)
--sweep, 0.5..6 m step 0.25, both orientations
  cells examined                        : 199962 (was 185,150 — entry count changed)
  quickDecomp returned EMPTY (hazard)   : 0      (was 439)
  final shapes with NO collider         : 0
```

**`wooden_bucket` and the 439 hazard cells are both gone at the source**, not
worked around: the generator re-traced the bucket (28 → 9 verts) and now drops
exactly-collinear vertices at its DB write boundary (SG1/SG2, closed). A8's hull
fallback **stays** as the backstop — the trigger was removed upstream, not made
impossible. `pumpkin` and `cactus` were also re-traced and `dress_shoe` deleted,
which is why the sweep is clean with `w` and `h` INDEPENDENT and not merely at
native aspect (`SVG_Generator_Open_Items.md` → SG5).

⚠️ **Expected noise, not a failure:** after the results, the run prints
`renderableManifest: failed to load manifest [TypeError: Failed to parse URL from
/renderables/manifest.json]`. That is `renderableManifest.ts`'s module-level
browser `fetch` of a root-relative path, which cannot resolve under Node; the
census reads the manifest from disk itself and is unaffected. It surfaces AFTER
the numbers, so do not read it as the census having aborted.

## `overcap_split.ts`

```bash
npx tsx scripts/facing/overcap_split.ts                  # shipped manifest (~3 s; measured 2026-12-09)
npx tsx scripts/facing/overcap_split.ts <manifest.json>  # any other library
```

The instrument behind `splitOverCapRing` (2026-12-08): `decomposePolygonShape`
cuts any convex part over Planck's 12-vertex cap into under-cap convex pieces
after scaling, so the cap holds by construction. Same independent `w` × `h`
grid as the sweep above. It prints a hash of every shape built, the largest
part anywhere, and whether every part is convex, CCW and tiles the outline.

The shipped library has no over-cap part, so on it the script only proves
nothing moved. To exercise the split, feed it the pre-swap library:

```bash
git show '3e367c3^:public/renderables/manifest.json' > /tmp/old.json
npx tsx scripts/facing/overcap_split.ts /tmp/old.json
```

Baseline, 2026-12-08:

| library | hash | cells over 12 | largest part |
|---|---|---|---|
| shipped, 189 entries, 199,962 cells | `0d81875d80b49297` (same before and after the split) | 0 | 12 |
| shipped 2026-12-15 to 2026-12-30, 186 entries, 196,788 cells | `4ad1febd88b95b23` | 0 | 12 |
| shipped since 2026-12-30, 185 entries, 195,730 cells | `6b3f864f94d10ad1` | 0 | 12 |
| pre-swap, 175 entries, 185,150 cells | `cd32f1fe84f8903e` → `1de5c4e8058c151c` | 2,178 → **0** | 13 → **12** |

Non-CCW and non-convex parts: 0 in both. The pre-swap library reports 336 cells
where part area differs from outline area; those are the hull-fallback cells
(`box`, `spike_prime_car`), where a hull replaces the outline, and the count is
the same before and after. **The shipped hash is the regression check**: it
changes if any collider in the library changes at any swept size, so expect it
to move on a library swap and not otherwise.

The 2026-12-15 row is four entries Bill changed in the generator and copied by
hand from its database into `public/renderables/manifest.json`, without an
export: `box`, `car` and `dynamics_cart` went from
a polygon to a `box` collider (so the sweep covers three fewer entries), and
`skier_side_view` lost 11 outline vertices. `EXPECTED_COLLIDER_HASH` in
`scripts/check.ts` holds the current value.

## A/B against pre-fix code

Both claims below were verified by `git stash push -- src/physics/shapeHelpers.ts`,
dumping per-part vertex lists, and diffing:

- **Unmirrored output is byte-identical** across 525 cells (175 sprites × 3
  widths) — existing sims are untouched, which is the regression that mattered.
- **Mirrored output changes in exactly 18 sprites by part count and 19 by
  largest part**, matching the figures in `Notes_on_Facing_Refactor.md`
  drive-2 finding 6 and naming the same specimens (`open_umbrella`, `arrow`,
  `runner`, `fire_truck`, `helicopter`, `ambulance`, `wooden_bucket`).

## `verify.ts` — the seam track (86 checks since 2026-12-15; 77 since 2026-12-09; 47 before)

```bash
npx tsx scripts/facing/verify.ts        # 86 passed, 0 failed
```

Headings, the full inference ladder, collider isometry, and the ramp pair.
Since 2026-12-09 also: surfaces never mirror and report an ignored `facing`
(F38), containers never auto-face but can be pinned (F39), flat seating seeds
nothing (F20/F21), cross-rung disagreement is reported (F12), the ramp seed ranks
below the force rungs, and an off-centre box is CCW in both orientations (F27).
**Numbers are written RE-DERIVABLE**: every expectation states the geometry it
comes from, so the harness can be rebuilt from the file alone.

**The load-bearing pair, and the bug signature.** A 30° `highSide: "left"` ramp
seeds its resting rider with `{magnitude: 0, angle: -30}` — cos > 0, so it faces
**right**. `highSide: "right"` seeds `{magnitude: 0, angle: -150}`, down AND
left, **not** +150 — cos < 0, so it faces **left**. A `velocity.x`
implementation reads **0 for both**, so *"both trucks face right"* is the bug
signature. That one assertion (`THE PAIR DISAGREES`) is the test that matters;
the rest are scaffolding around it.

This is the track the browser cannot replace: it settles **properties at the
seam**, where the browser measures **pictures**. F34 is the standing example — a
browser reads `flipX: e.mirrored === true` and so cannot distinguish `undefined`
from `false`, while `verify.ts` asserts `typeof === 'boolean'` directly.

## `regress.ts` — which shipped sims change appearance

```bash
npx tsx scripts/facing/regress.ts       # 18 sims; 3 mirrored, 15 byte-identical
```

Expands every `src/simulations/*.json` and reports which objects come out
mirrored. Current: `facingRamps` (both trucks, by design), `rampEnergy`
(`cannonball`), `twoBoxes` (`box`). The other 15 render byte-identical, which is
the regression claim worth re-checking after any change to the facing ladder or
the expansion seam.

## `validate.ts` — the one that should have run FIRST

```bash
npx tsx scripts/facing/validate.ts      # Zod-parse every src/simulations/*.json
```

**Nothing in the frontend parses at runtime (invariant #1)**, so a fixture
authored to a shape the schema does not have fails only when some component
reaches into it. `facingRamps.json` shipped with `outputs` as a FLAT array of
value configs (the real shape is a GROUP: `{title?, values[]}`), plus a
`precision` field that does not exist and `name` where the required field is
`title`. It rendered, then crashed in `OutputGroup` on `values.map` and again in
`JsonSimulation:1229` on `group.values.forEach`.

**Run this on any new fixture before driving it.** It is the `local-sim-workflow`
memory's "AUTHOR TO THE CONTRACT" rule made executable, and it is not
facing-specific — it is a fixture linter for the whole `src/simulations/` tree.

**All fixtures parse since 2026-12-12, and `validate.ts` exits non-zero when one
does not.** It is the first step of `npm run check` (`scripts/check.ts`), the
gate to run before every deploy: fixtures, `verify.ts`, the two `controls/`
checks, the collider hash, the type check and the build, about 15 s. The
expected collider hash is kept in ONE place, `EXPECTED_COLLIDER_HASH` at the top
of `scripts/check.ts`; update it by hand after a library export.

The four that used to fail were fixed in the FIXTURES, not the schema (Bill,
2026-12-12): `appliedForce1D` and `appliedForce2D` gained the required
top-level `description`; the `seatOn` riders in `rampEnergy` and `rampSlide`
gained the `y: 0` placeholder that the schema's own `y` describe teaches the
LLM. Seating overrides an authored `y` silently, and the seam's output for both
sims is the same before and after (compared 2026-12-12). Making `y` optional
for riders would have changed what the model is told (invariant #2's three
places) to accommodate four hand-authored files.

## `chirality.py` — how much of the library is handed

```bash
python3 -I scripts/facing/chirality.py
```

The measurement behind *"29% of the library is clearly-to-strongly chiral"*: it
reflects each polygon collider about its viewBox centerline and estimates IoU on
a 56×56 grid. Bands on the 2026-12-05 manifest (246 entries — 29 circle / 42
rect / 175 polygon, no nulls): IoU ≥ 0.97 → 54, 0.90–0.97 → 49, 0.75–0.90 → 46,
< 0.75 → 26. Low IoU means mirroring genuinely changes the physics, which is
what makes the collider half of the facing feature necessary rather than
cosmetic.

**Current baseline, 2026-12-08** (the VM's facing re-check, on the shipped
263-entry library: 32 circle / 42 rect / 189 polygon, none missing): IoU ≥ 0.97 →
**60**, 0.90–0.97 → **50**, 0.75–0.90 → **47**, < 0.75 → **32**. Most chiral:
`acoustic_guitar` 0.219, `comet_asteroid` 0.274, `person_walking` 0.287. The bands
moved because the library did (189 polygons, was 175), not because the
instrument changed. Compare future runs against this line, not the one above.

## Conventions these follow

- **Relative imports into `../../src/`** — they measure the shipped code, never
  a copy of its logic.
- **Paths resolved from the file, not the cwd** (`import.meta.url` /
  `__file__`), so every one runs from anywhere. The pre-move versions had
  absolute `/Users/williamchurch/...` paths baked in and ran only on one
  machine, which is exactly why they could not be used by the VM agent.
- **No test runner.** GIST has no test suite; these are instruments, and their
  output is meant to be read.
