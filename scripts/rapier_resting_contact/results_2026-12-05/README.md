# Raw sweep data — 2026-12-05

Primary data behind every percentage in `../../../Rapier_Resting_Contact_Evidence.md`
and the "Resting-contact residual" section of `Notes_on_Engine_Upgrades_Refactor.md` (formerly a `parking_lot.md` entry). One line per sprite, produced by `census_ab.ts`
(one process per sprite). Scene: 5 x 2.4 m box, 1200 kg, mu 0.05, e 0.8,
v0 6 m/s, flat floor, 10 s. Analytic answer 38.475 m; a run is wrong if it ends
more than 1 m from that — SHORT means velocity was lost (the bug), LONG means
friction was under-applied (the seat drop, or legitimate rolling).

| file | engine | timestep | iters | seat | clean |
|---|---|---|---|---|---|
| `all60.txt`                  | 0.19.3 / core 0.30 |  60 Hz | 8 | bbox    | 97% |
| `all480.txt`                 | 0.19.3 / core 0.30 | 480 Hz | 8 | bbox    | 36% |
| `all480_it2.txt`             | 0.19.3 / core 0.30 | 480 Hz | 2 | bbox    | 71% |
| `all480_collider.txt`        | 0.19.3 / core 0.30 | 480 Hz | 8 | flush   | 60% |
| `all480_it2_collider.txt`    | 0.19.3 / core 0.30 | 480 Hz | 2 | flush   | 89% |
| `ab_019.txt`                 | 0.19.3 / core 0.30 | 480 Hz | 8 | bbox    | 56% lost velocity |
| `ab_021.txt`                 | 0.21.0 / core 0.36 | 480 Hz | 8 | bbox    |  5% lost velocity |

`ab_019.txt` and `ab_021.txt` are the A/B pair — same harness, same scene, only
the engine module swapped. They are the ones that matter for the upgrade decision.
The `all*.txt` five are the mitigation matrix on the engine we actually ship.

Both A/B files contain one `ERR wooden_bucket` line: that sprite throws in Rapier's
`convexHull` on both versions. Separate, pre-existing, not this bug.
