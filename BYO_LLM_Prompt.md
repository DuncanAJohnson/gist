# BYO-LLM prompt — v4 (2026-12-13; v3 2026-12-04; v2 2026-12-03; v1 2026-12-02)

**v4 (2026-12-13) asks one question: is it the small model, or is it our
prompt?** On SkoleGPT (Gemma), every dropped-object sim of the last two VM
drives started its objects seated on the floor (`seatOn: "ground"`, B19 4 of 4)
and at a large scale (a 4 to 5 m ball or hammer in a 60 m scene). Bill's own
run of the task below on SkoleGPT, sim #1669, did both: hammer 5 m wide,
feather 2 by 4 m, both `seatOn: "ground"` with `y: 0`, scene about 67 m wide,
air on, and no air switch. v4 gives a strong model the same ask with the same
rules, to see which of those habits follow the rules and which follow the
model.

For that comparison to mean anything, the three rules under test are ported
here from the production prompt (`modal_functions/gist_instructions.py`) close
to word for word, not rewritten in this file's own voice:

1. **The scene-scale rule** (SKELETON stage: the action's time budget, the
   free-fall table, the clamp to 10 to 80 units). Production derives
   `pixelsPerUnit` from a `scene_dimension` the model picks; here the model
   writes `pixelsPerUnit` itself, so one sentence converts.
2. **The floor-seating paragraph** (FILL OBJECTS: "RESTING ON THE FLOOR").
3. **The air-resistance fields** (`environment.airResistance`,
   `dragCoefficient`, `referenceArea`, and the `force-drag` / `force-gravity`
   arrows and paths), which this file did not have at all.

Also added: `hammer`, `feather` and `parachute` to the sprite list. The task is
swapped to Bill's ask, verbatim as stored on #1669, typo included; the v3 task
is archived below.

**What v4 cannot tell you.** This is one prompt in one pass; production runs
six staged calls, each seeing only its own slice of the rules and the schema.
A strong model that avoids a habit here shows the wording CAN be read
correctly; it does not show the staged pipeline would have done the same. And
a control aimed at `environment` (the air switch the small model invents) is
deliberately not described here either, as in production: watch whether the
model invents one.

**What to record in the run log:** the scene width and the objects' sizes;
whether either object has `seatOn`, and its `y`; whether air starts on, and
whether there is any way on the page to turn it off; whether pressing Play
shows anything fall.

---

*The v3 header follows, unchanged.*


**What this is.** A single self-contained prompt a teacher pastes into *their own*
chat session (free ChatGPT, Claude, a school-provided model) to get valid GIST
simulation JSON back. It exists because of the **November 2026 decision (Bill,
Duncan, Ethan) to TEST a GIST that is not wired to any LLM** — SkoleGPT, OpenAI or
otherwise. The user brings their own model. This is an experiment, not a ratified
pivot.

**Status: v3, amended 2026-12-04 for the ramp half of the drag⇄slider fix.** v1
was written 2026-12-02
to drive the `bench` BN-B gate and RAN — see the run log at the bottom, and keep
recording what a model gets wrong rather than quietly patching this file,
because those failures are the evidence.

**v3 adds the `ramp` vocabulary and swaps the task to an incline lesson.** The
2026-12-04 fix that makes a dragged shape handle write its new geometry back
into its own slider covers BOTH surface families, but only the bench half has
been driven. The ramp half is the riskier one: a ramp slider value has to be
RE-DERIVED from the dragged triangle rather than read back from a stored param,
and the ramp params carry a companion rule that `bench` does not. v2 could not
express any of that — the word "ramp" did not appear in this file once. So v3
adds a `ramp` section, extends `seatOn` to the incline form (which derives an
ANGLE as well as a y), documents the four `ramp.*` slider paths with their
companion rule, adds `friction` plus the polar `velocity.magnitude` form to the
property paths (speed on a slope is not `velocity.x`), and asks for the classic
tilt-until-slip board.

**Still deliberately NOT amended in v3**, for the same clean-experiment reason:
the `step: 0.5` worked example, the graph-axis-range wording, and the PROPOSED
"check the extreme slider combinations" rule — that last one now has two
instances behind it and is waiting on Bill, so watch for a third here, since a
tilt slider and a roughness slider both move the same breakaway angle.

**v2 added four things v1 could not express**, and swapped the task section to
the marble-off-the-table projectile lab (archived below, since v3 swaps it
again):

