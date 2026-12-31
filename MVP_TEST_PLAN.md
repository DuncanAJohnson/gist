# MVP branch: test and check plan

Branch `mvp_handoff`, cut from `bill_dev` at `b9bc403` on 2026-12-15.

This plan has two halves. Part A is automated: a 15-second gate, and a
2-minute browser drive that a script does. Part B is driven by hand in a
browser and takes about 40 minutes. The branch is ready to hand over when
Part A passes and every box in Part B is ticked or has a note beside it.

## The five goals and what checks each

| Goal | Checked by |
|---|---|
| 1. A test and check plan exists | This file, and `npm run check` |
| 2. The MVP works: the demo set runs | Part A (the files and addresses exist) and Part B3 (someone runs it) |
| 3. Development notes and instruments removed; Debug Mode and the diagnostics bus kept | Part A, step "MVP trim"; Part B1 |
| 4. No Supabase library; simulations save in the browser | Part A, steps "browser saves" and "MVP trim"; Part B2 |
| 5. Site changes A to E (OpenAI option, library, Publish and Feedback, Import Experimental Data, docs) | Part A, step "MVP trim"; Part B1 |

## Part A. Automated: `npm run check`

Run it before every deploy and every handoff. It ends with one line,
`CHECK PASSED: 10 of 10 steps` or `CHECK FAILED`.

| Step | What it proves |
|---|---|
| fixtures parse | All 21 built-in simulation files match the schema, the eight demo simulations included |
| facing seam | 86 checks on which way sprites and their colliders face |
| toggle writes, control safety net | 32 and 114 checks on what sliders and switches write |
| browser saves | 31 checks on saving, opening, listing and deleting, including a browser store that fills up at any moment |
| collider hash | No collision shape changed at any size (`6b3f864f94d10ad1`) |
| type check, production build | The code compiles and the site builds |
| MVP trim | 30 checks on the built site and the source: nothing of the removed features is left, the teacher guide is what it was on `bill_dev` plus one sentence and a shorter section on containers, the developer page is gone, the only other docs pages are "Where things start", the three of the JSON guide for teachers and the pictures page, Debug Mode is still there, the demo set's files and addresses exist, and the build contains the two Modal addresses |

The trim check fails if the site was built without `.env.local`. That is
deliberate: the build itself does not fail when an address is missing.

### The browser smoke drive (optional, 2 minutes)

`scripts/mvp/browser_smoke.mjs` drives the built site in a headless Chrome.
Its first lines say how to start it. It needs Chrome and nothing else.

- Home, the top bar, the docs pages, "Page not found", Danish labels.
- Paste JSON, open the saved simulation, reload, list, delete, and check
  that a number is not reused.
- `?simdebug=1`: the debug panel and what is in it.
- All 23 built-in simulations (the 15 and the eight demo ones): each opens,
  Play is pressed, and no page error is thrown.
- With `live` added: one generation and one remix through SkoleGPT.

What Part A cannot see: whether a simulation looks right and behaves like
the physics it shows. That is Part B.

## Part B. By hand

Start the site with `npm run dev` and open the address it prints (normally
`http://localhost:5173`). Use a window at least 1024 px wide. On a 1280 x 800
screen set the browser zoom to 80%: at 100% the floor and half the graph are
below the bottom of the window.

### B1. What is and is not on the site (5 minutes)

