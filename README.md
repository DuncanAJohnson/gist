# GIST, MVP branch

GIST turns a prompt into an interactive physics simulation with controls,
readouts and graphs. This branch, `mvp_handoff`, is `bill_dev` at `b9bc403`
(2026-12-15) trimmed down for the MVP handoff. Development continues on
`bill_dev`.

## What this branch is

- One AI: SkoleGPT (Gemma 4). The OpenAI option is removed from the site.
- No simulation database. Simulations are saved in the browser's
  localStorage and listed on the home page under "My simulations".
- No library page, no Publish, no endorsements, no Give Feedback, no Import
  Experimental Data.
- Two docs pages: the teacher guide (`/docs/facing`) and the JSON authoring
  guide (`/docs/authoring-json`), both as they were on `bill_dev`.
- Debug Mode (`?simdebug=1`) and the diagnostics bus are kept.
- The development notes and the engine-upgrade and resting-contact
  instruments are removed. They are on `bill_dev`. Code comments that cite a
  `Notes_on_*.md` file or `scripts/engine_upgrade/` refer to that branch.

## Run it

```bash
npm ci
npm run dev        # the site, normally http://localhost:5173
npm run check      # the gate: 9 steps, about 15 seconds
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

## WordPress plugin

The same site also ships as a WordPress plugin that uses SkoleGPT through the
SkoleGPT proxy plugin, like CodeRobots and SkoleGPT Activities. No Modal and
no credentials in the plugin.

```bash
npm run build:wordpress   # → dist-wordpress/gist.zip (needs python3)
```

- `wordpress-plugin/gist/`: the PHP plugin. It serves the app at `/gist/`
  (all addresses below it) with `window.GIST_CONFIG` injected, which
  `src/config/runtime.ts` reads: REST endpoints, nonce, asset base, router
  base. Without it the site uses `.env.local` as before.
- `includes/class-gist-pipeline.php` ports the generate and remix pipelines
  from `modal_functions/` with the same stages, parsing and SSE events. The
  stages run one after another (about 20 s for a generation). The prompts
  are not copied: `wordpress-plugin/tools/export_prompts.py` exports them
  from `modal_functions/` at build time, so **change prompts there** and
  both back ends get them.
- `wordpress-plugin/gist/readme.txt` covers installation and hosting.
- Deploy to the dev WordPress on the VM:
  `sudo rm -rf /var/www/wordpress/wp-content/plugins/gist && sudo cp -r dist-wordpress/gist /var/www/wordpress/wp-content/plugins/ && sudo chown -R www-data:www-data /var/www/wordpress/wp-content/plugins/gist`
- `scripts/mvp/browser_smoke.mjs` assumes the site root. Under the plugin
  (`GIST_URL=https://<site>/gist`), its checks of `/simulation/<n>` and
  `/docs/` addresses must expect the `/gist` prefix.

## License

This project is licensed under the GNU Affero General Public License v3.0
or (at your option) any later version.
See [LICENSE](LICENSE).
