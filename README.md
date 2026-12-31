# GIST, MVP branch

GIST turns a prompt into an interactive physics simulation with controls,
readouts and graphs. This branch, `mvp_handoff`, is `bill_dev` at `b9bc403`
(2026-12-15) trimmed down for the MVP handoff. Development continues on
`bill_dev`.

## What this branch is

- One AI: SkoleGPT (Gemma 4). The OpenAI option is removed from the site.
- No simulation database. Simulations are saved in the browser's
  localStorage and listed on the home page under "My simulations". Teachers
  share one as a file: Export on the simulation, Import on the home page.
- No library page, no Publish, no endorsements, no Give Feedback, no Import
  Experimental Data.
- Docs for teachers only: a quickstart (`/docs/welcome`), a tour of the
  simulation window (`/docs/tour`), the teacher guide (`/docs/facing`), a page with a
  live simulation to try (`/docs/where-things-start`), a three-page
  guide to reading and changing a simulation's JSON (`/docs/json-read`), and
  the list of pictures (`/docs/pictures`). The screenshots in the first two
  are taken by `scripts/mvp/guide_shots.mjs`; run it again when the site's
  look changes. The developer pages are on
  `bill_dev`.
- Debug Mode (`?simdebug=1`) and the diagnostics bus are kept.
- The development notes and the engine-upgrade and resting-contact
  instruments are removed. They are on `bill_dev`. Code comments that cite a
  `Notes_on_*.md` file or `scripts/engine_upgrade/` refer to that branch.

## Run it

```bash
npm ci
npm run dev        # the site, normally http://localhost:5173
npm run check      # the gate: 10 steps, about 15 seconds
```

`.env.local` must define two addresses. They are inlined when the site is
built, and the build does not fail if one is missing; `npm run check` does.

```
VITE_SIMULATION_AI_URL=...      # Modal generate endpoint
VITE_SIMULATION_REMIX_URL=...   # Modal remix endpoint
```

`MVP_TEST_PLAN.md` says what the gate proves and lists the checks to do by
hand in a browser, the demo set included.

## How it fits together

- **Front end:** Vite, React 19 and TypeScript in `src/`. Physics runs behind
  a `PhysicsAdapter` (`src/physics/`) on [Rapier](https://rapier.rs/) (the
  default) or [Planck.js](https://piqnt.com/planck.js/). Graphs use
  [Recharts](https://recharts.github.io/).
- **Schema:** `src/schemas/simulation.ts` is the contract for simulation
  JSON. `npm run generate:schema` writes `modal_functions/simulation_schema.json`.
- **Saving:** `src/lib/simulationService.ts`. Each save is a numbered record
  in localStorage, opened at `/simulation/<number>`. Numbers are per browser.
- **Built-in simulations:** `src/simulations/*.json`, each at a fixed
  address. `demo<number>.json` are the eight fallbacks of the demo set, served
  at `/simulation/demo-<number>`.
- **Sprites and colliders:** `public/renderables/` with `manifest.json`.
- **Back end:** Python [Modal](https://modal.com/) functions in
  `modal_functions/`. **Unchanged on this branch and not deployed from it.**
  The site calls the generate and remix endpoints with provider `skolegpt`.
  The folder still holds the OpenAI path and the change-log function
  (`update_changes_made.py`), which the site no longer calls.
- **Checks:** `scripts/check.ts` runs the instruments in `scripts/facing/`,
  `scripts/controls/` and `scripts/mvp/`, then the type check and the build.