- [ ] Top bar: title with the Beta tag, Create New Simulation, Docs, DA / EN. No "Simulation Library".
- [ ] Home: the prompt box, then "My simulations". No "Top Endorsed This Week".
- [ ] Home, in a browser that is new to the site: "New to GIST? Start here" is above the heading and opens the Welcome page. It is still there when you come back. Press "All set": it goes, and stays gone after a reload.
- [ ] Under the prompt box there is no "AI Provider" menu. Same in Create New Simulation and in Remix.
- [ ] On a simulation: Export, Edit JSON and Remix are the only buttons at the top right. No Publish, no heart, no Give Feedback.
- [ ] Edit JSON opens a panel on the left, titled "Edit simulation JSON", with the simulation's text. Cancel closes it and nothing is saved.
- [ ] On a laptop, open a simulation with a graph: the whole graph is on the page, with no sideways scroll.
- [ ] Beside the canvas there is no "Import Experimental Data" button.
- [ ] Docs shows eight cards: "Welcome to GIST", "Tour of the simulation window", the teacher guide, "Where things start", the three pages of the JSON guide for teachers ("Read a simulation", "Change one thing", "When it does not work"), and "Pictures and collision shapes". All open. No developer page.
- [ ] On "Welcome to GIST", follow the five steps with your own simulation, from typing the prompt to the Remix. Each step says what you see.
- [ ] On "Tour of the simulation window", press Next through all ten stops. Each time the right part of the picture is lit up and in view. Pressing a number on the picture goes to that stop.
- [ ] On "Where things start", do the four things under "Try these four". Each does what it says. Then type a mistake in the block: the line under it says what is wrong and the simulation does not change.
- [ ] On "Pictures and collision shapes", pressing a name in the list shows that picture with its collision shape in red over it. After a name is pressed, the up and down arrow keys move to the name above or below and show it. Typing in "Find a picture" shortens the list. "Copy the name" copies the name.
- [ ] On "Read a simulation", pointing at a numbered part of the drawing lights up the matching lines of text, and the other way round.
- [ ] Add `?simdebug=1` to a simulation's address: the debug panel appears beside the canvas. Opened, it has the engine menu, Show colliders, and Tweak Simulation JSON.
- [ ] `/library` and `/docs/physics-stack` show "Page not found", not a blank page.

### B2. Saving in the browser (10 minutes)

- [ ] Generate any simulation. Its title ends in a number, such as "- #1".
- [ ] Go to Home. It is at the top of "My simulations".
- [ ] Reload the page. It is still listed, and it opens.
- [ ] Remix it. The new one has the next number and says "Remixed from Simulation 1" in the list.
- [ ] Drag an object, then press "Save now". Another number, another entry.
- [ ] Delete one from the list. It asks first. Its old address then says it is not saved in this browser.
- [ ] Open the site in a private window. "My simulations" is empty there.
- [ ] Open a simulation and press Export. A file named after the simulation is in your downloads.
- [ ] In the private window (or on another computer), press Import beside "My simulations" and choose that file. The same simulation opens and is in the list there. Play it: the readouts match the original.
- [ ] Choose some other file, such as a picture. It says why it cannot be used, and nothing is added to the list.

### B3. The demo set (25 minutes)

This is the M4 demo set, draft 2, with this branch's addresses. A generation
takes about 20 seconds. Write what happened beside any box you cannot tick.

**Two finished simulations (no model)**

- [ ] `/simulation/bowling-ball-and-feather`. Air is on when it opens. Play: they land apart, at 0.63 s and about 1.3 s. Switch air off, play: together at 0.63 s.
- [ ] `/simulation/marble-off-table`. Play: the marble lands in the cup. Set the speed to 4.4 m/s, slide the cup to 14.9 m, play: it lands in the cup.

**Three prompts.** Type each exactly. Do the "before Play" step.

- [ ] "A box sliding down a ramp. Let me change the angle of the ramp." Before Play, set Duration to 4 seconds. The box slides down and stays in view.
- [ ] "Throw a ball at an angle and let me change the speed and the angle." Before Play, set Duration to 3.5 seconds. At 20 m/s and 45 degrees the ball lands at about 2.9 s, 40.5 m from where it started. The position readout counts from the left wall, so subtract the ball's starting x (5 m in `demo-1650`). If nothing moves, the sliders started at 0.
- [ ] "Two carts crash into each other. Show their speeds before and after." Pause right after the crash and read the speeds. They read 2 to 5% too high, because a new simulation runs on Rapier; choose Planck in the Debug Mode engine menu for exact speeds. The carts turn slowly afterwards (6 to 10 degrees a second in two runs). That is the known fault; they tumbled on the old cart shape.
- [ ] One of the three again in Danish: "En kasse glider ned ad en rampe. Lad mig ændre rampens vinkel."