1. **Diorama scale.** v1 carried no sizing rule at all; the Aristotle task hid
   that by specifying every number itself. A teacher-voice ask does not, and a
   real 1 m table with a real 0.015 m marble is two invisible specks in a 20 m
   scene.
2. **`bench.y` / `bench.from` / `bench.to` sliders** (R6 BN-D, built
   2026-12-03) — the capability this drive exists to exercise. As with `bench`
   itself at BN-B, whatever wording makes a cold model emit these correctly is a
   draft of the deployed prompt's wording, so this text and
   `gist_instructions.py`'s new Bench-dimension-sliders bullet were written
   together and should be compared after the run.
3. **`container`** — the cup the marble lands in. There is no open-cup sprite in
   the whitelist, so without this section the lab's "check your prediction" half
   is unbuildable.
4. **The `components: true` arrow form** — the projectile view (sideways part
   constant, vertical part growing) is this lesson's whole point.

**Deliberately NOT amended**, so the experiment stays clean: the `step: 0.5`
worked example that caused v1's unreachable-balance defect (Bill's hold — the
wording IS the experiment), and the graph-axis-range defect. Both are recorded
in the run log; watch whether the axis clips again here, since a 12 m table
drops the marble hard enough to need roughly -16 m/s of headroom.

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
reusable spec; the task section is whichever scene the current drive needs, and
every retired one is archived in the run log beside its findings. v1 built the
B23 lane stack, v2 the marble-off-the-table projectile lab, v3 the
tilt-until-slip incline.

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
- **Size objects for the DIORAMA, not the real world.** This is a teaching
  picture, not a scale model: pick sizes so the largest object is roughly 10% of
  the smaller scene dimension and the smallest stays about 4%. A real marble is
  0.015 m and a real table is 1 m tall — in a 20 m scene both are invisible
  specks. Emit a table several metres tall and a marble a few tens of
  centimetres across instead. The physics stays correct because gravity and the
  equations do not care how big the scene is.
- **Set the scene's scale from the action's time budget, NOT from how big the
  real-world situation is.** The goal is for the main event (drop, throw,
  collision, push) to resolve in 2 to 6 seconds: long enough for students to
  read what is happening, short enough to stay engaging. Pick a target action
  time `t` (lean toward 2 to 3 s for short snappy events such as collisions and
  brief drops, 4 to 6 s for slower events such as a parachute or a
  terminal-velocity demo), then compute the action span from the dominant
  motion:
  - Free fall from rest (height): span ≈ 0.5 · g · t². So t = 2 s gives 20 m;
    t = 3 s gives 44 m; t = 4 s gives 78 m.
  - Vertical toss upward (height): span ≈ v0² / (2·g).
  - Horizontal projectile (width): span ≈ v0 · t.
  - Collision or 1D push (width): span ≈ 2 · v_avg · t.

  Add 20% padding (size = span × 1.2), then clamp to between 10 and 80 units:
  below 10 the objects become absurdly large, above 80 they shrink until they
  cannot be read. Most well-tuned scenes come out between 20 and 60 units. Then
  set `pixelsPerUnit` so the scene has that size: 800 / size if the action runs
  along the width, 600 / size if it runs along the height.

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
- `airResistance`: `{ "enabled": true, "airDensity": 1.225 }`. Include the
  block ONLY when the request is about air resistance, drag, terminal velocity,
  parachutes, falling objects with air, or any scenario where air's effect on
  motion is the lesson. Otherwise OMIT the field entirely (it defaults to
  disabled). Set `airDensity` to 1.225 for Earth at sea level; 0 for vacuum;
  0.020 for Mars; 67 for Venus. When you include the block, set
  `dragCoefficient` (and optionally `referenceArea`) on each object, below.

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
- `dragCoefficient`, `referenceArea`: air-resistance fields, only relevant when
  `environment.airResistance` is included. They tune how much drag each object
  feels. When omitted, both default to shape-based values that produce visible
  drag in canvas-scale drops.
  - `dragCoefficient` (Cd, no unit): defaults to 0.47 for circles (sphere),
    1.05 for rectangles (cube broadside), 1.0 for polygons. Override with 1.5
    for parachutes, feathers and other high-drag objects, 1.28 for flat plates,
    0.04 for streamlined shapes. Set `"dragCoefficient": 0` to opt this object
    OUT of air resistance entirely, which is useful when you want one object to
    free-fall as a reference while another experiences drag.
  - `referenceArea` (m²): defaults to the object's bounding-box `width` (a
    stand-in for projected frontal area in vertical-motion sims, treating the
    2D world as a slice 1 m deep). Override only when the object travels mostly
    horizontally, or when its shape implies a different frontal area.
