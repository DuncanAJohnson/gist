# Rapier resting-contact instability — reproduction scripts

Evidence and interpretation: [`Rapier_Resting_Contact_Evidence.md`](../../Rapier_Resting_Contact_Evidence.md)
(repo root). Ranked fix paths: `Notes_on_Engine_Upgrades_Refactor.md` → "Resting-contact
residual" (moved from `parking_lot.md` 2026-12-10).

**The bug in one line:** a body resting and sliding on a flat floor loses all its
horizontal velocity on Rapier at GIST's shipped defaults, reading on screen as a
collision with nothing. 56% of the sprite library in one scene. Planck is clean.

## ⚠️ Three traps. A harness that misses any of them shows a clean slide and "proves" there is no bug.

1. **Replicate BOTH substep knobs.** `precomputeTimestepHz` 480
   (`JsonSimulation.tsx:719`) *and* `solverIterations` 8
   (`JsonSimulation.tsx:732`). Rapier's own default is 4, and at 4 the truck looks
   fine. Rapier's TGS-soft treats iterations as additional *substeps*
   (`RapierAdapter.ts:309`), so the two multiply.
2. **Replicate the SEAT.** Since 2026-12-30 the app seats flush to the COLLIDER
   (`SEAT=collider`); results before that used the box seat, which is still this
   harness's default. Until then `expandObjects` seated by BOUNDING BOX, so
   every sprite starts a few mm above the floor and falls onto it. Seating flush to
   the collider hides the trigger.
3. **One process per run.** Two Rapier worlds in one Node process share the
   module-scoped wasm instance and leak bodies across worlds, manufacturing exactly
   the phantom collision you would be investigating.

## `repro.mjs` — self-contained, no project dependency

Needs only `@dimforge/rapier2d-compat`. Embeds the collider vertices, so there is
no asset to fetch. This is the script that would go upstream if the dossier is ever
filed.

**To see the bug on the engine GIST ships, just run it in place** — the bare import
resolves to the project's own `node_modules` copy (0.19.3), so no install is needed:

```bash
node scripts/rapier_resting_contact/repro.mjs
```

Expected on 0.19.3: clean at 60/120/240 Hz, `LOST VELOCITY` at 480 Hz (8.66 m) and
960 Hz (11.37 m), and at 480 Hz with 4 and 16 iterations.

To run it against a **different** engine version, install that version somewhere
outside the repo and run it there, so the project's own dependency is never
disturbed:

```bash
mkdir -p /tmp/rapier-repro && cd /tmp/rapier-repro
npm init -y && npm i --ignore-scripts @dimforge/rapier2d-compat@0.21.0
cp <repo>/scripts/rapier_resting_contact/repro.mjs .
node repro.mjs
```

Prints a (timestep × solver-iterations) sweep against the analytic answer
(38.47 m). Rows flagged `LOST VELOCITY` are the bug. Rows reading ~39.3 m are the
4.5 mm initial drop buying a little friction-free flight — expected, not the bug.

## `repro_fullprec.mjs` — the chaotic-sensitivity demonstration

Identical to `repro.mjs` except the vertices are unrounded. The difference is at
most **496 nanometres**, and it completely rearranges which cells fail — in one
cell the body ends at **−1.72 m**, kicked backwards past its start. Run both and
compare; this is the single most convincing artifact in the set, and the reason a
clean sweep on one scene says nothing about the next.

## `census_ab.ts` — the 173-sprite A/B harness

Drives one real manifest collider through the #1557 scene using the project's own
`scaleManifestColliderToShape`, mirroring `RapierAdapter`'s body creation (Max
combine rules, one shared density for `mass` since 2026-12-10, sleep disabled) so the **only** variable is
which engine module is loaded.

```bash
cd scripts/rapier_resting_contact
RAPIER_PATH=/abs/path/to/rapier.mjs npx tsx census_ab.ts truck 480
```

