# scripts/controls

Headless checks of how control values reach a body. Like the other dossiers,
each script calls the shipped code through relative imports and prints numbers
meant to be read.

## toggle_check.ts

```bash
npx tsx scripts/controls/toggle_check.ts
```

Checks `resolveControlWrites` and `authoredControlValue` in
`src/lib/controlWrites.ts`: the one function that decides what every control
writes to a body.

**Baseline, 2026-12-11 (`b427842`): 32 passed, 0 failed.**

What it covers:
- a toggle alone on `friction` (authored 0.4: on gives 0.4, off gives 0);
- a toggle on a property the object does not author (the body default);
- a slider and a toggle on one property, in both array orders, including the
  slider dragged while the toggle is off;
- a slider alone and an `isStatic` toggle, both unchanged;
- a `velocity.x` toggle in a cm sim, to show the unit scale is applied once;
- `ramp.*` / `bench.*` controls produce no body write.

What it cannot see: anything in `JsonSimulation.tsx` itself (that Play, Reset,
the post-rebuild pass and live changes all call the function). That was checked
by driving `/simulation/friction-toggle` in a production build; the numbers are
in `GIST_LLM_Context_and_Prompting.md` 3.10.

## safety_net_check.ts

```bash
npx tsx scripts/controls/safety_net_check.ts
```

Checks two runtime safety nets added after the VM drive `2026-12-12-skolegpt`.
Neither is advertised: the schema and the prompt are unchanged.

1. **A vector with a piece missing reads the missing piece as 0.**
   `completeVector` in `src/lib/unitConversion.ts`, applied at the top of
   `expandObjects` (which reports `partial-vector:<id>.<field>` on the
   diagnostics bus) and again inside the SI seam. Before this,
   `velocity: {x: 10}` became NaN and the body never moved.
2. **A graph line too faint for the white card is drawn in a visible colour.**
   `visibleLineColors` in `src/lib/graphLineColor.ts`, used by `LineGraph`.
   Display only; the config keeps what was written. Threshold: contrast under
   2.0 against white (Bill, 2026-12-11).

**Baseline, 2026-12-12: 101 passed, 0 failed** (62 on 2026-12-11; nine added for the off-canvas check following the position slider, five for the grounded container's ignored `y`, ten for the information box's seating and gravity lines, eight for the notes sent with a remix, seven for a container `mode` written on the object).

What it covers:
- every partial form (`{x}`, `{y}`, `{magnitude}`, `{angle}`, mixed, empty,
  `null` part), and that a whole vector comes back by reference;
- the SI seam on partial `velocity`, `acceleration` and `appliedForce` in a cm
  sim;
- `expandObjects` on the two carts of sim #1603: completed, reported, facing
  derived, authored config untouched;
- every line colour in the drive's 39 specimens: `#ffffff`, `#cccccc` and
  `#d2b48c` are swapped, the other twelve are kept;
- named, `rgb()`, `rgba()` and 8-digit hex colours; unreadable colours left
  alone; several faint lines in one graph get different colours.

3. **A slider whose default disagrees with the value written on the object
   is reported.** `checkSliderOverrides` in `src/lib/objectExpansion.ts`,
   bus key `slider-overrides:<id>.<property>`. The slider wins; this says so.
   Twelve cases: body and `ramp.*` properties, agreement and disagreement,
   a seated object (not reported), a property the object does not write (not
   reported), and a cm sim.

What it cannot see: that `LineGraph` uses the result, and that a body with a
completed vector moves. Both were checked by driving four of the drive's
specimens (#1603, #1605, the white-line `02-P1en-a` and the grey-line
`15-B19-a`) in a production build.

## When to re-run

Re-run after any change to control handling or to the defaults in
`ObjectRenderer` (the default table in `controlWrites.ts` mirrors them).
