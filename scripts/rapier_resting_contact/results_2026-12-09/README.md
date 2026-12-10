# Raw sweep data — 2026-12-09 (engine-upgrade baseline)

Step 1 of the Rapier upgrade (`Notes_on_Engine_Upgrades_Refactor.md`), taken at
`600445c` before any npm change. Same harness (`census_ab.ts`, one process per
sprite) and scene as `../results_2026-12-05/`, but a **different population**:
manifest v3, **189** polygon colliders (was 173). So percentages are not directly
comparable with the 2026-12-05 files; compare these four with each other, and with
the post-upgrade run.

Score with `python3 ../score.py <file>`. It counts both directions (short = lost,
long = less friction work than a pure slide). See its docstring for why.

| file | engine | Hz | iters | seat | clean | lost | dead | long |
|---|---|---|---|---|---|---|---|---|
| `ab_019_bbox.txt`  | 0.19.3 / core 0.30 (SHIPPED) | 480 | 8 | bbox  | 45.5% | **54.5%** | 29.1% | 0% |
| `ab_021_bbox.txt`  | 0.21.0 / core 0.36 (scratch) | 480 | 8 | bbox  | 31.2% | **5.3%**  | 3.2%  | 63.5% |
| `ab_019_flush.txt` | 0.19.3 / core 0.30 (SHIPPED) | 480 | 8 | flush | 61.9% | 38.1% | 27.5% | 0% |
| `ab_021_flush.txt` | 0.21.0 / core 0.36 (scratch) | 480 | 8 | flush | 56.6% | 11.6% | 6.3%  | 31.7% |
| `inrepo_021_bbox.txt` | 0.21.0 IN REPO, `corr` deleted | 480 | 8 | bbox | 31.2% | **5.3%** | 3.2% | 63.5% |
| `area_021_bbox.txt` | 0.21.0 IN REPO, area split as per-part `setMass` (candidate) | 480 | 8 | bbox | 32.3% | 6.3% | 2.1% | 61.4% |
| `shipped_021_density_bbox.txt` | 0.21.0, area split as shared `setDensity` (SHIPPED 2026-12-10) | 480 | 8 | bbox | 33.3% | 5.3% | 0.5% | 61.4% |
| `shipped_021_density_flush.txt` | same | 480 | 8 | flush | 68.8% | 2.1% | 1.1% | 29.1% |
| `thresh1_021_bbox.txt` | same + `BOUNCE_THRESHOLD=1` | 480 | 8 | bbox | **76.7%** | 3.7% | 2.6% | 19.6% |
| `thresh1_021_flush.txt` | same + `BOUNCE_THRESHOLD=1` | 480 | 8 | flush | **90.5%** | 1.6% | 0.5% | 7.9% |

The two area-split files differ only in `setMass` per part vs one `setDensity`, the same
split up to float rounding. 116 trajectories still differ: chaotic sensitivity again.
`ab_021_flush.txt` used the old count split. Its "flush is worse" reading does not survive
the area split (2.1% lost). The threshold rows: `Notes_on_Engine_Upgrades_Refactor.md` →
Findings 2026-12-10.

`area_021_bbox.txt` (added 2026-12-09) splits a `mass` override by part area instead of
part count. It reshuffles which sprites fail: newly lost 3 distinct colliders, fixed 8.
`truck` is unchanged. A `SPLIT=count` re-run after the harness edit is byte-identical to
`inrepo_021_bbox.txt`. Context: `Notes_on_Engine_Upgrades_Refactor.md` → Findings
2026-12-09 (Planck 1.5.1), item 4.

`bbox` is what the app does (invariant #1's bounding-box seat). The 0.21.0 rows
come from a scratch install outside the repo, so they PREDICT the in-repo result;
the in-repo run after the bump is the measurement. **It is byte-identical to
`ab_021_bbox.txt`** (`inrepo_021_bbox.txt`): Rapier is deterministic, and
`getContactForces` is read-only, so deleting `corr` cannot move a trajectory.

Findings:
- 0.21.0 reproduces the 2026-12-05 headline on the new population: lost
  54.5% → 5.3%.
- On core 0.36 the dominant non-clean class is LONG, not lost. The long group
  rocks and hops (median dY 0.045 m, |w|max 0.52 rad/s) and ends ~1.6 m (4%) past
  a pure slide. The 2026-12-05 dossier scored short only, so its "5%" is the lost
  rate, not a 95% clean rate.
- **The flush-seat mitigation inverts on 0.21.0**: lost goes 5.3% (bbox) → 11.6%
  (flush). On 0.19.3 flush seating helped (54.5% → 38.1%). So the parked
  "seat flush to the collider" fix path should not be pursued after the bump
  without re-measuring.
- The lost sprites cluster by collider, not by name: colour variants share one
  outline (`*_balloon`, `*_bell`, `*_feather`, `*_parachute`), so 22 lost on the
  flush run is **7 distinct colliders** (the balloon outline, the bell outline,
  and 5 singletons). The 10 lost on the bbox run are 10 distinct colliders.
- No `ERR` lines: `wooden_bucket` (re-traced 2026-12-08) no longer throws in
  `convexHull`.
