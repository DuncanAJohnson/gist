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
| 4. No simulation database; simulations save in the browser | Part A, steps "browser saves" and "MVP trim"; Part B2 |
| 5. Site changes A to E (OpenAI option, library, Publish and Feedback, Import Experimental Data, docs) | Part A, step "MVP trim"; Part B1 |

## Part A. Automated: `npm run check`

Run it before every deploy and every handoff. It ends with one line,
`CHECK PASSED: 9 of 9 steps` or `CHECK FAILED`.

| Step | What it proves |
|---|---|
| fixtures parse | All 27 built-in simulation files match the schema, the eight demo simulations included |
| facing seam | 86 checks on which way sprites and their colliders face |
| toggle writes, control safety net | 32 and 114 checks on what sliders and switches write |
| browser saves | 29 checks on saving, opening, listing and deleting, including a full browser store |
| collider hash | No collision shape changed at any size (`4ad1febd88b95b23`) |
| type check, production build | The code compiles and the site builds |
| MVP trim | 26 checks on the built site and the source: nothing of the removed features is left, the two docs pages are byte-for-byte what they were on `bill_dev`, Debug Mode is still there, the demo set's files and addresses exist, and the build reads its endpoints from the page (`window.GIST_CONFIG`) |

### The browser smoke drive (optional, 2 minutes)

`scripts/mvp/browser_smoke.mjs` drives the built site in a headless Chrome.
Its first lines say how to start it. It needs Chrome and nothing else.

- Home, the top bar, the two docs pages, "Page not found", Danish labels.
- Paste JSON, open the saved simulation, reload, list, delete, and check
  that a number is not reused.
- `?simdebug=1`: the debug panel and what is in it.
- All 30 built-in simulations (the 22 and the eight demo ones): each opens,
  Play is pressed, and no page error is thrown.
- With `live` added, against the WordPress plugin: one generation and one
  remix through SkoleGPT.

What Part A cannot see: whether a simulation looks right and behaves like
the physics it shows. That is Part B.

## Part B. By hand

Open the app on a WordPress site with the GIST and SkoleGPT proxy plugins
active, at `https://<site>/gist/` (see the README). Every address below is
relative to that, e.g. `/simulation/demo-1611` is
`https://<site>/gist/simulation/demo-1611`. Use a window at least 1024 px
wide. (`npm run dev` shows the site without the AI: enough for B1, B2 by
pasting JSON, and the built-in simulations.)

### B1. What is and is not on the site (5 minutes)

- [ ] Top bar: title with the Beta tag, Create New Simulation, Docs, DA / EN. No "Simulation Library".
- [ ] Home: the prompt box, then "My simulations". No "Top Endorsed This Week".
- [ ] Under the prompt box there is no "AI Provider" menu. Same in Create New Simulation and in Remix.
- [ ] On a simulation: Remix is the only button at the top right. No Publish, no heart, no Give Feedback.
- [ ] Beside the canvas there is no "Import Experimental Data" button.
- [ ] Docs shows two cards: "Authoring sim JSON" and "Teachers: facing, engines, containers, seating". Both open.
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

### B3. The demo set (25 minutes)

This is the M4 demo set, draft 2, with this branch's addresses. A generation
takes about 20 seconds. Write what happened beside any box you cannot tick.

**Two finished simulations (no model)**

- [ ] `/simulation/bowling-ball-and-feather`. Air is on when it opens. Play: they land apart, at 0.63 s and about 1.3 s. Switch air off, play: together at 0.63 s.
- [ ] `/simulation/marble-off-table`. Play: the marble lands in the cup. Set the speed to 4.4 m/s, slide the cup to 14.9 m, play: it lands in the cup.

**Three prompts.** Type each exactly. Do the "before Play" step.

- [ ] "A box sliding down a ramp. Let me change the angle of the ramp." Before Play, set Duration to 4 seconds. The box slides down and stays in view.
- [ ] "Throw a ball at an angle and let me change the speed and the angle." Before Play, set Duration to 3.5 seconds. At 20 m/s and 45 degrees the ball lands 40.5 m away. If nothing moves, the sliders started at 0.
- [ ] "Two carts crash into each other. Show their speeds before and after." Pause right after the crash and read the speeds. The carts spinning afterwards is the known fault (9 of 10 runs), not a new one.
- [ ] One of the three again in Danish: "En kasse glider ned ad en rampe. Lad mig ændre rampens vinkel."

**The falling lesson**

- [ ] Follow `/docs/facing#falling`, steps 1 to 5, doing only what it says. Every number on the page matches.

**The eight saved simulations.** On the old site these were numbered
records. Here they are built in. Each should open and play.