**The falling lesson**

- [ ] Follow `/docs/facing#falling`, steps 1 to 5, doing only what it says. Every number on the page matches.

**The eight saved simulations.** On the live site these were numbers in the
database. Here they are built in. Each should open and play.

| Was | Address now | What it is |
|---|---|---|
| #1611 | `/simulation/demo-1611` | Ramp, English. The box slides down, tips over on the floor and stops at the right edge of the picture at about 8 s. |
| #1649 | `/simulation/demo-1649` | Ramp, Danish. The box leaves the picture. |
| #1650 | `/simulation/demo-1650` | Throw, English. |
| #1651 | `/simulation/demo-1651` | Throw, Danish prompt. It came out in English. |
| #1733 | `/simulation/demo-1733` | Collision, English. Gravity on, carts on the floor. Runs on Planck: 5.00 m/s each after the crash, no spin. On Rapier it reads 5.41. |
| #1646 | `/simulation/demo-1646` | Collision, Danish. Runs on Planck: -3.50 and 8.50 m/s after the crash, no spin. On Rapier it reads -3.63 and 8.63 and the carts turn. |
| #1710 | `/simulation/demo-1710` | Falling lesson after step 3. |
| #1711 | `/simulation/demo-1711` | Falling lesson after step 5, with four sliders. |

- [ ] All eight open and play as described.
- [ ] Remix one of them. It saves as a new numbered simulation.

### B4. The other built-in simulations

The branch had 22 built-in simulations at fixed addresses, written as test
scenes during development. A VM test drive went through all 22 on 2026-12-18
(report folder `2026-12-16-mvp-builtin-sims`): keep 1, fix 11, remove 10.
Bill's decision: eight removed, eleven fixed as the report worded them.
`bill_dev` still has all 22.

Fourteen remain, and one was added on 2026-12-29 for the Welcome page. Each after `/simulation/`:

| Address | Title | Note |
|---|---|---|
| `bowling-ball-and-feather` | Bowling Ball and Feather Drop | Demo set. Unchanged. |
| `marble-off-table` | Marble Off the Table: Where Does It Land? | Demo set. Sliders and switches are locked from Play until ⟲; move the table's edge after ⟲. |
| `monkey-and-apple` | Monkey and the Apple | |
| `aristotle-benches` | Was Aristotle Right? Three Carts, Three Surfaces | A pushed cart leaves its bench after about 4 s. |
| `applied-force-2d` | Pulling a Crate at an Angle | |
| `ramp-slide` | Tilt Until It Slips: Measuring Friction | |
| `ramp-energy` | Ramp Energy: Height into Speed | |
| `cup-catch` | Catching a Ball in a Cup: Momentum | |
| `wagon-stop` | Wagon Stop: Inertia | |
| `projectile-velocity-components` | Projectile Motion: Horizontal and Vertical Speed | Now has a right wall and no bounce, so the ball stays in view. |
| `toss-ball` | Ball Thrown Straight Up | No floor: set Duration to 4 s. |
| `two-boxes` | Two Boxes Collide | Now on the floor, frictionless, on Planck. |
| `box-on-floor` | Sliding Friction | Added 2026-12-29, as SkoleGPT wrote it. The example on the Welcome page and in the tour; their screenshots and numbers are of this file. Fast with little friction, the box reaches the right wall. |
| `off-canvas-demo` | Off-Canvas Objects — The Diagnostic Fixture | Developer fixture. Only the developer page named it, and that page was removed on 2026-12-28, so nothing on this branch needs it now. |
| `facing-ramps` | Sprite Facing — Ramp Pair | Developer fixture, as above. |

