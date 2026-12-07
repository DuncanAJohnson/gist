# Facing / collider-mirror instruments

Preserved for the same reason as `scripts/rapier_resting_contact/`: an
out-of-repo harness evaporates while the prose claim it supported stays in the
docs looking verified. These call the **shipped** `shapeHelpers.ts`, so they
measure the repo rather than a copy of its logic.

## `mirror_stability.ts`

```bash
npx tsx scripts/facing/mirror_stability.ts            # census at w = 2.6 m
npx tsx scripts/facing/mirror_stability.ts --sweep    # + independent w x h sweep (~2 min)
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

## A/B against pre-fix code

Both claims below were verified by `git stash push -- src/physics/shapeHelpers.ts`,
dumping per-part vertex lists, and diffing:

- **Unmirrored output is byte-identical** across 525 cells (175 sprites × 3
  widths) — existing sims are untouched, which is the regression that mattered.
- **Mirrored output changes in exactly 18 sprites by part count and 19 by
  largest part**, matching the figures in `Notes_on_Facing_Refactor.md`
  drive-2 finding 6 and naming the same specimens (`open_umbrella`, `arrow`,
  `runner`, `fire_truck`, `helicopter`, `ambulance`, `wooden_bucket`).

## Still missing — card A11

`verify.ts` (47 seam assertions) and `regress.ts` (18 local sims) still live
out-of-repo at
`~/.claude/projects/-Users-williamchurch-...-gist/memory/facing-harnesses/`
with hardcoded macOS paths. A11 decided they move here with relative imports so
the VM agent — which has no repo — can run the seam track and cross-check the
browser track. Not done yet.
