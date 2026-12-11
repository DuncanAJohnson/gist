# GIST Physics System — Topics to Discuss

A living index of cross-cutting physics-system concerns that don't fit cleanly into a single refactor doc: cross-engine inconsistencies, idempotency patterns, feature gaps, deprecations, performance, and schema/LLM coordination. New items go here when they affect multiple sims, multiple engines, or the system layer rather than one feature.

Status legend:
- 🔴 Open / unresolved
- 🟡 In progress (refactor doc has the plan)
- 🟢 Fixed / done
- 🔵 Deferred / decided
- 📋 Documented only (no action needed)

---

## Physics engine requirements & development notes

The charter for how GIST relates to physics engines, plus a running log of what
we've learned running real dev efforts across the two engines. Everything else in
this doc (mapping hazards, feature gaps, perf) is the *specifics*; this section is
the *stance* those specifics serve.

### 📋 Requirement — stay maximally abstracted; the adapter is the compatibility layer
GIST moves forward **above the `PhysicsAdapter` boundary**. All physics-touching
code — sims, renderers, controls, recording, the LLM contract — is
**engine-agnostic** and speaks only the SI, Y-up interface in
[src/physics/types.ts](src/physics/types.ts). A physics engine is a *plugin*: a new
or future engine is adopted by implementing `PhysicsAdapter` (as Rapier and Planck
do today), with **zero changes above the boundary**. The adapter — not the caller
— owns the job of making current and future engines behave compatibly (unit
normalization, Y-axis flip, setter idempotency, feature mapping). When an engine
cannot satisfy a need, that gap is recorded as an *Adapter feature gap* (below),
never patched into a caller. Active engines: **Rapier** (WASM, SI-native,
deterministic — the default) and **Planck** (pure-JS Box2D port). Matter was an
early exploration, removed 2026-05-11.

### 📋 Requirement — the physics curriculum LEADS (diorama-scoped model)
Engines are chosen and tuned to serve the **teaching diorama**, never the reverse.
GIST sims are scoped didactic dioramas, not physical oracles
(`/docs/design-philosophy` /
[DesignPhilosophy.tsx](src/pages/docs/DesignPhilosophy.tsx)). So the order of
operations is always: **(1)** the curriculum states what a sim must demonstrate
(a catch, a tumble, drag, a force balance); **(2)** the default engine must make
that point land cleanly; **(3)** cross-engine portability is *desirable but not
guaranteed* — when engines diverge, the curriculum decides which engine makes the
teaching point land, and that choice is recorded in the sim's refactor note. We do
not chase pixel-identical cross-engine behavior for its own sake.

**Concrete instantiation (2026-07-02): the four-doc curriculum-and-benchmark
roadmap.** "The curriculum LEADS" is now written down as a set of cross-referenced
root docs that drive dev from *physics topics* rather than engine-capability
checklists — each archetype names the physics it teaches, the collider/joint
technique it needs, the analytical solution that anchors the analytical↔numerical↔
experimental triangle, and the graph where that overlay happens on screen:
- **[PHYSICS_SHAPES.md](PHYSICS_SHAPES.md)** — collider archetypes (S-IDs), five
  rungs of climbing concavity; concave-collider refactor is Rung 2+.
- **[PHYSICS_JOINTS_CONSTRAINTS.md](PHYSICS_JOINTS_CONSTRAINTS.md)** — joint
  archetypes (J-IDs); addresses the 🔴 Joints gap below.
- **[PHYSICS_GRAPHS.md](PHYSICS_GRAPHS.md)** — canonical graph observables (G-IDs)
  + the five reading moves (slope / area / intercept / flatness / linearization).
- **[BENCHMARK_SIMS.md](BENCHMARK_SIMS.md)** — external acceptance suite (B-IDs)
  with frozen NL prompts and an A–E rubric; meta-metric = time-to-working-sim.

All four say they **"Feed CLAUDE.md"** — the repo still has no `CLAUDE.md`; the
intent is to synthesize these into one. Treat these as the *topics/curriculum* layer
above the per-refactor notes: they say *what to build and why*; the refactor notes
say *how it lands* (schema + prompt + adapter, the three-places rule).

### 📋 Development notes — per-engine experience & suitability
A consolidated log of where the two engines *perform differently* (distinct from
the outright *mapping-hazard bugs* tracked under "Cross-engine inconsistencies").
Use this to decide which engine a given sim type should run on.

- **Solver parameters / substeps — not engine-tuned.** Default iteration counts
  and substep sizes are the engines' own defaults, not calibrated per-engine (see
  *Performance & tuning* below). The precompute path substeps at ~480 Hz, which
  doubles as a de-facto CCD substitute on both engines — a key reason tunneling
  has been a non-issue even with thin colliders.
- **Air resistance — portable.** The quadratic, mass-dependent drag model maps to
  per-frame `setLinearDamping` → the substep-correct `v / (1 + d·dt)` on **both**
  engines, so damping behaves the same across them. (Matter's per-step `v *= 1−f`
  formula *diverged* and was one reason Matter was dropped — a cautionary data
  point: an engine whose integrator can't express the model uniformly is a poor
  fit.) See [Notes_on_Air_Resistance_Refactor.md](Notes_on_Air_Resistance_Refactor.md).
