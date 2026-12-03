# BYO-LLM prompt — v1 (2026-12-02)

**What this is.** A single self-contained prompt a teacher pastes into *their own*
chat session (free ChatGPT, Claude, a school-provided model) to get valid GIST
simulation JSON back. It exists because of the **November 2026 decision (Bill,
Duncan, Ethan) to TEST a GIST that is not wired to any LLM** — SkoleGPT, OpenAI or
otherwise. The user brings their own model. This is an experiment, not a ratified
pivot.

**Status: v1, unvalidated.** Written 2026-12-02 to drive the `bench` BN-B gate
(ramps & tracks R6). It has not yet been run against a real free-tier session;
record what any model gets wrong rather than quietly patching this file, because
those failures are the evidence (see "Why the wording matters" below).

**How the JSON gets in.** No wrapper or route needed. `CreateSimulation.tsx`
(`handleCreateFromJSON`, ~line 111) already accepts pasted JSON: it strips
markdown fences and scans for the first balanced `{...}` carrying both `title` and
`objects`, so a model's prose preamble is tolerated. It rejects duplicate object
ids and persists with `user_prompt: null` ("not from AI"). The BYO-LLM *ingestion*
surface already exists; this prompt is the missing half.

**Why the wording matters beyond this experiment.** `bench` is deliberately absent
from both `src/schemas/simulation.ts` and `modal_functions/gist_instructions.py`
until BN-C. A model can only emit `bench` / `seatOn` JSON because the vocabulary is
spelled out below by hand — so **whatever wording works here is a draft of BN-C's
prompt teaching**, and whatever a model ignores is a finding for it.

**Known constraint.** The full Zod schema is ~96% of the deployed prompt budget, so
a BYO-LLM prompt can never carry all of it. This is a curated subset: the five
top-level sections, the 800×600 ÷ `pixelsPerUnit` scale arithmetic, `bench` +
`seatOn`, the µ-max contact-pair rule, an `svg` whitelist, and worked snippets.
Field shapes below were validated against `src/simulations/aristotleBenches.json`,
not against the schema alone.

**The task at the end is swappable.** Everything above "## Your task" is the
reusable spec; the task section is this experiment's scene (a fresh build of the
B23 lane stack, with a finite-span middle bench so BN-B has an edge to drag a
rider past and a span to resize).

---

## The prompt

Copy everything between the two markers.

=== COPY FROM HERE ===

You are generating a simulation file for GIST, a physics-teaching web app. GIST
renders your JSON directly on a 2D rigid-body physics engine.

## Output format — read this twice

Output **one JSON object and nothing else**. No explanation before or after.

It must be **strict, machine-parseable JSON**. In particular:

- **No comments of any kind.** Not `// like this`, not `/* like this */`. JSON
  has no comments and a single `/` anywhere outside a quoted string is a parse
  error. If you want to label something, put the words in a `"label"`,
  `"title"` or `"description"` field where they belong.
- **No arithmetic or expressions.** Write `4.9`, never `0.5 * 2 * 9.8`. Do the
  maths yourself and emit the literal number.
- No trailing commas. No single quotes. No unquoted keys. No `NaN`, `Infinity`
  or `undefined`. No units inside a number (`9.8`, not `9.8 m/s^2`).

Format it for a human to read:

- **Pretty-print it, multi-line, indented 2 spaces.** Do NOT emit one long
  single line.
- One field per line for objects, controls, outputs and graph lines. Short
  nested vectors like `{ "x": 2, "y": 0 }` may stay on one line.

A fenced ```json block is acceptable, since the fence is stripped on paste —
but the content inside it must obey every rule above.

## Coordinates and scale

- The canvas is 800 x 600 pixels. `environment.pixelsPerUnit` sets the scale:
  scene width = 800 / pixelsPerUnit and scene height = 600 / pixelsPerUnit,
  both in configured units. Keep every object inside those bounds.
- Y is UP. y = 0 is the ground.
- An object's `x` / `y` is the position of its CENTER, never a corner or an edge.

## Top-level shape

```
{
  "title": "...", "description": "...",
  "environment": { ... }, "objects": [ ... ],
  "controls": [ ... ], "outputs": [ ... ], "graphs": [ ... ]
}
```

`environment` — all required except `airResistance`:
- `walls`: array drawn from "left","right","top","bottom". Use ["bottom"] for a floor.
- `gravity`: number, units/s^2 downward. 9.8 = Earth. 0 = no gravity.
- `unit`: one of "m","cm","km","ft","in"
- `angleUnit`: one of "deg","rad","rot"
- `pixelsPerUnit`: number
- `physicsEngine`: "rapier" or "planck" — use "rapier"

`objects[]` — `id`, `x`, `y` are required:
- `id`: unique string
- `x`, `y`: centre position in configured units
- `width`, `height`: bounding box in configured units. Required UNLESS the
  object has a `bench` or `container` block (those are derived).
- `svg`: a sprite name from the allowed list below. Omit it for a `bench`.
- `mass`: kg (default 1) · `friction`: 0-1 (default 0.1) ·
  `restitution`: bounciness 0-1 (default 0.8) · `isStatic`: boolean
- `velocity`: `{"x": n, "y": n}` OR `{"magnitude": n, "angle": n}`
- `appliedForce`: a constant force in NEWTONS, same two forms. Use this for a
  push, never `acceleration`, when the lesson is about forces.
- `showVectors`: array of arrow kinds, e.g.
  `["velocity", "force-friction", "force-applied", "force-net"]`
- `seatOn`: see below

## `bench` — a flat surface

A bench is the flat static slab GIST builds for you: a lab bench, table,
counter, shelf, ledge, platform, lane or track. Give the object a `bench`
block and do NOT give it `width`, `height`, `svg` or `isStatic` — all of those
are derived, and authoring them is an error.

```
{ "id": "bench_a", "x": 0, "y": 0, "friction": 0,
  "bench": { "y": 12, "from": 2, "to": 18, "thickness": 0.4 } }