- `showVectors`: array of arrow kinds, e.g.
  `["velocity", "force-friction", "force-applied", "force-net"]`. An entry may
  instead be an object asking for that vector's COMPONENTS —
  `{"kind": "velocity", "components": true}` draws the horizontal and vertical
  parts as two separate arrows instead of one resultant. That is the canonical
  projectile-motion view (horizontal part constant, vertical part growing), and
  listing both forms — `["velocity", {"kind": "velocity", "components": true}]`
  — shows the resultant AND its parts together. The force kinds are
  `"force-net"`, `"force-applied"`, `"force-friction"`, `"force-normal"`,
  `"force-drag"` (air resistance) and `"force-gravity"`: the pieces of a
  free-body diagram. Author the ones the lesson names; a falling object with
  air resistance wants `["force-gravity", "force-drag", "force-net"]`
- `seatOn`: see below

## `ramp` — an inclined plane

A ramp is the static right triangle GIST builds for you: an incline, a slope, a
hill, a tilted board. Give the object a `ramp` block and do NOT give it `width`,
`height`, `svg` or `isStatic` — all of those are derived, and authoring them is
an error.

```
{ "id": "board", "x": 2.6, "y": 0, "friction": 0.4,
  "ramp": { "angle": 15, "slopeLength": 5, "highSide": "left" } }
```

- Give **exactly TWO** of `angle`, `rise`, `run`, `slopeLength` and let GIST
  derive the rest. Three over-determines the triangle; one is not enough.
  - `angle` — measured up from the horizontal, in the environment's `angleUnit`
    (degrees by default). Teaching range 5–80°, most often 20–40°.
  - `rise` — the incline's vertical height. This is the `h` in `mgh`, so it is
    the right second parameter for energy or "released from height h".
  - `run` — the horizontal base length.
  - `slopeLength` — the distance along the sloping surface: the `d` in
    slide-distance problems, and the one that means "a board of fixed length".
- **Which two you pick is a teaching decision, not a formatting one**, because a
  slider on one of them holds the OTHER authored one fixed. See the ramp slider
  rules under `controls[]` before you choose.
- `highSide`: `"left"` (the default) puts the crest at the left, so a seated
  object slides toward +x. `"right"` mirrors the incline.
- The object's `x` places the triangle; its `y` is DERIVED, because a ramp always
  sits on the floor — author `"y": 0` as a placeholder. `environment.walls` MUST
  include `"bottom"`.
- Ramp `friction` defaults to 0. For a friction lesson set the intended µ on the
  ramp AND on the object sliding on it (see the pair rule below). A block slides
  when µ < tan(angle) and holds when µ > tan(angle); that breakaway angle is the
  entire content of a tilt-until-slip demo.
- Optional: `fill`, `stroke`.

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

`"seatOn": "<id>"`, where `<id>` is a bench's id, a ramp's id, or the literal
`"ground"` — three surfaces, one field. GIST computes the object's `y` so it
sits exactly flush on that surface. Author `"y": 0` as a placeholder and set
only `x`.

```
{ "id": "cart_a", "x": 4, "y": 0, "seatOn": "bench_a",
  "width": 1.6, "height": 0.8, "svg": "dynamics_cart",
  "mass": 2, "friction": 0, "velocity": { "x": 2 } }
```

- On a RAMP, `seatOn` derives the object's `angle` as well as its `y`, so it
  lies flush along the slope instead of balancing on a corner. OMIT `angle`
  entirely — do not try to match the incline yourself.

```
{ "id": "block", "x": 1.0, "y": 0, "seatOn": "board",
  "width": 0.5, "height": 0.5, "svg": "ice_block",
  "mass": 5, "friction": 0.4, "restitution": 0,
  "showVectors": ["velocity"] }
```

- **RESTING ON THE FLOOR: author `"seatOn": "ground"` with `"y": 0`.** `y` is
  the object's CENTER, so `"y": 0` on its own puts an object HALF BELOW THE
  FLOOR, and guessing `height/2` leaves it floating or sunk depending on the
  sprite. `"seatOn": "ground"` is the only way that is always right: GIST
  derives the resting y (and accounts for an authored `angle`, so a tilted box
  rests on its corner). Use it for anything that starts at rest on the ground:
  a crate, a sled, a cart, a box. Requires `environment.walls` to include
  `"bottom"`.
- A rider's `x` is clamped onto the surface it sits on — a bench's
  `[from, to]`, or the ramp's slope.