- **Concave colliders + rotational momentum — partially portable; Rapier favored
  for tumble. (2026-06-22)** Headless parity test of the Phase-0 compound cup
  (decompose → both adapters, stepped at dt=1/480): **portable** — the structural
  build (3 CCW ≤8-vert parts), mass/inertia/COM (~13%), straight-drop **catch**,
  and a **genuine topple** (load carried past the support edge) all match. **Not
  portable** — a within-base *impact* tips the cup in Rapier (peak ω 3→12 over a
  velocity sweep) but **never** in Planck (ω≈0, stays planted); and Planck is
  consistently **more energetic** (slides the cup 2–3× farther, ball retains far
  more post-collision speed). Root cause is solver/contact response, not inertia.
  **CORRECTION 2026-07-10 — the slide/energy divergence is likely (at least
  partly) friction mixing, not the solver:** Planck walls carry `friction: 0`
  and Box2D mixes contact friction as `sqrt(fA·fB)` → Planck ground contacts
  were frictionless in the parity test, while Rapier's walls (then) carried
  default 0.5. Rapier walls are now explicitly 0 with the Max combine rule
  (body's own friction dominates); Planck still needs a mixer/per-contact fix
  before the parity energy claim can be re-tested. See
  [Notes_on_Concave_Colliders_Refactor.md](Notes_on_Concave_Colliders_Refactor.md)
  Findings 2026-07-10 (first drive).
  **UPDATE 2026-08-09 — the Planck blocker is GONE; the sentence above is
  stale.** Planck aligned to the Max rule during the container work: a
  `begin-contact` hook stamps `max(fA, fB)` on every new contact
  (`PlanckAdapter.ts:246-252`), and the `friction` setter refreshes
  already-existing contacts (`:196-202`), since Box2D stamps a contact's
  friction once for its lifetime. **Both engines now combine friction as Max,
  and both create walls at friction 0** (Rapier explicitly; Planck via
  `material.friction ?? 0`). The open item is that nobody has re-run the
  parity energy test since — not the mixer.
  **Suitability:** for sims whose pedagogy hinges on impact-induced tip/tumble or
  precise post-collision energy, **prefer Rapier**; do not assume a tumble tuned
  on Rapier reproduces on Planck. See
  [Notes_on_Concave_Colliders_Refactor.md](Notes_on_Concave_Colliders_Refactor.md)
  "Planck parity — TESTED".
  - **Correction (2026-07-02): Planck's polygon cap in our pinned build is 12, not
    the Box2D-classic 8** that the parity finding assumed. `PolygonShape._set` silently
    **truncates** to the first `maxPolygonVertices` (12) and convex-hulls them — a quiet
    wrong-collider on a decomposed part >12, no throw. `≤8` is a *portability* target,
    not this build's limit. Since gist's `decomposePolygonShape` has **no per-part cap**,
    a part >12 mis-builds silently in Planck (Rapier re-hulls, safe). The scoped collider
    observation overlay + a gist-side post-decompose dev-warn are the mitigations; the
    8-vs-12 decision is deferred pending observation data. See the note's Findings
    2026-07-02.

**Quick engine-suitability guide (living):**
- **Rapier (default)** — deterministic, SI-native, WASM. Favor for: collision-
  response fidelity, impact-induced tip/tumble, post-collision energy accuracy,
  anything where reproducibility matters. Cost: ~2 MB WASM bundle; a single
  process-wide world (the adapter leases it; do not free/recreate mid-process).
- **Planck** — pure-JS Box2D port, no WASM, owns its own world (no singleton
  constraint). Fine for: simple rigid-body scenes, and the eventual friction-demo
  path. **Do not rely on it for** impact-induced rotation parity or matching
  Rapier's collision energy. Carries the per-contact friction-cache hazard (below).
- **General rule:** if a sim type shows up here as engine-sensitive, pick the
  engine that makes the teaching point land and pin `physicsEngine` in the config;
  note *why* in the relevant refactor doc so the choice isn't silently re-litigated.

---

## Legacy & deprecation

### 🟢 Matter removed (was an early exploration)
Matter (`matter-js`) was the project's first physics engine and stayed in-tree as a third `PhysicsAdapter` while Rapier and Planck were brought up. **Removed 2026-05-11.** The motivating costs: Matter's Y-down convention required adapter-level flipping, its per-step `frictionAir` formula (`v *= 1 − f`) diverged from Planck/Rapier's substep-correct `v / (1 + d·dt)`, and several adapter features (joints, sensors, contact events, CCD) were going to need engine-pair-only implementations anyway. Active engines are Rapier (WASM, default) and Planck (pure-JS Box2D port).
- **Migration shim:** [src/schemas/simulation.ts](src/schemas/simulation.ts) preprocesses `physicsEngine: "matter"` → `"rapier"` so any lingering saved configs load cleanly.

### 🟢 `frictionStatic` field on `BodyDef` — removed
Field was advertised in the schema + prompt but no engine mapped it. **Removed 2026-05-11** from `simulation.ts`, `BodyDef`, `ObjectRenderer`, and `gist_instructions.py`. Saved configs that still carry `frictionStatic` continue to load — Zod silently strips unknown keys.
- **Next step:** the principled `μs ≠ μk` story will return as an opt-in `frictionDemo` mode in the applied-forces refactor.
- See [Notes_on_Applied_Forces_Refactor.md](Notes_on_Applied_Forces_Refactor.md) "Static friction caveat".

### 🟢 `frictionAir` field — removed
The legacy constant-linear-damping field. With Matter gone, both remaining engines mapped it to `linearDamping` → `v / (1 + d·dt)`, but the LLM-prompt prose around its ranges was calibrated against Matter's per-step `v *= 1 − f` formula, so AI-generated values were effectively no-ops under the default engine. **Removed 2026-06-17** (air-resistance refactor Phase 3) from `simulation.ts`, `BodyDef`, both adapters, `ObjectRenderer`, `JsonSimulation`, the example sims, and `gist_instructions.py`. The quadratic, mass-dependent drag model (`environment.airResistance` + per-object `dragCoefficient` / `referenceArea`) is now the only damping path. Saved configs that still carry `frictionAir` continue to load — Zod silently strips unknown keys.
- See [Notes_on_Air_Resistance_Refactor.md](Notes_on_Air_Resistance_Refactor.md).

---

## Engine version currency

How current our two engine dependencies are, and what a bump costs. Added
2026-08-26 after both engines turned out to have drifted a full release without
anyone noticing. Plan and phased rollout live in
[Notes_on_Engine_Upgrades_Refactor.md](Notes_on_Engine_Upgrades_Refactor.md);
this section holds the present-tense state.

**WAIVED for the MVP (Bill, 2026-12-09):** Rapier 0.21.0 landed without R1, with the census and `scripts/engine_upgrade/` as the before/after evidence. The original reasoning follows. **Sequenced behind Recordings R1 (agreed 2026-08-26).** The Rapier bump waits on
recordings gaining `metadata.engine` + `engineVersion`, so the upgrade lands as a
legible discontinuity in the artifact history *and* so pre/post recordings of the
same config can measure what it changed. Recordings are the instrument for
assessing engine updates, not just a thing exposed to them. Planck (Phase 1)
carries no such dependency.

### 🟢 Both engines are a release behind — and one trap actively conceals it (measured 2026-08-26) — BOTH CURRENT 2026-12-09
**Rapier half DONE 2026-12-09:** `@dimforge/rapier2d-compat` **0.21.0** (core 0.36.0) since `987b053`. **Planck half DONE the same day:** `planck` **1.5.1**, range now `^1.5.1`. 1.5.1 declares `engines.node >= 24` (advisory; the bundle does not care). Results: `Notes_on_Engine_Upgrades_Refactor.md` → Findings 2026-12-09.
Installed vs npm `latest`: **Planck 1.4.2 → 1.5.0** (published 2026-04-07) and
**`@dimforge/rapier2d-compat` 0.19.3 → 0.20.0** (published 2026-08-08, wrapping
Rapier core 0.35.0). `poly-decomp` 0.3.0 is current; upstream dead since 2022.
- **The concealing trap:** `dimforge/rapier.js` was **archived 2026-07-12** and merged into the main Rapier monorepo under `typescript/`. The archived repo's `CHANGELOG.md` is frozen with 0.19.3 as its last entry — which is *exactly the version we run* — so it reads as "we're up to date" to anyone who checks. **Live changelog is `dimforge/rapier` → `typescript/CHANGELOG.md`.**
- **Semver asymmetry, backwards from the risk:** `^1.4.2` **admits** planck 1.5.0, so only the lockfile pins us — the safe upgrade can land by accident on someone's `npm update`. `^0.19.3` **excludes** 0.20.0 (caret on `0.x`), so the upgrade that needs care cannot land by accident. Land Planck deliberately so it isn't landed carelessly.
- **Cadence:** Rapier went silent for nine months (0.19.3 2025-11-05 → 0.20.0 2026-08-08). A long quiet then a single minor bump = a large batched release.

### 🟢 The Rapier contact-force correction factor is fused to core 0.35.2 — DELETED 2026-12-09
**Resolved in `987b053`:** `corr` is gone. On 0.21.0 (core 0.36), a resting box reads N/(m·g) = 1.0000 at iterations 1–16 with no factor. Left in, the factor read exactly i/(i+1). The check is `scripts/engine_upgrade/contact_force_probe.ts`; re-run it on any Rapier bump. **One correction to the history below:** closure WOULD flag a wrong factor, indirectly. Normal and friction scale together but gravity does not, so a resting body shows a (1 − factor)·mg residual. The "alarm would not fire" bullet is wrong for any body under gravity.

- **FUSE CONFIRMED FIRED, with the entry that fires it (2026-12-05).** Core **0.35.2** changelog: the impulses reported on contacts "are now the total impulse applied during the step, instead of one substep too many", and they drop by `1 / (num_solver_iterations + 1)`, no longer varying with `warmstart_coefficient`. That is precisely what [RapierAdapter.ts:316](src/physics/rapier/RapierAdapter.ts#L316)'s `corr = iters / (iters + 1)` exists to undo. **Any bump past core 0.35.2 must delete `corr` in the same commit**, or every contact force reads `8/9` — **11% low** — and invariant #14's FBD closure check fires falsely, reporting unmodelled motion that is not there.
- **Versions pinned 2026-12-05:** we run `@dimforge/rapier2d-compat` **0.19.3** → core **0.30.0** (inferred: 0.19.1 is the last explicit core bump, and 0.19.2/0.19.3 record none). npm latest is **0.21.0**, published 2026-09-25 → core **0.36.0**. ⚠️ **The rapier.js `CHANGELOG.md` on HEAD is STALE** — it stops at 0.19.3 because the file moved to `bindings/typescript/` when `dimforge/rapier.js` was consolidated into `dimforge/rapier`. Reading the old path makes it look as though no release has shipped in a year.
[RapierAdapter.ts:316-317](src/physics/rapier/RapierAdapter.ts#L316-L317) applies
`corr = iters / (iters + 1)`, derived empirically 2026-08-06 because
`contactImpulse()` accumulated one substep too many. Rapier core **0.35.2 fixes
that upstream** ("the impulses reported on contacts … are now the total impulse
applied during the step, instead of one substep too many"). **0.20.0 wraps 0.35.0,
not 0.35.2** — so the correction is still needed today, but the first release that
wraps ≥ 0.35.2 makes it **actively wrong**, silently scaling every contact force by
`i/(i+1)`.
- **Why this is nastier than it looks:** normal and friction scale *together*, so component arrows still close onto the derived net — **invariant #14's double-count alarm would not fire.** This is a failure mode our existing safety net cannot catch.
- **Also:** the 0.35.0 solver rework means the ratio must be **re-measured** on any bump, never assumed to still be `i/(i+1)`.
- Phase 0 of the upgrades note is a comment at the call site recording this. Worth landing even if both upgrades are deferred indefinitely.

### 📋 Box2D v3 is not flowing into Planck (assessed 2026-08-26)
Planck is a port of Box2D **v2.4**; Erin Catto's current work is the **v3** rewrite
(SIMD solver, TGS Soft constraints) — a from-scratch redesign, not patches a
downstream port can cherry-pick. The 1.4.2 → 1.5.0 source diff touches **no**
solver / contact / island / TimeStep file. Rapier, despite unrelated lineage, *has*
absorbed Box2D v3's soft-constraint ideas, and core 0.35.0 continues that line.
- **Read:** the rising tide is lifting Rapier (our default) and leaving Planck at anchor. Mild argument for Rapier staying default; mild argument against investing in Planck-specific fidelity beyond parity-checking.

---

## Cross-engine inconsistencies (mapping hazards)

### 🔴 Resting contact is NOT parity-checked, and Rapier loses — a body that "collides with nothing" (measured 2026-12-05)
A body resting and sliding on a flat floor **bleeds speed to a dead stop under Rapier** while Planck slides cleanly on the identical scene. Found via sim #1557 (a truck stopping 22 m short of the only other object, on the deployed build). Nothing is wrong in either adapter: same geometry, mass, µ and e, different trajectories. **This is a different CLASS of entry from the rest of this section** — everything else here is an API or mapping difference you can code around; this is a *dynamics* divergence, and `CLAUDE.md` invariant #4 is exactly what leaves no lever above the boundary.
- **In the browser on 0.21 (VM drive, 2026-12-10):** the stall and the rocking are gone. What is left is plain Rapier running about **1.3% long** on a slide (#1557), which is the census's "long" class, so the census's 33% clean overstates what a teacher sees. The #1557 reference figures 38.99 / 38.51 / 38.47 m are positions from x₀ = 3 m, not distances.
- **Census of all 173 manifest colliders**, one scene (5×2.4 m, 1200 kg, µ 0.05, e 0.8, v₀ 6 m/s, flat floor, 10 s; clean = 38.5 m): **60 Hz → 97% clean; the shipped 480 Hz → 36% clean**, and **25% stop dead**. Planck clean on 8/8 including Rapier's worst offenders. The percentages are scene-specific exposure, not a universal failure rate.
- **Cause is the substep defaults, not the collider.** Rapier's TGS-soft solver treats `numSolverIterations` as additional **substeps** ([RapierAdapter.ts:309](src/physics/rapier/RapierAdapter.ts#L309)), so it nests inside our 8 app substeps: 64 position re-integrations per recorded frame. Both knobs are **non-monotonic** — at 480 Hz iterations 1–2 are clean, 3+ break, **worst at our shipped 8**; and equal substep products disagree wildly (60×64 → 38.49 m, 480×8 → 5.64 m). Not an accuracy trade; a chaotic sensitivity.
- **Geometry is a weak modifier only.** Part count predicts nothing (single-part 59% / one-footprint 62% / lobed 67% degraded). A **>90%-flat collider bottom survives 92%** against a 36% base rate — the one usable geometric signal, and the evidence for an upstream SVG flat-bottom rule.
- **Contributing trigger is OURS:** invariant #1's bounding-box seat drops every seated sprite onto the floor (median 11 mm, max 557 mm) to bounce at the `restitution` 0.8 default under the **Max** combine rule, so no floor can damp it.
  - **Under a push the gap shows as a lurch (second VM drive, 2026-12-10).** Seated bodies start in the air (`ice_block` 3.2 mm, `dynamics_cart` 13 mm) with no normal force until they land. A seated crate pushed at 0.99 µmg lurches 19.3 mm in its first second and then holds (0.00 mm from a flush pose); a box seated on a 15° ramp at µ 0.3 slides 21 mm before holding. Planck hides the gap in its skin.
- **Best candidate that keeps 480 Hz:** `solverIterations` 8→2 **plus** collider-flush seating = **89% clean** (71% and 60% alone — they compose superadditively).
- **MEASURED 2026-12-05 — the Rapier upgrade is the leading fix, but not a cure.** A/B of the full census through one harness, only the engine module swapped: core 0.30 (`rapier2d-compat` 0.19.3, shipped) **56% lost velocity** → core 0.36 (0.21.0) **5%**. 91 of 97 affected colliders fixed; core 0.35's 2D `block-solver` (adjacent contact points as coupled 2×2 blocks, "for better resting-stack stability") plus a stiffer `static_contact_softness` against FIXED bodies is why. 8 still stall and the instability is still non-monotonic there — the unstable cells MOVED. Pair it with a mitigation.
- **SHIPPED 2026-12-09 (`987b053`).** On the shipped code (480 × 8, bounding-box seat) the census reads **54.5% → 5.3% lost velocity**, 3.2% dead stops. **The residual is OPEN:** only 31.2% are clean, because 63.5% now end LONG (rocking and hopping, about 4% past a pure slide), and collider-flush seating now makes lost worse (11.6%). The "8 → 2 iterations" mitigation above was measured on core 0.30. On 0.21 it only reshuffles which sprites fail (480 × 2: fixes 8 of 10, newly loses 5), so the defaults were kept (`cb7db55`; see Performance & tuning).
- **2026-12-10: Rapier lacks Planck's 1 m/s bounce threshold, and emulating it is the biggest lever yet.** Clean 33% → 77% on the shipped seat; 90.5% with flush seating. Flush seating also HELPS again once the mass split is fixed (lost 2.1%), which reverses the 2026-12-09 "flush inverts" reading. See "Restitution velocity threshold" below and the engine note's Findings 2026-12-10.
- **Neither engine mis-applies friction.** Seated FLUSH to its collider, a plain `box` returns **38.48 m on both versions** at µ = 0.05/0.1/0.2/0.5, matching analytic µ·g. The "travelled too far" readings are the bounding-box seat drop buying friction-free flight, not a friction error.
- ⚠️ **A harness must replicate 480 Hz, `solverIterations: 8`, AND the bounding-box seat**, or it shows a clean slide and "proves" there is no bug. Full entry + ranked fix paths: `Notes_on_Engine_Upgrades_Refactor.md` → "Resting-contact residual" (moved from the parking lot 2026-12-10). Evidence + reproduction scripts: `Rapier_Resting_Contact_Evidence.md`, `scripts/rapier_resting_contact/`. **OPEN.**

### 🟢 Planck 1.4.2 computes a WRONG centre of mass for irregular polygons (found 2026-08-26) — FIXED by the 1.5.1 bump, 2026-12-09
**Resolved:** GIST runs `planck` **1.5.1** since 2026-12-09. Centre-of-mass error on decomposed parts went from **median 2.1%, worst 19.1% of extent** (1.4.2) to **worst 0.04%**, tighter than the Rapier control. **The tipping hypothesis is largely confirmed:** about 60% of Planck-vs-Rapier resting-angle disagreements vanished (241 → 92 cells; 79 → 42 sprites; density mode, `scripts/engine_upgrade/tipping_census.ts`). It says nothing direct about "more energetic". The fix actually shipped in **1.4.3**, not 1.5.0. Results: `Notes_on_Engine_Upgrades_Refactor.md` → Findings 2026-12-09 (Planck 1.5.1). The history below is kept as written.

`planck/src/common/Matrix.ts:63` in **the version we run** reads `out.y = v.x + w.y`
where it must read `v.y + w.y`. Its one internal caller is
`PolygonShape.computeMass` line 491 — the final step converting the area centroid
back into shape coordinates — so **every polygon body gets a displaced centre of
mass**, and `massData.I` is then shifted using that wrong centre, so rotational
inertia is off too. Fixed upstream in **planck 1.5.0** under the changelog line
"Bug fix addVec2".
- **Why it survived:** `s` is the *vertex average* and `center` is the area centroid *relative to s*. For symmetric shapes (centred or offset boxes, any triangle) those coincide, `center` is `(0,0)`, and the swapped component is zero — correct by accident. It only bites irregular convex polygons.
- **Magnitude:** across the 173 polygon colliders in `public/renderables/manifest.json`, y-error as a fraction of shape extent is **median 4.8%, worst ≈29%** (`orange_fruit`, `metronome`, `fishing_boat`, `office_chair`). ⚠️ **Measured on RAW outlines** — Planck actually sees *decomposed convex parts* (invariant #7), each smaller and more regular, though a body's composite COM is the mass-weighted sum of individually displaced part centres. Direction and existence are certain; **the magnitude needs a per-part re-measure before anyone quotes it.**
- **We do not shield ourselves:** both `setMassData` call sites — [PlanckAdapter.ts:160-164](src/physics/planck/PlanckAdapter.ts#L160-L164) and [PlanckAdapter.ts:364-368](src/physics/planck/PlanckAdapter.ts#L364-L368) — read `body.getLocalCenter()` and hand it straight back, faithfully *preserving* the wrong centre. Rapier computes mass properties in Rust and is unaffected.
- **Candidate explanation for a known divergence — NOT yet established.** A displaced COM is exactly a tipping-threshold error, and this doc (below) plus `CLAUDE.md` invariant #4 record that Planck's "marginal tips differ". First mechanical hypothesis we have had for it. It does **not** explain "more energetic". Phase 1 of the upgrades note is the experiment; do not promote this to an explanation until measured.
- See [Notes_on_Engine_Upgrades_Refactor.md](Notes_on_Engine_Upgrades_Refactor.md) §B.

### 🟢 Compound mass split — Rapier divides by part COUNT, Planck by AREA (measured 2026-12-05) — FIXED 2026-12-10
**LANDED 2026-12-10 (Bill):** `RapierAdapter` gives a compound's parts one density, `mass / total area`, as Planck does (`src/physics/shapeArea.ts`, shared). Rapier COM with `mass` set: median 9.6% → 0.00%. Tipping vs Planck with `mass` set: 511 → 91 disagreeing cells. History below kept as written.
**Library-wide magnitude, 2026-12-09** (`scripts/engine_upgrade/planck_com_check.ts`, 189 colliders × 2 facings, native aspect, through the shipped adapter): with `mass` set, **Rapier's centre of mass is off by median 9.6%, p90 23.9%, worst 37.6% of extent, and inertia by median 31%**. Single-part bodies are exact, so it is all the split. 27 of 46 fixture objects set `mass`. **Since the Planck 1.5.1 bump the DEFAULT engine is the one with the wrong centre of mass**, and the split is now most of the Planck-vs-Rapier tipping divergence in shipped sims (566 → 511 disagreeing cells after the Planck fix, against 241 → 92 without `mass`). The "do not fix first" sequencing below was measured on core 0.30, before the resting-contact fix shipped. **RE-MEASURED on 0.21, 2026-12-09: area-weighting on 0.21 no longer hurts: resting-contact census lost 5.3% → 6.3%, dead 3.2% → 2.1% (fixes 8 distinct colliders, breaks 3); `truck` (#1557) slides clean either way; COM error with `mass` set 9.6% → 0.00%; Planck-vs-Rapier tipping disagreement in shipped (`mass`) sims 511 → 92 cells. The reason for sequencing it last is gone; whether to land it is Bill's call.** Details: `Notes_on_Engine_Upgrades_Refactor.md` → Findings 2026-12-09 (Planck 1.5.1), item 4.
A `mass` override on a body whose collider decomposed into a compound is distributed **differently by each engine**, and only Planck is right. Rapier splits it evenly across parts — `massOverride / shape.parts.length` at [RapierAdapter.ts:129-145](src/physics/rapier/RapierAdapter.ts#L129-L145). Planck derives one shared **density** from the summed `shapeArea` ([PlanckAdapter.ts:41-50](src/physics/planck/PlanckAdapter.ts#L41-L50)) and hands every fixture that density, so each part's mass is proportional to its area — correct by construction.
- **Both ways make `body.mass` come out right, so the total is no test of this.** What differs is the mass *distribution*, and with it the centre of mass and the inertia. Decomposed concave outlines have wildly unequal parts: on the `truck` sprite (7 parts, 5.33 m² down to 0.0106 m² — a **500:1** ratio) the even split loads a hairline sliver with the same **171 kg** as the whole chassis — **117× too heavy** — while the chassis gets 23% of its due. Net effect: COM **0.53 m too low** on a body 2.40 m tall, and 0.13 m off in x. Inertia is only ~6% off, so the COM is the live error, not the inertia.
- **Do NOT fix this first.** Area-weighting was implemented and measured on sim #1557: it made the sim **dramatically worse** (pitch −85°, tumbles, stops at x = 4.0 vs 20.7), because the wrong low COM was accidentally *stabilizing* a contact configuration that is independently fragile. Reverted. This is a real correctness bug that must be sequenced **last**, after the resting-contact instability it currently masks — see `Notes_on_Engine_Upgrades_Refactor.md` → "Resting-contact residual".
- **Shape to watch:** the same one as the `body.mass` no-op below — a cross-engine divergence on the DEFAULT engine, invisible because the headline number (`body.mass`) reads correct.

### 🟢 Rapier mass setter — `setAdditionalMass` replaces, doesn't accumulate
Setting `body.mass = X` repeatedly used to oscillate between `X` and the base collider mass. Bug confirmed and fixed at [RapierAdapter.ts:159-167](src/physics/rapier/RapierAdapter.ts#L159-L167) and [RapierAdapter.ts:219-227](src/physics/rapier/RapierAdapter.ts#L219-L227) by capturing `baseMass` once at construction. Planck was never affected (its `setMassData` already replaces, not deltas).
- **Lesson generalized to a system principle:** see "Body-state setters must be idempotent" below.
- See [Notes_on_Air_Resistance_Refactor.md](Notes_on_Air_Resistance_Refactor.md) "Bug fixed: Rapier mass setter".

### 🟡 Restitution velocity threshold — Planck has one (1 m/s), Rapier has none; experimental `rapier_wbt` adds it (2026-12-10)
Box2D, and so Planck, applies restitution only above an approach speed of `Settings.velocityThreshold` = **1 m/s**. A slower contact is inelastic, as in Unity (2 m/s) and Jolt. **Rapier 0.21's JS API has no equivalent**, and its hooks cannot modify one contact's restitution. So a sprite our bounding-box seat drops 11 mm (lands at 0.46 m/s) lands dead on Planck and bounces at e = 0.8 on Rapier.
- **Emulated in the census, it is the largest lever measured on 0.21:** clean 33% → 77% on the shipped seat, 69% → 90.5% with flush seating.
- **A plausible mechanism for "Planck clean, Rapier loses"** (Resting contact entry above). Not proven, since the solvers also differ.
- **Built as an experimental third engine, `rapier_wbt` (2026-12-10); not the default.** Same adapter plus a 1 m/s threshold, reached by `?engine=rapier_wbt` or the debug-panel switcher under `?simdebug=1`, and kept out of the schema and prompt. (A hand-written `physicsEngine: "rapier_wbt"` also runs it, since nothing parses at runtime; `validate.ts` rejects it.) Measured through the adapter: clean **82.5%** on the shipped seat and **95.8%** with flush seating. An e = 1 ball keeps its bounces and wall rebounds are untouched. Cost 3.06 ms/frame against 0.90 for `rapier` (Planck 2.71). Making it the default changes every sim with restitution > 0: Bill's call, after the VM drive.
- **PARKED until after the MVP (Bill, 2026-12-10, after the VM drive).** The threshold only works near g = 9.81: at g = 9.8, which every fixture but one uses, a bouncing ball is bounce-for-bounce identical on `rapier` and `rapier_wbt` (the check script uses 9.81, so it passed). Switching to it in one session blanked the page about half the time, and it costs 3.4× per frame. The code stays, hidden; no further work. Details: `Notes_on_Engine_Upgrades_Refactor.md` → Findings 2026-12-10 (VM drive back).
- **What Planck's threshold looks like (second VM drive, 2026-12-10):** a bouncing ball stops dead once its apex falls below about 5 cm (e 0.8 from 2 m: 9 bounces over 1 cm against an analytic 11, last apex 5.1 cm).
- **Rapier quirk this rests on (measured, undocumented):** a contact's combined restitution is fixed when the contact forms, and recombined only when its points regenerate, never on a steady contact. So a collider must carry the right value before the contact exists. Re-run `scripts/engine_upgrade/bounce_threshold_check.ts` on any Rapier bump. Details: `Notes_on_Engine_Upgrades_Refactor.md` → Findings 2026-12-10, item 3.

### 🔴 Rapier under-delivers restitution between two dynamic bodies, and off a body resting on something (measured 2026-12-10)
Found by the second VM drive, on Rapier 0.21 at the shipped defaults. Planck is exact in every row.
- **Two blocks colliding:** an "elastic" collision keeps 0.917 of the kinetic energy for equal masses, 0.875 for 1 kg into 3 kg, 0.958 for 3 kg into 1 kg. Momentum is kept. Effective e is about 0.91 × the authored value, the same at 120, 240 and 480 Hz. Inelastic (e = 0) collisions are exact.
- **A ball onto a box lying on the floor:** e 0.8 rebounds at 0.53 off a 1 kg box and 0.76 off a 10 kg box; off a static box it gives the authored 0.8. The "should be 0.8" is the VM's inference (a supported box acts as part of the floor), so treat this as measured behaviour.
- **A box dropped flat** (e 0.8) starts tumbling after 2–3 bounces; chaotic.
- **Mirror asymmetry:** a `sneaker` sliding at 3 m/s is exact facing right and hops 27 mm and stops 11% short facing left. 3 sprites in the tipping census behave this way. Planck is mirror-exact.
- Cause not known, not investigated. This is why the teacher page (`/docs/facing#engines`) sends collision and bounce-energy lessons to Planck. Open: the LLM always authors `rapier`. Details: `Notes_on_Engine_Upgrades_Refactor.md` → Findings 2026-12-10 (second VM drive).

### 🔴 `dynamics_cart` collisions pop a wheelie on BOTH engines — a sprite trait, not an engine one (measured 2026-12-10)
The collider's bumpers meet above the centre of mass, so two carts meeting head-on tilt 8–19° and lift 22–54 mm, and an elastic collision keeps only 0.86–0.89 of its energy. The rectangle `ice_block` collides cleanly. `inertia: 1e10` is not a fix: Rapier ignores the field, and on Planck the tilt stops but the result is still 1–2% off with a 4–9 mm hop (`scripts/engine_upgrade/cart_inertia_check.ts`). Rapier's numbers also move with the order the walls are created. Teacher guidance: blocks, not carts, for collision lessons. Details: `Notes_on_Engine_Upgrades_Refactor.md` → Findings 2026-12-10 (second VM drive).

### 🔴 Planck friction caches per-contact at contact creation
Planck's `fixture.setFriction(μ)` only affects *new* contacts. Existing contacts keep their cached friction until you also call `contact.resetFriction()` on each active contact. Rapier doesn't have this caching — `collider.setFriction(μ)` takes effect immediately on the next solver step.
- **Why it matters now:** the planned `frictionDemo` mode flips friction between μs and μk per-frame. Under Planck, without the contact reset, the per-frame change won't propagate to the active resting contact, and the demo silently breaks.
- **Plan:** the eventual `setFriction(μ)` on `PhysicsBody` (Phase 2.5 of applied-forces) must reset live contacts under Planck. Document the asymmetry in the adapter, not at the call site.

### 📋 Resting height differs by ~11 mm — Planck polygons carry a 10 mm skin (measured 2026-08-09)
A box authored to rest on the floor settles at **different heights per engine**: Rapier sinks ~5 mm into the contact, Planck **floats ~11.25 mm above** where its collider geometrically should sit. Cause is Box2D's polygon skin — `Settings.linearSlop = 5e-3`, `polygonRadius = 2 × linearSlop = 0.01 m` — which Planck adds around every polygon; Rapier has no equivalent and instead allows a small penetration. At `pixelsPerUnit: 100` the two differ by ~1.6 px. Consequences: (1) any authored gap smaller than 10 mm is already "in contact" on Planck but a real free-fall on Rapier (see the collider-inset trap below); (2) this is the cause of the 0.4987 (Rapier) vs 0.5150 (Planck) rest-height divergence noted while verifying the sleep change. Not a bug in either engine and not worth normalizing — but it means "resting on the floor" is engine-dependent at the millimetre scale, so don't calibrate a sim's y-positions to sub-centimetre precision on one engine and expect the other to match.
- **Seen on screen (VM drive, 2026-12-10), on Planck 1.4.2 and 1.5.1 alike:** polygon bodies rest 1–1.6 cm above surfaces, and readouts show it (height 0.21 m against 0.20 m). Pre-existing, not from the upgrade.
- **Quantified (second VM drive, 2026-12-10):** polygon on polygon 15.0 mm, a ball on the floor 9.4 mm, the same at every substep rate. On screen that is 0.3 px at 20 px/m, 1.5 px at 100 and 4.2 px at 280. A 5-box stack stands 79 mm taller than Rapier's. Small things suffer most: a 2 cm marble rests almost half its diameter up, a 2 cm block slides tilted 11.5°, and a 20 cm ball rolls 1.7% slow (a 40 cm ball is fine). Hence the teacher rule: no Planck for close-ups or objects under about 10 cm. Details: `Notes_on_Engine_Upgrades_Refactor.md` → Findings 2026-12-10 (second VM drive).

### 🟢 `body.mass = X` was a NO-OP on Rapier — FIXED 2026-08-13
Found by Bill driving `/simulation/applied-force-2d`: a mass slider set to 2 kg left the body at its authored 5 kg, so a force that should have lifted the crate correctly did not. Two defects in one line. (1) `setAdditionalMass` does **not** change `rigid.mass()` until `recomputeMassPropertiesFromColliders()` runs, which it never did — so the setter did nothing at all, in **both** directions. (2) Even with the recompute, total mass is `collider base + additional` with additional ≥ 0, so mass could only ever go UP; a body could never be made lighter than authored. **Planck was correct throughout** — a silent cross-engine divergence on the DEFAULT engine, in the one control `a = F/m` rests on. Fixed by scaling every collider's mass by `target/current_total` (creation already sets mass on colliders) then recomputing; scaling preserves a compound's mass distribution, so the centre of mass and inertia stay physical. Verified both engines, up and down, idempotent, survives stepping, compound colliders included. **Watch for the general shape:** a headless harness that constructs bodies with `mass` in the `BodyDef` never exercises the setter the UI uses, so adapter-level verification can pass while the feature is broken.

### 📋 A compliant-friction engine has NO threshold-free breakaway number (sharpened 2026-08-13)
The entry below reports Rapier's breakaway as ~4% low. **That figure is a property of the measurement, not of the engine** — sweeping the "did it move?" criterion over a 5 s window moves it continuously: −18.0% at 1 mm, −7.5% at 10 mm, and **+0.0% at 50 mm**, i.e. Rapier's true threshold matches `µmg` exactly. Planck reads +0.0% at every criterion because its static friction is rigid. So when quoting a breakaway measurement, **quote the motion criterion with it** or the number means nothing; and prefer Planck when you need a threshold-free answer. The angle dependence is mild and in the expected direction (apparent error −18.0% at θ = 0 → −21.7% at θ = 45°, tracking creep 18.5 → 23.4 mm at 0.99·F*, since a lifting pull reduces N). Full sweep: `Notes_on_Applied_Forces_Refactor.md` Findings 2026-08-13 §B.

### 📋 Applied force in 2D — the delivery rule generalizes, including the coupled friction case (measured 2026-08-13)
`J = F · dt_of_the_next_step` was measured in 1D with F horizontal, so N was constant. With a y-component the force changes N and therefore the friction budget µN that resists its x-component — the only genuinely new physics in 2D. Measured on both engines at the app's cadence, m = 5 kg, µ = 0.51: the **sliding regime `a = (F·cosθ − µ(mg − F·sinθ))/m` is exact to ≤0.02% at θ ∈ {−15, 0, 15, 27.02, 30, 45}°**, and Planck's (threshold-free) breakaway matches `F* = µmg/(cosθ + µ·sinθ)` to +0.0% at every angle. **No change was needed; nothing is owed.** The reason it works is invariant #14 — causes go into the solver and the solver resolves the coupling, so there is no app-side arithmetic to get wrong. Bonus: the optimal pull angle `arctan(µ)` reproduces (22.26 N at 27.02° vs 24.99 N flat). **Careful with what that angle means** (Bill's drive, 2026-08-13): `arctan µ` MINIMISES the force required, so at a FIXED force it is where acceleration PEAKS, not where the body starts moving. Solving `F ≥ µmg/(cosθ + µ sinθ)` for fixed F gives a WINDOW bounded by two breakaway angles — on `/simulation/applied-force-2d` (µ = 0.8, m = 5, F = 35 N) that is **[9.65°, 67.67°]**, with peak acceleration at 38.66°. Measured to match on both engines; Bill hand-calculated and observed the lower edge at ~10°.

### 📋 Static friction has different CHARACTER per engine — Rapier compliant, Planck rigid (measured 2026-08-09)
Below the breakaway threshold the two engines do not merely differ in magnitude, they behave differently in kind. Pushing a 5 kg block with µ = 0.51 (breakaway µ·m·g = 24.99 N), displacement over 5 s:

| F | 20 N | 22 N | 24 N | 24.9 N |
|---|---|---|---|---|
| Rapier | 0.2 mm | 5.5 mm | 14.7 mm | 19.5 mm |
| Planck | 0.0 mm | 0.0 mm | 0.0 mm | 0.0 mm |

**Planck's static friction is hard** — exactly zero drift right up to the threshold. **Rapier's is compliant**, creeping asymptotically as F approaches µmg (TGS-soft). So a naive "did it move?" breakaway measurement reads ~4% low on Rapier and ~0.04% high on Planck — the Rapier gap is a creep tail crossing the test's motion criterion, NOT a wrong threshold. The **sliding** regime is exact on both: `a = (F − µmg)/m` to within 0.01% at +50 N and +100 N. Practical read: at `pixelsPerUnit: 100` Rapier's worst-case creep is 1.5 px over 5 s — invisible, so the default engine is fine for B5-style "it doesn't move until you push hard enough" teaching. Worth knowing before anyone tries to measure µs to better than a few percent from a breakaway observation. Specimen: `/simulation/applied-force-1d`.

### 📋 Y-axis convention — Y-up at the adapter boundary
[`PhysicsAdapter`](src/physics/types.ts#L1-L14) docstring states Y-up. Both Rapier and Planck are Y-up natively, so no per-engine normalization is needed at the adapter layer.

### 📋 Angle convention — counter-clockwise from +X
Same docstring. Vector representation refactor's polar form (`.angle`) inherits this.

### 🟢 An object's `angle` was RADIANS while every other authored angle followed `angleUnit` — FIXED 2026-12-10
`ObjectConfig.angle` was "Initial angle in radians" while polar angles, the ramp angle and slider `.angle` paths all read in `environment.angleUnit`, default degrees. The VM agent wrote `"angle": 20` for a 20° tilt and got 20 rad. **Fixed the way polar angles are handled (Bill, 2026-12-10):** `angle` is authored in `angleUnit` and converted to radians in `scaleObjectToSI`. Three places moved: schema descriptions (+ regenerated JSON schema), prompt, `AuthoringJson.tsx`.
- **A derived tilt is emitted in `angleUnit`.** `seatRiders` writes the ramp-seat tilt as `pose.angle / angleScale`, as it already did for the seeded polar velocity. Any future pass that derives an orientation above the seam must do the same. The seated fixtures' SI angles are bit-identical before and after.
- **The bare `angle` property path joined the angle family** in `unitScaleFor`, so a readout or slider bound to `"angle"` shows and takes `angleUnit` values, like `velocity.angle`.
- **This also corrected a latent bug:** ground and bench seating already read `obj.angle * angleScale` for the resting extent, so a radians-authored tilt was seated at the wrong height.
- **`angularVelocity` is unchanged: always rad/s.** The descriptions now say so.
- ⚠️ **Stored sims are reinterpreted.** A saved sim that set a non-zero `angle` in radians under the default `angleUnit` now reads as degrees (1.57 rad becomes 1.57°). Not counted: the count needs a read of the `simulations` table. Seated riders are unaffected (their tilt is derived), and `angleUnit: "rad"` sims are unaffected. One fixture changed: `bowlingBallAndFeather.json` 1.57 → 90.
- **The backend must be redeployed with the frontend** (invariant #11): until Modal carries the new schema and prompt, the LLM is still told "radians" while the frontend reads degrees. Bill deployed both on 2026-12-11.

---

## Idempotency & re-firing patterns

### 📋 Sliders re-fire on Play / Reset → all body-state setters must be idempotent
This was the latent failure mode behind the Rapier mass-setter bug. The control system re-fires all slider `onChange` callbacks at simulation start (and after Reset), so any setter that's stateful with respect to the *current* body state will compound or oscillate.
- **System principle:** every setter on `PhysicsBody` must satisfy `setX(v); setX(v); === setX(v)` — repeated calls with the same value land at the same state. Verified for `mass` (post-fix), `position`, `velocity`, `restitution`, `setLinearDamping`. To verify when added: `setFriction`, `applyImpulse` (caveat: impulses are *intentionally* additive, so they're *not* idempotent under repeated firing — the system needs to make sure impulses aren't slider-bound, only force *targets* are).
- **Open:** add a unit test that pumps each public setter twice with the same input and asserts identical state. Cheap, catches a whole class of bugs.

### 🟢 The save+navigate REMOUNT was silently load-bearing — in-place config edits (shipped 2026-12-06)
Until 2026-12-06 all three edit paths (AI remix, Tweak JSON, direct manipulation) ended in `createSimulation` + `navigate`, and `DynamicSimulation` flips to its `loading` branch while fetching — which **UNMOUNTS `JsonSimulation` entirely**. Every edit therefore arrived at a brand-new component with a fresh physics world. That remount was doing correctness work nobody had to think about, and it hid three defects for as long as it existed. The debug-panel **"Save edits to database"** checkbox (ON by default; `?nosave=1`; [JsonSimulation.tsx:126](src/components/JsonSimulation.tsx#L126)) applies edits IN PLACE instead, which exposed all three at once. Bill's drive found each one.
- **System principle, the generalization of the idempotency rule above:** *re-firing* was already understood (sliders re-fire on Play/Reset, so setters must be idempotent). The new half is **re-application**: when the CONFIG changes under a mounted component, anything applied only at mount or only at body creation is never re-applied, and the edit silently does nothing. Two standing obligations follow.
- **(a) `ObjectRenderer`'s dep array must list EVERY config value the effect reads** ([ObjectRenderer.tsx:191](src/components/simulation_components/objects/ObjectRenderer.tsx#L191)). Nine were missing — `restitution`, `friction`, `inertia`, `angularVelocity`, `velocity`, `acceleration`, `appliedForce`, `dragCoefficient`, `referenceArea` — so editing any of them was a no-op on the in-place path. ⚠️ **All deps must be PRIMITIVES, and that is load-bearing, not style:** `siObjects` re-runs `scaleObjectToSI` on every re-expansion, so `velocity`/`acceleration`/`appliedForce` arrive as FRESH OBJECTS with identical values whenever any `ramp.*` or `bench.*` slider moves. Listing them by reference destroys and recreates every body on every slider tick. **Add `foo?.x`, never `foo`.** Materials are rebuilt rather than pushed through live setters because at t = 0 a rebuild is simpler and sidesteps Planck's `setFriction` caching quirk (below).
- **(b) Config-derived state seeded once at mount must be re-seeded** by `applyConfigInPlace` ([JsonSimulation.tsx:1407](src/components/JsonSimulation.tsx#L1407)). Three were stale: `controlValues` (a lazy initial state with NO re-sync, so an edit that adds/removes/re-ranges a control left values keyed to controls that no longer exist — now shares `seedControlValues` with the mount initializer); `airResistanceMode` (seeded at mount and on `[simulationId]` only, so editing `environment.airResistance.enabled` was ignored while the stale toggle still drove the drag model — and it sits in the frame-cache key, invariant #13); `pixelsPerUnit` (the zoom slider's session state — walls read `configPixelsPerUnit` straight from the config so zoom cannot move collision boundaries, so a stale slider drew the old zoom with the walls already moved). `environment.gravity` and `walls` were checked and are correctly reactive via `Environment`'s own effects.
- **(c) An edit can land on a world that is NOT at t = 0, and the snapshot is what breaks.** Pausing mid-run and editing rebuilt only the edited object; every other body kept the pose the paused solver left it in, and the deferred `pendingRecaptureRef` then recaptured "initial" conditions from that half-and-half world — so paused poses became the official t = 0 and **Reset appeared to do nothing while working perfectly**. Fixed by `resetRunToInitialConditions` ([JsonSimulation.tsx:1384](src/components/JsonSimulation.tsx#L1384)), which returns the world to t = 0 *before* the new config lands; `clearReplay()` is the one lever that does it (it leaves replay mode, zeroes the clock, and calls `resetBodiesToInitial()` on every body).
- **Audited, and only one other path needed it.** `handleImportObject` had the same hazard and now shares the reset — its button carries no `editModeActive` gate, so it is reachable while running. `removeObject` does NOT, and the reason is a precondition rather than a judgement: its only caller is the Delete-key effect, which requires `editModeActive` → `simAtInitialConditions`, so the world is already at t = 0. **If delete ever becomes reachable mid-run it needs the reset too** — noted at the call site.
- **Known, deliberate divergence:** the in-place path re-seeds only *config-derived* state. Debug-panel knobs (engine, timestep, solver/position iterations, debug force, overlays) are PRESERVED across an in-place edit where a save+navigate resets them to defaults. That is the better behavior while measuring — a JSON tweak should not yank you from 480 Hz back to defaults mid-measurement — but it is a real difference between the two modes.
- **Why the checkbox exists at all** (Bill, 2026-12-06): every JSON edit minted a new `simulations` row, so an exhaustive test pass litters the DB with one sim per iteration. It gates *editing* only, not creation — a sim with no row has no `/simulation/:id` to live at, so BYO-LLM paste testing still creates a row; the ephemeral-sim route that would fix that is a much larger change.

### 📋 Snapshot/restore overwrites position/velocity but not other body state
`restore(snapshot)` resets pose/velocity but leaves damping, friction, applied force, mass overrides, etc. as-is. Mostly fine — the next `onUpdate` recomputes per-frame state — but worth documenting because it's a footgun for any setter that expects to be reset.
- See [Notes_on_Air_Resistance_Refactor.md](Notes_on_Air_Resistance_Refactor.md) "Reset / seek".

---

## Loop-mode semantics

### 📋 `onUpdate` runs once per logical frame, never per-substep
[BaseSimulation precompute loop, lines 275-285](src/components/BaseSimulation.tsx#L275-L285): `onUpdate` fires once, then ~8 `step(substepDt)` calls follow. Live mode is `onUpdate` + 1 step. Implications:
- Planck clears per-step forces after each `world.step()` (Rapier keeps a user force until it is reset), so a raw `applyForce` in `onUpdate` would reach only the first substep on Planck. Formulations that survive: damping (drag refactor) and `setAppliedForce` from `onPreStep` (applied-forces refactor, 2026-12-09; an impulse before that).
- ~~Anything that needs true per-substep work needs a new adapter hook (`onPreStep(body, dt)`). Repeatedly considered, repeatedly deferred.~~ **Shipped 2026-08-09** as `BaseSimulation`'s `onPreStep(adapter, dt)`, fired before every engine step.

### 📋 Live and precompute can produce different physics for the same sim
Live mode: 1 step/frame. Precompute: ~8 substeps/frame. Same `onUpdate` calls in both, but the engine sees different `dt` per step. For correctly-formulated drag (damping) and applied force (an engine-integrated force since 2026-12-09; an impulse before), the integrals match. For ad-hoc `applyForce` per logical frame, they don't.
- **Implication:** when adding new per-frame physics work, prefer the formulation that's substep-invariant (damping, an engine-integrated force set per step, kinematic-body update). Avoid per-step force application from `onUpdate`.

### 📋 Replay bypasses the engine entirely
Replay reads precomputed snapshots and never calls `step()`. Anything dynamic in `onUpdate` (force arrows reading `userData`, applied-force visualization, etc.) needs to either bake into the snapshot or compute purely from snapshot fields.
- See [Notes_on_Air_Resistance_Refactor.md](Notes_on_Air_Resistance_Refactor.md) "Replay mode".

---

## Adapter feature gaps

These are libraries-offer-it / adapter-doesn't-expose-it gaps, prioritized by what unlocks the most pedagogy. Detail in [Physics_Chapters_with_Physics_Engines.md](Physics_Chapters_with_Physics_Engines.md).

### 🟢 Force / impulse APIs — `applyImpulse` SHIPPED 2026-08-09
~~No `applyForce` or `applyImpulse` on `PhysicsBody` today. Blocks PhET-Forces-and-Motion-style sims.~~ **`applyImpulse(impulse: Vec2)` landed on `PhysicsBody` + both adapters** (Rapier `applyImpulse(v, true)`; Planck `applyLinearImpulse(v, getWorldCenter(), true)` — at the centre of mass, no torque). Callers above the adapter speak **Newtons** and convert once; the adapter speaks impulse.

**SUPERSEDED 2026-12-09: `appliedForce` now goes in as a FORCE, `PhysicsBody.setAppliedForce(F)`,** which each engine integrates inside its substeps like gravity (Rapier `addForce`, persistent; the Planck adapter re-applies it before each `world.step()`). On Rapier 0.21.0 the per-step impulse below leaked through static friction (0.59 mm/s creep at half breakaway); the force holds to 0.00 mm. `applyImpulse` stays on the interface, unused by the app. The paragraph below is the 2026-08-09 reasoning; its premise that both engines clear forces after every substep was true of Planck only. See [Notes_on_Applied_Forces_Refactor.md](Notes_on_Applied_Forces_Refactor.md) → Findings 2026-12-09.

~~**There is deliberately no `applyForce`.**~~ (2026-08-09:) Both engines clear accumulated forces after every substep, so a per-frame `applyForce` would reach only the first of ~8 substeps in precompute. The delivery rule that matters — measured, not assumed — is **`J = F · dt_of_the_next_step`**: converting over the LOGICAL frame dt and handing the result to a 1/480 s step collapsed measured breakaway from 19.6 N to 6 N and made a sub-breakaway crate creep 36 mm in 5 s. Delivery is therefore per engine step via `BaseSimulation`'s new `onPreStep(adapter, dt)` hook — the same cadence the engine uses for gravity. **NOT a solver-iteration concern:** cranking iterations 1 → 32 leaves the wrong number unchanged, and neither engine allows (or should allow) an impulse between solver iterations.

Still open: `applyImpulseAtPoint` (off-centre → torque) remains deferred, and there is no schema field yet — Phase 1 is debug-panel only by design. See [Notes_on_Applied_Forces_Refactor.md](Notes_on_Applied_Forces_Refactor.md) Findings 2026-08-09 items #3 and #6.
- **Plan:** [Notes_on_Applied_Forces_Refactor.md](Notes_on_Applied_Forces_Refactor.md) Phase 1.

### 🔴 Joints (spring, revolute, prismatic, rope, pulley)
Biggest content gap after applied forces. Needed for Hooke's law, pendulums, Atwood machines, springs/oscillators.
- Rapier has `JointData.spring(restLength, k, c)` natively (clean Hooke mapping); Planck has `DistanceJoint` + `PulleyJoint` + `MouseJoint` (the Planck-only joints).
- **Now scoped (2026-07-02): [PHYSICS_JOINTS_CONSTRAINTS.md](PHYSICS_JOINTS_CONSTRAINTS.md)** — a topics-driven roadmap of joint archetypes J1–J9 (pendulum, physical pendulum, spring-mass, lever, prismatic rail, ball-on-string, path-constraint, Atwood, double pendulum) with per-archetype definition-of-done and graph observables. Status stays 🔴 (adapter still exposes no joints; this is a *curriculum roadmap*, not a phased implementation refactor yet — no schema/prompt landing). **Engine asymmetries the roadmap flags to budget:** Rapier has **no native `PulleyJoint`** (Atwood needs a composed shim); Rapier rope/spring joints arrived ~0.12 — **verify availability in our pinned version** before committing to J1/J3/J6/J8. Schema should expose physics units (k, L, m) and hide per-engine parametrization in the adapter (Planck springs use `frequencyHz`, `k = m(2πf)²`).

### 🔴 Sensors (non-colliding trigger fixtures)
Needed for goal regions, lap timers, "ball reaches X" detection without affecting physics.
- Both engines support natively. Adapter just needs to plumb through `setSensor(true)`.

### 🔴 Contact events (begin/end + impulse readout)
Needed for momentum/energy plots ("show Δp per collision"), 3rd-law force-pair visualization.
- Planck `postSolve(contact, impulse)` exposes normal/tangent impulses directly.
- Rapier needs `ActiveEvents.CONTACT_FORCE_EVENTS` opt-in + `EventQueue` polling.
- Asymmetry to handle in adapter.

### 🔴 CCD (continuous collision detection)
Needed for fast projectiles or thin walls (high-velocity falls in free-fall sims).
- Planck `body.setBullet(true)`, Rapier `rigidBody.enableCcd(true)`.
- **Partially mitigated today by precompute:** `handlePlay` always precomputes at `precomputeTimestepHz = 480` and replays, so the fine sub-stepping is a de-facto CCD substitute. The concave-collider Phase 0 cup test caught a fast marble through sub-decimeter walls at a 2 m scene with no tunneling. CCD still matters for live (non-precomputed) play and very fast small bodies. See [Notes_on_Concave_Colliders_Refactor.md](Notes_on_Concave_Colliders_Refactor.md), Phase 2.
- **MEASURED ON 0.21.0, 2026-12-09 (taken in `987b053`).** A 5 cm ball at 20/50/100 m/s against a 2 cm FIXED wall, 5 start offsets each: **0.21.0 never tunnels at any timestep 60–480 Hz; 0.19.3 tunnelled at every timestep, including 3/5 at 50 m/s at the shipped 480 Hz.** Against a heavy DYNAMIC slab (no default CCD) 0.21.0 still tunnels and the timestep is the lever: 60 Hz 3/5 at 20 m/s, 240 Hz 0/5 at 20 m/s, 480 Hz 1/5 at 100 m/s. So 480 Hz is no longer a CCD stand-in for walls and ground, but still is for fast bodies hitting moving ones. `scripts/engine_upgrade/substep_grid_checks.ts`.
- **Partly closed for us by an upgrade we haven't taken (noted 2026-08-26):** Rapier core 0.35.0 rewrote CCD around sweep-based time-of-impact and **enables it by default against fixed colliders**, with `ccdEnabled` now upgrading a body to a "bullet" that also sweeps kinematic and dynamic bodies. So `@dimforge/rapier2d-compat` 0.20.0 would hand us most of this gap without asking — *and would change trajectories for fast bodies meeting ground and ramps*, which is a benchmark re-drive, not a free win. See [Notes_on_Engine_Upgrades_Refactor.md](Notes_on_Engine_Upgrades_Refactor.md) Phase 2.

### 🟡 Per-body friction setter
Adapter doesn't expose `setFriction(μ)`. Needed for the `frictionDemo` mode (Phase 2.5 of applied forces).
- See cross-engine inconsistency note above re: Planck contact-cache.

### 🔴 Mass-property override (custom angular inertia) — Rapier gap; Planck honors def-time `inertia` (corrected 2026-07-16)
**Re-measured 2026-12-10 on Rapier 0.21 / Planck 1.5.1** (`scripts/engine_upgrade/cart_inertia_check.ts`): still ignored by Rapier (output identical with and without `inertia: 1e10`); on Planck it holds a cart at 0.0° through a collision. The schema description still promises "Set to 1e10 to prevent body rotation" with no engine caveat.

**Correction (2026-07-16, field-found via Bill's 1D-collision sim):** the
2026-07-02 code-read below was half right. There is still **no runtime
inertia setter** on either engine, but the **def-time** path is split:
`ObjectConfig.inertia` (schema-landed, `simulation.ts:119` — "1e10 prevents
rotation") IS plumbed by Planck (`setMassData` post-fixtures,
[PlanckAdapter.ts:262](src/physics/planck/PlanckAdapter.ts#L262) — shipped
with the engine itself, missed on 07-02) and **silently ignored by Rapier**
(`RapierAdapter` never reads `def.inertia`). Same sim rotates on Rapier,
doesn't on Planck; until fixed, inertia-reliant sims must pin
`physicsEngine: "planck"`. Rapier affordances verified in the pinned
typings: `lockRotations()` (the exact tool for the 1e10 no-rotation
semantic) and `setAdditionalMassProperties(mass, com, principalAngularInertia,
wake)` for finite overrides (replace-not-accumulate, same gotcha as mass).
Detail: [Notes_on_Concave_Colliders_Refactor.md](Notes_on_Concave_Colliders_Refactor.md)
Findings 2026-07-16 ("inertia override is Planck-only").

*(2026-07-02 read — superseded above on the def-time half; the setter half
stands:)* the adapter exposes a **mass** override (`setMass`/`setAdditionalMass`,
added in the air-resistance refactor — Rapier
[RapierAdapter.ts:226](src/physics/rapier/RapierAdapter.ts#L226), Planck
`setMassData`) but **no angular-inertia setter**. Needed for
`PHYSICS_SHAPES.md` v2's **mass-property override** technique — the rolling
race (S0.2) collides all three bodies as convex circles but must carry a
*different* inertia each (`I = mr²` hoop / `½mr²` disk / `⅖mr²` sphere) so
`a = g sinθ / (1 + I/mr²)` comes out right **without any concave annulus
collider**. It's the cheapest correct route to the hoop and resolves that old
concave open question.
- **Plan:** add an idempotent inertia/mass-properties setter to `PhysicsBody`
  (Rapier `setAdditionalMassProperties`; Planck
  `body.setMassData({ mass, center, I })`), and fix the def-time Rapier path in
  the same pass — suggested mapping: `inertia` ≥ sentinel → lock-rotations on
  both engines (Planck `fixedRotation`), finite → angular inertia over the
  collider-derived base. Idempotency required (see principle above). Gated
  with the shapes rolling-race / joints work. Tracked in
  [Notes_on_Concave_Colliders_Refactor.md](Notes_on_Concave_Colliders_Refactor.md)
  (Findings 2026-07-02 scope item #4 + 2026-07-16).

---

## Schema / LLM coordination

### 🔴 Adding a schema field without an LLM prompt update → silent no-op for AI-authored sims
Every refactor that adds a field (drag coefficients, applied force, frictionDemo, polar vectors) is dead until the LLM knows to populate it. Currently the prompt lives in [modal_functions/gist_instructions.py](modal_functions/) and isn't kept in sync as part of the refactor checklist.
- **Open:** add "update LLM prompt" as an explicit checklist item to every refactor's Phase 2 (when the field becomes JSON-authorable). Today this lives as a "Follow-on" footnote in each refactor doc — easy to miss.

### 🔴 Engine compatibility per field
Some schema fields are inherently engine-specific (`solverIterations` works for both but with different defaults; `positionIterations` is Planck-only; spring joints are cleaner under Rapier). Today the schema accepts everything regardless of which engine the sim picks.
- **Open question:** should the parser warn/error when an authored sim picks an engine that doesn't support a field it uses? Or silently no-op? Lean: warn at parse time, render the sim regardless. Concrete trigger: when the joints adapter lands and `JointConfig` becomes a thing. **No longer hypothetical (2026-07-16):** `ObjectConfig.inertia` is this field *today* — the schema `.describe()` promises it engine-agnostically, Planck honors it, Rapier silently ignores it (see "Mass-property override" gap above). Sub-question: caveat the `.describe()` string now ("currently Planck-only") or wait for the CC4 fix.

### 🔴 Schema versioning / migration story
Commit `118ae3a` notes "single source of truth for object/collider sizing (makes all old sims not backwards compatible)." There's no schema version field, no migration shim. Each breaking change silently invalidates older sims.
- **Open:** add a `schemaVersion` to the top-level config; the parser branches on version or refuses old configs with a clear error. Worth doing before the next breaking change rather than after.

### 📋 Schema descriptions are the LLM prompt
Zod `.describe(...)` strings flow into the prompt. Every field's prose matters as much as its type. Worth a lightweight review pass when major fields land — easy to write a description that's correct for humans but produces bad LLM behavior.

---

## Determinism & reproducibility

### 🔴 Snapshot round-trip — verified?
The project's manual snapshot/restore is used for precompute restore-after-yield ([BaseSimulation.tsx:264-296](src/components/BaseSimulation.tsx#L264-L296)) and replay. Question: does `restore(snapshot(world))` produce a bit-identical world? Both engines should be deterministic in practice but neither has been formally validated for this codebase's snapshot format.
- **Concrete test:** record a 600-frame precompute, restore the t=300 snapshot, advance 300 more frames, compare against the original t=600 snapshot. Should be byte-identical.
- Rapier has a built-in `takeSnapshot` / `restoreSnapshot` (full engine state, deterministic). Worth considering as a future replacement for the manual snapshot if reproducibility becomes a problem.

### 🔴 Geometry code that branches on a sign floating point does not supply — THREE instances (named 2026-12-06)

Determinism is not the only reproducibility property that matters. A separate
class has now bitten us three times, from three different directions, and each
time it was diagnosed as something else first:

| Instance | The input change that flipped the output | First (wrong) diagnosis |
|---|---|---|
| **Resting contact on Rapier** (inv #4) | a **496 nm** vertex change moves the stopping distance **40 m** | "the decomposed compound rocks on its wheel lobes" — falsified by census the same day |
| **Mirror decomposition** (facing, drive-2 finding 6) | reflecting the outline before decomposing changes part count in **18 of 175** sprites and largest part in **19** | F31 marked ✅ — it was measuring the OUTLINE, not the decomposed parts |
| **Empty decomposition** (`parking_lot.md` 2026-12-06) | one exactly-collinear vertex; after scaling the cross product lands on ±ε and `quickDecomp` returns `[]` → a body with **no collider** | "the engine rejected a well-formed descriptor" — disproved by the drive's own JSON |

**The common shape:** the input is well-formed, the code is not obviously wrong,
and the output is chaotic in a parameter nobody thought was a parameter
(sub-micron vertex position, ring handedness, authored width).

**The operational rule this earns — and the reason it is worth its own entry:**
**a single-configuration measurement proves nothing about a neighbouring
configuration.** `box` decomposes cleanly at 2.0 m and yields zero parts at
2.6 m; a census at one size, one orientation, or one timestep is a *dated
measurement*, never a property of the library. That is the same correction
invariant #7 absorbed on 2026-12-06, and it is why the certified-collider-tier
idea (`GIST_Physics_Wishlist.md` §15) cannot be answered by certification alone —
certifying at one size would have passed every sprite that later failed.

**Corollary for diagnosis, three-for-three so far:** in every instance the shape
or layer *under active study* was blamed first, and was innocent. Check the
neighbouring configuration before accusing the component in front of you.

**The rule was then broken by the instrument built to enforce it (2026-12-07) —
which is the most useful thing in this entry.** The census written to verify the
A6/A8 fix (`scripts/facing/mirror_stability.ts`) swept **width only** and derived
each sprite's height from its aspect ratio. It reported **zero** zero-part
cells — a clean pass, published nowhere, believed for about five minutes. The
documented `box` failure sits at the fixture's **rounded** height `2.364`, not the
exact aspect height `2.3636`; those two cells are neighbours and they disagree.
The harness had sampled a 113-cell line through a 2-D hazard and called it a
property.

Re-run with `w` and `h` varied **independently**: the hazard is present in **439
of 185,150 cells (0.237%)**, and the guard catches all of them. The honest
version reports those two numbers separately — *hazard reachable* vs *collider
leaked* — because collapsing them would make a guard that merely survives the
problem look like a fix that removed it.

> **✅ Superseded on the numbers, 2026-12-08: the 439 is now 0.** The generator
> removed the TRIGGER at its DB write boundary (SG2), and gist re-measured the
> same sweep at **0 of 199,962 cells**. The guard stays as the backstop. The
> methodological point above is unaffected and is the reason the entry is kept.
> **Two new instances of this class landed the same day — see below.**

### 2026-12-08 — two more instances, one of them the same mistake on a new axis

**Instance: the cap census was scale-bound, exactly as the zero-part census was.**
Card A6 made part counts mirror-invariant by construction, which retired the
"measure in both orientations" clause — and the next census promptly found the
same class of hole along **scale**. Sweeping `w` × `h` independently, **3 of 190
sprites crossed Planck's 12-vertex cap only when instantiated off native aspect**
(`dress_shoe` ×1.34, `cactus` ×1.41, `pumpkin` ×2.08), and **two of them read
≤8 at native aspect**. A 4-month-old ✅ "full-manifest census 19 → 0" had reported
the library clean on a `wooden_bucket` collider that is **byte-identical** to the
one a later census read as 13 verts — same bytes in, opposite verdicts out
(evidence: `Notes_on_Concave_Colliders_Refactor.md` → Findings 2026-12-08).
**The operational rule, generalized: a census must name the INSTANTIATION it
covers — orientation AND aspect ratio — because "clean" is a measurement, never
a property.** A structural fix retires a caveat; it does not retire the need to
say what was covered.

**Instance: coarsening an outline does not monotonically shrink its largest
decomposed part.** The obvious lever for a per-part vertex budget is a coarser
trace. Measured, it is not a dial: `pumpkin` 28 → 15 outline verts moved its
native-aspect largest part the **wrong way, 9 → 11**, and `cactus` 30 → 14 moved
its first over-8 failure **earlier** (×1.41 → ×1.23). Removing outline vertices
also removes the places `quickDecomp` can cut, so part count collapses (8 → 4,
6 → 4) and each surviving part absorbs more. Both re-traces still met the cap
goal, which was the real constraint. **Joins the shipped non-monotonic knobs**
(`precomputeTimestepHz`, `solverIterations` — Performance & tuning): the test for
this class is not "did it improve?" but "is it monotonic at all?".

Three things this sharpens:

- **An aspect-derived second dimension is still ONE dimension.** A sweep is only
  a sweep over the parameters it actually varies; deriving one from another hides
  the whole plane. Authored JSON routinely carries *rounded* values, so the
  rounding itself is a parameter.
- **Having written the rule down is no protection against breaking it.** The
  entry above was authored the previous day by the same session that then shipped
  a width-only sweep. Treat a green result from your own new instrument as the
  least trustworthy kind, especially when it *disagrees with a number already in
  the docs* — that disagreement is the signal, and here it was the only one.
- **It is now cheap to check.** `npx tsx scripts/facing/mirror_stability.ts
  --sweep` is the independent-grid version; `scripts/facing/README.md` states the
  trap in its own section so the next author meets it before writing a census.

### 📋 Reset → Play vs. first Play
After a Reset, does a re-Play produce identical trajectories to the first Play? If sliders re-fire (see idempotency), and all setters are idempotent, yes. If any setter has hidden state, no. Currently presumed yes; would benefit from a one-shot test.

---

## Performance & tuning

### 🔴 Substep / iteration defaults aren't engine-tuned — AND THE PROBLEM HAS NOW BEEN NOTICED (promoted 2026-12-05)
`FIXED_DT_SECONDS`, `precomputeTimestepSeconds`, `solverIterations`, `positionIterations` have one-size-fits-all defaults. Rapier and Planck have different sweet spots (Planck velocityIterations=8/positionIterations=3 is the Box2D default; Rapier's own solverIterations default is 4 — **but the app overrides it to 8** at [JsonSimulation.tsx:732](src/components/JsonSimulation.tsx#L732), which is easy to miss and will silently invalidate any harness that uses the engine default instead). No data on the precompute-batch size either.
- **Promoted 📋 → 🔴 on 2026-12-05.** This entry previously read "probably a *tighten when you notice a problem* item, not a now-priority." **The problem has been noticed, and it is not a corner case:** at the shipped defaults a body resting and sliding on a flat floor rocks itself to a standstill and reads on screen as hitting an invisible wall. Census of all 173 manifest colliders in one scene: **60 Hz → 97% clean, the shipped 480 Hz → 36% clean**, 25% stop dead. Worse, `solverIterations` is a SECOND non-monotonic knob (Rapier's TGS-soft treats iterations as additional substeps, `RapierAdapter.ts:309`): at 480 Hz, 1–2 are clean, 3+ break, **worst at our shipped 8**, and 8→2 alone recovers 36% → 71% while KEEPING 480 Hz. See `Notes_on_Engine_Upgrades_Refactor.md` → "Resting-contact residual".
- ~~**Open:** the benchmarking pass this entry has always asked for is now the gate on a real decision, not a nicety — specifically, *is 120/240 Hz safe for the existing library?* Nobody has swept it.~~ **SWEPT 2026-12-09 on Rapier 0.21.0 (`cb7db55`); defaults KEPT at 480 Hz × 8.**
  - Grid: 60/120/240/480 Hz × 2/4/8 iterations, scored on four things: the census, tunnelling (fixed and dynamic walls), e = 1 bounce retention, and cost.
  - No cell beats 480 × 8 except by reshuffling which sprites fail.
  - 60 × 8 has the best census but gains energy on a bounce and tunnels into moving bodies. The 120 and 240 Hz cells range from 4.2% to 13.2%, against 5.3% shipped.
  - 480 × 8 keeps the best bounce (98.2%) and the least tunnelling into dynamic bodies, at 1.01 ms per frame for 30 sprites (Planck: 2.89 ms).
  - The entry stays 🔴 in one respect: the defaults are still not engine-tuned. Both knobs drive Planck too, and Planck was not swept.
  - Tables: `scripts/engine_upgrade/README.md` → Step 3. Rationale is also at the `useState` ([JsonSimulation.tsx:765](src/components/JsonSimulation.tsx#L765)).
  - The line ref above (`:732`) is from 2026-12-05. `solverIterations` is now at [JsonSimulation.tsx:778](src/components/JsonSimulation.tsx#L778).

### 🔴 Precompute substep count = `FIXED_DT / requestedTs` ≈ 8 — finer is NOT monotonically safer (corrected 2026-12-05)
For ordinary sims this is plenty; for stiff systems (high-stiffness spring, very-fast collisions) it might not be. No mechanism today to override per-sim.
- **Correction (2026-12-05) — the assumption that a finer substep is a strictly safer substep is FALSE.** Measured on a body resting on a plane, x at t = 10 s: 60 Hz → 38.32, 120 → 38.32, 240 → 38.34, **480 (the default) → 20.73**, 960 → 9.68, 1920 → 30.45. **Non-monotonic**, which is the signature of an unstable contact configuration rather than a converging solution.
- ⚠️ **Re-corrected later the same day — the last clause of the above was backwards.** It read "a plain rectangle is stable at every one of those timesteps, so the fragility is in the *multi-part* collider, not the engine." A census of all 173 manifest colliders falsified that: part count predicts nothing (single-part 59% / one-footprint 62% / lobed 67% degraded) and single convex colliders fail just as often. **The fragility IS in the engine** — Rapier's TGS-soft contact solver — and Planck is clean on the identical geometry. A plain rectangle survives because a flat bottom is protective (a >90%-flat collider bottom survives 92% against a 36% base rate), not because compounds are the problem. Geometry is a weak modifier; the substep defaults are the cause.
- **Treat the timestep selector as a trajectory-changing knob, not a quality dial.** Raising it can make a sim worse, and the default already sits on the wrong side for lobed colliders.
- ⚠️ **The 480 Hz default is load-bearing and must not be lowered casually** — *Development notes* above records that it "doubles as a de-facto CCD substitute on both engines — a key reason tunneling has been a non-issue even with thin colliders." Buying contact stability by lowering it may buy back tunneling. ~~That trade is unmeasured.~~ **Measured 2026-12-09 on 0.21.0.**
  - Against FIXED walls the CCD-substitute role is gone: core 0.35+ runs CCD by default against fixed colliders, so a 5 cm ball never tunnels a 2 cm fixed wall at any rate.
  - Against DYNAMIC bodies the trade is real: through a moving slab 3/3/5 of 5 at 20/50/100 m/s at 60 Hz, against 0/1/1 at 480 Hz.
  - So 480 Hz is still load-bearing, now for moving bodies only.

### 🟢 Body sleep DISABLED globally at body creation — SHIPPED 2026-08-09 (with named revisit triggers)
**Landed + DRIVE-CONFIRMED by Bill 2026-08-09** (`/simulation/ramp-slide`: no perceptible perf cost; vectors persist below the breaking-point angle; expected motion/friction/net force past breakaway). `PlanckAdapter.createBody` passes `allowSleep: false`; `RapierAdapter.createBody` calls `bd.setCanSleep(false)`. Both adapters funnel wall creation through `createBody`, so one edit each covers every body. **Verified through the real adapters:** a 5 kg box resting on ground reads `getContactForces().normal.y` = **49.00 N (exactly m·g, 100%) at every sample across 10 s on BOTH engines** — previously Planck's reading collapsed to 0 by ~0.5 s and Rapier's by ~1.5 s.

Both engines put resting bodies to sleep (**not Planck-only** — Planck by ~0.5 s via `Settings.timeToSleep`, Rapier ~1 s later; measured). A sleeping body's solver impulses flatten, so `getContactForces()` returns zero and its normal/friction arrows vanish — the free-body diagram silently empties out on exactly the resting/below-breakaway scenes that teach static friction. Decision: **disable sleep for all bodies, in both adapters, at creation** (Planck `setSleepingAllowed(false)`; Rapier `RigidBodyDesc.setCanSleep(false)` — Rapier has **no runtime `canSleep` setter** in 0.19.3, which is why this is a creation-time decision rather than a per-body knob). Deliberately **not a debug toggle**: a knob that changes trajectories would have to join the frame-cache key (invariant #13), and keeping it out is worth more than the knob.

**Measured cost** (planck 1.4.2, 10 s of sim = 4800 substepped `world.step` calls, dev Mac): 5 bodies 83 ms · 20 bodies 330 ms · 100 bodies 1488 ms · 500 bodies 7977 ms. At diorama scale that is **~0.5 ms per logical frame, ~3% of the 60 fps budget**. The 22–89× ratios against sleep-on are meaningless — sleeping costs ~0, so the ratio divides by nothing. **Stability cost: none** — a resting box drifts 0.0000 mm over 10 s with sleep off, max |v| 2.3e-18 m/s, on both engines.

**REVISIT WHEN EITHER FIRES** (Bill, explicitly — this is reversible and should stay visible):
- **Object count** — if sims start carrying more objects than we can comfortably handle. The knee is past ~100 bodies; 500 eats 80% of the frame budget. Cost is per-awake-body-that-would-have-slept, so it bites hardest in piles/stacks/bins that settle and stay settled.
- **Low-performance hardware — Chromebooks especially.** The numbers above are from a dev Mac and should not be assumed to travel. Re-measure on target hardware; a 10–20× slower machine turns 0.5 ms/frame into something real.

Graceful fallback if a trigger fires is **narrowing, not reverting**: sleep on by default, disabled only on bodies whose sim declares force display — which costs the Rapier body-recreate workaround this decision currently buys out of. Full data + rationale: [Notes_on_Applied_Forces_Refactor.md](Notes_on_Applied_Forces_Refactor.md) → Findings 2026-08-09 (Goal 2, item #4).

---

## Tooling & developer experience

### 🟢 "Import Object" debug feature — SHIPPED 2026-07-03
Debug-panel button that imports an SVG-generator export (the "Download
approved" `.zip` directly, or loose `.svg` + manifest `.json`) into a live sim
as a new object: SVG + manifest entry register at runtime (session-only, never
touches `public/renderables/`), user picks dynamic vs static, object lands at
scene center at ~20% of the smaller scene dimension so it's immediately
grabbable/resizable via EditOverlay. Native zip reader
([src/lib/zipReader.ts](src/lib/zipReader.ts)) — no jszip dependency. The
workflow companion (and data feeder) to the observation overlay below; basic
functionality confirmed by Bill 2026-07-03. **Three-places intentionally
untouched** — nothing LLM-authorable. **Follow-ups BUILT + CONFIRMED
2026-07-03**: import-time slider-control presets (Speed /
Launch angle / Accel X-Y — Bill's picks; no position sliders) and select +
Delete removal of ANY object with full control/output/graph cleanup — the
first object-removal UI. Full record:
[Notes_on_Concave_Colliders_Refactor.md](Notes_on_Concave_Colliders_Refactor.md)
→ Findings 2026-07-03 (both entries).

### 🟢 Collider debug / observation overlay — BUILT 2026-07-03 (scoped 2026-07-02; engine-actual layer deferred)
A dev-only visualization of the **actual collider geometry** each object gets, to
confirm SVGs + manifest data from the SVG generator are good *before* making dev
decisions here or upstream. **Built:** `?colliders=1` (mirrors `?simdebug=1`) draws a
`body-outline` per object — because `body.shape` for a concave `type:"convex"` collider
*is* the decomposed compound, this renders the poly-decomp split directly (the "render
the decomposed collider" switch the generator repo's `Dev_Tasks.md` Task 13 logs as
Bill's gist TODO). Each part gets a distinct palette color; polygon parts get a
vertex-count label, **red above this Planck build's silent truncate+hull cap of 12**
(see engine-notes correction below); compounds get an "N parts" readout.
[BodyOutline.ts](src/components/simulation_components/renderables/visuals/BodyOutline.ts)
`debugParts` mode + `synthesizeColliderDebugRenderable`. **Deferred:** the optional
engine-actual-fixture overlay (Planck `fixture.getShape().m_vertices` / Rapier collider
verts) that would expose truncation/hull discrepancies — the intended-vs-engine diff.
Its **first live justification** landed 2026-07-18 (baseball on Planck: rehulled
collider bulged past the drawn sprite, invisible to this overlay's intended-parts
view) — deferral **re-affirmed 2026-07-19** (Bill: upstream census cleanup should
make the specimen class rare; revisit if over-cap colliders keep reaching drives).
**Framed as an observation instrument** — gather data on real objects first, defer
threshold/heuristic decisions. Confirmed by Bill 2026-07-03; same day it also became
a debug-panel **"Show colliders" checkbox** (live toggle; `?colliders=1` now sets the
initial state). Full spec + build record:
[Notes_on_Concave_Colliders_Refactor.md](Notes_on_Concave_Colliders_Refactor.md) →
"Collider debug / observation mode" + Findings 2026-07-03.

### 🟢 Seam diagnostics bus + visible badge — SHIPPED 2026-07-20 (scoped 2026-07-19)
Built as scoped and drive-confirmed by Bill:
[src/lib/diagnosticsBus.ts](src/lib/diagnosticsBus.ts) (`reportDiagnostic()` =
console.warn passthrough + keyed session store, microtask-coalesced notify) +
amber count pill on the collapsed Debug Mode button and expandable list in
the panel (dev-gated; three-places untouched — nothing LLM-authorable).
Producers: CC2 over-cap warn + all container-expansion warn/drop cases.
**Ratified semantic (Bill 2026-07-20): the bus reports LIVE config-state
truth, never past events** — the expansion memo clears the store each
re-expansion and producers re-derive (per-call checks, bus-deduped), so a
fixed sim drops its badge without a reload and no stale/past-event notice
survives. The parked **dup-id warning found a different home than predicted**:
duplicate ids are now REJECTED at the commit boundaries (Tweak-JSON editor +
paste-to-create, like a parse error), with a runtime rename-and-badge
backstop for configs that arrive broken (legacy DB / LLM slips).
Ingestion-boundary checks remain future producers. Ship record + lifecycle
rule + dup-id resolution:
[Notes_on_Concave_Colliders_Refactor.md](Notes_on_Concave_Colliders_Refactor.md)
→ Findings 2026-07-20.

### 🔵 Bus messages as a FUTURE USER-FACING surface — raised + deferred 2026-12-03 (Bill)
The bus is dev-gated today (debug panel only, `?simdebug=1` era affordance), and
that is the right default. But the BN-B bench drive surfaced a message whose
content is not a developer diagnostic at all — it is **instruction to whoever is
holding the mouse**:

> `seatRiders: "cart_rough" at x=-0.81 is past the "lane_rough" bench span`
> `[0, 40] — seated at the nearest edge (x=0). Remove seatOn to place it freely.`

Bill's framing: *"Some of our debug messages will turn into information we may
want to share with the user. E.g. 'turn off seatOn to drag freely.'"* The
observation generalizes — the producers now split into two kinds:

- **Developer diagnostics** — CC2 over-cap warns, `bench-synthesize-failed`,
  the dup-id rename backstop. These report that the SYSTEM is in a state its
  author did not intend; a teacher can do nothing with them.
- **Authoring guidance** — `seat-off-span`, `bench-lane-clearance`,
  `seat-ground-no-bottom`, `seat-friction-masked`. These report that the
  CONFIG says something its author probably did not mean, and each already ends
  in an actionable imperative aimed at a human editing a sim.

The second kind is the **teacher** audience (audience #4 in the design-philosophy
audience model) arriving by a route nobody planned for it: the register at
`/docs/design-philosophy` → Known follow-ons #1 (`/about`) was scoped to answer
*"can GIST do X?"*, while these messages answer *"why did my sim do that?"* —
the same audience, a different question, and the text is already written. That
makes the bus a candidate **second surface** for follow-on #1 rather than a
separate build, and it is the only teacher-facing text in the app today that was
authored without the register's *state the primitives, not the verdicts* rule
applied to it.

**Deferred, not scoped.** Prerequisites a graduation would have to settle:
per-producer audience tagging at `reportDiagnostic()` (the split above is not
currently expressed anywhere in code); wording passes, since dev text names
fields and ids (`seatRiders:`, `x=-0.8118106696826917`) that mean nothing to a
teacher; and the ratified LIVE-config-state semantic would need to survive the
move — a user-facing panel that clears on every re-expansion is correct but
unfamiliar. Related deferral in the same drive: whether a drag past a bench end
should persist the CLAMPED x (clearing the badge) or keep the raw x (keeping it
lit) — held pending exactly this question
([Notes_on_Ramps_and_Tracks_Refactor.md](Notes_on_Ramps_and_Tracks_Refactor.md)
→ Findings 2026-12-03).

### 🟢 Safari 27.2 broke Rapier sims — CHARACTERIZED + RESOLVED UPSTREAM (2026-12-03)
**Status: no action owed from GIST.** Every Rapier sim threw in Safari 27.2
(dev AND production) with a wasm trap, `Unreachable code should not be
executed`, on the first float read — `body.mass` from `resolveVectorKind`, or
`wrapper.angularVelocity` from `RapierAdapter.snapshot`. Chrome, DuckDuckGo and
Node were clean throughout. **Safari Technology Preview (newer WebKit) runs the
same build clean** — sim #1038 reaches `[sim] initial t=0.000 bodies=1`, which
only prints if every body was created *and* `snapshot()` returned. So this was a
WebKit regression present in 27.2 and already fixed upstream; it reaches users
when Apple ships that WebKit. 27.2 **was** the current release on 2026-12-03
(27.3 was still beta), so there was no point release to wait for at the time.

**Root cause — THREE necessary factors, each isolated by probe.** The panic
requires ALL of: (1) the wasm function takes a **subnormal f64 argument**,
(2) it is reached through a **JS property getter**, and (3) it **returns an
f64**. Remove any one and it is clean:

| handle | call path | wasm signature | result |
|---|---|---|---|
| `0x…0000` exact zero | direct | `(i32, f64) → f64` | clean |
| `0x…0002` subnormal | direct | `(i32, f64) → f64` | clean |
| `0x…0000` exact zero | **getter** | `(i32, f64) → f64` | clean |
| `0x…0002` subnormal | **getter** | `(i32, f64) → f64` | **PANIC** |
| `0x…0002` subnormal | **getter** | `(i32, f64) → **ptr**` | clean |

The subnormal is Rapier's own handle encoding: `FlatHandle` packs
`(generation:u32, index:u32)` into the 64 bits of an f64, so **every handle
except body #0 of a fresh world is a subnormal double** (index 2 →
`0x0000000000000002` → `1e-323`). That is why the failure looked universal.

This explains every GIST observation without exception. `mass` →
`rbMass(ptr, handle) → f64` and `angularVelocity` → `rbAngvel(ptr, handle) →
f64`, both prototype getters, both panic. `angle` → `rbRotation(ptr, handle) →
**pointer**`, clean; its inner `raw.angle` is `rawrotation_angle(ptr) → f64`
through a getter, but the argument is an i32 pointer, not a subnormal f64 —
clean. `position`/`velocity` are pointer-returning, then `rawvector_x(ptr) →
f64` with an i32 argument — clean.

**Minimal reproduction — no removal, no GIST, no React, no Vite.** Fresh world,
create three bodies so the handle is not zero, then on the third:
`rb.mass()` is CLEAN while `({ get v() { return rb.mass(); } }).v` PANICS.

**FALSIFIED 2026-12-03 — do not re-chase.** The earlier claim that this needs a
**removed-then-recreated body** is WRONG, and it was load-bearing in the first
write-up, in commit `1aa2ce7`'s message, and in the agent memory. A fresh world
with three bodies and no removal anywhere reproduces it (probe v13 vs v1:
identical handle and world state, differing only in direct-call vs getter).
The recreate was how we first hit it, not what causes it — which is also why
"every Rapier sim fails" never fitted a recreate-only trigger. Also falsified:
**flush-to-zero** (probe v11 kept body #0 alive with a distinct mass, so a
zero-flushed handle would have silently returned `0.7853981634`; it panicked
instead, so the handle corrupts to something *invalid*, not to zero — the bug
fails loudly, it does not return wrong physics). Also ruled out: **WebKit bug
329421** (its public repro does not fire on macOS Safari 27.2), and the **wasm
JIT** (Safari's "Experimental WebAssembly Debugger (Disables JIT)" flag does not
stop the panic).

**Methodology notes worth keeping.** (a) A panic poisons the module-scoped wasm
instance, so a probe page must run **ONE variant per load** or every result
after the first is worthless. (b) Make the bodies **distinguishable** — identical
balls have identical mass, so a read landing on the wrong body is invisible.
(c) Three necessary conditions each look individually "falsified" when tested
alone; two earlier hypotheses here were each one true condition out of three.

**Why no banner and no workaround:** fixed upstream, no active users (Bill
confirmed), and the perf work it surfaced stands on its own merits instead —
see [parking_lot.md](parking_lot.md) → "Adapter read-path performance".

### 🔴 No automated test for setter idempotency / cross-engine parity
The Rapier mass-setter bug was caught by hand. A small test harness that pumps each public `PhysicsBody` setter twice with the same value and diffs the resulting state across both engines would catch a whole class of regressions. Same for "after restore, every setter returns to a documented baseline."

### 🔴 No "physics-engine matrix" CI test
For the same input config, do both engines produce *qualitatively* the same outcome (e.g., a 1 kg ball falls X meters in 1 s under g=9.81 within tolerance)? Today, divergences are found by hand at debug time (see the slider-confound investigation in the air-resistance notes).

### 📋 Debug logging convention
The slider-confound investigation in the air-resistance notes used a one-off `console.log` template ([Notes_on_Air_Resistance_Refactor.md](Notes_on_Air_Resistance_Refactor.md), "Empirical debug procedure"). Worth keeping that template handy — same shape catches other UI-input/physics-output confounds.

### 🟢 Local-only sim testing (static JSON + wrapper + route)
A way to exercise a sim entirely from the repo, with no DB round-trip and no prompt→sim generation. The pattern (established by the concave-collider Phase 0 cup tests): drop a config at [src/simulations/](src/simulations/)`<name>.json`, add a thin wrapper `<Name>Simulation.tsx` that does `<JsonSimulation config={…} localJsonEdit />`, and register a `<Route path="/simulation/<slug>">` in [App.tsx](src/App.tsx). Two affordances make it useful for engine work:

- **`localJsonEdit` prop** on [JsonSimulation.tsx](src/components/JsonSimulation.tsx) — surfaces the *Tweak Simulation JSON* / edit / remix / save buttons even though there's no `simulationId`. Saving persists a fresh root row (`parent_id = null`) via `createSimulation` and navigates to `/simulation/:id`, after which the normal DB-backed affordances take over.
- **`?simdebug=1` URL flag** — enables gated per-body logging in [BaseSimulation.tsx](src/components/BaseSimulation.tsx): the initial snapshot (confirms which bodies/colliders were created) plus a throttled per-step dump of each body's position / velocity / angle / angular-velocity. Silent without the flag.

**Gotcha (the divergence trap):** the on-disk `.json` is imported by its `.tsx` wrapper at build time (Vite HMR re-imports on save), but **in-app edits save to the DB, not back to the file**. So a sim tuned through the in-app editor lives in the DB while the repo file stays at its seed value — they silently diverge. Treat the local file as the *seed* and the DB as the *iteration surface*; if you want tuned values back in the repo, copy them in by hand.

**Why this matters going forward:** it's the cheapest way to prototype raw adapter/engine features that the schema and the prompt don't support yet — exactly the 🔴 items under *Adapter feature gaps* above (joints, sensors, contact events, CCD) and wishlist constructs like event sequences. Author the JSON by hand, wire a throwaway route, and watch it with `?simdebug=1` long before the LLM pipeline learns the new field.

### 🟢 Scripted sim screenshots (headless Chrome via Playwright) — BUILT 2026-08-10
A repeatable way to *drive* a local sim and capture publication-quality stills — built to illustrate a collaborator write-up, but the harness generalizes to exhibits, docs-page figures, and before/after evidence in refactor notes.

**Setup, deliberately zero-footprint:** `npm install playwright` (~2 MB of JS) installed OUTSIDE the repo, driving the already-installed Chrome via `channel: 'chrome'`. No browser download, and `package.json` / the lockfile are never touched. **Do NOT run `npx playwright install chrome`** — that invokes `playwright-core/bin/reinstall_chrome_stable_mac.sh`, which opens with `rm -rf "/Applications/Google Chrome.app"` before re-downloading it. Launching the existing Chrome never touches those scripts.

Four things had to be learned by driving, and they're the reusable part:

- **Force arrows do not exist at t = 0.** Contact forces are read back from solver impulses, so a screenshot taken before the first `step()` shows gravity alone. **Play, then pause** — a still of an unstepped sim is not a free-body diagram.
- **Seek to a FRAME, don't race the wall clock.** After precompute the transport exposes a scrub `input[type="range"].accent-blue-500`; setting it via the native value setter + an `input` event lands on an exact frame. Wall-clock waits are hopelessly coarse for fast scenes — `bowlingBallAndFeather` (`pixelsPerUnit: 280`, objects at y = 2 m) lands in ~0.62 s, so even a 1 s wait captures an empty floor.
- **Crop on SATURATION, not luminance.** The canvas grid and axis labels are low-saturation greys; every object and arrow is saturated. Selecting pixels with `max(r,g,b) − min(r,g,b) > ~34` finds the content and ignores the grid — an earlier attempt that also accepted dark pixels selected the whole canvas and cropped nothing. Sims are authored to a diorama viewport, so the interesting region is often a small corner of it and uncropped stills read as empty boxes.
- **Selectors:** `button[title="Play"]` / `button[title="Pause"]`; the debug panel starts collapsed behind a *Debug Mode* button; graph cards are 3 ancestors above `.recharts-wrapper`.

Scripts (`lib.mjs` + per-shot drivers) were kept by Bill outside the repo for reuse. **Not committed and not a dependency** — this is an on-demand harness, not a build step, and nothing in the app knows it exists.

---

## Index of related refactor docs

- [Physics_Chapters_with_Physics_Engines.md](Physics_Chapters_with_Physics_Engines.md) — engine affordances mapped to physics units
- [Notes_on_Air_Resistance_Refactor.md](Notes_on_Air_Resistance_Refactor.md) — quadratic-drag refactor, includes the mass-setter fix writeup
- [Notes_on_Applied_Forces_Refactor.md](Notes_on_Applied_Forces_Refactor.md) — PhET Forces and Motion analogue, includes the static-friction demo mode
- [Notes_on_Vector_Representation_Refactor.md](Notes_on_Vector_Representation_Refactor.md) — magnitude/angle as first-class polar representation for any vector field
- [Notes_on_Concave_Colliders_Refactor.md](Notes_on_Concave_Colliders_Refactor.md) — concave containers via convex decomposition (cup/wagon); Phase 0 shipped
- [Notes_on_Engine_Upgrades_Refactor.md](Notes_on_Engine_Upgrades_Refactor.md) — engine version currency; Planck 1.5.0 COM fix + Rapier 0.20.0 re-validation (opened 2026-08-26)

### Curriculum & benchmark roadmap (topics-driven; added 2026-07-02)
The *what-to-build-and-why* layer above the per-refactor notes. See the "curriculum
LEADS" section above for how they relate.
- [PHYSICS_SHAPES.md](PHYSICS_SHAPES.md) — collider archetypes (S-IDs), five concavity rungs
- [PHYSICS_JOINTS_CONSTRAINTS.md](PHYSICS_JOINTS_CONSTRAINTS.md) — joint archetypes (J-IDs); the new joints workstream
- [PHYSICS_GRAPHS.md](PHYSICS_GRAPHS.md) — canonical graph observables (G-IDs) + five reading moves
- [BENCHMARK_SIMS.md](BENCHMARK_SIMS.md) — external acceptance suite (B-IDs), frozen prompts, A–E rubric

---

## Items considered but not included (worth surfacing if relevant)

A short list of things that could plausibly belong here but I'm less sure about — surface them if they ring true:

- **Locales / i18n for physics-related strings** — recent commit added "first pass at localization." Is there a system-level concern about which physics labels are localizable (e.g., "velocity", units like "m/s"), or is this orthogonal?
- **Multiple sliders binding to the same property** — what happens? Race? Last-wins? Probably untested.
- **Stale body references when objects are destroyed mid-sim** — does the slider system hold direct references that go bad? Or look up by id every time?
- **Mouse/touch interaction with physics bodies** — recent commits added drag-to-move and zoom; is that path interacting with physics correctly across both engines?
- **Edit mode vs. play mode setter contract** — does editing a body's position in Edit mode go through the same code path as a slider in Play mode? If they diverge, that's a class of bugs.