```

- `bench.y` (REQUIRED) is the height of the bench's TOP SURFACE above the
  ground — the number the physics uses (lane height, fall height). The slab
  hangs BELOW it. Do not add half a thickness yourself.
- `bench.from` / `bench.to` are the left and right x of the slab. Omit BOTH for
  a bench spanning the full scene width; omit one for that end to sit at the
  scene edge. Give both when the lesson needs a visible EDGE (a table edge a
  marble rolls off).
- `bench.thickness` is optional and defaults to 1.5% of the scene width.
- `friction` and `restitution` on the object are the surface's. Default µ is 0.
- The object's own `x` and `y` are DERIVED — author both as `0` placeholders.

## `seatOn` — rest an object exactly on a surface

`"seatOn": "<id>"`, where `<id>` is a bench's id or the literal `"ground"`.
GIST computes the object's `y` so it sits exactly flush on that surface.
Author `"y": 0` as a placeholder and set only `x`.

```
{ "id": "cart_a", "x": 4, "y": 0, "seatOn": "bench_a",
  "width": 1.6, "height": 0.8, "svg": "dynamics_cart",
  "mass": 2, "friction": 0, "velocity": { "x": 2 } }
```

- A rider's `x` is clamped into its bench's `[from, to]`.
- NEVER compute a rider's `y` yourself. That is exactly what `seatOn` is for.

## Friction pairs — easy to get wrong

Contact friction between two bodies is the MAXIMUM of their two values, not the
average. So a truly frictionless lane needs `"friction": 0` on BOTH the bench
and the rider — a rider left at the default 0.1 on a µ 0 bench still slides at
µ 0.1. Set the intended µ on both halves of every contact pair you care about.

## `controls[]`

```
{"type":"slider","label":"Push on Cart A","targetObj":"cart_a",
 "property":"appliedForce.x","min":0,"max":10,"step":0.5,"defaultValue":0}
{"type":"toggle","label":"Freeze","targetObj":"cart_a",
 "property":"isStatic","defaultValue":false}
```
Writable property paths include `velocity.x`, `velocity.y`, `position.x`,
`position.y`, `acceleration.x`, `acceleration.y`, `appliedForce.x`,
`appliedForce.y`, `mass`.

A slider's `defaultValue` must match the value the object is actually authored
with. If a slider drives `appliedForce.x` with `defaultValue: 0`, give that
object `"appliedForce": {"x": 0, "y": 0}` explicitly.

## `outputs[]`

```
[{"title":"Cart A","values":[
  {"label":"Speed","targetObj":"cart_a","property":"velocity.x","unit":"m/s"},
  {"label":"Net force","targetObj":"cart_a","property":"force-net.magnitude","unit":"N"}]}]
```
Readable-only paths also include `force-net.magnitude`, `force-friction.x`,
`force-applied.x`, `force-gravity.y`, `force-normal.y`. Never put a `force-*`
path on a slider — they are read-only.

## `graphs[]`

```
[{"type":"line","title":"Speed vs time","yAxisRange":{"min":0,"max":4},
  "yAxisLabel":"Velocity (m/s)",
  "lines":[{"label":"Cart A","color":"#2563eb",
            "targetObj":"cart_a","property":"velocity.x"}]}]