- It is a START POSE, not an attachment. Once the sim runs the object is free:
  it slides, rolls, or leaves the surface under ordinary physics.
- NEVER compute a rider's `y` yourself. That is exactly what `seatOn` is for.

## `container` — an open cup, bucket, box or cart that can CATCH something

GIST synthesizes open containers too, the same way it synthesizes benches: give
the object a `container` block and NO `width`, `height` or `svg`. There is no
open-cup sprite in the list below, so this is the ONLY way to make something a
falling body can land inside.

```
{ "id": "cup", "x": 12.9, "y": 0,
  "container": { "innerWidth": 1.4, "wallHeight": 1.0, "mode": "grounded" },
  "friction": 0.5, "restitution": 0.1 }
```

- `innerWidth` and `wallHeight` (both REQUIRED) are the inside width and the
  height of the side walls, in configured units.
- `mode`: `"grounded"` (the default) rests the container on the floor and
  DERIVES its `y` — author `"y": 0` and set only `x`. `"free"` makes it a loose
  body that can be carried.
- Optional: `wallThickness`, `floorThickness`, `walls` (`"both"`, `"left"` or
  `"right"`), `fill`, `stroke`.
- A container's rim height matters physically: a body dropping into it falls to
  the RIM, not all the way to the floor.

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
`appliedForce.y`, `mass`, `friction`, `restitution`.

Every vector also has a POLAR pair: `velocity.magnitude` / `velocity.angle`, and
the same for `acceleration` and `appliedForce`. `velocity.magnitude` is SPEED
whatever the direction, which is the readout you want whenever the motion is not
along an axis — anything on a slope. A `.magnitude` slider changes speed while
keeping the direction; an `.angle` slider rotates the vector while keeping the
speed.

**Sliders that change the SCENE, not a body.** A slider may also drive a
bench's own geometry — `"bench.y"`, `"bench.from"`, `"bench.to"` — with the
bench object as its `targetObj`. The bench is rebuilt live and anything seated
on it re-seats onto the new surface, so these are the right controls for "let
me raise the table" or "let me move the edge". The three are independent: a
slider on one leaves the others alone.

```
{"type":"slider","label":"Table height (m)","targetObj":"table",
 "property":"bench.y","min":2,"max":12,"step":0.1,"defaultValue":6}
```

Rules: the `defaultValue` must equal the value authored in the bench block;
keep a `bench.y` slider's `min` above 0 (a bench at y = 0 is just the ground);
and keep an end slider's range clear of the bench's other end AND of any
rider's `x`, or the span and the rider get clamped. `bench.thickness` is NOT
controllable.

**A slider may drive a RAMP's geometry the same way** — `"ramp.angle"`,
`"ramp.rise"`, `"ramp.run"`, `"ramp.slopeLength"` — with the ramp object as its
`targetObj`. The incline rebuilds live and anything seated on it re-seats flush
at the new angle.

```
{"type":"slider","label":"Ramp angle (°)","targetObj":"board",
 "property":"ramp.angle","min":5,"max":45,"step":0.5,"defaultValue":15}
```

Unlike the three bench paths, the ramp paths are NOT independent: the triangle
needs two numbers, so when a slider overrides one param, the OTHER param you
authored is what stays fixed. That is how you choose what the lesson holds
constant:

- author `{"angle": …, "slopeLength": …}` and an `angle` slider tilts a board of
  FIXED LENGTH — the real-desk behaviour, and the classic tilt-until-slip demo;
- author `{"angle": …, "rise": …}` and an `angle` slider tilts at a FIXED
  HEIGHT, so the board gets shorter as it steepens;
- author `{"run": …, "rise": …}` and those two are the sliders you can drive.

Pick the pair that makes your slider mean what you want it to mean.

A slider's `defaultValue` must match the value the object is actually authored
with. If a slider drives `appliedForce.x` with `defaultValue: 0`, give that
object `"appliedForce": {"x": 0, "y": 0}` explicitly.

## `outputs[]`

```
[{"title":"Cart A","values":[
  {"label":"Speed","targetObj":"cart_a","property":"velocity.x","unit":"m/s"},
  {"label":"Net force","targetObj":"cart_a","property":"force-net.magnitude","unit":"N"}]}]
```
Everything writable is readable too, `velocity.magnitude` included. Readable-ONLY
paths add `force-net.magnitude`, `force-friction.x`,
`force-applied.x`, `force-gravity.y`, `force-normal.y`, `force-drag.y`. Never
put a `force-*` path on a slider — they are read-only. Plotting
`force-gravity.y` against `force-drag.y` is the terminal-velocity graph: the two
converge to equal and opposite exactly as `velocity.y` flattens.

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
park_bench_side, milk_carton, balloon, arrow, hammer, feather, parachute.