The first six are the report's pick to show teachers. Nothing on the site
links to any of these except the teacher guide, which links to
`bowling-ball-and-feather`, and the Welcome page and the tour, which link to
`box-on-floor`.

Removed: `ball-into-cup-drop`, `ball-into-cup-arc`, `projectile-launch-polar`,
`polar-authored-velocity`, `freefall-with-drag`, `friction-toggle`,
`applied-force-1d`, `box-catch`.

## Results

| Date | What | Result |
|---|---|---|
| 2026-12-15 | Part A, `npm run check` | CHECK PASSED: 9 of 9 steps, collider hash `4ad1febd88b95b23` |
| 2026-12-15 | Part A, browser smoke drive, local build | 56 passed, 0 failed. All 30 built-in simulations opened and played with no page error. |
| 2026-12-15 | Part A, browser smoke drive, `live` | 7 passed, 0 failed. The ramp prompt gave "Box on an Incline" in 19 s; the remix "Make the box twice as heavy." saved as #2 in 9 s. |
| | Part B1 | Not run by a person. The smoke drive covers every line of it except the Remix and Create dialogs having no AI menu, which it checks on Home only. |
| | Part B2 | Not run by a person. The smoke drive covers save, reload, list, remix and delete; not "Save now" after dragging, and not a private window. |
| | Part B3 | Not run. The smoke drive only shows that the ten simulations open and play. |
| 2026-12-16 | VM drive on https://gistmvp.vercel.app (`ba68392`), 12 LLM runs | Ready to hand over, with changes. Parts B1 to B3 carried out by a test agent, not a person. The trim broke nothing: ten demo simulations gave the same data as on `bill_dev`; no request went to Supabase or OpenAI; no save damaged another. Six of six prompts usable; the falling lesson matched every number. |
| 2026-12-16 | After that drive | The two collisions set to Planck; a misleading full-storage message and a rare list fault fixed, with a check that fails without the fix; three lines of B3 corrected. |
| 2026-12-18 | VM drive of the 22 built-in simulations, no LLM runs | 22 of 22 opened and played; none differed from `bill_dev`. Keep 1, fix 11, remove 10. |
| 2026-12-18 | After that drive | Eight removed, eleven fixed (titles, descriptions, seven values), two developer fixtures kept for now. |
| 2026-12-23 | JSON guide for teachers, three pages (`/docs/json-read`, `/docs/json-change`, `/docs/json-help`) | Built. Every result the pages state was produced by a script on the built site (about 40 edits to "Ball Thrown Straight Up"). Not yet read or followed by a person. An Edit JSON button beside Remix opens the editor panel on every simulation, and the pages teach that button; Debug Mode's "Tweak Simulation JSON" opens the same panel. Two faults found on the way are described on the third page: a simulation saved without its `environment` part opens as a blank page, and a slider with a misspelled `property` stops the simulation from running. |
| 2026-12-23 | Pictures and collision shapes (`/docs/pictures`) | Built. It lists the 263 pictures of the manifest by the name to write after `"svg"`; pressing a name draws the picture with the manifest's collision shape over it, and says whether GIST ever flips it. A script on the built site checked that all 263 are listed, that every small picture loads, and eight pictures in detail. The gate passed (9 of 9) and the browser drive passed (56 of 56). Bill looked at it on 2026-12-28 and asked for the arrow keys to step through the list, which was added that day. Not yet checked: nobody has compared an outline here with how that object collides in a running simulation. |
| 2026-12-28 | Graph cards and grid labels | Fixed. The graphs' column now has a minimum width and the canvas gives way to it, graphs always stack in one column, and the grid's distance labels stay on its edge when the canvas is shown smaller. A script measured every built-in simulation and one with three graphs in windows of 1024 to 1920 pixels: 138 of 138 with nothing off the page and no panel over another. The live site before the fix: 4 of 46 at 1280 and 1440. Not checked: windows narrower than 1024, Safari, Firefox. |
| 2026-12-28 | Where things start (`/docs/where-things-start`) | Built. The first guide page with a live simulation: buttons, one object's JSON and the canvas change the same simulation, and nothing is saved. A script pressed, typed, dragged and played on the built site, once with the processor slowed six times. Not yet tried by a person, on a Chromebook, or in Safari. |
| 2026-12-28 | Where a cup, hoop or wagon starts | Changed. `seatOn` and `y` now decide it, as for every other object, and `isStatic` decides whether it stays. The container's own `mode` setting is no longer needed; older files that have it still work. A cup with a height and no `mode` now starts at that height instead of on the floor, a tilted cup rests on its corner, the amber box names the table a cup sits on, and a cup in the air with no friction of its own has 0.7 instead of 0.5. The AI's instructions still describe `mode`. |
| 2026-12-28 | Welcome to GIST (`/docs/welcome`) and the tour (`/docs/tour`) | Built. Both use real screenshots of one simulation, "Box on an Incline", taken by `scripts/mvp/guide_shots.mjs`, which also measures where the tour's ten numbers go. The acceleration the Welcome page tells a teacher to check (2.35 m/s²) is what the site shows and what the formula gives, and doubling the box's mass by hand leaves it the same. A script opened both pages at five window widths and pressed every stop. Not yet read by a person. The prompt and the Remix sentence were tried on the model on 2026-12-15, not again. |
| 2026-12-29 | The Welcome page's example | Changed (Bill): a box sliding across a floor to a stop, in place of the ramp. New built-in simulation `box-on-floor`, new screenshots on the Welcome page and the tour. The simulation is what SkoleGPT wrote for the prompt in the page's first picture, unedited. The prompt was tried three times: 3 of 3 opened in 18 to 21 seconds with a box that slides to a stop and working starting values for both sliders (15 m/s, friction 0.3; speed at 2.00 s 9.17 to 9.19 m/s, formula 9.12, before the seating change of 2026-12-30). The sliders were not moved. The page's Remix sentence, "Make the box twice as heavy.", was tried once from the example: it opened in 11 seconds and changed only the mass, 5 to 10 kg. |
| 2026-12-30 | Objects seated on a floor, a table or a ramp | Changed (Bill): the object's collision shape now touches the surface at the start. Until now its picture did, and where the shape is a little smaller the object began in the air (the Welcome page's box by 36 mm), fell for a moment without friction and bounced. Rapier also played that landing in two ways, so the same simulation gave 43.51 m or 43.40 m; the formula gives 43.27. Now 43.26 m and 9.12 m/s however the page is opened, also when the collision shapes load 3 seconds late. A script compared eight built-in simulations with seated objects before and after: five are the same, the two ramp demos start closer to the formula (#1611 reads 2.35 m/s after 1 s, was 2.41), and in `facing-ramps`, a developer fixture, the trucks tumble differently after the ramp. #1611's box used to stop at the right edge and now slides off. |
| 2026-12-30 | Welcome page, driven by the test agent on the live site (`6f2cafd`) | A new teacher can follow it, with changes. The prompt worked 3 of 3 times and the Remix 3 of 3 when the AI answered; it did not answer for a few minutes, 3 of 3 failed. 14 default plays gave 43.26 m every time. |
| 2026-12-30 | The changes from that drive | Welcome: how to reach 2 seconds, ask Remix for a readout that is missing (Bill's words; that request is not yet tried on SkoleGPT), the two prompts as text, the wall, Duration, checking the new mass, a complete amber picture. A link now opens a page at its top. When the AI does not answer, the site says so in plain words and keeps the typed request; the cause is in the browser console. Gate: 9 of 9 steps. Browser drive: 69 passed, 0 failed, with the failures faked in the page. |
| 2026-12-30 | Picture library updated (Bill) | 265 pictures, was 263: `ball` and `boot` are new, ten are redrawn (the box among them), and the eight colored bicycles have the new bicycle's collision shape. No name was removed. Each new shape was drawn over its picture and fits; `ant` and `fishing_boat` are plain rectangles. The box example, `two-boxes` and `monkey-and-apple` give the same numbers as before; #1611 is the same on the ramp and lands differently (its B4 row). Browser drive: 69 passed, 0 failed. The collider hash is new, and the Welcome and tour pictures show the new box. |
| 2026-12-30 | Asking Remix for a readout, and the AI not answering, driven by the test agent on the live site (`6720615`) | "Show the horizontal acceleration values." worked 3 of 3 times. Nothing was lost in 12 faked failures. Changed after it: plain messages when an answer is cut off and when Remix changes nothing, the request kept in the box both times, the words of steps 4 and 5 on the Welcome page, and the home page's heading (Bill; the Danish is a draft). Known and left: the page has no time limit if the server never replies; "5 meters above the floor" becomes the height of an object's middle. |
| 2026-12-30 | Home page: a link to the Welcome page, and the prompt box centred (Bill) | "New to GIST? Start here" shows until the teacher presses "All set"; then it is hidden in that browser until its data is cleared. The Danish is a draft. The Welcome page's first picture is retaken. Gate: 9 of 9 steps. Browser drive: 77 passed, 0 failed. |
| 2026-12-30 | Export and Import (M10) | Built, and driven by Bill the same day: a simulation exported to a real file and imported again works; copies with no `environment`, a missing comma and a missing value were each refused. Export, beside Edit JSON, saves the simulation as a file. Import, beside "My simulations", opens a file or pasted text as a new simulation; it replaces "Create from JSON". A file that would open as a blank page is refused with the reason, and nothing is saved; the rules come from opening 43 broken files in the built site. All 180 different simulations from the test drives and this branch are accepted. Gate: 10 of 10 steps (a new one checks simulation files). Edit JSON uses the same check before it saves (Bill). Browser drive: 88 passed, 0 failed, with the download caught in the page. |

## Known and accepted on this branch

- **No person has driven this branch in a browser yet.** A script and a
  test agent have (see Results).
- **Pasting JSON used to save two simulations.** The Create dialog saved the
  pasted simulation and then its caller saved it again. With a database
  nobody saw the second row; here it would be a second entry in the list.
  Fixed on this branch (`CreateSimulation.tsx`) and, since 2026-12-20, on
  `bill_dev` (`b6423cb`).
- **A saved simulation lives in one browser.** Its address does not open on
  another computer. To share it, press Export and send the file; the other
  teacher presses Import. The file holds the simulation as Edit JSON shows it:
  slider positions and the prompt it was made from are not in it.
- **Every edit saves a new simulation**, as it did with the database, so the
  list grows quickly while someone is dragging objects. When the browser's
  store is full the site says so and asks the teacher to delete some.
- **The teacher guide mentions a removed page.** It
  says "the library has a hand-made version of this lesson" above a link that
  still works.
- **Rapier, the default engine, gets the bounce between two flat-sided
  bodies wrong, by an amount set by their shape.** At bounciness 0.5 the
  cart shape bounces at 0.54, a 1 x 1 m block at 0.44 and a 2 x 3.75 m
  block at 0.36. Planck is exact. The carts joined this class when their
  collision shape became a rectangle on 2026-12-15. The two saved
  collisions are set to Planck; a new one from a prompt is not.
- **Unsaved changes are dropped without a warning** on Back, reload or any
  link. Press "Save now" first. `bill_dev` does the same.
- **The Danish text for the new strings** (My simulations, Delete, the
  storage messages, Page not found, the AI did not answer, the Welcome link, Export and Import) is a model's draft, like the beta
  strings.
- **`modal_functions/` is untouched.** It still contains the OpenAI path and
  the change-log function; the site no longer uses either. Nothing was
  deployed from this branch.
- **Embedding in WordPress may change where the browser keeps saved
  simulations**, for example if the app runs inside a frame on another
  address. Worth a test when the plugin is built.