| Was | Address now | What it is |
|---|---|---|
| #1611 | `/simulation/demo-1611` | Ramp, English. The box stops in view. |
| #1649 | `/simulation/demo-1649` | Ramp, Danish. The box leaves the picture. |
| #1650 | `/simulation/demo-1650` | Throw, English. |
| #1651 | `/simulation/demo-1651` | Throw, Danish prompt. It came out in English. |
| #1733 | `/simulation/demo-1733` | Collision, English. Gravity on, carts on the floor, no spin. |
| #1646 | `/simulation/demo-1646` | Collision, Danish. Right numbers; the carts spin. |
| #1710 | `/simulation/demo-1710` | Falling lesson after step 3. |
| #1711 | `/simulation/demo-1711` | Falling lesson after step 5, with four sliders. |

- [ ] All eight open and play as described.
- [ ] Remix one of them. It saves as a new numbered simulation.

### B4. The other built-in simulations (not started)

The branch still has 22 built-in simulations at fixed addresses. Two are in
the demo set. The other 20 are test scenes of mixed quality, and nothing on
the site links to them. Bill's decision: a VM test drive goes through all 22,
and each is then fixed or removed.

They can be driven on the live `bill_dev` site today, because the files are
identical there. The addresses, each after `/simulation/`:

`two-boxes`, `toss-ball`, `ball-into-cup-drop`, `ball-into-cup-arc`,
`projectile-launch-polar`, `projectile-velocity-components`,
`freefall-with-drag`, `bowling-ball-and-feather`, `monkey-and-apple`,
`ramp-slide`, `friction-toggle`, `applied-force-1d`, `applied-force-2d`,
`ramp-energy`, `polar-authored-velocity`, `cup-catch`, `box-catch`,
`wagon-stop`, `aristotle-benches`, `marble-off-table`, `off-canvas-demo`,
`facing-ramps`.

## Results

| Date | What | Result |
|---|---|---|
| 2026-12-15 | Part A, `npm run check` | CHECK PASSED: 9 of 9 steps, collider hash `4ad1febd88b95b23` |
| 2026-12-15 | Part A, browser smoke drive, local build | 56 passed, 0 failed. All 30 built-in simulations opened and played with no page error. |
| 2026-12-15 | Part A, browser smoke drive, `live` | 7 passed, 0 failed. The ramp prompt gave "Box on an Incline" in 19 s; the remix "Make the box twice as heavy." saved as #2 in 9 s. |
| 2026-12-16 | Part A, `npm run check`, as the WordPress plugin | CHECK PASSED: 9 of 9 steps, collider hash `4ad1febd88b95b23` |
| 2026-12-16 | Part A, browser smoke drive under the plugin (`GIST_URL=https://codeskolegpt.exe.xyz/gist`) | 56 passed, 0 failed |
| 2026-12-16 | Part A, browser smoke drive, `live`, under the plugin | 7 passed, 0 failed. The ramp prompt gave a simulation in 16 s; the remix saved as #2 in 4 s. |
| | Part B1 | Not run by a person. The smoke drive covers every line of it except the Remix and Create dialogs having no AI menu, which it checks on Home only. |
| | Part B2 | Not run by a person. The smoke drive covers save, reload, list, remix and delete; not "Save now" after dragging, and not a private window. |
| | Part B3 | Not run. The smoke drive only shows that the ten simulations open and play. |
| | Part B4 | Not started |

## Known and accepted on this branch

- **No person has driven this branch in a browser yet.** A script has (see
  Results). Part B is still to do, B3 above all.
- **Pasting JSON used to save two simulations.** The Create dialog saved the
  pasted simulation and then its caller saved it again. On the old site
  nobody saw the second copy; here it would be a second entry in the list.
  Fixed on this branch (`CreateSimulation.tsx`); `bill_dev` still does it.
- **A saved simulation lives in one browser.** Its address does not open on
  another computer. There is no export yet.
- **Every edit saves a new simulation**, as it did on the old site, so the
  list grows quickly while someone is dragging objects. When the browser's
  store is full the site says so and asks the teacher to delete some.
- **The "Authoring sim JSON" page is kept as written** apart from two
  sentences about where simulations are saved, so it still has five links to
  docs pages that are gone (they show "Page not found") and points at
  `Local_Sim_Workflow.md`. The teacher guide
  says "the library has a hand-made version of this lesson" above a link that
  still works.
- **The eight demo simulations were measured on the old site before the
  box, car and cart collision shapes changed on 2026-12-15.** Here they run
  on today's shapes. #1611, #1646 and #1733 use those sprites.
- **The Danish text for the new strings** (My simulations, Delete, the
  storage messages, Page not found) is a model's draft, like the beta
  strings.
- **The site is the WordPress plugin.** Its AI runs on the WordPress site,
  through the SkoleGPT proxy plugin. Saved simulations are kept per site
  address: the same browser sees different lists on two WordPress sites.