| env | default | meaning |
|---|---|---|
| `RAPIER_PATH` | *required* | absolute path to a `rapier.mjs`; picks the engine version |
| `ITERS` | 8 | `numSolverIterations` |
| `SEAT` | `box` | `box` = bounding-box seat (the app until 2026-12-30); `collider` = flush (the app since) |
| `MU` / `MASS` / `V0` | 0.05 / 1200 / 6 | scene parameters |
| `SPLIT` | `area` | `area` = one density, `mass / total area` (shipped since 2026-12-10); `count` = the old even split by part count |
| `BOUNCE_THRESHOLD` | off | m/s; emulates Planck/Box2D: below this approach speed a collider gets restitution 0 (2026-12-10) |

Sweep the whole library one process at a time:

```bash
cd scripts/rapier_resting_contact
R="$(cd ../.. && pwd)/node_modules/@dimforge/rapier2d-compat/dist/rapier.mjs"   # shipped 0.21.0 (0.19.3 kept it at the package root)
node -e "const m=require('../../public/renderables/manifest.json');
  console.log((m.items??m).filter(i=>i.physical_properties?.collider?.vertices).map(i=>i.name).join(' '))" \
  | tr ' ' '\n' | while read s; do RAPIER_PATH="$R" npx tsx census_ab.ts "$s" 480; done
```

(One `npx tsx` process per sprite — trap 3. ~175 sprites takes a few minutes.)

Scoring used in the dossier: a run is wrong if it ends more than 1 m from the
analytic 38.47 m — short means velocity was lost (the bug), long means friction was
under-applied (the seat drop, or legitimate rolling).

`wooden_bucket` throws in `convexHull` on both engine versions — a separate,
pre-existing issue, not this one.

## `collider_census.ts` — the geometry instrument

Engine-agnostic; touches no physics engine. Produces the three geometry numbers the
dossier cites: the **topology** census that falsified the first diagnosis (part
count does not correlate), the **flat-bottom** metric that does correlate and is the
evidence for a possible upstream SVG design rule, and the **bounding-box seat drop**
(median 11 mm, max 557 mm).

```bash
cd scripts/rapier_resting_contact && npx tsx collider_census.ts
CSV=1 npx tsx collider_census.ts     # also writes collider_census.csv
```

## `minimal_shapes.ts` — the negative result, kept on purpose

Five synthetic shapes that do **not** reproduce the bug on **either** engine
version: a single cuboid, two cuboids with coplanar bottoms, two offset by 1 mm,
three cuboids, and one convex polygon with a shallow curved bottom. This is why
there is no minimal synthetic repro and why `repro.mjs` has to embed real vertices.
It bounds the problem — "more than one contact point" and "a curved bottom" are
both insufficient — and it stops the next session re-deriving the same dead end.

```bash
RAPIER_PATH=$R npx tsx minimal_shapes.ts V4_three_cuboids 480
npx tsx minimal_shapes.ts            # lists the variants
```

## `results_2026-12-05/` — the raw per-sprite data

Seven sweeps, one line per sprite, with a README mapping each file to its
configuration. `ab_019.txt` / `ab_021.txt` are the engine A/B pair. Preserved
because the committed prose quotes percentages, and percentages are not
re-derivable from prose.

## Results these scripts produced (2026-12-05)

| configuration | clean |
|---|---|
| core 0.30 (`rapier2d-compat` 0.19.3, SHIPPED), 480 Hz, iters 8 | 44% — **56% lost velocity** |
| core 0.36 (`rapier2d-compat` 0.21.0), 480 Hz, iters 8 | **5% lost velocity** |
| core 0.30, 60 Hz, iters 8 | 97% |
| core 0.30, 480 Hz, iters 2 | 71% |
| core 0.30, 480 Hz, iters 8, flush seat | 60% |
| core 0.30, 480 Hz, iters 2 + flush seat | **89%** |

With a flush seat a plain `box` returns 38.48 m on **both** versions, matching µg
exactly at µ = 0.05/0.1/0.2/0.5 — so neither engine mis-applies friction.
