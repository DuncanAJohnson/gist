# GIST

GIST turns a prompt into an interactive physics simulation with controls,
readouts and graphs. It is a WordPress plugin: the app is served
full-screen at `https://<site>/gist/`, and its AI is SkoleGPT (Gemma 4),
reached through the SkoleGPT proxy plugin, like CodeRobots and SkoleGPT
Activities.

This is the MVP: `bill_dev` at `b9bc403` (2026-12-15) trimmed down for the
handoff, then packaged as the plugin. Development of the simulation engine
continues on `bill_dev`.

## What it is

- One AI: SkoleGPT, through the SkoleGPT proxy plugin, which holds the API
  key. This plugin holds no credentials.
- No simulation database. Simulations are saved in the visitor's browser
  (localStorage) and listed on the home page under "My simulations".
- No library page, no Publish, no endorsements, no Give Feedback, no Import
  Experimental Data.
- Two docs pages: the teacher guide (`/docs/facing`) and the JSON authoring
  guide (`/docs/authoring-json`).
- Debug Mode (`?simdebug=1`) and the diagnostics bus are kept.
- The development notes and the engine-upgrade and resting-contact
  instruments are removed. They are on `bill_dev`. Code comments that cite a
  `Notes_on_*.md` file or `scripts/engine_upgrade/` refer to that branch.

## Build and install

```bash
npm ci
npm run build      # → dist-wordpress/gist.zip (needs python3)
npm run check      # the gate: 9 steps, about 30 seconds
```

1. Install and configure the SkoleGPT proxy plugin.
2. Plugins → Add New → Upload Plugin → `dist-wordpress/gist.zip`, activate.
3. Open `https://<site>/gist/`. Settings → GIST has the address, the default
   language, a per-IP hourly limit on AI requests and the model's thinking
   switch. `wordpress-plugin/gist/readme.txt` has the hosting notes.

`npm run dev` runs the app at http://localhost:5173 without the AI:
built-in simulations, pasted JSON and saving work; generating and remixing
need the plugin.

To deploy to the dev WordPress on the VM (https://codeskolegpt.exe.xyz/gist/):

```bash
npm run build && sudo rm -rf /var/www/wordpress/wp-content/plugins/gist \
  && sudo cp -r dist-wordpress/gist /var/www/wordpress/wp-content/plugins/ \
  && sudo chown -R www-data:www-data /var/www/wordpress/wp-content/plugins/gist
```

`MVP_TEST_PLAN.md` says what the gate proves and lists the checks to do by
hand in a browser, the demo set included.

## How it fits together

- **Front end:** Vite, React 19 and TypeScript in `src/`. Physics runs behind
  a `PhysicsAdapter` (`src/physics/`) on [Rapier](https://rapier.rs/) (the
  default) or [Planck.js](https://piqnt.com/planck.js/). Graphs use
  [Recharts](https://recharts.github.io/).
- **The plugin:** `wordpress-plugin/gist/`. `gist.php` serves every address
  under `/gist/` as the app's page and injects `window.GIST_CONFIG` (REST
  endpoints, nonce, where the app's files are, the router base), which
  `src/config/runtime.ts` reads. `includes/rest.php` has the routes
  `gist/v1/generate` and `gist/v1/remix`.
- **The AI pipeline:** `includes/class-gist-pipeline.php`. Generate runs
  skeleton → objects → controls, graphs, outputs, one model call each (about
  20 s); remix asks a router which slices an edit touches and re-runs only
  those. Each stage writes one JSON slice; the slices are assembled into one
  simulation and streamed to the app as server-sent events.
- **Prompts:** `wordpress-plugin/prompts/gist_instructions.py` (the stage
  prompts; edit them here) and `simulation_schema.json`.
  `wordpress-plugin/tools/export_prompts.py` exports them with the SVG list
  into the plugin at build time.
- **Schema:** `src/schemas/simulation.ts` is the contract for simulation
  JSON. `npm run generate:schema` writes
  `wordpress-plugin/prompts/simulation_schema.json`.
- **Saving:** `src/lib/simulationService.ts`. Each save is a numbered record
  in localStorage, opened at `/simulation/<number>`. Numbers are per browser.
- **Built-in simulations:** `src/simulations/*.json`, each at a fixed
  address. `demo<number>.json` are the eight fallbacks of the demo set, served
  at `/simulation/demo-<number>`.
- **Sprites and colliders:** `public/renderables/` with `manifest.json`.
- **Checks:** `scripts/check.ts` runs the instruments in `scripts/facing/`,
  `scripts/controls/` and `scripts/mvp/`, then the type check and the build.
  `scripts/mvp/browser_smoke.mjs` drives the built app in a headless Chrome;
  set `GIST_URL=https://<site>/gist` to drive it under the plugin.

## License

This project is licensed under the GNU Affero General Public License v3.0
or (at your option) any later version.
See [LICENSE](LICENSE).
