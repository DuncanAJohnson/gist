# Assessment of three repair proposals from the SkoleGPT drive

Written 2026-12-11 by the GIST session, for Bill. It answers Part 2 of
`../Handoff_Prompt_for_gist_2026-12-11_skolegpt_drive_fixes.md`.

**Status, rewritten 2026-12-12.** The record of what was built is
`GIST_LLM_Context_and_Prompting.md` 3.11 to 3.13; this file is the assessment
as written on 2026-12-11, before any of it was built.

| Proposal | Outcome |
|---|---|
| A: seating chip with an on/off button | The information is shipped, as lines in the information box on every sim. The on/off button is not decided. |
| B: gravity indicator and button | The indicator is shipped: in the information box, and drawn on the canvas top right. The button is not decided. |
| C: the slider is the visible truth | Shipped: the slider is the starting setting from first load, a disagreeing slider is reported, and the Tweak JSON panel says so. |
| Remix side of R7 | Not built as assessed. What shipped is broader: the box's facts go to the remix model as notes, confirmed by Bill on #1639. |

All of it is in commit `6ff381c`, deployed 2026-12-12.

Source: VM drive `2026-12-12-skolegpt` (32 generations, 7 remixes, on live
`b427842`), report at `../../VM_Agent_Testing_of_Gist/2026-12-12-skolegpt/`.

How far to trust this: every statement about what the code does today was read
from the code on 2026-12-11. None of the proposals was prototyped or driven, so
the sizes are estimates and the "what breaks" lists are predictions.

## Summary

| Proposal | Recommendation | Rough size | Sims it helps (of 32) |
|---|---|---|---|
| C, half 1: draw objects at their slider values before Play | Build first | 20 to 40 lines, one file | 4 "drop a ball" sims, plus any sim with a position or velocity slider |
| C, half 2: tell JSON authors a slider overrides the object | Build as a bus message plus one line in Tweak JSON | about 30 lines, two files | no sim directly; it explains R7 |
| B: gravity indicator | Build the indicator; treat the button as a second step | 20 lines for the indicator, about 40 more for the button | 5 sims where the model chose `gravity: 0` unasked |
| A: seating box with an on/off button | Build as a chip on the selected object, not a hover box, after C half 1 | 80 to 120 lines, two or three files | 2 B19 sims |

Suggested order: C half 1, then the two diagnostics (C half 2 and the VM's
O13), then the gravity indicator, then the seating chip, then the gravity
button.

One thing to weigh against all of this: the beta notice (cross-repo open item
3) is still not built, and it covers every one of these faults with a
sentence. I would not let any of A, B or C delay it.

## Proposal C: make the slider's value the visible truth

### What the code does today

Bill asked whether this is "items later in the JSON override earlier ones".
**It is not.** A slider overrides the object's value for its property wherever
either sits in the file. Since `b427842` the order of two controls on one
property does not matter either.

When the override happens depends on the kind of property:

| Moment | Slider on a body property (`position.y`, `velocity.x`, `friction`, …) | Slider on `ramp.*` or `bench.*` |
|---|---|---|
| First load | **Not applied.** The body is built from the object's own values. | Applied. The slider default goes into the expansion that builds the scene. |
| Play | Applied | Already in the scene |
| Reset | Applied | Already in the scene |
| After a rebuild (a ramp or bench slider moved, or an object edited) | Applied | Already in the scene |

So the VM's O1 is exactly the first row: on first load the ball is drawn from
`y: 0` with `seatOn: "ground"`, the slider reads 5, and Play moves it to 5. After
one Play and Reset the picture agrees with the slider from then on. First load
is the odd one out.

R7 is the right-hand column: a `ramp.angle` slider default beats the ramp
object's own angle from the first load, so a remix that edits only the object
changes nothing the teacher can see.

### Half 1: draw the object where it will be at t = 0

**Recommendation: build it.** It removes the one moment when the picture and
the run disagree, and it gives the teacher a rule that is true everywhere: the
slider is the starting setting.