```

## Allowed `svg` names

dynamics_cart, marble, soccer_ball, baseball, basketball, football, tennis_ball,
golf_ball, bowling_ball, cue_ball, cannonball, billiard_ball_1 ... billiard_ball_15,
box, crate, brick_block, wooden_block, stone_block, concrete_block, sandstone_block,
cobblestone_block, ice_block, rubber_block, foam_block, glass_block, oak_plank,
park_bench_side, milk_carton, balloon.

Use only these exact names. Anything else falls back to a plain rectangle.

## Your task

Build a simulation that tests the Aristotelian intuition that a moving object
needs a continuous push to keep moving, against Newton's first law.

- A scene about 40 m wide, floor only (`["bottom"]`), Earth gravity, metres,
  degrees, rapier. Pick `pixelsPerUnit` so the scene really is ~40 m wide, and
  keep everything within the resulting height.
- THREE benches at three clearly different heights, stacked as parallel lanes,
  with three different surfaces: one truly frictionless, one nearly smooth
  (µ 0.02), one rough (µ 0.5).
- The MIDDLE bench must have explicit `from` and `to` that do NOT span the whole
  scene, so it has two visible ends. The other two span the full width.
- One `dynamics_cart` seated on each bench, all three at the SAME x near the
  left, each 2 kg and each starting at 2 m/s to the right.
- Apply the friction-pair rule so the frictionless lane really is frictionless.
- A push slider per cart on `appliedForce.x`, 0 to 10 N, default 0.
- Friction, applied and net force arrows on each cart.
- Outputs per cart: speed and net force magnitude.
- One line graph with all three carts' `velocity.x`, y-axis 0 to 4.

Output the JSON only, pretty-printed and comment-free.

=== COPY TO HERE ===

---

## Run log

### v1 · free ChatGPT session · 2026-12-02 (Bill)

**Verdict: valid JSON, loadable, and correct on every `bench` / `seatOn`
mechanic. One pedagogical defect, caused by this file's own wording.**

What the model got RIGHT, unaided — it had never seen `bench` before:

- Clean parse; all five top-level sections present; `title` + `objects` so the
  `CreateSimulation` paste path accepts it.
- `pixelsPerUnit: 20` → a real 40 × 30 m scene, every lane inside it.
- **Expands through the seam with ZERO diagnostics** (6 objects → 6).
- `bench.y` read correctly as the TOP surface: lane tops land at exactly
  24.000 / 16.000 / 8.000, slabs hanging below. No half-thickness arithmetic.
- `x: 0, y: 0` placeholders on benches; riders author only `x` and let `seatOn`
  derive `y` (24.4 / 16.4 / 8.4 = top + half of the 0.8 cart height). It did
  NOT try to compute rider y itself — the single most important thing to get
  right, and the reason `bench` exists.
- Middle lane given an explicit finite span (`from: 4, to: 36` → w 32) while the
  other two defaulted to full width. Both idioms used correctly in one file.
- **The µ-max contact-pair rule applied correctly**: µ set on BOTH halves of
  every pair (0/0, 0.02/0.02, 0.5/0.5), so the frictionless lane really is
  frictionless. This was the gotcha most likely to be missed.
- `appliedForce: {x: 0, y: 0}` authored explicitly to match each slider's
  `defaultValue: 0`.

What it got WRONG — and it is **our** wording, not the model's reasoning:

1. **The balance point is unreachable.** It chose `mass: 2` with µ 0.5, so
   F_friction = µmg = **9.8 N**, but used `step: 0.5` on a 0–10 N slider — so the
   slider can only express 9.5 or 10.0. The central exercise ("find the push that
   holds the cart at constant speed") cannot be performed. Same on the µ 0.02
   lane: 0.392 N against a 0.5 step. **Root cause: the `controls[]` example in the
   spec above literally shows `"step":0.5`, and the task says "0 to 10 N" — the
   model copied both faithfully.** The shipped B23 exhibit avoids this with
   mass 1 and step 0.1 (4.9 N, exactly reachable).
   → **Candidate spec fix:** state that when a slider drives a force against
   friction, its `step` must divide µ·m·g, or have the task name the mass and
   step. NOT yet applied — the wording is the experiment.
2. **Graph axis clips.** `yAxisRange.max: 4` with up to 10 N on 2 kg
   (a = 5 m/s²) runs off the top within a second of pushing.
3. **No `velocity` arrow.** With zero applied force the frictionless cart's
   whole FBD is zero, so it renders as a bare sprite — correct physics, poor
   picture. Worth asking for `velocity` alongside the force arrows.

**For BN-C:** the `bench` / `seatOn` / µ-pair teaching text above is validated —
a model with no prior exposure produced correct geometry from it on the first
try. That is reusable as prompt wording. The failure was entirely in the
*worked example's* numbers, which is a separate lesson: an example's literal
values propagate into output as strongly as its structure.

**Corrected copy used for the BN-B drive:** `step` 0.1 on all three sliders,
graph max 8, `velocity` prepended to each cart's `showVectors`. Re-validated
through the seam: still zero diagnostics, 9.8 N now reachable.

### v1 defects reported from the drive (Bill, 2026-12-02) — spec AMENDED

1. **Parse error on an unrecognized `/`.** The raw ChatGPT reply would not
   `JSON.parse` — almost certainly a `//` comment inside the JSON, which is the
   single most common way an LLM breaks config JSON. (The copy validated above
   had been hand-cleaned, which is why it parsed.)
   → **AMENDED:** the output-format section now forbids comments explicitly,
   plus arithmetic expressions, trailing commas, single quotes and units inside
   numbers.
2. **Output arrived as one long single line.** Unreadable and un-editable.
   → **AMENDED:** the spec now requires pretty-printed, 2-space-indented,
   multi-line output, and explicitly permits a ```json fence since the paste
   path strips it.

Still OUTSTANDING, not yet amended: the `step: 0.5` worked example that caused
the unreachable-balance defect above. Left alone deliberately pending Bill's
call, since changing the wording is the experiment.