Use only these exact names. Anything else falls back to a plain rectangle.

## Your task

My students are learning about air resistance.  I need a simulation that compares the effect of air resistsance on objects with different mass.  How about a hammer and feather?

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

### v2 · free ChatGPT session · 2026-12-03 (Bill) — static + seam audit; drive PENDING

**Verdict: every MECHANIC correct, including the two capabilities the model had
never seen (`bench.*` sliders, `container`). Zero seam diagnostics at every
slider extreme. The defects are all in how the slider RANGES relate to each
other — the same shape as v1's defect, which makes it a pattern rather than an
incident.**

Scene: `pixelsPerUnit` 32 → 25 × 18.75 m. Table `bench.y` 9, span [1, 10],
thickness 0.45. Marble 0.65 m at x = 3, µ 0 both halves, v = 4 m/s. Cup a
grounded `container` (innerWidth 1.5, wallHeight 1.1) at x = 13.

**Right, unaided:**

- **Both bench sliders, correct paths, correct `targetObj`** — pointed at the
  BENCH object, not at the marble. That was the likeliest thing to go wrong,
  because every other slider in the spec targets a moving body; it is the
  evidence that BN-D's wording works cold.
- `defaultValue` equals the authored bench param on both (9 and 10), per the
  spec's rule.
- Both end ranges are LEGAL by construction: `bench.y` min 4 never reaches
  `bench-at-ground`; `bench.to` min 8 against `from` 1 never collapses the span,
  and keeps the marble (x = 3) on it, so no `seat-off-span` either. Verified by
  expanding at all six extremes — **diags [none]** every time.