What it takes: run the same control pass the post-rebuild step already runs
(`applyControlWrites` with `skipBoolean`, then recapture the initial snapshot)
once, when the bodies first exist. The pass and the snapshot recapture are
already written. The new part is the trigger: the bodies do not exist on the
first render (the engine and the sprite library load first), so the pass needs
a "bodies are ready" moment. I have not located one to reuse; that is the
uncertainty in the estimate of 20 to 40 lines in `JsonSimulation.tsx`.

What I expect, and what could go wrong:

- **Seated objects with a `position.y` slider.** The slider wins and the ball
  is drawn at the slider height, which is what Play does today. This is the
  wanted result for all four "drop a ball" sims.
- **The initial snapshot.** It must be recaptured after the pass, or Reset
  would restore the pre-slider pose. The post-rebuild step already does this
  in the right order.
- **Dragging an object.** A drag already updates the matching slider ("drag
  wins, slider follows"), so the two should stay in step. Worth one drive.
- **Tweak JSON in place.** That path re-seeds the slider values from the new
  config, so it needs the same pass afterwards, or the first-load mismatch
  comes back after every JSON edit.
- **`isStatic` toggles** stay out of the pass, as they do after a rebuild.

What it does not fix: R7 (the ramp slider already wins at load; the fault
there is in what the remix edited) and the B19 sims (they have no slider).

### Half 2: tell anyone writing JSON

Who would see each option:

| Where | Who sees it |
|---|---|
| A diagnostics-bus message when a slider's default and the object's value disagree | The VM (it reads the console) and a developer. Not a teacher: the badge is dev-only. |
| A sentence in the Tweak JSON panel | Anyone who opens the panel, which is the audience that needs it |
| The teacher page `/docs/facing` | Teachers, but that page is not to grow without Bill |

**Recommendation: the first two.** The bus message (`slider-overrides:<id>.<property>`,
about 20 lines in the seam's checks) makes the VM's next drive report the
mismatch by itself. The Tweak JSON sentence is a few lines: "A slider on a
property overrides the value written on the object."

The message must not fire for the common, harmless case of a seated object
with a `position.y` slider and the `y: 0` placeholder, or it will fire on
every "drop a ball" sim.

### The remix instructions

The mechanism is certain from the code, but the evidence is one remix (R7).
Under the rule against prompt edits for one-offs, this is a proposed edit to
hold, not one to author.

There is a structural alternative that needs no prompt change: when a remix
changes an object property that a slider drives and leaves the slider's
default alone, the assemble step moves the slider default to the new value.
That is Modal code and needs a deploy. I would file it as proposed and wait
for a second specimen.

## Proposal B: show the gravity setting, with a button to change it

### What the code does today

- Gravity is one number in the config, `environment.gravity`, default 9.8, in
  the sim's own length unit.
- The `Environment` component hands it to the engine whenever it changes. No
  rebuild is needed to change gravity.
- **Gravity is not in the frame-cache key.** The key lists control values,
  duration, engine, timestep, air resistance, solver settings and applied
  forces. A gravity button must add gravity to the key (one line), or a
  replay after the change would show the old run (invariant #13).

### The indicator

**Recommendation: build it.** It is the cheap half and the one that answers
the fault: in 5 of 32 sims the model chose zero gravity and nothing on screen
said so.

- **Wording:** "Gravity: 9.8 m/s²" or "Gravity: off (0 m/s²)", in the sim's
  unit. Plain text in the neutral colour of the other panels, with no warning
  colour or icon, so that a top-down sim like B18 reads as information.
- **Placement:** beside the scale readout under the Controls panel, where
  the other facts about the scene already sit. **Changed by Bill on
  2026-12-12 after seeing it:** it is now drawn on the canvas, in the upper
  right of the play area and under the objects, so a teacher or student sees it.
- **Size:** about 20 lines.

### The button

**Recommendation: second step, and only together with the seating chip.**

- **What "on" restores:** the authored value if it was not zero; otherwise
  9.8 m/s² converted into the sim's unit (980 in a cm sim).
- **What happens to a zero-gravity scene.** I checked #1603: its carts sit at
  `y: 15` with no `seatOn`, above a floor. With gravity on they fall 15 m, hit
  the floor at the default bounce of 0.8 and tumble. The collision lesson is
  gone. So the button alone does not repair that sim; the carts also need
  seating, which is Proposal A used in the other direction.
- **Is there a fault to repair?** In the zero-gravity cart sims the collision
  itself runs correctly. The fault is that the teacher is not told. That is
  why I rank the indicator above the button.
- **Saved or session only:** a config edit, marked as an unsaved change like
  a drag. A teacher who repairs a sim will want to keep the repair.
- **Size:** about 40 lines: the button, the config edit, the cache key.

## Proposal A: a seating box with a button to turn seating off

### What the code does today

- `seatOn: "ground"` is applied at the seam on every expansion. It replaces
  the object's `y` whatever was authored, which is how #1620's `y: 33` was
  lost.
- Because the seat is re-derived each time, a seated object that is dragged
  is put back on its surface. (Read from the code and its comments; not
  driven for this assessment.) So today a teacher cannot lift a seated ball
  by hand.
- Hovering an object shows a small hint, and shift-click pins the info boxes.
  Neither exists on a touch screen, which has no hover and no shift key.
- Clicking an object in edit mode selects it and allows a drag.

### Does it work, and where does the object go?

The proposal works for a mouse user. Two problems:

- **Where the object goes.** In #1604 and in specimen `15-B19-a` both objects
  are authored at `y: 0`, the placeholder. Turning the seat off and falling
  back to the authored `y` would half-bury them. Only #1620 has a real height
  to restore.
- **Touch.** A hover box cannot be reached on a tablet.

### What I would build instead

A small chip on the **selected** object (click or tap), not on hover:

- It reads "Seated on ground" (or the surface's name) with a **Release**
  button, or "Not seated" with a **Seat on ground** button.
- **Release** removes `seatOn` and writes the object's current seated position
  as its own `y`. The object stays exactly where it is and can then be
  dragged, so nothing is ever buried. If the authored `y` was clearly above
  the ground, as in #1620, release could offer that height instead.
- **Seat on ground** is the reverse, and is what makes the gravity button
  usable on the cart sims.
- A **More** button opens the existing info boxes, as Bill proposed.
- It is a config edit, marked unsaved, through the same path as a drag.

Size: 80 to 120 lines across the edit overlay, a small chip component and one
commit function. It needs one check I have not made: that selecting an object
works by tap on a touch screen.

Simpler still, and worth considering first: let a drag release the seat. A
teacher who drags a seated ball upward plainly wants it in the air. That is
perhaps 20 lines and no new interface, but nothing tells the teacher it is
possible, so it repairs the fault without disclosing it.

### The VM's suggestions (O13)

- **A diagnostic when seating moves an object far from its authored height:**
  yes. About 10 lines in `seatRiders`. It reaches the console, so the next VM
  drive reports it.
- **Skipping the seat when the authored `y` is clearly above the ground:** I
  would not. It would rescue #1620 only (one sim of 32), and it makes the
  seat's behaviour depend on a threshold a JSON author cannot see. The chip's
  "offer the authored height" does the same job with the teacher in control.

## How the proposals interact

- **C half 1 removes most of the need for A.** All four "drop a ball" sims
  have a `position.y` slider. Once the ball is drawn at the slider height,
  the mistaken seat no longer shows. A is then needed only for sims with no
  slider: the two B19 sims.
- **B's button depends on A.** Turning gravity on in a scene built for zero
  gravity needs "Seat on ground" to give a usable result.
- **A's Release and B's button are the same kind of change:** an in-place
  config edit, marked unsaved. They should share one path.
- **The two diagnostics cost little and pay back at the next drive,** because
  the VM reads the console.
