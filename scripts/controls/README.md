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

Re-run after any change to control handling or to the defaults in
`ObjectRenderer` (the default table in `controlWrites.ts` mirrors them).