- `container` with `mode: "grounded"`, `y: 0`, and optional thickness/colours.
- Friction pair rule: µ 0 on BOTH table and marble.
- The `components: true` arrow form (v2's new clause).
- **Diorama scale landed** — the v2 rule's first test: 9 m table, 0.65 m marble
  in an 18.75 m-tall scene (3.5%, essentially the 4% floor), not a 1 m table
  with an invisible marble.
- **The graph-axis defect did NOT recur.** It chose `yAxisRange.min: -15`, and
  the worst-case landing speed across the whole slider space is −14.52 m/s. It
  left headroom deliberately, unprompted, on a scene where v1 clipped.

**Wrong — and it is one fault, twice:** the ranges are each sensible ALONE and
inconsistent TOGETHER.

1. **The cup cannot reach the low end.** Cup slider min is 10 m, but speed 1 +
   table 4 + edge pulled back to 8 lands the marble at **8.75 m** — behind the
   cup's travel, so the lesson's "slide the cup to your prediction" cannot be
   performed there. The cup's min was chosen for the DEFAULT edge (10), not for
   the edge slider's minimum (8).
2. **Off-scene at the high end.** Edge 17 + speed 8 + table 12 lands at
   **28.85 m in a 25 m scene** with no right wall — the marble is simply lost.
   (At the default speed, edge 17 lands at 22.03 m and is fine, so it takes the
   extremes of two sliders at once.)
3. Minor: an output labelled "Horizontal displacement from start" is bound to
   `position.x`, which is ABSOLUTE x — it reads 3 at t = 0, not 0.
4. Minor: `showVectors` carries only the components entry, so there is no
   resultant arrow. Faithful to the teacher's ask as written; worth knowing.
5. Minor: marble `restitution` 0.2 makes it bounce in the cup instead of
   settling.

**The pattern worth acting on (second instance, so no longer a singleton).**
v1 chose `step` in isolation from µmg and made the balance point unreachable;
v2 chose each slider's range in isolation and made the landing point
unreachable at one end and off-scene at the other. Both times the model
authored each control correctly on its own terms and never checked the controls
AGAINST EACH OTHER. Candidate spec/prompt rule, **PROPOSED, not applied**: when
more than one slider moves the same outcome, check the EXTREME COMBINATIONS —
every reachable result must stay inside the scene and inside the travel of any
slider meant to meet it. Per the no-prompt-edits-for-singletons stance this
needs Bill's ratification before it goes into `gist_instructions.py`; it now has
two independent instances behind it.

**NEXT: the drive itself (Bill).** Nothing above blocks it — the sliders are
mechanically clean across their whole range, so this JSON is a fair BN-D
subject as-authored. While driving, know that the cup is short of the landing
point at the very bottom of the ranges and that max-speed + max-edge + max-height
throws the marble off the right side.

### v3 · free ChatGPT session · 2026-12-04 (Bill) — RAN; masking prediction CONFIRMED

Written for the ramp half of the drag⇄slider fix (ramps re-derive a slider
value from the dragged triangle; benches read a stored param back). Nothing has
been pasted into a model yet — this entry exists so the predictions are on the
record BEFORE the run, which is the only way they count.

**What this task is designed to catch:**

1. **The companion rule.** The ask says "keep the board the same length while it
   tilts", which has exactly one correct encoding: author `{angle, slopeLength}`
   so the `angle` slider's fixed companion is the length. Authoring
   `{angle, rise}` instead yields a board that shortens as it steepens — a
   plausible-looking sim that contradicts the stated lesson. This is the first
   capability in this file where the model must choose between two legal
   authorings on PHYSICS grounds, not formatting ones.
2. **The friction-slider masking trap.** A roughness slider on the block while
   the ramp also carries a non-zero µ does nothing below the ramp's value,
   because contact friction is the MAX of the pair — so the slipping angle would
   not move over the bottom of the slider's range. The correct authoring is µ 0
   on the ramp with the slider on the block. GIST already detects this
   (`checkFrictionSliderMasking`), so the amber ⚠ Diagnostics badge is part of
   the observation: CHECK THE BUS before trusting the picture.
3. **A third instance for the extreme-combinations rule**, if the tilt range and
   the roughness range leave a corner where the block can never be made to slip
   (or never made to hold). Still PROPOSED, still unapplied, now with a third
   chance to earn ratification.
4. **The drive itself:** drag a ramp shape handle and confirm the angle slider
   follows the drag instead of springing back, then drag the ramp sideways and
   confirm no slider resets. That is the untested path in the 2026-12-04 fix.

**RESULT — the drive ran the same day.**

**Prediction 2 hit, verbatim.** The model authored the board at µ 0.45 and put
the roughness slider on the BLOCK over [0.05, 0.8] — both halves of the contact
carrying friction, exactly as the spec's own pair rule invites. The slider is
therefore inert from 0.05 to 0.45: more than half its travel, on the one control
the lesson is about. `checkFrictionSliderMasking` caught it and named the dead
range and the fix. **This is the third instance of the same authoring failure
shape** (v1 `step` vs µmg, v2 ranges vs each other, v3 slider vs the other half
of its contact pair): each control is correct ALONE and wrong against something
else in the scene. The PROPOSED extreme-combinations rule now has three
instances; still unapplied, still Bill's call.

**The ramp drag⇄slider fix PASSED its drive** (Bill): "I really like the grab
and drag out the ramp shape. The slider value followed nicely! I could make the
general shape by dragging the shape handles and then refine with the slider."
That closes the last untested path in the 2026-12-04 coherence fix, and it
names a workflow worth keeping: **drag for the gesture, slider for the
precision.**

**Finding that became a build.** ⇧-clicking the block showed the block's µ
alone — the contact µ needed a second, undiscoverable gesture. The ⇧-click box
now resolves the declared `seatOn` partner on ONE click and shows the pair.
See `Notes_on_Applied_Forces_Refactor.md` → Findings 2026-12-04.

**Still unchecked** (needs the JSON, which lives in Supabase, not the repo):
prediction 1, whether the model authored `{angle, slopeLength}` so the board
keeps its length as it tilts, or `{angle, rise}` and quietly shortens it.

### v3-spec · sim #1529 · 2026-12-04 (Bill) — the OFF-CANVAS run; the new check's first real subject

**Ad-hoc task, not a spec change.** Bill appended a one-off ask to the v3 spec
rather than swapping the task section, so the spec is unchanged by this run:

> generate 6 random objects that start either off the left side of the
> simulation world or off the right side. All six objects converge and collide
> in the middle when the simulation is run.
> Output the JSON only, pretty-printed and comment-free.

Run the same day the off-canvas diagnostic was built, and it immediately did
something the fixture could not: **it produced a scene where off-canvas is the
AUTHOR'S INTENT.** Scene 25 × 18.75 m (ppu 32), `walls: []`, gravity 0.

**1. 🟢 The model got the hard part right, and the check fires on all six.**
Every object is entirely outside the scene at t = 0 — and every one has inward
velocity, arriving in **0.27–0.43 s** (measured through `findOffCanvasObjects`
plus gap ÷ inward speed):

| object | AABB x | past the edge | v inward | arrives |
|---|---|---|---|---|
| object_1 | −3.6 … −2.4 | 2.4 left | 8 | 0.30 s |
| object_3 | −4.5 … −3.5 | 3.5 left | 9 | 0.39 s |
| object_5 | −3.65 … −2.35 | 2.35 left | 7 | 0.34 s |
| object_2 | 27.3 … 28.7 | 2.3 right | 7 | 0.33 s |
| object_4 | 28.45 … 29.55 | 3.45 right | 8 | 0.43 s |
| object_6 | 27.4 … 28.6 | 2.4 right | 9 | 0.27 s |

**This falsifies the premise both the parked entry and the build were written
on** ("a body with no visible pixels is almost never intended"). Entering the
scene from off-stage is a legitimate idiom. **Bill's call: LEAVE THE WARNING AS
BUILT** — the scale of the sim world versus the scale of our view into it "has
been and will continue to be a topic of discussion", the current warning is
fine, and we are dev-users-only. So the warning is useful INPUT to that
discussion rather than noise, and the teacher-register framing is premature.
The entering/stranded discriminator is recorded in
[Notes_on_Ramps_and_Tracks_Refactor.md](Notes_on_Ramps_and_Tracks_Refactor.md)
→ Findings 2026-12-04 (off-canvas) so it is cheap to implement if that
discussion ever asks for it.

**2. 🟡 FOURTH instance of "every control correct alone, wrong against the
others".** `yAxisRange.max` is 16, but the 6 kg `object_5` (+7 m/s) striking the
0.8 kg `object_6` (−9 m/s) at the pair's combined restitution (MAX rule → 0.9)
sends object_6 out at **17.82 m/s** — the graph clips on the most dramatic event
in the sim. Register is now: v1 `step` vs µmg · v2 ranges vs each other · v3
friction slider vs its contact pair · **#1529 graph range vs a collision it
authored itself**. Still PROPOSED, still unapplied, still Bill's call.

**3. 🟡 The two slider labels are inverted.** "Left-moving object speed" targets
`object_1`, which starts at the left and moves **right** (`velocity.x: +8`,
range 1→15); "Right-moving object speed" targets `object_2`, which moves
**left** (−7, range −15→−1). Read naturally each label names the other object's
behaviour. Note also that only 2 of the 6 objects got sliders while all 6 got
outputs and graph lines.

**4. 🟢 Free confirmation of yesterday's regression fix.** Both sliders are the
CARTESIAN `velocity.x` form, which was a silent no-op from 2026-08-14 to
2026-12-03 (`Notes_on_Applied_Forces_Refactor.md` → Findings 2026-12-03). This
sim would have rendered two dead sliders a day earlier.

**5. 🟢 All five sprite names** (`basketball`, `bowling_ball`, `soccer_ball`,
`baseball`, `tennis_ball`) are `approved` in the manifest — no rectangle
fallbacks.

### v4 · ChatGPT (chatgpt.com, incognito window, not signed in) · 2026-12-13 (Bill) — RAN, sim #1673

Bill pasted the v4 prompt and the JSON into GIST: #1673. His verdict: "It's
OK." Read from the saved JSON afterwards; the motion was not timed.

The baseline is SkoleGPT's answer to the same ask through GIST's own pipeline,
sim #1669 (2026-12-13).

| Question | SkoleGPT, #1669 | ChatGPT with v4, #1673 |
|---|---|---|
| Scene width, and object sizes | 67 m; hammer 5 by 5 m, feather 2 by 4 m | 59 m (`pixelsPerUnit: 13.6364`, a 44 m height: the 3 s free-fall row of the scale rule); hammer 1.4 by 2 m, feather 0.9 by 2 m |
| `seatOn` on the dropped objects, and their `y` | both `"ground"`, `y: 0` | none; both at `y: 16` |
| Does anything fall on Play? | no | yes |
| Air on at the start? A way to switch it? | on; none | on; none |
| A control aimed at `environment`? | no (B19 runs: yes, 2 of 2) | no |
| Controls | "Release Objects" toggle on the hammer's `isStatic`; two mass sliders | two mass sliders; two `dragCoefficient` sliders |

What this run says:

- **Seating is not forced by the wording.** With the production floor-seating
  paragraph in front of it, word for word, a stronger model did not seat the
  dropped objects. One run.
- **The large scale IS the wording.** 44 m high is the scale rule's own
  "t = 3 s gives 44 m" row. The objects are smaller than SkoleGPT's because
  this file's sizing bullet says 4% to 10% of the smaller dimension and the
  model went to the low end. Bill, 2026-12-13: the "fine if it pops on canvas"
  wording was deliberate (an exaggerated size is acceptable when the physics
  still makes sense); it may be tuned before the MVP, not now.
- **A new silent no-op to check:** the two `dragCoefficient` sliders.
  `dragCoefficient` is not in this file's list of writable paths, and the
  runtime reads drag from a value fixed when the body is created, so these
  sliders probably move and change nothing. Not driven.
- Still open, as the header says: one pass here against six staged calls in
  production.

### v3 task, archived (the ask that produced the v3 runs above)

v4 swapped the task section for the air-resistance ask.

```
I teach introductory high-school physics and I want a simulation for the
tilt-until-it-slips friction demo.

A block sits on a board. The board starts shallow enough that the block just
stays put. I tilt the board up, bit by bit, in front of the class, and at some
angle the block lets go and slides down. Here is what I want my students to be
able to do with it:

- Tilt the board while we watch, and find the angle where the block first starts
  to slide. Finding that angle IS the measurement — it is how you get a
  coefficient of friction out of a protractor.
- Keep the board the same length while it tilts, so steepness is the only thing
  changing. I do this with a real board on a real desk and the board does not
  grow.
- Change how rough the contact between the block and the board is, so they can
  see the slipping angle move when the friction changes and nothing else does.
- See an arrow for the block's velocity while it slides, and a graph of its
  speed against time, so they can see it speeds up steadily once it goes
  instead of sliding at some fixed speed.
- Read the block's speed as a number too.

Earth gravity, meters, degrees, and a floor for the board to stand on. Please
size it so the whole board and the block are clearly visible on screen at once,
with the block starting near the top of the slope and room for it to slide all
the way down.

Output the JSON only, pretty-printed and comment-free.
```

### v2 task, archived (the ask that produced the v2 run above)

Kept for the same reason as v1's: v3 swapped the task section for the
tilt-until-slip incline, and the v2 findings are only re-derivable against the
ask that produced them.

> I teach introductory high-school physics and I want a simulation for the classic
> "marble rolls off the table" problem.
>
> A marble rolls along the top of a table at a steady speed, runs off the edge,
> and falls to the floor. Here is what I want my students to be able to do with
> it:
>
> - Predict where it will land before they run it. Put a cup on the floor they can
>   slide along to their prediction, so they can check whether they got it right.
> - Change how fast the marble is rolling.
> - Raise and lower the table while we talk, and move the table's edge too — the
>   whole point of the lesson is that where it lands depends on how far it falls
>   and on where it leaves the table, and I want to be able to change each of
>   those one at a time in front of the class.
> - See the marble's velocity broken into its sideways and up-down parts, so they
>   can see for themselves that the sideways part never changes once the marble is
>   in the air, and that only the up-down part grows.
> - A graph of those two parts against time.
>
> The table top should be slippery enough that the marble does not slow down while
> it is still on the table. Earth gravity, meters, a floor for the cup to stand
> on, and please size everything so it is all clearly visible on screen at once,
> with room for the marble to fly past the edge and land.
>
> Output the JSON only, pretty-printed and comment-free.

The two range defects above are both about this ask's three independent "change
it in front of the class" knobs — speed, table height and edge position — which
is what made the extreme COMBINATIONS reachable in the first place.

### v1 task, archived (the ask that produced the run above)

Kept because v2 swapped the task section for the marble lab, and the findings
above are only re-derivable against the ask that produced them:

> Build a simulation that tests the Aristotelian intuition that a moving object
> needs a continuous push to keep moving, against Newton's first law.
> — scene ~40 m wide, floor only, Earth gravity, metres, degrees, rapier,
> `pixelsPerUnit` chosen to match; THREE benches at three clearly different
> heights as parallel lanes, surfaces frictionless / µ 0.02 / µ 0.5; the MIDDLE
> bench with explicit `from`/`to` that do NOT span the scene (two visible ends),
> the other two full width; one `dynamics_cart` seated on each at the SAME x
> near the left, 2 kg, starting at 2 m/s right; the friction-pair rule applied;
> a push slider per cart on `appliedForce.x`, 0 to 10 N, default 0; friction,
> applied and net force arrows on each; outputs per cart of speed and net force
> magnitude; one line graph of all three carts' `velocity.x`, y-axis 0 to 4.

Note the `0 to 10 N` phrasing plus the spec's `"step":0.5` example: together they
are what produced the unreachable balance point.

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
