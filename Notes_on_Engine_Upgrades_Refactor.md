# Notes on Engine Upgrades Refactor

**Opened 2026-08-26.** The workstream for keeping GIST's two physics engines
current: what a version bump costs, what it silently changes, and what has to be
re-measured before we trust it.

This is a *maintenance* track, not a capability track — the curriculum does not
lead here (invariant #6 is about what to build; this is about not rotting). It
exists because both engines have moved while we were building on top of them,
and because one of those moves fixed a bug we are currently exposed to.

Genre note: the **present-tense** facts (the Planck COM bug, the Rapier
correction-factor trap) also live as entries in
[GIST_Physics_System_Topics.md](GIST_Physics_System_Topics.md) → "Engine version
currency", because they are true of the system today whether or not we ever run
these upgrades. This note owns the *plan*; the tracker owns the *state*.

---

## Background — how this came up

Raised by Bill 2026-08-26 as an ecosystem question: Erin Catto (Box2D) has been
publishing heavily, and "a rising tide lifts all ships" — is that stirring
development in Planck and Rapier? Answer, after pulling both changelogs: **the
tide is real but it is lifting exactly one of our two engines.** Investigating
also turned up an ecosystem relocation and a live bug, which is why this became
a workstream rather than a one-line version bump.

### Ecosystem finding — the Rapier JS bindings moved house

`dimforge/rapier.js` was **archived 2026-07-12** and merged into the main Rapier
monorepo under `typescript/`. The old repo's `CHANGELOG.md` is frozen at 0.19.3
and **looks current** to anyone who lands on it. Live changelog is now
`dimforge/rapier` → `typescript/CHANGELOG.md`.

Practical consequence: any future "check the Rapier changelog" instinct points
at a dead repo whose last entry matches the version we happen to be running,
which reads as "we're up to date." Corrected in the tracker.

---

## Current state (measured 2026-08-26)

**Dated.** Rapier is at 0.21.0 since 2026-12-09 (`987b053`); Planck is at 1.5.1 since the same day (uncommitted at time of writing). See the two Findings 2026-12-09 sections.

| package | installed | latest | published | our range | picked up by `npm update`? |
|---|---|---|---|---|---|
| `planck` | 1.4.2 | **1.5.0** | 2026-04-07 | `^1.4.2` | **YES** — only the lockfile pins us |
| `@dimforge/rapier2d-compat` | 0.19.3 | **0.20.0** | 2026-08-08 | `^0.19.3` | **NO** — caret on `0.x` excludes `0.20.x` |
| `poly-decomp` | 0.3.0 | 0.3.0 | 2022-06-24 | `^0.3.0` | current; upstream is dead |

The asymmetry in that last column matters and is *backwards* from the risk:
the upgrade that needs care (Rapier) cannot land by accident, and the one that is
safe (Planck) can drift in on someone's next `npm update` without a decision.
Land Planck deliberately so it isn't landed carelessly.

Rapier release cadence is worth noting: 0.19.3 (2025-11-05) → **nine months of
silence** → 0.20.0 (2026-08-08). A long quiet followed by one minor bump means a
large batched release, not maintenance drift.

---

## Findings — 2026-08-26

### §A — Rapier 0.20.0 wraps core 0.35.0: the API is fine, the *numbers* are the risk

Core 0.35.0 brings a **rewritten sleeping system** (persistent islands — an
island sleeps and wakes strictly as a unit), a **sweep-based CCD rewrite now
enabled by default against fixed colliders**, a reworked narrow-phase/solver
around a persistent contact graph, and a broad phase tuned for large
mostly-static worlds.

**Method note:** the four breaking changes below were checked by diffing the
0.19.3 and 0.20.0 `.d.ts` trees directly (npm tarball vs `node_modules`), not by
reading the changelog prose. The prose overstates our exposure.

| Listed breaking change | Hits us? |
|---|---|
| `NarrowPhase.contactPair` gains a `RigidBodySet` argument | **No.** We call `world.contactPair` at [RapierAdapter.ts:323](src/physics/rapier/RapierAdapter.ts#L323); the `World` wrapper's signature is byte-identical across both versions and supplies `this.bodies` internally. Only the `NarrowPhase` method changed. |
| `solverContactFriction` / `solverContactRestitution` → `friction()` / `restitution()` | **No.** Not called. |
| `IntegrationParameters.minIslandSize` removed | **No.** Unused. `numSolverIterations` survives, so the debug-panel solver-iterations knob is unaffected. |
| `-compat` files relocated to `dist/` | **No.** We do a plain package import, no deep imports. |

Confirmed still present in 0.20.0: `manifold.normal()`, `numContacts()`,
`contactImpulse()`, `contactTangentImpulse()`, and
`RigidBodyDesc.setCanSleep()`. So the **contact-force seam and the global
sleep-disable (invariant #4) compile unchanged.**

#### ⚠️ The real hazard: our empirical correction factor is on a fuse

[RapierAdapter.ts:316-317](src/physics/rapier/RapierAdapter.ts#L316-L317) carries

```ts
const iters = world.integrationParameters.numSolverIterations;
const corr = iters / (iters + 1);
```

derived empirically (step-3 harness probe, 2026-08-06) because
`contactImpulse()` accumulated **one substep too many**. Upstream has now fixed
exactly that, in core **0.35.2**: *"the impulses reported on contacts (and the
contact-force events derived from them) are now the total impulse applied during
the step, instead of one substep too many."*

**0.20.0 wraps 0.35.0, not 0.35.2.** So:

- **Upgrading to 0.20.0** — the correction is probably still required, but the
  solver was *reworked underneath it*, so the ratio must be **re-derived on the
  harness**, never assumed to still be `i/(i+1)`.
- **The next JS release** (whenever it wraps ≥ 0.35.2) — the correction becomes
  actively **wrong**, silently scaling every contact force by `i/(i+1)`. Nothing
  throws. The FBD would still close (both normal and friction scale together),
  so invariant #14's double-count alarm **would not fire** — this is a failure
  mode our existing safety net does not catch.

That last point is the reason this note exists at all, and the reason Phase 0
below is worth doing even if both upgrades are deferred indefinitely.

#### Other 0.20.0 items to handle

- **CCD default-on against fixed colliders changes trajectories** for fast bodies
  meeting ground and ramps. Not a code change — a benchmark re-drive. Note this
  partially closes the 🔴 CCD adapter feature gap *by default*, without us asking.
- **Sleeping rewritten (persistent islands).** Our global disable should still
  dominate, but re-verify: the whole point of the 2026-08-09 decision was that a
  sleeping body's impulses flatten and empty the FBD on below-breakaway scenes.
- **`console.warn` suppression** at
  [RapierAdapter.ts:41-49](src/physics/rapier/RapierAdapter.ts#L41-L49) targets a
  0.19.x `-compat` init bug that 0.20.0's changelog claims to fix. Verify, then
  delete rather than leaving a suppressor over a warning that no longer fires.
- **Stale version references in comments** at
  [RapierAdapter.ts:220](src/physics/rapier/RapierAdapter.ts#L220) and
  [RapierAdapter.ts:427](src/physics/rapier/RapierAdapter.ts#L427) both say
  "0.19.3" and must be re-dated or re-verified.
- New exports in 0.20.0 (informational): `JointAxis`, `scratchBuffer`,
  and `SphericalImpulseJoint` motors — relevant to the 🔴 joints gap, not to this
  upgrade.

### §B — Planck 1.5.0 has no solver work, but fixes a bug we are running today

Source diff 1.4.2 → 1.5.0: three shape files, `common/Matrix.ts`,
`dynamics/Body.ts`, `dynamics/World.ts`, `dynamics/joint/DistanceJoint.ts`, and
the serializer schema. **Zero files matching solver / contact / island /
TimeStep.** The changelog is `add-body` / `add-fixture` / `add-joint` events plus
serialization fixes — purely additive API, no breaking changes.

Buried under the innocuous line *"Bug fix addVec2"* is a real math bug, in
`planck/src/common/Matrix.ts:63`:

```js
export function addVec2(out, v, w) {
  out.x = v.x + w.x;
  out.y = v.x + w.y;   // ← 1.4.2: v.x. Should be v.y.
}
```

One internal caller, `PolygonShape.computeMass` line 491:
`matrix.addVec2(massData.center, center, s)` — the final step converting the
area centroid back into shape coordinates. **Every polygon body in Planck 1.4.2
therefore gets a displaced centre of mass**, and `massData.I` is then shifted
using that wrong centre, so rotational inertia is off too.

**When it cancels:** `s` is the *vertex average*, `center` is the area centroid
*relative to s*. For symmetric shapes (a centred or offset box, any triangle) the
area centroid equals the vertex average, so `center` is `(0,0)`, the swapped
component is zero, and the result is correct by accident. This is why the bug
survived — the common cases are clean.

**When it bites:** irregular convex polygons, where area centroid ≠ vertex
average. Measured across the 173 polygon colliders in
`public/renderables/manifest.json`, y-error as a fraction of shape extent:
**median 4.8%, worst ≈29%** (`orange_fruit`, `metronome`, `fishing_boat`,
`office_chair`).

> **Caveat on that magnitude, stated so nobody over-reads it.** Those figures are
> computed on **raw outlines**. Planck actually sees *decomposed convex parts*
> (invariant #7) — each smaller and more regular, so per-part error is likely
> lower, though a body's composite COM is the mass-weighted sum of individually
> displaced part centres. **The direction and the existence are certain; the
> magnitude needs a per-part re-measure.** Do that before quoting a number.
>
> **RE-MEASURED 2026-12-09 on decomposed parts** (`scripts/engine_upgrade/planck_com_check.ts`,
> 189 colliders × 2 facings, through the shipped adapter): **median 2.1%, p90 7.2%,
> worst 19.1% of extent** (`glass_of_water`); 285 of 378 rows over 1%. Smaller than
> the raw-outline figure, as predicted, but real. Gone on 1.5.1 (worst 0.04%). See
> Findings 2026-12-09 (Planck 1.5.1).
>
> **Version correction:** the fix shipped in **1.4.3** ("Bug fix addVec2"), not 1.5.0.
> 1.4.3 was never on our radar because we jumped from 1.4.2.

**We do not shield ourselves from it.** Both `setMassData` call sites —
[PlanckAdapter.ts:160-164](src/physics/planck/PlanckAdapter.ts#L160-L164) and
[PlanckAdapter.ts:364-368](src/physics/planck/PlanckAdapter.ts#L364-L368) — read
`body.getLocalCenter()` and hand it straight back, faithfully *preserving* the
wrong centre rather than correcting it. Rapier computes mass properties in Rust
and is unaffected.

**Candidate explanation for a known open divergence.** `CLAUDE.md` invariant #4
and the Topics tracker both record that Planck is "parity-checked but dynamically
divergent — more energetic; marginal tips differ." A displaced COM is *exactly* a
tipping-threshold error. This is the first mechanical hypothesis we have had for
that divergence — **but it is a hypothesis**, untested, and it does not explain
"more energetic." Phase 1 is the experiment that would confirm or kill it. Do not
promote it to an explanation in the invariant until it is measured.
**MEASURED 2026-12-09: largely confirmed for tipping.** About 60% of the
Planck-vs-Rapier resting-angle disagreements disappear with the fix. It still says
nothing direct about "more energetic". See Findings 2026-12-09 (Planck 1.5.1).

### §C — Ecosystem read: the tide is not lifting Planck

Planck is a port of Box2D **v2.4**. Catto's recent work is the **v3** rewrite
(SIMD solver, TGS Soft constraints) — a from-scratch redesign, not a series of
patches anyone can cherry-pick downstream. Absorbing it would be a re-port, and
1.5.0's file-level diff shows no movement in that direction: the solver was not
touched at all.

Rapier, despite unrelated lineage (Rust, not a Box2D port), **has** absorbed
Box2D v3's soft-constraint ideas into its solver, and 0.35.0 continues that line
of work. So the honest answer to the framing question: the rising tide is
lifting Rapier — our default — and leaving Planck at anchor. That is a mild
argument for Rapier remaining the default, and a mild argument against ever
investing in Planck-specific physics fidelity beyond parity-checking.

---

## Findings — 2026-12-05 (a new reason to run this, from outside the note)

A separate investigation (sim #1557, a body that appeared to collide with
nothing) produced **two independent inputs to the decision this note already
owns**. Neither changes the phased plan or its Recordings-R1 gate; both raise
what the upgrade is worth. Recorded here as pointers — the full diagnosis lives
in "Resting-contact residual" at the end of this note (moved from `parking_lot.md`
2026-12-10), and the engine divergence in the Topics tracker.

1. **A second, independent cross-engine divergence in mass handling.** Rapier
   splits a compound's `mass` override by part **count**, Planck by **area**
   (Topics → Cross-engine inconsistencies, 2026-12-05). This sits right beside
   §B's Planck-COM bug: *both* engines currently mishandle the mass properties of
   irregular compounds, in opposite directions and for unrelated reasons. §B
   already motivates Phase 1 on the strength of one COM bug; there are now two
   COM defects in the pair, which strengthens the case for doing the Planck bump
   and the Rapier bump close together rather than letting the gap persist.

2. **RESTING-CONTACT stability is now a known, measured Rapier-side weakness —
   and it is far bigger than first reported.** *(Item rewritten later the same day;
   it first read "contact stability on multi-part colliders", which the census
   falsified — part count predicts nothing.)* A body resting and sliding on a flat
   floor bleeds speed to a dead stop under Rapier while Planck slides cleanly.
   Census of all 173 manifest colliders in one scene: **at 60 Hz 97% slide clean;
   at the shipped 480 Hz only 36% do**, and 25% stop dead. Both substep knobs are
   non-monotonic. Rapier's TGS-soft solver has had contact and stability work
   across the core releases this note tracks, so **"does the upgrade fix
   resting-contact stability?" is now the highest-value question on the Phase 2
   verification list**, not merely one worth adding. If it fixes it, that
   materially re-prices Phase 2; if it changes it *without* fixing it, that is
   exactly the kind of silent trajectory move Phase 2 steps 3–5 exist to catch.

**Not a new phase and not a re-plan** — the sequencing (Phase 0 → Phase 1 →
Recordings R1 → Phase 2) and the fuse analysis in §A are unchanged. Bill flagged
"evaluate the benefit of upgrading both engines" as a next step on 2026-12-05;
this note is that evaluation's home, and the answer is that the benefit went up.

**Correction, later the same day — the benefit went up again, and the Rapier half
is now the lead.** The #1557 diagnosis was revised after a full-library census:
the cause is not collider decomposition (falsified — single convex colliders fail
just as often) but **Rapier's contact solver at the shipped substep defaults**,
and we are on `rapier2d-compat` **0.19.3** while npm sits at 0.21.0 wrapping a much
later core. That makes the Rapier bump the **only** candidate fix that addresses
the dominant cause rather than steering around it, and it is now ranked first among
the fix paths in "Resting-contact residual" below. This does *not* reorder the phases — Phase 1
(Planck) is still cheap and near-term, and the Recordings-R1 gate still stands —
but it removes "is the Rapier bump worth the risk?" as an open question.
⚠️ **Per the upstream-triage stance, the first move is to SEARCH FOR EXTERNAL
CHATTER**, not to bump and see: a solver artifact this large in a scene this
ordinary may already be a known, fixed upstream bug, and that changes what we owe.

**ANSWERED THE SAME DAY — the search ran, and so did the experiment.** No upstream
report matches (the nearest, dimforge/rapier#1070, is 3D, ball-specific,
sub-millimetre, and blames anchor machinery that postdates core 0.30, so we do not
even run it). So nothing is owed to us upstream, and the question became empirical.
It was answered by installing **0.21.0 into a scratch directory outside the repo**
and re-running the full 173-collider census through one harness with only the engine
module swapped — the project's `package.json` and lockfile were never touched:

| | lost velocity |
|---|---|
| core 0.30 (`rapier2d-compat` 0.19.3, shipped) | **97/173 = 56%** |
| core 0.36 (`rapier2d-compat` 0.21.0) | **8/173 = 5%** |

**91 of 97 affected colliders fixed.** Attributable to core **0.35**: a 2D
`block-solver` on by default (adjacent contact points as coupled 2×2 blocks,
"for better resting-stack stability"), a stiffer `static_contact_softness` for
contacts against FIXED bodies, retuned contact defaults, and restitution moved to
an end-of-step pass. **Every API the adapter depends on survived** —
`setRestitutionCombineRule(3)`, `setCanSleep(false)`,
`integrationParameters.numSolverIterations`.

So Phase 2's value is no longer a judgement call: it is the leading fix for a
shipped, library-wide defect. **Three things that do not change:**
1. **It is not a cure.** 8 colliders still stall on 0.36 and the instability is
   still non-monotonic there; the unstable cells moved rather than closing. The
   cheap in-repo mitigations stand on their own merits.
2. **The `corr` fuse must be defused in the same commit** — core 0.35.2 fixed the
   "one substep too many" overshoot upstream, so
   [RapierAdapter.ts:316](src/physics/rapier/RapierAdapter.ts#L316) would
   double-correct and read 11% low. See Topics → Engine version currency.
3. **The Recordings-R1 provenance gate still applies.** This is a large behavioural
   change beyond the one bug — new contact defaults, restitution timing, a rewritten
   sleeping system, per-substep velocity caps — and 0.31 and 0.35 both carry
   breaking changes. A sealed-run comparison is exactly the instrument for that.

Evidence + reproduction scripts: `Rapier_Resting_Contact_Evidence.md`,
`scripts/rapier_resting_contact/`.

## Findings — 2026-12-09 (Rapier 0.21.0 landed; Planck next)

**Status: Rapier DONE (Phases 0, 2 and 3, as one commit). Planck (Phase 1) next.**
Plan for the session: `../Handoff_Prompt_for_gist_2026-12-09_engine_upgrades.md`.
Every number below comes from instruments that call the shipped adapters:
`scripts/engine_upgrade/README.md` (results tables) and
`scripts/rapier_resting_contact/results_2026-12-09/`.

**Decisions (Bill, 2026-12-09).**
- **Targets moved past the plan:** `@dimforge/rapier2d-compat` **0.21.0** (core
  0.36.0) and `planck` **1.5.1**, not the 0.20.0 / 1.5.0 this note was written
  against. Both were published more than 48 h earlier, with no install hooks and no
  dependencies.
- **The Recordings-R1 gate is WAIVED for the MVP.** It supersedes the sequencing
  section below. R1 is not built, so no recordings exist to go unlabelled; the
  census and the instruments are the before/after evidence instead. The argument
  for R1 as an engine-assessment instrument still stands for the next bump.
- **Phases 0 and 3 folded into Phase 2.** Core 0.36 is past 0.35.2, so there was
  nothing to annotate: `corr` was deleted in the bump commit itself.

**Commits.**
1. **`987b053`: Rapier 0.19.3 → 0.21.0, `corr` deleted.** Contact force N/(m·g) =
   1.0000 at iterations 1–16 at 60 and 480 Hz. Left in, the old factor read exactly
   i/(i+1) (0.889 at the shipped 8). Resting-contact census on the shipped code
   (480 × 8, bounding-box seat): **54.5% → 5.3% lost velocity**, 3.2% dead stops.
   But only 31.2% are clean. The dominant class on core 0.36 is LONG (63.5%): the
   body rocks and hops and ends about 4% past a pure slide. Collider-flush seating
   now makes it worse (lost 11.6%), the reverse of 0.19.3.
   Sleep still disabled after core 0.35's sleep rewrite (never asleep, either engine).
   The `console.warn` suppressor is gone. CCD against fixed colliders is now on by
   default: a 5 cm ball never tunnels through a 2 cm fixed wall at 20–100 m/s, where
   0.19.3 did at every rate.
2. **`84208e8`: `appliedForce` delivered as an engine-integrated force.** The bump
   exposed a regression: the per-step impulse delivery leaked through static
   friction on 0.21 (creep 0.59 mm/s at half breakaway). It now goes through the new
   `PhysicsBody.setAppliedForce`: Rapier `addForce`, which persists, and Planck
   re-applied before each `world.step()`. Rapier holds exactly; Planck is
   byte-identical to before. Rationale and the superseded "adapter speaks impulse"
   decision: `Notes_on_Applied_Forces_Refactor.md` → Findings 2026-12-09.
3. **`cb7db55`: substep defaults re-checked on 0.21 and KEPT at 480 Hz × 8.** Grid:
   60/120/240/480 Hz × 2/4/8 iterations.
   - Both knobs are still non-monotonic.
   - The cells that beat 480 × 8 on the census do it by reshuffling: 480 × 2 fixes 8
     of the 10 failures and newly loses 5.
   - 60 × 8 has the best census (2.1%), but it gains energy on an e = 1 bounce
     (103%) and tunnels into a moving body 3/5 at 20 m/s.
   - 480 × 8 keeps the best bounce (98.2%) and the least tunnelling into dynamic
     bodies, at 1.01 ms per frame for 30 sprites.
   - This retires the 2026-12-05 "solverIterations 8 → 2" candidate. It was measured
     on core 0.30, and on 0.21 it only reshuffles.

**What did NOT change.**
- **O9 / D5:** same in production builds (O9 1/18; D5 blank).
- **O9 under dev / StrictMode:** worse, 16/18 against 8/30 on 0.19.3. Both stay
  debug-panel only and open.

**What is still open.**
- The residual of the resting-contact problem: 10 of 189 sprites still lose
  velocity, 63.5% end long (rocking), and the failing cells moved rather than
  vanished. Whether the long class is visible to a teacher is unmeasured.
- The static-incline contact-force jitter (open question 3).
- The VM drive of fast falls, projectiles and ramps before deploy.

## Findings — 2026-12-09 (Planck 1.5.1 landed; §B confirmed)

**Status: Phase 1 DONE, uncommitted at time of writing.** `planck` 1.4.2 → **1.5.1**.
All of Bill's npm rules were applied: name spelled back, published 2026-10-12 (two months
before), no install hooks, no dependencies, `--ignore-scripts` install, package inspected
(no binaries, no `.claude/`, no IPs; `.claude/settings.json` untouched). Lockfile diff:
the planck entry only. Its integrity matches the registry value; peer `stage-js` 1.0.1
did not move. **1.5.1 declares `engines.node >= 24`** (was `>= 14`). That is advisory:
the browser bundle is unaffected, but a build on an older Node prints EBADENGINE.

**What 1.5.1 contains beyond the COM fix:** time-of-impact robustness (non-finite sweeps
fail fast instead of throwing) and a contact-id fix for edge/chain-vs-polygon manifolds.
GIST uses neither edge nor chain shapes, so the latter cannot touch us.

**Instruments (new):** `scripts/engine_upgrade/planck_com_check.ts` and
`tipping_census.ts`. Results files `results_2026-12-09_planck_com_*.txt`,
`_tipping_*.tsv`, `_tipping_compare.txt`, `_closure_planck*.txt`.

**1. COM on decomposed parts (Phase 1 step 2).** Every polygon collider at native aspect,
larger side 1 m, both facings, via the shipped `scaleManifestColliderToShape` and
`createBody`. Error is the distance from the engine's local centre to the exact
area-weighted centroid of the same parts, as a fraction of extent.

| | median | p90 | worst | rows > 1% | inertia, worst |
|---|---|---|---|---|---|
| Planck 1.4.2 | 2.10% | 7.21% | 19.13% | 285/378 | 47% |
| Planck 1.5.1 | 0.00% | 0.00% | 0.04% | 0/378 | 0.2% |
| Rapier 0.21 (control, density) | 0.00% | 0.01% | 0.23% | 0/378 | 1.6% |
| **Rapier 0.21, `mass` set** | **9.63%** | **23.93%** | **37.58%** | **308/378** | **163%** |

The last row is not Planck's bug. With a `mass` override Rapier splits the mass evenly
across parts (the 2026-12-05 count-vs-area divergence, Topics → "Compound mass
split"). This is its first library-wide measurement. Single-part bodies are exact
(66 rows, worst 0.23%), so the error is entirely the split. 27 of 46 fixture objects
set `mass`. **After this bump Planck is exact and the DEFAULT engine is the one with
the wrong centre of mass.**

**2. Tipping census (Phase 1 step 3, done headless, not as a sim drive).** Every polygon
collider released at rest at −50…+50° (7 angles), lowest point 5 mm above a flat
floor, µ 0.8, e 0, both facings, shipped 480 Hz × 8 stepping, 6 s. A cell
disagrees when the two engines' final angles differ by more than 10°. Only cells
where both bodies settled are compared (rolling and rocking bodies have arbitrary
final angles).

| | density (both engines area-weighted; the clean test) | `mass` set (what ships) |
|---|---|---|
| Planck 1.4.2 vs Rapier 0.21 | 241 / 2389 cells, 79 sprites | 566 / 2320, 117 sprites |
| Planck 1.5.1 vs Rapier 0.21 | **92 / 2505, 42 sprites** | 511 / 2418, 107 sprites |
| Planck bodies still moving at 6 s | 208 → **100** of 2646 | 209 → 103 |

- **§B confirmed for tipping:** about 60% of the disagreements vanish. The 92 that remain are
  genuine engine dynamics.
- **Planck bodies settle twice as often.** That is suggestive for "more energetic", but it is
  not an energy measurement, so that divergence stays open as stated.
- **In shipped sims the gain is small** (566 → 511), because Rapier's count split now
  dominates the disagreement.

**3. Nothing else moved.** Planck closure and sleep: 0.000% residual on all four scenes, never
asleep, identical to 1.4.2. Applied-force creep: Planck rows byte-identical.
Collider hash `0d81875d80b49297` unchanged; `verify.ts` 77/77; `vite build` passes;
the only type errors are the known 74 in `da.ts`.

**Still owed:** the O9/D5 browser re-check, and the VM drive of fast falls, projectiles
and ramps before deploy (shared with the Rapier bump).

**4. Rapier compound mass split re-measured on 0.21 (Bill asked, 2026-12-09). LANDED
2026-12-10; see Findings 2026-12-10.** On core 0.30, area-weighting made #1557 tumble (Topics,
fix path 7 in "Resting-contact residual": "sequence it last"). It was re-measured here with a candidate
in `RapierAdapter.ts` (~10 lines; split by part area, as Planck does). The candidate was
measured and then reverted. `census_ab.ts` gained `SPLIT=count|area` to mirror it.

| | count split (shipped) | area split (candidate) |
|---|---|---|
| Resting-contact census, 480 × 8, bbox seat: clean / lost / dead / long | 31.2 / 5.3 / 3.2 / 63.5% | 32.3 / 6.3 / 2.1 / 61.4% |
| `truck` (the #1557 sprite) | 39.20 m, clean | 39.20 m, clean |
| COM error with `mass` set: median / worst | 9.63% / 37.58% | 0.00% / 0.23% |
| Planck 1.5.1 vs Rapier tipping, `mass` mode | 511 / 2418 (107 sprites) | **92 / 2502 (43 sprites)** |
| Rapier bodies still moving at 6 s, `mass` mode | 163 / 2646 | 112 / 2646 |

- **The census change is reshuffling, not damage.** 143 multi-part sprites change trajectory.
  The 10 newly lost are **3 distinct colliders** (the shared balloon outline × 8 colour
  variants, `chicken`, `led_bulb`). The 8 fixed are 8 distinct colliders (`alarm_clock`,
  `cactus`, `crater_asteroid`, `drum`, `globe_bulb`, `gps_satellite`,
  `incandescent_bulb`, `red_blood_cell`).
- **With the split fixed, both engines agree as often with `mass` set as without it** (92
  cells either way). Once both centres of mass are right, the remaining cross-engine
  tipping divergence is the same 92 cells.
- **Instrument caveat:** density and mass bodies share one world. The candidate moved 5
  density-mode Rapier cells, all of them still moving at 6 s (4 by under 0.2°), through
  contact ordering against the shared floor. No settled cell moved.
- **Why the old result does not carry over:** on 0.19.3 the low, wrong centre of mass was
  propping up a contact configuration that core 0.30 could not hold. Core 0.36 holds it
  (the 54.5% → 5.3% fix), so the prop is no longer needed.

Raw: `scripts/rapier_resting_contact/results_2026-12-09/area_021_bbox.txt`,
`scripts/engine_upgrade/results_2026-12-10_tipping_rapier0.21.0_shipped.tsv` (the landed code;
the candidate's file was replaced).

## Findings — 2026-12-10 (area split landed; Rapier has no bounce threshold)

**1. Area split LANDED (Bill, 2026-12-10), uncommitted at time of writing.** `RapierAdapter`
now gives a compound's parts ONE density, `setDensity(mass / total area)`, the way
`PlanckAdapter` does and the way both engines' docs define a multi-collider body.
`shapeArea` moved out of `PlanckAdapter.ts` into a new dependency-free
`src/physics/shapeArea.ts` shared by both adapters. It is not in `shapeHelpers.ts`,
because that file imports the manifest loader, which fetches at import time.

- **Verified:** Rapier COM with `mass` set reads median 0.00%, worst 0.23%, like the control.
  Contact force is 1.0000 at every cell. Rapier closure is unchanged, including the known
  ramp jitter. Planck closure and all creep rows are byte-identical. The mass setter
  reads 5 → 2 → 8. `verify.ts` passes 77/77; lint and type-check are clean.
- **Tipping vs Planck 1.5.1 in `mass` mode:** 91 / 2501 cells
  (`results_2026-12-10_tipping_rapier0.21.0_shipped.tsv`).
- `census_ab.ts` now defaults to the shipped split (`SPLIT=area`, using the same
  `setDensity`); `SPLIT=count` reproduces the old behaviour.

**Practitioner check (Bill asked, 2026-12-10).** Both engines' docs build a body's mass
from per-collider density (Rapier; Box2D/Planck fixtures), or override it at body level
(Rapier: collider density 0 plus explicit mass properties; Box2D: `SetMassData`). No
source recommends an equal mass per collider. Box2D bills itself as a rigid-body library
"for games": plausibility, not analytic accuracy. Our analytic checks belong on the
canonical teaching scenes, which pass exactly on both engines. Cross-engine agreement on
irregular sprites is a regression instrument, not a target.

**2. Rapier has no restitution velocity threshold; Planck does.** Box2D, and so Planck,
applies restitution only when the contact's approach speed exceeds
`Settings.velocityThreshold` = 1 m/s (`planck.mjs`: `if (vRel < -velocityThreshold)`).
Unity (2 m/s default) and Jolt have the same rule. Rapier 0.21's JS API has no such
parameter, and its physics hooks can only filter contact pairs, not modify one contact's
restitution. Our bounding-box seat drops a sprite a median 11 mm, so it lands at about
0.46 m/s. **Planck lands it dead; Rapier bounces it at the default e = 0.8.** Rapier
treats each new contact as bouncy (solver commit, 2021), so every rock and hop can
re-bounce.

**Census with the rule emulated** (`census_ab.ts BOUNCE_THRESHOLD=1`: before each step a
collider whose fastest-descending vertex is slower than 1 m/s gets restitution 0;
sanity-checked on a 2 m e = 0.8 drop, which bounces normally down to a 5 cm apex and then
lands dead). 480 Hz × 8, shipped area split, 189 sprites:

| seat | bounce threshold | clean | lost | dead | long |
|---|---|---|---|---|---|
| bounding box (what ships) | none (what ships) | 33.3% | 5.3% | 0.5% | 61.4% |
| bounding box | 1 m/s | **76.7%** | 3.7% | 2.6% | 19.6% |
| flush to collider | none | 68.8% | 2.1% | 1.1% | 29.1% |
| flush to collider | 1 m/s | **90.5%** | 1.6% | 0.5% | 7.9% |

- **The threshold is the largest single lever measured on 0.21.** Bounding-box seat: 73 long
  and 9 of the 10 lost sprites go clean. 7 sprites newly lose speed or stop, mostly thin,
  wide shapes (`astronaut`, `dandelion_seed`, `gps_satellite`, `kite`, `open_umbrella`,
  `spike_forklift`, `weather_balloon`).
- **The 37 still running long are real impacts.** Their median seat drop is 166 mm (lands
  at 1.8 m/s, above the threshold), so they bounce as they should. That residue is the
  bounding-box seat (invariant #1), not Rapier.
- **CORRECTION to Findings 2026-12-09:** "flush seating inverts on 0.21 (lost 11.6%)" was
  measured with the old count split. With the area split, flush seating HELPS (lost 2.1%,
  against 5.3% for the bounding-box seat), so fix path 3 ("Resting-contact residual") is alive again.
- **Plausible mechanism for invariant #4's "Planck clean on 8/8" and for the 0.21 LONG
  class.** Not proven: Planck also differs in solver and contact model.
- `truck` (#1557): 38.99 m shipped, 38.51 m with the threshold, 38.54 m with flush plus
  threshold (analytic 38.47 m). These are positions x(10 s) from x₀ = 3 m, not distances. (Corrected 2026-12-10: the first write-up swapped the
  first two.)

**Not landed as the default: a threshold in `RapierAdapter`.** It changes the trajectory of
every sim with restitution > 0, so making it the default is Bill's call. It is BUILT as an
opt-in engine kind instead (item 3), so the VM can drive it without a revert either way.

Raw: `scripts/rapier_resting_contact/results_2026-12-09/shipped_021_density_{bbox,flush}.txt`,
`thresh1_021_{bbox,flush}.txt`.

**3. `rapier_wbt` BUILT (Bill, 2026-12-10), uncommitted at time of writing.** A third engine
kind, "Rapier with bounce threshold": the same `RapierAdapter` with
`AdapterOptions.bounceThreshold` = 1 m/s (`RAPIER_WBT_BOUNCE_THRESHOLD` in
`src/physics/index.ts`). Plain `rapier` passes no threshold and runs the old code path.
**Deliberately not landed** (invariant #2): not in the Zod schema, not in the prompt, not in
`modal_functions/simulation_schema.json`. It is reachable by:
- `?engine=rapier_wbt` (also `rapier`, `planck`) on any sim URL: a session override, never
  saved to the config. An unknown value is ignored.
- the engine switcher in the debug panel, which lists it only with `?simdebug=1` or a valid
  `?engine=` (`EXPERIMENTAL_ENGINES`, `SHOW_EXPERIMENTAL_ENGINES` in `src/config/engines.ts`).
  (Narrowed later on 2026-12-10: `?engine=` counts only when it names an experimental engine.)
- **a hand-written `environment.physicsEngine: "rapier_wbt"`.** The schema enum is still
  `['rapier', 'planck']`, so the LLM is never offered it and `validate.ts` rejects it. But
  nothing parses at runtime (invariant #1), and `resolveEngine` honours any ENABLED engine,
  so a pasted or Tweak-JSON config runs it. Harmless while the engine is experimental; a
  sim saved that way would quietly depend on it. If the experiment is dropped, removing
  `rapier_wbt` from `ENABLED_ENGINES` makes such a config fall back to the default.
The frame-cache key already carries `activeEngine` (invariant #13). Rapier-only debug
controls use `isRapierFamily()`.

How it works (`applyBounceThreshold`, run before every `step`): for each dynamic body with
e > 0, each of its colliders finds the fastest approach speed among its neighbours. For a
TOUCHING pair that is the closing speed at the manifold's solver points. For a pair within
6 cm but not touching, it is `contactCollider`'s closest points. Restitution on that
collider becomes 0 when a neighbour is within reach and the fastest approach is below 1 m/s
(including a body at rest), else the authored value. `body.restitution` still reads the
authored value.

Two Rapier facts that forced this design (measured, not documented upstream):
- **A manifold's combined restitution is fixed when the contact forms** (inside the 20 mm
  prediction distance), so setting it on an existing contact does nothing on a steady contact.
  The decision has to be made BEFORE the contact exists, hence the lookahead.
- **It is recombined when the contact's points regenerate** (e 0.00 → 0.80 within 5
  frames of a rocking body), so touching contacts must keep being judged too. Leaving them
  out undid the threshold silently: the census came out unchanged.

Verified (480 Hz × 8):
- `bounce_threshold_check.ts`: a 0.8 m e = 0.8 drop stops after 8 bounces, as on Planck
  (plain Rapier chatters for 15). An e = 1 ball keeps its 2 m apex (1.965 m, same as plain
  Rapier). A 3 m/s wall hit rebounds at 2.400 m/s. `body.restitution` reads 0.8.
- Resting census through the adapter (`resting_census_adapter.ts`, 189 sprites):

| engine | seat | clean | lost | dead | long |
|---|---|---|---|---|---|
| `rapier` (ships) | bounding box (ships) | 33.3% | 5.3% | 0.5% | 61.4% |
| `rapier_wbt` | bounding box | **82.5%** | 3.7% | 3.2% | 13.8% |
| `rapier` | flush to collider | 68.8% | 2.1% | 1.1% | 29.1% |
| `rapier_wbt` | flush to collider | **95.8%** | 1.6% | 1.1% | 2.6% |

  Better than the vertical-only emulation of item 2 (76.7% / 90.5%), because it judges every
  contact and every direction. Plain `rapier` through the adapter reproduces `census_ab.ts`
  exactly. `truck` (#1557) 38.51 m, airplane 38.48, alarm_clock 38.50 (analytic 38.47; positions
  from x₀ = 3 m).
- Unchanged on plain `rapier`: every engine_upgrade instrument, `verify.ts` 77/77. On
  `rapier_wbt`, e = 1 bounce retention 98.2% and tunnelling match plain `rapier`.
- **Cost: 3.06 ms per frame against 0.90 for `rapier` and 2.71 for `planck`** (worst case:
  30 sprites piled in a box). First build was 7.22; a per-step cache of body state and
  per-collider bounds brought it down with byte-identical census output. What remains is
  Rapier's own JS↔wasm wrapping in `contactPair` / `contactCollider`. GIST precomputes, so
  this is precompute time, not frame rate.

**Limits.**
- **Worse than plain Rapier in one case:** a collider approaching one neighbour slowly while
  another arrives, unseen, in the same step loses that bounce. "Unseen" means faster than
  ~19 m/s at 480 Hz (it crosses the lookahead in one step); at a 60 Hz debug timestep, ~2.4 m/s.
- **Coarser than Box2D:** Rapier sets restitution per collider, Box2D judges per contact. A
  collider touching a slow and a fast neighbour at once takes the fast one's verdict, so both
  bounce (as on plain Rapier).

**Still owed before a decision:** the VM drive (prompt at
`../VM_Test_Prompt_engines_2026-12-10.md`), then Bill's call on the default.
**Both done 2026-12-10: `rapier_wbt` is PARKED.** See the next section.

## Findings — 2026-12-10 (VM drive back: deploy plain Rapier, park `rapier_wbt`, switcher reloads)

The VM drove live (`600445c`) against a production build of `5ae21c8`: 16 fixtures × 4
loads, #1557, the switcher, and every headless baseline (all reproduced). 0 writes. Its
report was at `/tmp/2026-12-10-engines/findings.md`, which does not survive a reboot; the
numbers this repo needs are copied here and into `scripts/engine_upgrade/README.md`.
Finding IDs (R1–R3, O3, O5, O9′) are the VM's.

**Bill's decisions, 2026-12-10.**
1. **Deploy the `5ae21c8` engines with plain `rapier` as the default.**
2. **`rapier_wbt` is parked until after the MVP.** The code stays, hidden as it is. No
   further work, and it stays out of the schema and the prompt.
3. **The engine switcher reloads the page with `?engine=<kind>`** instead of rebuilding
   the physics world in place. Built the same day; see "Switcher reload" below.

**What the upgrade does in the browser (decision 1).**
- Flat slides land within 3–5 mm of analytic on all three engines. Live loses 0.59 m of
  10.20 m (`aristotle-benches`, µ 0.02 cart) and 0.32 m of 20.00 m (frictionless cart).
- #1557's truck lifts 3 mm instead of live's 15.6 cm, and travels 35.43–35.57 m against
  an analytic 35.47 m. Live stops 6.7 m short.
- The `appliedForce` creep is gone: 1.000 m held on every engine (live creeps to 1.036 m).
- Ramp slides and projectile flights are unchanged and exact on every load.
- The stall and the rocking are gone in the browser. **What remains is O9′: plain Rapier
  0.21 runs about 1.3% long on a slide** (#1557: 32.740 m by 8 s against an analytic
  32.304; friction under-applied). That is the census's "long" class. So the census's 33%
  clean overstates what a teacher sees: most of the other 61% is this 1.3%.

**Why `rapier_wbt` is parked (decision 2).**
- **R1: the bounce threshold only works near g = 9.81.** A ball with e = 0.8 dropped from
  2 m bounces identically on `rapier` and `rapier_wbt` at g = 9.8, in the browser and
  through the shipped adapter headless (14 vs 14 bounces of 1 mm or more). In a sweep the
  threshold works at g = 9.81, 9.815 and 9.82 and does nothing at 9.78, 9.79, 9.80, 9.805
  and 9.83, nor at any drop height tried at 9.80. Reproduced on Bill's Mac from the
  orchestration session: 15 vs 15 bounces at 9.8, 15 vs 8 at 9.81.
  `bounce_threshold_check.ts` uses 9.81, which is why its baseline passed; every fixture
  except `facingRamps.json` uses 9.8. The VM's reading, not measured: a ball whose bounces
  stay inside Rapier's 20 mm prediction distance keeps one contact alive, carrying the
  restitution it got when it formed, and step timing decides whether that contact breaks.
- The seated-sprite benefit mostly survives at g = 9.8: census clean 147 of 189 (77.8%)
  against plain `rapier`'s 63. But lost goes 7 → 15 and dead stops 6 → 13 against the
  g = 9.81 run.
- **R2:** switching between `rapier` and `rapier_wbt` in one session blanked the page in
  3/6, 3/6 and 5/6 trials. (The switcher reload removes in-session switching.)
- Cost 3.46× plain Rapier per frame on the VM (3.40× on Bill's Mac).
- On the 16 fixtures it changed almost nothing: frame-identical to `rapier` on 11 of the
  14 routes with moving sprites, because no fixture has a visible bounce from an approach
  under 1 m/s.

**Switcher reload (decision 3) — O9 closed for the dropdown.**
- **R3, the reason:** O9 is not harmless. After an `unreachable` trap on Rapier → Planck,
  the next Rapier-family world in the same page fails with `recursive use of an object
  detected which would lead to unsafe aliasing in rust` and the page goes blank: every
  trapped trial, live 3/3 and `5ae21c8` 3/3. Trap rate with no run before the switch: live
  4/6, `5ae21c8` 3/6, so the upgrade did not make it worse. The switcher sits in the
  collapsed Debug Mode panel on every plain production URL, so a teacher could reach it.
  Every fresh load by `?engine=` was clean (0 page errors in 48 loads).
- **The change:** `reloadWithEngine` in `src/config/engines.ts` sets `engine=<kind>` in the
  URL, keeps every other query parameter, and does a full page load, which discards the
  wasm instance. `JsonSimulation` no longer holds an engine override in state: the engine
  is `?engine=` if present, else the config's. Nothing reachable from the dropdown rebuilds
  a world in place. The cause in the wasm state is still not understood; it is avoided.
- **`rapier_wbt` listing:** shown only with `?simdebug`, or when `?engine=` itself names an
  experimental engine. A teacher who switches to Planck on a plain URL does not start
  seeing it. The running engine is always in the list (the VM's O4: a filtered-out running
  engine made the select show "Rapier").
- **What a reload costs:** in-place edits (Tweak JSON or remix with saving off, unsaved
  drag/resize edits, an imported object), slider values, zoom, the debug panel's settings
  and the current run. The old switch kept the edits and the sliders. Bill's call: a plain
  `window.confirm` when the sim has been edited since it loaded (`editedConfig !== config`),
  nothing more elaborate. Slider and debug settings go without a prompt.
- **Measured** (`scripts/engine_upgrade/o9d5_drive.mjs`, production build,
  `facing-ramps`, 0 writes): Rapier ↔ Planck 24/24 clean full reloads, on a plain URL and
  with `?simdebug=1`, with and without ▶ between; other parameters kept; the confirm
  appears after an in-place edit and not otherwise.
- **D5 stays open.** An engine change through Tweak JSON still rebuilds in place and blanks
  the page with `RapierAdapter: world not initialized` (3/3). With `?engine=` in the URL
  the config's engine is ignored, so D5 cannot fire on such a page.

**Also recorded by the drive, both pre-existing.**
- **O3:** Planck rests polygon bodies 1–1.6 cm above surfaces, on 1.4.2 and 1.5.1 alike,
  visible in readouts (0.21 m against 0.20 m). This is the polygon skin already in Topics
  → "Resting height differs by ~11 mm"; the VM confirms it shows on screen.
- **O5:** a Rapier world rebuilt in the same page does not reproduce the fresh-load
  trajectory in a contact-rich scene (373.56 px fresh against 371.08 after a rebuild; live
  shows the same). Planck reproduces exactly. The reload makes this moot for engine
  switches. It still applies to any in-place Tweak JSON apply, so compare engines or
  versions on fresh loads only.
- **The #1557 headless references are POSITIONS from x₀ = 3 m, not distances.** 38.99 /
  38.51 / 38.47 m are x(10 s); the distances are 35.99 / 35.51 / 35.47 m.
- The centre-of-mass fix on Planck 1.5.1 has still not been seen in a browser: the two
  scenes compared on live used symmetric sprites.

## Findings — 2026-12-10 (second VM drive: Rapier against Planck by classroom situation)

The VM drove a production build of `5ae21c8`: 136 browser loads plus headless runs
through the shipped adapter at 480 Hz × 8, 0 writes, `rapier_wbt` not tested. Bill's copy
of the report is outside this repo at `../../VM_Agent_Testing_of_GIST/2026-12-10-rapier-vs-planck/`
(`findings.md`; `scenes/B/*.json` are the probe scenes, pasteable into Tweak JSON with
`?nosave=1`). The numbers this repo needs are copied here. Finding IDs (O1–O8) are the VM's,
and are a different series from the first drive's.

**The rule a teacher can follow.** Keep Rapier. Switch to Planck for collisions and bounce
energy between bodies. Avoid Planck for close-ups and for objects under about 10 cm. It is on
the teacher page as its own section, `/docs/facing#engines` (`src/pages/docs/Facing.tsx`;
Bill asked for it there rather than on a page of its own). Every number on that page is a
row of the tables below.

**Same on both, within 0.3%:** flat slides, ramp slides and holds, flight, applied force
(1.2×, 2× and 5× breakaway), the largest push that still holds (0.999 µmg on both), a pull at
30° above horizontal, slipping balls, inelastic (e = 0) block collisions, 3- and 5-box stacks
standing for 10 s. Both replay identically on three fresh loads.

**Rapier is the worse one:**

| situation | analytic | Rapier | Planck |
|---|---|---|---|
| Elastic `ice_block` collision, 1 kg into 1 kg: KE kept | 1.000 | 0.917 | 1.000 |
| same, 1 kg into 3 kg | 1.000 | 0.875 | 1.000 |
| same, 3 kg into 1 kg | 1.000 | 0.958 | 1.000 |
| e = 0.5, equal masses: KE kept | 0.625 | 0.603 | 0.625 |
| Ball (e 0.8, 0.5 kg) from 2 m onto a 1 kg box on the floor: effective e | 0.80 *(inferred)* | 0.530 | 0.800 |
| same onto a 10 kg box | 0.80 *(inferred)* | 0.762 | 0.800 |
| Box dropped flat, e 0.8 | stays flat | tumbles after 2–3 bounces | stays flat |
| `sneaker` sliding at 3 m/s, µ 0.3, facing right / left | 1.531 m both | 1.535 / 1.363 m | 1.529 / 1.529 m |
| #1557 truck, 0–8 s (first drive) | 32.304 m | 32.740 m (+1.3%) | 32.300 m |

- **Two-body restitution (O4, first half).** Momentum is kept; the loss is in restitution,
  an effective e of about 0.91 × the authored value. It is the same to three decimals at 120,
  240 and 480 Hz, so it is not a substep effect. Cause not known and not investigated.
- **A body resting on something (O4, second half).** A ball rebounds off a box lying on
  the floor as if the restitution were much lower, and the lighter the box the worse. A
  50 m/s ball with e 0.3 onto a 1 kg plate with e 0.1 gives 0.097. Off a static box both
  engines give the authored value. **The analytic here is the VM's inference:** it treats a
  supported box as part of the floor. Physically the answer lies between the two bodies'
  values; 0.80 is what a teacher expects. Record this as measured behaviour, not as an error
  against a derived number.
- **The flat box** tumbles at every substep rate, earlier at lower ones, and is chaotic: the
  browser and headless runs tumble differently.
- **Mirror asymmetry (O5).** The `sneaker` settles to its 1.79° rest tilt while moving.
  Facing left it hops 27 mm, loses 0.52 m/s in two frames and stops 11% short; facing right
  it is exact. The tipping census has 3 such sprites among about 1250 tilt pairs. Planck is
  mirror-exact everywhere.
- The #1557 1.3% does not appear in the VM's own slides at µ 0.3 and 1 kg (0.00–0.24%), so it
  is not general. *(VM's inference:)* low µ, the truck's 38-vertex collider, or its seating.

**Planck is the worse one:**

| situation | analytic | Rapier | Planck |
|---|---|---|---|
| Box resting on the floor: gap under the collider | 0 mm | −0.06 mm | 15.0 mm |
| Ball resting on the floor | 0 mm | −0.06 mm | 9.4 mm (5.7 mm at 280 px/m) |
| 5-box stack, placed touching: top box above Rapier's | 0 | — | 79 mm |
| Ball e 0.8 from 2 m: bounces over 1 cm | 11 | 11 | 9, last apex 5.1 cm, then dead |
| 20 cm ball rolling on a 15° or 30° ramp, µ 0.5: a | (2/3) g sin θ | −0.06% / −0.08% | −1.69%, ω·r/v 1.025 |
| 40 cm ball, same | | −0.02% | −0.13% |
| 2 cm block sliding, µ 0.2 | flat | flat, −0.07% | tilted 11.5°, −0.65% |
| Cost per 1/60 s frame, 30 sprites (VM, 2 vCPU) | | 1.43 ms | 3.86 ms (2.7×) |

- **The skin (O3)** is `polygonRadius` = 2 × `linearSlop` = 1 cm on every polygon: 15 mm
  polygon on polygon, 9.4 mm for a circle on the floor. In pixels: 0.3 at 20 px/m, 1.5 at
  100, 4.2 at 280. It does not move with substep rate. This quantifies Topics → "Resting
  height differs".
- **The bounce cut-off** is Box2D's 1 m/s velocity threshold: a bounce dies once its apex
  falls below about 5 cm.
- **Cost** showed in the browser only as a longer pause after ▶ in a 20-box scene (1.39 s
  against 0.91 s). Playback was smooth on both. VM timing, not a Chromebook.

**Neither does this well** (the list on the teacher page, and the material for a beta notice):

1. **e = 1 does not hold its height.** Rapier −0.68% per bounce (1.88 m after 10 bounces from
   2 m), Planck +0.65% (2.14 m). At 120 Hz Planck is exact and Rapier loses 0.2%, so this is
   a 240–480 Hz statement.
2. **Two `dynamics_cart`s head-on pop a wheelie (O2).** Elastic, equal masses: 22–24 mm lift
   and 8° tilt; 3 kg into 1 kg: 47–54 mm and 19°. KE kept 0.858 (Rapier) and 0.885 (Planck).
   The collider's bumpers meet above the centre of mass, so this is the sprite, not the
   engine. See the `inertia` check below.
3. **Objects a few centimetres across.** A 2 cm marble from 20 cm at e 0.8: apex ratio
   0.622 on Rapier, 0.670 on Planck (analytic 0.64), and Planck rests it 9 mm up, almost half
   its diameter. Worse on both at lower substep rates. At 20 cm and above both are within 1.2%.
4. **Fast impacts into a body that itself sits on something.** A ball fired straight down
   into the `ball-into-cup-arc` cup at 51, 88 and 168 m/s should rebound at 0.3. Rapier gives
   0.10 at every speed. Planck gives 0.25 with a sideways kick of 0.6, 0.9 and 1.7 m/s (O6),
   which at 168 m/s carries the ball out. Neither tunnels.
5. **Fast objects are never drawn in contact.** At 200 m/s one frame is 3.3 m. Both rebound
   correctly off a 5 cm wall at every speed up to 200 m/s; Planck turns the ball up to 13 cm
   before the wall and Rapier lets it sink in up to 24 mm.

**The `inertia: 1e10` check for carts (this session; `scripts/engine_upgrade/cart_inertia_check.ts`).**
The schema says "Set to 1e10 to prevent body rotation". If that stopped the wheelie on both
engines it would be the tip for cart collisions. It does not:

| scene (analytic v after) | engine | `inertia` unset: v after, tilt, lift | `inertia: 1e10` |
|---|---|---|---|
| elastic 1 into 1 (0, 2) | Rapier | 0.154, 1.846; 8.0°; 21.6 mm | identical |
| | Planck | 0.122, 1.878; 8.3°; 23.8 mm | 0.018, 1.982; 0.0°; 3.7 mm |
| elastic 3 into 1 (1, 3) | Rapier | 1.102, 2.690; 18.6°; 47.4 mm | identical |
| | Planck | 1.090, 2.731; 19.2°; 53.6 mm | 1.014, 2.958; 0.0°; 8.5 mm |
| inelastic 3 into 1 (1.5, 1.5) | Rapier | 1.455, 1.634; 4.6°; 13.7 mm | identical |
| | Planck | 1.458, 1.627; 4.6°; 13.7 mm | 1.500, 1.500; 0.0°; 2.0 mm |

- **Rapier ignores the field** (`RapierAdapter` never reads `def.inertia`; known since
  2026-07-16, Topics → "Mass-property override"). The default engine is unchanged.
- **Planck stops the tilt but the elastic result is still 1–2% off**, and the carts hop
  4–9 mm: the contact normal between the bumpers is not horizontal.
- So the teacher page says "use blocks, not carts, for collision lessons" and does not
  mention `inertia`. Closing the Rapier gap (lock rotations at the 1e10 sentinel, already
  the plan in Topics) would make the tip usable on Planck's level, no better.
- **Found while writing the script: Rapier's cart result depends on the order the walls are
  created.** Left, right, bottom (the VM's order) gives the row above. Bottom, left, right
  gives 0.173, 1.828 and 9.2° for the same elastic 1-into-1. Planck is identical either way.
  One more case of the numerical-sensitivity class: quote Rapier's cart numbers as a range.

**Two authoring traps the VM fell into.**
- **`seatOn` seats the sprite box, not the collider (O1).** This is the bounding-box seat of
  invariant #1, now seen under load. A collider that stops short of the box bottom starts in
  the air on Rapier: `ice_block` 3.2 mm, `dynamics_cart` 13 mm. Until it lands there is no
  normal force, so a pushed body moves freely: a seated crate under a constant push at 0.9 /
  0.99 µmg lurches 3.7 / 19.3 mm in its first second and then holds, where the flush pose
  lurches 0.00 mm. A box seated on a 15° ramp at µ 0.3 slides 21 mm in the browser before it
  holds. Planck hides the gap inside its skin.
- **An object's `angle` was in radians (O8)** while every other authored angle follows
  `angleUnit`, default degrees. The VM wrote `"angle": 20` for a 20° tilt and got 20 rad.
  **FIXED the same day (Bill): `angle` is now authored in `angleUnit` and converted at
  `scaleObjectToSI`, as polar angles are.** `angularVelocity` stays rad/s. Stored sims that
  set a radians `angle` are reinterpreted, and the Modal backend must be redeployed with the
  frontend. What moved and what to watch: Topics → "An object's `angle` was RADIANS".
  The VM's `scenes/B/r7-tip-*.json` (0.349 rad) now mean 0.349°; use 20.

**Also:** the tipping census reproduced its baseline exactly on the VM (92 of 2505 cells
disagree, 42 sprites). Substep rate flips none of these verdicts.

**Not decided (Bill):** whether the LLM prompt should pick Planck for collision lessons (it
always authors `"physicsEngine": "rapier"`), any change to restitution handling, and the
beta notice.

## Recommended approach — split the two, opposite risk profiles

Do **not** bundle these into one "update the engines" commit. They are different
kinds of change and want different amounts of scepticism.

- **Planck is cheap and near-term.** Additive API, no solver changes, fixes a real
  COM bug on a parity-checked engine, and may sharpen a documented mystery.
- **Rapier is near-zero code and high re-validation.** Sleeping, CCD and the
  solver were all rewritten beneath us. The diff we would write is trivial; the
  measurement we owe is not.

---

## Phased rollout

### Phase 0 — annotate the correction factor (do this first, independent of both)
**SUPERSEDED 2026-12-09:** folded into Phase 2. The bump went past core 0.35.2, so `corr` was deleted rather than annotated (`987b053`).
No behaviour change. Add a comment at
[RapierAdapter.ts:316-317](src/physics/rapier/RapierAdapter.ts#L316-L317)
recording that core 0.35.2 fixes the extra-substep impulse upstream, that the
factor must be **re-measured on any Rapier bump**, and that it must be **deleted**
once the wrapped core is ≥ 0.35.2. Cheapest possible guard against the one
failure mode invariant #14 cannot detect. Worth landing even if both upgrades
are deferred forever.

### Phase 1 — Planck 1.4.2 → 1.5.0
**DONE 2026-12-09, to 1.5.1.** Steps 1–3 measured (step 3 as a headless census, not a
drive); step 4 recorded in Topics. Results: Findings 2026-12-09 (Planck 1.5.1).
1. Bump, regenerate lockfile, **show Bill the lockfile diff** before commit
   (global npm-safety rule 5).
2. Re-measure the COM error on **decomposed parts**, not raw outlines, to replace
   the caveated magnitude in §B with a real number.
3. Drive a marginal-tipping sim on Planck **before and after** — the experiment
   that tests the §B hypothesis against the "marginal tips differ" divergence.
4. Record the outcome in the Topics entry either way. A negative result (the
   divergence doesn't move) is worth as much as a positive one and must not be
   silently dropped.

### Phase 2 — Rapier 0.19.3 → 0.20.0 (its own session)
**DONE 2026-12-09, to 0.21.0, in `987b053`.** Steps 1–3, 5 and 6 measured and passed; step 7 (O9) re-run, no change in production. Step 4's VM drive is still owed before deploy. Results: Findings 2026-12-09.
1. Bump the range explicitly (`^0.19.3` will not do it).
2. **Re-derive `corr` on the step-3 harness** at several iteration counts. If the
   measured ratio is no longer `i/(i+1)`, that is the finding, and it lands here.
3. Re-verify the global sleep-disable still empties nothing on a below-breakaway
   static-friction scene (the scenario the 2026-08-09 decision protects).
4. Re-drive the benchmark sims most exposed to CCD-by-default: fast falls onto
   ground, projectiles, anything meeting a ramp at speed.
   - **If Recordings R1 has shipped by then, capture these runs BEFORE the bump**
     and re-run after. Same config, same `controlValues`, different
     `engineVersion` — that is a direct A/B on what the upgrade did, and
     compare-mode's ghost overlay makes the divergence visible rather than
     inferred from screenshots. See the sequencing dependency below.
5. Confirm component force arrows still close onto the derived net (invariant
   #14) — closure is the validation, and it is what would catch a solver-side
   surprise.
6. Delete the `console.warn` suppressor if the underlying warning is gone;
   re-date the two "0.19.3" comments.
7. **Re-run the O9 repro before and after the bump** (added 2026-12-08). O9 is an
   intermittent, non-fatal `[pageerror] unreachable` (a WebAssembly trap) between
   `adapter ready, engine=rapier` and `adapter ready, engine=planck` when the
   debug panel switches Rapier → Planck. Measured by the VM in its facing
   re-check: 4/6 on the dev build and 0/6 on live in a targeted repro, plus one
   occurrence on live during the drive. Planck then starts normally and every
   later assertion passed. The VM's reading, **not measured**: the Rapier world is
   torn down while still in use, more often under StrictMode's double effects.
   It is not in any Dec 6 capture. Repro: `probes/p11-trap.mjs` in
   `GIST_Sim_Work/VM_Agent_Testing_of_Gist/2026-12-08-facing-recheck/`. Its
   sibling D5 (changing `environment.physicsEngine` through Tweak JSON blanks the
   page with `world not initialized`) sits at the same adapter teardown/init
   seam. That they share a cause is inferred, not shown, so check both together. Both are debug-panel only. The memory note on Safari 27.2 is
   the precedent: one wasm panic poisons the module-scoped instance, so read the
   FIRST console error.
   **2026-12-10: O9 upgraded and then closed for the dropdown.** It is not non-fatal:
   after a trap the next Rapier world blanks the page. The switcher now reloads the page
   instead of rebuilding the world. D5 is unchanged. See Findings 2026-12-10 (VM drive back).

### Phase 3 — conditional, on the next Rapier release wrapping core ≥ 0.35.2
**DONE 2026-12-09, folded into Phase 2 (`987b053`).** Contact forces read m·g at every iteration count with no factor.
**Delete `corr` entirely** and re-verify contact forces read `m·a` directly.
Blocked until such a release exists; as of 2026-08-26 npm `latest` is 0.20.0 and
the `canary` tag is same-day, so there is nothing newer to wait on yet.

---

## Sequencing dependency — Recordings R1 before Phase 2 (agreed 2026-08-26)

**WAIVED for the MVP (Bill, 2026-12-09).** R1 was not built, so there were no recordings to mislabel. The census and the instruments served as the before/after evidence. The reasoning below still holds for the next engine bump.

These two tracks were independent until the provenance question linked them. The
agreed order is **Recordings R1 → Rapier Phase 2**, for two reasons that point the
same way:

1. **So the upgrade is visible in the data.** If R1 ships first, every recording
   made before the bump is stamped `engineVersion: '0.19.3'` and every one after
   is stamped `0.20.0`. The upgrade becomes an honest, legible discontinuity in
   the artifact history instead of an invisible one. The order to avoid is R1
   shipping *without* the provenance fields and the upgrade following — that
   produces a population of recordings nobody can attribute, and it cannot be
   repaired after the fact.
2. **So recordings can MEASURE the upgrade.** This is the reframe (Bill,
   2026-08-26) and it is the more valuable half: a recording is sealed frames, so
   a pre-upgrade run and a post-upgrade run of the same config and the same
   `controlValues` differ *only* by the engine build. Compare-mode is then a
   purpose-built instrument for exactly the re-validation Phase 2 owes — CCD
   trajectory changes, sleeping-rewrite effects, solver differences — shown as a
   ghost overlay rather than argued from two screenshots. Recordings stop being a
   thing exposed to engine upgrades and become the way we assess them.

**Consequence for the mismatch policy** (open question in
[RecordingsAndCameras.tsx](src/pages/docs/RecordingsAndCameras.tsx)): an
`engineVersion` mismatch is a *warning* in the student lab context and the
*entire point* in the dev-validation context. So compare-mode must **never refuse**
to overlay across versions — it must label the comparison. A policy that blocks
mismatched overlays would break the instrument this section just argued for.

Phase 1 (Planck) carries no such dependency and can go at any time.

## Out of scope

- Adopting Box2D v3 or any third engine. Recorded in §C only as context.
- `poly-decomp` — current at 0.3.0, upstream dead since 2022. GIST-owned
  decomposition usage is stable; replacing an unmaintained dependency is its own
  question and does not belong to this note.
- Any engine-version surface in the schema, the prompt, or the UI. Engine version
  is not authorable and must not become so.

## Open questions

1. **Does the COM fix actually move the marginal-tip divergence?** Phase 1 step 3
   answers it. If yes, invariant #4's parenthetical needs rewording and the
   Topics entry on tipping needs a cross-link.
2. ~~**Should engine versions join the frame-cache key?**~~ **RESOLVED 2026-08-26
   — no, and the reasoning moved sideways to Recordings.** Verified: `frameCacheRef`
   is a `useRef` ([JsonSimulation.tsx:694](src/components/JsonSimulation.tsx#L694)),
   in-memory only, cleared on every config edit
   ([1446](src/components/JsonSimulation.tsx#L1446),
   [1555](src/components/JsonSimulation.tsx#L1555),
   [1643](src/components/JsonSimulation.tsx#L1643)) and destroyed with the
   component. Engine version can only change via install → rebuild → reload, each
   of which kills the ref first, so **no reachable state holds frames from a
   different engine build**. Adding it would be a permanent constant in the key.
   - **Why `engine` belongs but `engineVersion` doesn't:** `engineOverride` is a `useState` driven by the debug panel ([JsonSimulation.tsx:631-634](src/components/JsonSimulation.tsx#L631-L634)) — a user can flip Rapier↔Planck while the cache is live. Invariant #13's operative test is *physics-affecting **and mutable within the cache's lifetime***. Widening it to immutable build-time constants would dilute the rule until WASM build flags and `poly-decomp`'s version "belong" too.
   - **Where the concern is real — Recordings.** R1 persists to IndexedDB and R4 to Supabase with share-by-URL, so recordings cross exactly the boundary the cache cannot. Replay never re-simulates, so a run captured under one engine build and reloaded under another is silently a different experiment, and R3 compare-mode would happily ghost-overlay a pre- and post-upgrade run as one. The proposed `Recording` type carried `version: 1` (artifact format) but **no engine identity at all**. Spun out 2026-08-26: `metadata.engine` + `metadata.engineVersion` are now specified at **R1** in [RecordingsAndCameras.tsx](src/pages/docs/RecordingsAndCameras.tsx) — R1 specifically, because once recordings are on disk the build that made them is gone and provenance can never be back-filled. Mismatch *policy* is an open question there, not here.
3. **OPEN (2026-12-09) — per-frame contact-force jitter on Rapier 0.21.0, inclined
   contact.** A 2 kg box held below breakaway on a 20° ramp (µ 0.6) reads a closure
   residual on EVERY frame: mean 3.3% of mg, max 4.6% (about 0.65 N against 6.7 N of
   friction). The 10 s averages are exact (f = 6.710 N, N = 18.437 N, a = 0), and the
   body does not move. Flat contacts read 0.000%; Planck 1.4.2 reads 0.000% on the
   same scene; 0.19.3 read 0.000%. It came in with the Rapier commit (`987b053`), not
   with the applied-force delivery change after it (re-measured on both). Possible
   symptom: flickering normal/friction arrows and readouts on a rider held on a ramp.
   It also dates the 2026-08-06 "zero jitter" finding in the applied-forces note.
   **Plan (Bill, 2026-12-09): characterize after the Planck upgrade, then evaluate
   fixes.** Already known: a box SLIDING down the same ramp does not jitter (mean
   0.014%, 0 of 302 frames over 0.5%), so it is the STATIC inclined contact. Still
   to characterize: angle, µ, mass, iterations, timestep. Candidate fix, not tried: average contact forces over all of
   a frame's substeps instead of reading only the last one. Instrument:
   `scripts/engine_upgrade/closure_and_sleep_check.ts stuck-ramp` (prints mean and
   frame count). Tracked so far in the applied-forces note → Findings 2026-12-09 and
   `scripts/engine_upgrade/README.md`.
4. **Do we want a standing currency check?** Both engines drifted a full release
   without anyone noticing, and the archived-repo trap actively conceals it. A
   quarterly `npm outdated` glance at just these two packages would have caught
   both. Not proposing tooling — proposing a habit, if Bill wants one.

## Audiences touched (per the audience model)

- **Dev team** — this note, the Topics tracker entries, the roadmap source list.
  ✅ landed.
- **The contract** (`simulation.ts` + generated JSON schema) — unaffected. No
  field moves; engine version is not authorable.
- **The LLM** (`.describe()` + `gist_instructions.py`) — unaffected, deliberately.
  Nothing in the prompt names an engine version, and adding one would spend
  per-stage prompt budget on a fact the LLM cannot act on.
- **The teacher** and **the student** — unaffected *provided the upgrades preserve
  trajectories*, which is exactly what Phase 1 step 3 and Phase 2 steps 3–5 exist
  to establish. If a benchmark sim visibly moves, these audiences re-enter and it
  becomes a B-ID note.

---

## Resting-contact residual (moved here from `parking_lot.md`, 2026-12-10)

Moved on Bill's instruction. The entry had a refactor home since the Rapier upgrade became
its leading fix (2026-12-05), and its status block said so. It is kept whole because its
falsified hypotheses are the instructive part: the decomposition diagnosis, the clean
core-version regression, and the harness traps. Headings are one level down; the text is
otherwise as it stood in the parking lot on 2026-12-10. "Fix path N" elsewhere in this note
and in other docs refers to the ranked list inside it. Current state of the residual:
Findings 2026-12-10 above (area split landed; `rapier_wbt` built, then parked; in the
browser the residual is plain Rapier running about 1.3% long on a slide).

### A resting body bleeds speed to a dead stop on Rapier at the shipped substep defaults — "bumps into something invisible" (2026-12-05)

> **STATUS 2026-12-09: the leading fix SHIPPED, and the residual has a refactor home.**
> - Rapier 0.21.0 landed in `987b053`. On the shipped code (480 × 8, bounding-box seat) the census reads **54.5% → 5.3%** lost velocity.
> - Fix path 2 below (`solverIterations` 8 → 2) was re-measured on 0.21. It only reshuffles which sprites fail, so the defaults stay at 480 × 8 (`cb7db55`).
> - The residual is 10 of 189 sprites still lost. A new dominant class has also appeared: 63.5% end LONG, rocking and hopping to about 4% past a pure slide. Clean is 31.2%. Both are tracked in `Notes_on_Engine_Upgrades_Refactor.md` → Findings 2026-12-09 and in Topics → "Resting contact is NOT parity-checked".
> - **Collider-flush seating (SG4) INVERTS on 0.21:** lost goes 5.3% → 11.6% (it helped on 0.19.3, 54.5% → 38.1%). Do not pursue fix path 3 without re-measuring. Source: `scripts/rapier_resting_contact/results_2026-12-09/README.md`.
> - **2026-12-10:** the mass split (fix path 7) LANDED. Flush seating HELPS again once that split is fixed (lost 2.1%), which reverses the bullet above. A missing bounce threshold in Rapier is the biggest lever yet (fix path 4), now BUILT as the experimental engine `rapier_wbt` (82.5% clean on the shipped seat, 95.8% flush; default unchanged); see Findings 2026-12-10, items 2 and 3, in the engine note.
> - **Moved out of the parking lot into this note, 2026-12-10 (Bill).**
> - Line refs in this entry (`RapierAdapter.ts:309/316`, `JsonSimulation.tsx:732`) are as of 2026-12-05. `corr` no longer exists.

**Symptom.** In sim **#1557** (and #1556 — the same scene; the pair differs only
by a `facing` field that is a no-op on the deployed build), a truck sliding right
at 6 m/s across a flat floor **decelerates far too fast and stops dead at
x ≈ 23.3 m**, about 22 m short of the only other object in the scene. On screen it
reads exactly as hitting an invisible wall. Confirmed by Bill on the **deployed**
build, so it is **pre-existing and unrelated** to the sprite-facing spike that
surfaced it. Reproduced independently twice: a Playwright drive
(`Input_docs_for_local_testing_eval_brainstorming_etc/Dec_5_2026/from_VM_testing_of_sim_1557/`)
and a headless harness through the real adapter.

**There is no obstacle.** `?colliders=1` shows **no outline anywhere without a
sprite**, exactly one collider per truck, outlines aligned with the artwork,
`bodies=2`, and a clean console. The body is not hitting anything — it is
**rocking on its own contact**: y oscillating 1.20→1.27 m, ω swinging ±0.5 rad/s,
and **discrete jolts each costing 0.5–0.7 m/s**. *Between* jolts the deceleration
is exactly µg (0.49 m/s², authored µ = 0.05); across the whole run the fitted
value is **0.088** — so the loss is impulsive, not frictional.

---

#### ⚠️ First diagnosis FALSIFIED the same day — read this before the cause

This entry first said: *"the truck's 38-vertex outline decomposes into 7 convex
parts, three of them wheel lobes, so the body balances on three narrow curved
contacts instead of one flat footprint"*, and concluded *"a single convex shape is
the only unconditionally stable configuration measured."* **Both claims are wrong.**
A census of all 173 manifest colliders killed them:

| collider topology | n | degraded at 480 Hz |
|---|---|---|
| single-part (convex) | 32 | **59%** |
| multi-part, one footprint | 117 | **62%** |
| multi-part, lobed footprint | 24 | **67%** |

Flat across the board — **part count predicts nothing**, and 19 of 32 *single
convex* colliders degrade (`feather` is one convex polygon and stops dead). The
truck is merely **3rd worst**, behind `airplane` (3.7 m) and `red_heat_lamp` (5.2 m).

Kept because the wrong inference is the instructive part: a 7-part collider was
the first thing examined, decomposition is invariant #7's subject, and the story
cohered — ~7 cm of lift on three lobes explains the data perfectly well. The trap
is **"the shape I am studying is the shape at fault."** Decomposition remains a
correctness concern (the 12-vertex cap, the per-DECOMPOSED-PART metric); it is not
a stability concern.

---

**Cause: Rapier's contact solver at GIST's shipped substep defaults.** Two knobs,
and `RapierAdapter.ts:309` holds the fact that makes them one problem — **Rapier's
TGS-soft solver treats `numSolverIterations` as additional SUBSTEPS, not
convergence iterations.** So the two nest:

```
one recorded frame            = 1/60 s   = 16.67 ms
  └─ app substep      × 8     (480 Hz)   =  2.08 ms   BaseSimulation.tsx:355
       └─ TGS substep × 8     (iters 8)  =  0.26 ms   JsonSimulation.tsx:732
                                            └─ 64 position re-integrations / frame
```

At 260 µs the solver re-integrates position between contact resolutions, so a body
resting on anything but a flat face pivots a fraction of a degree, lifts a contact
point, and lands it against the `restitution` **0.8** default
([ObjectRenderer.tsx:44](src/components/simulation_components/objects/ObjectRenderer.tsx#L44))
under the **Max** combine rule ([RapierAdapter.ts:93](src/physics/rapier/RapierAdapter.ts#L93)),
which means no floor can ever damp it.

**Both knobs are NON-MONOTONIC, so neither is a quality dial.** x at t = 10 s
(clean = 38.5 m), 480 Hz, sweeping solver substeps:

| iters | 1 | 2 | 3 | 4 *(Rapier default)* | 6 | **8 *(ours)*** | 12 | 16 | 32 |
|---|---|---|---|---|---|---|---|---|---|
| x @ 10 s | 38.5 | 38.5 | 34.1 | 35.2 | 21.4 | **5.6** | 19.3 | 24.7 | 21.9 |

1–2 clean, 3+ broken, **worst at our shipped 8**. And equal substep *products*
disagree wildly — holding product = 64: 60×64 → 38.49, 120×32 → 38.46,
240×16 → 38.19, **480×8 → 5.64**, 960×4 → 14.25. Same work, order-of-magnitude
different answers. **This is a chaotic sensitivity, not an accuracy trade.**

**Planck is unaffected** — clean on 8/8 including Rapier's worst offenders
(`airplane`, `park_bench_side`, `elephant`, `feather`). Identical geometry, mass,
µ and e; different trajectories; **nothing wrong in either adapter.** That makes
this a different CLASS of cross-engine quirk from the API differences the docs
page lists (the mass setter, Planck's friction cache): it is a **dynamics**
divergence, and invariant #4 is precisely what leaves no lever above the boundary.

**Contributing trigger — ours, not Rapier's.** Invariant #1's **bounding-box seat**
drops every seated sprite onto the floor before it can rest: median **11 mm**, max
**557 mm** across the library (the collider's lowest point sits above the sprite
box's bottom edge). It free-falls that gap and bounces at e = 0.8. Seating flush to
the **collider** instead is a large, measured improvement but **not a cure**.

#### Scale — census of all 173 manifest colliders

One scene: 5 × 2.4 m sprite box, 1200 kg, µ 0.05, e 0.8, v₀ 6 m/s, flat floor,
10 s, bounding-box seat unless noted. "Clean" = within 1 m of the 38.5 m
no-loss baseline. **The percentages are scene-specific exposure, not a universal
failure rate.**

| configuration | clean | |
|---|---|---|
| **480 Hz, iters 8 — SHIPPED** | **62/173 = 36%** | `##############` |
| 480 Hz, iters 2 | 123/173 = 71% | `############################` |
| 60 Hz, iters 8 | **167/173 = 97%** | `#######################################` |
| 480 Hz, iters 8, collider-flush seat | 103/173 = 60% | `########################` |
| **480 Hz, iters 2 + collider-flush seat** | **154/173 = 89%** | `####################################` |
| **core 0.36 (0.21.0), 480 Hz, iters 8** | **165/173 = 95%** | `######################################` |

**Neither engine mis-applies friction.** With the body seated FLUSH to its
collider, a plain `box` returns **38.48 m on both versions**, matching the analytic
µ·g answer at µ = 0.05, 0.1, 0.2 and 0.5. So the "travelled too far" readings are
the seat drop buying friction-free flight (and, on 0.36, round shapes rolling
rather than grinding) — not a friction error. 0.19.3 was masking that same
overshoot by losing the distance to rocking.

**The two cheap fixes compose superadditively** — 71% and 60% alone, **89%
together**, and that combination *keeps 480 Hz*, so the CCD-substitute property
survives untouched. That is the strongest candidate found that does not touch the
timestep, and it is two small diffs. 60 Hz alone still edges it (97%), which is the
measurement that makes the tunneling sweep worth doing rather than assuming.

Severity at the shipped defaults, of the 167 that slide cleanly at 60 Hz:
36% stay clean, 19% short by 1–5 m, 20% short by 5–15 m, **25% stop dead**.

Geometry is a weak modifier only, but one with a usable signal — survival at
480 Hz by how much of the collider's bottom is a contiguous flat run:

| flat-bottom run | none | 1–25% | 25–50% | 50–90% | **>90%** |
|---|---|---|---|---|---|
| survives | 34% | 22% | 40% | 50% | **92%** |

**Live workstream collision:** `sneaker` and `running_shoe` both stop dead. Those
are the specimens in the friction-representation hold — that workstream would have
walked straight into this.

**Why parked.** The dominant term is a knob whose current value is load-bearing for
a different reason, and no candidate is obviously right; this needs a decision and
a library sweep, not a patch. *Topics → Development notes* records that the 480 Hz
substep "doubles as a de-facto CCD substitute on both engines — a key reason
tunneling has been a non-issue even with thin colliders." Lowering it to buy
contact stability may **buy back tunneling**, and that trade is unmeasured.

**Suggested fix paths**, re-ranked 2026-12-05 after the census:

1. **The Rapier upgrade — MEASURED 2026-12-05, and it is the leading fix.**
   We run `@dimforge/rapier2d-compat` **0.19.3** (core **0.30.0**); npm is at
   **0.21.0** (core **0.36.0**, published 2026-09-25). A/B of the full 173-collider
   census through ONE harness with only the engine module swapped:

   | | lost velocity |
   |---|---|
   | core 0.30 (0.19.3, shipped) | **97/173 = 56%** |
   | core 0.36 (0.21.0) | **8/173 = 5%** |

   **91 of 97 affected colliders fixed** (truck 5.62 → 39.20 m). Core 0.35 is why:
   it turns on a **2D `block-solver` by default** that solves adjacent contact
   points as coupled 2×2 blocks explicitly "for better resting-stack stability",
   plus a stiffer `static_contact_softness` for contacts against FIXED bodies (our
   floor), retuned contact defaults, and restitution moved to an end-of-step pass.
   Every API we depend on survived (`setRestitutionCombineRule(3)`,
   `setCanSleep(false)`, `numSolverIterations`).
   **But it is NOT a complete fix:** 8 colliders still stall (`alarm_clock`,
   `astronaut`, `crater_asteroid`, `globe_bulb`, `gps_satellite`,
   `incandescent_bulb`, `open_umbrella`, `red_blood_cell`), and the instability is
   still non-monotonic on 0.36 — the unstable *cells have moved*, not gone. So pair
   the upgrade with a mitigation; do not treat it as a cure.
   ⚠️ **The upgrade MUST delete `corr` in the same commit.** Core **0.35.2**:
   contact impulses "are now the total impulse applied during the step, instead of
   one substep too many", dropping by `1/(num_solver_iterations + 1)` upstream —
   exactly what [RapierAdapter.ts:316](src/physics/rapier/RapierAdapter.ts#L316)
   compensates for. Left in, every contact force reads **11% low** and invariant
   #14's FBD closure check fires falsely. This is the `corr` fuse, now dated.
   Upstream search found **no matching report** (#1070 is 3D, ball-specific,
   sub-millimetre, and its anchor machinery postdates 0.30). Evidence + scripts:
   `Rapier_Resting_Contact_Evidence.md`, `scripts/rapier_resting_contact/`.
   Risk and sequencing remain with `Notes_on_Engine_Upgrades_Refactor.md` (the
   Recordings-R1 provenance gate still applies; 0.31 and 0.35 both carry breaking
   changes, and sleeping was rewritten).
2. **Lower `solverIterations` from 8 → 2** ([JsonSimulation.tsx:732](src/components/JsonSimulation.tsx#L732)),
   **ideally paired with path 3.** The cheapest real candidate: 36% → **71%** clean
   alone, **89% combined with collider-flush seating**, and it **keeps 480 Hz**, so
   the CCD-substitute property is untouched. One-line diff. Costs contact-force
   resolution for the FBD work — but `getContactForces` reads `iters` live for its
   `iters/(iters+1)` correction ([RapierAdapter.ts:316](src/physics/rapier/RapierAdapter.ts#L316)),
   so the readout stays consistent by construction. **Needs an FBD-accuracy check
   before adopting**, and it is in the frame-cache key already (invariant #13).
3. **Seat flush to the collider, not the bounding box** (invariant #1).
   36% → **60%**; fixes 53 sprites, but leaves 70 broken and makes **12 worse**, so
   it is a contributor, not a cure. Invariant #1 records why it isn't done: a
   collider-flush seat needs the manifest at the expansion seam, which can run
   before `BaseSimulation` finishes gating on `loadManifest()` (invariant #8's
   race). Worth doing on its own merits — the current seat silently drops sprites
   up to 557 mm — but the race has to be solved first.
4. **Reconsider the `restitution` default of 0.8**
   ([ObjectRenderer.tsx:44](src/components/simulation_components/objects/ObjectRenderer.tsx#L44)).
   A bouncy-ball value applied to a 1200 kg truck. e = 0 removes the artifact
   entirely in single-sim tests. **Independently better regardless of this bug**,
   which is the test the upstream-triage stance asks for. Changes trajectories for
   every existing sim.
   **Targeted version found 2026-12-10: a bounce THRESHOLD, not a lower default.**
   Planck already ignores restitution below 1 m/s (Box2D's `velocityThreshold`); Rapier
   has no such rule. Emulated in the census: clean 33% → 77% (bounding-box seat), 90.5%
   with flush seating, while real impacts still bounce as authored. **BUILT 2026-12-10
   as experimental engine kind `rapier_wbt`** (`?engine=rapier_wbt`): 82.5% / 95.8% clean
   through the adapter. Not the default; the VM drive, then Bill's call. Engine note →
   Findings 2026-12-10, item 3.
5. **Lower the precompute timestep default.** The single most effective lever
   (**97%** clean at 60 Hz) and the smallest diff — but the widest blast radius,
   and gated on the tunneling question above. The library sweep this has always
   needed is now the gate on a real decision.
6. **An upstream SVG-generator design rule for collider geometry** *(Bill,
   2026-12-05)*. Now quantified: a **>90%-flat collider bottom survives 92%** against
   a 36% base rate. Candidate rule — a ground-contacting sprite gets ONE flat
   bottom edge spanning its footprint, with wheels/feet as decoration above it.
   GIST models a truck as a single rigid body whose wheels cannot roll anyway.
   ⚠️ Measured caveat: a naive y-collapse of the truck outline decomposes to
   **15- and 25-vertex parts, both over Planck's 12-vertex cap** (invariant #7) —
   genuine re-authoring with a part-count budget, not a transform. Belongs with the
   generator repo; see *Cross-repo vocabulary drift* (2026-08-07) for the
   coordination precedent. **Mitigation, not cure** — 34 clean sprites have no flat
   bottom at all.
7. **Fix the Rapier compound mass split** (Topics → Cross-engine inconsistencies,
   2026-12-05). A real correctness bug, but **measured NOT to be this bug's cause
   and not its cure**: area-weighting made #1557 *worse* (pitch −85°, stops at
   x = 4.0), because the wrong low COM was accidentally stabilizing. **Sequence it
   last.**
   **LANDED 2026-12-10 (Bill)** after the re-measure below. **RE-MEASURED 2026-12-09 on Rapier 0.21 — the sequencing reason is gone:** area-weighting on 0.21 no longer hurts: resting-contact census lost 5.3% → 6.3%, dead 3.2% → 2.1% (fixes 8 distinct colliders, breaks 3); `truck` (#1557) slides clean either way; COM error with `mass` set 9.6% → 0.00%; Planck-vs-Rapier tipping disagreement in shipped (`mass`) sims 511 → 92 cells. Not landed; Bill's call. `Notes_on_Engine_Upgrades_Refactor.md` → Findings 2026-12-09 (Planck 1.5.1), item 4.

**Diagnostic to confirm before fixing.** Drive `/simulation/1557` and watch `y`
and `angularVelocity`, not `x`: the signature is `y` oscillating ~1.20→1.27 m with
ω spikes while the body still appears to be sliding flat. `?colliders=1` confirms
the absence of a phantom. Switching to Planck is the fastest discriminator —
if Planck slides clean and Rapier stalls, it is this.

⚠️ **Three measurement traps cost most of a session here — do not repeat them.**
(a) **A harness that does not replicate 480 Hz *and* `solverIterations: 8` will not
reproduce this.** Rapier's own default is 4, and at 4 the truck looks fine. This
trap was hit **twice in one session, the second time after the warning had already
been written down** — treat it as a checklist, not a caution.
(b) **A harness must also replicate the SEAT.** Seating flush to the collider when
the app seats by bounding box hides the trigger and produces a clean slide.
(c) **Two Rapier worlds in one Node process share the module-scoped WASM instance
and leak bodies across worlds**, producing a textbook phantom collision — a body
reversing off nothing in open space, which is precisely the symptom under
investigation. Run each scenario in its own process.
