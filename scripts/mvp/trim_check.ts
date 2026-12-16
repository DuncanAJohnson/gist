/**
 * Checks that this branch is the trimmed MVP: what was removed is absent from
 * the source and from the built site, and what the MVP needs is present.
 * It reads files only; it starts no browser and calls no server.
 *
 * It reads `dist/`, so run it after a build (`npm run check` does both):
 *   npx vite build && npx tsx scripts/mvp/trim_check.ts
 *
 * When a later change puts one of these back on purpose, or edits a docs page,
 * change the matching line here in the same commit.
 */
import * as fs from 'fs';
import * as path from 'path';
import { createHash } from 'crypto';
import { fileURLToPath } from 'url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const at = (...p: string[]) => path.join(ROOT, ...p);
const read = (...p: string[]) => fs.readFileSync(at(...p), 'utf8');
const exists = (...p: string[]) => fs.existsSync(at(...p));

let pass = 0, fail = 0;
function ok(label: string, good: boolean, detail = '') {
  if (good) { pass++; console.log(`  ok   ${label}`); }
  else { fail++; console.log(`  FAIL ${label}${detail ? `\n       ${detail}` : ''}`); }
}

/** Every file under a folder, as paths relative to the repo root. */
function walk(dir: string): string[] {
  if (!exists(dir)) return [];
  return fs.readdirSync(at(dir), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]);
}
const count = (text: string, needle: string) => text.toLowerCase().split(needle.toLowerCase()).length - 1;

// The docs pages describe the app in prose, so the source search leaves
// src/pages/docs/ out and the bundle search looks for what only live code
// would contain.
const srcFiles = walk('src').filter((f) => /\.(ts|tsx)$/.test(f));
const appSrc = srcFiles.filter((f) => !f.startsWith(path.join('src', 'pages', 'docs')));
const srcHits = (needle: string) => appSrc.filter((f) => count(read(f), needle) > 0);
const builtJs = walk(path.join('dist', 'assets')).filter((f) => f.endsWith('.js'));
const bundle = builtJs.map((f) => read(f)).join('\n');
const none = (label: string, hits: string[]) => ok(label, hits.length === 0, `found in: ${hits.join(', ')}`);

console.log('== the built site exists ==');
ok('dist/ holds a build', builtJs.length > 0, 'run `npx vite build` first');

console.log('\n== A. OpenAI option removed, SkoleGPT only ==');
none('no source file mentions openai or gpt-5', [...srcHits('openai'), ...srcHits('gpt-5')]);
ok('the provider dropdown component is gone', !exists('src/components/AiProviderSwitcher.tsx'));
ok('the built site has no "openai" and no "AI Provider"', count(bundle, 'openai') + count(bundle, 'AI Provider') === 0);
ok('requests name no provider or model (the WordPress plugin uses the SkoleGPT proxy\'s model)',
  !exists('src/config/aiProviders.ts') && srcHits('AI_PROVIDER').length + srcHits('AI_MODEL').length === 0);

console.log('\n== B. Simulation library removed, saves are in the browser ==');
ok('the Library page and browser-id files are gone',
  !exists('src/pages/Library.tsx') && !exists('src/lib/browserId.ts'));
ok('no route or link to /library', count(read('src/App.tsx'), '/library') + count(read('src/components/Navigation.tsx'), '/library') === 0);
ok('the save service uses localStorage', count(read('src/lib/simulationService.ts'), 'localStorage.setItem') > 0);
ok('the built site has the browser save and the "My simulations" list',
  count(bundle, 'gist.sims.index') > 0 && count(bundle, 'My simulations') > 0);
ok('the change-log endpoint is not called', count(bundle, 'UPDATE_CHANGES') + srcHits('updateChangesMade').length === 0);

console.log('\n== C. Publish and Feedback buttons removed ==');
none('no source file mentions publishing a simulation, endorsing or feedback', [...srcHits('publishSim'), ...srcHits('published'), ...srcHits('endors'), ...srcHits('feedback')]);
ok('the built site has no "Give Feedback", "Published" button or "Top Endorsed"',
  ['Give Feedback', 'Published ✓', 'Top Endorsed', 'Simulation Library'].every((s) => count(bundle, s) === 0));

console.log('\n== D. Import Experimental Data removed ==');
none('no source file mentions experimental data', [...srcHits('ExperimentalData'), ...srcHits('Experimental Data')]);
ok('the built site has no "Import Experimental Data"', count(bundle, 'Experimental Data') === 0);

console.log('\n== E. Docs: the two kept pages, as written ==');
const docs = walk(path.join('src', 'pages', 'docs')).map((f) => path.basename(f)).sort();
ok('src/pages/docs holds the index, the layout and the two pages only',
  JSON.stringify(docs) === JSON.stringify(['AuthoringJson.tsx', 'DocsIndex.tsx', 'DocsLayout.tsx', 'Facing.tsx']), docs.join(', '));
const sha = (f: string) => createHash('sha256').update(fs.readFileSync(at(f))).digest('hex');
// Facing.tsx as it was on bill_dev b9bc403 (2026-12-15). AuthoringJson.tsx as
// edited on 2026-12-16 (saves are in the browser, not a database). Update a
// hash when its page is edited on purpose.
ok('Facing.tsx (teacher guide) is unchanged from bill_dev b9bc403',
  sha('src/pages/docs/Facing.tsx') === 'fbd11b65d8e1d5ade2cf573742e4bf76da052bc8e9338307ae44c38081d3774d');
ok('AuthoringJson.tsx is unchanged since 2026-12-16',
  sha('src/pages/docs/AuthoringJson.tsx') === '5981ebe6d6df9dd70030e33c375938959a5a05744cffc22d1e904622f81f6d40');
const docRoutes = [...read('src/App.tsx').matchAll(/path="(\/docs[^"]*)"/g)].map((m) => m[1]).sort();
ok('the docs routes are /docs, /docs/authoring-json and /docs/facing',
  JSON.stringify(docRoutes) === JSON.stringify(['/docs', '/docs/authoring-json', '/docs/facing']), docRoutes.join(', '));

console.log('\n== kept on purpose: Debug Mode and the diagnostics bus ==');
ok('the diagnostics bus and the debug panel are present',
  exists('src/lib/diagnosticsBus.ts') && exists('src/components/simulation_components/AdvancedDebugPanel.tsx'));
ok('the built site still reads ?simdebug, ?colliders, ?forces and ?nosave',
  ['simdebug', 'colliders', 'forces', 'nosave'].every((s) => count(bundle, `"${s}"`) > 0));

console.log('\n== the demo set has what it opens ==');
const app = read('src/App.tsx');
ok('the two finished simulations have their addresses',
  count(app, '/simulation/bowling-ball-and-feather') === 1 && count(app, '/simulation/marble-off-table') === 1);
const demoIds = ['1611', '1646', '1649', '1650', '1651', '1710', '1711', '1733'];
ok('the eight saved demo simulations are bundled',
  demoIds.every((id) => exists('src/simulations', `demo${id}.json`) && count(read('src/simulations/demoSimulations.ts'), `'${id}': demo${id}`) === 1));
ok('the built site holds a demo simulation title', count(bundle, 'Cart Collision') > 0);
// The endpoints are not built in: the WordPress plugin injects them into the
// page it serves (src/config/runtime.ts).
ok('the built site reads its endpoints from window.GIST_CONFIG', count(bundle, 'GIST_CONFIG') > 0);

console.log('\n== development notes removed ==');
const rootMd = fs.readdirSync(ROOT).filter((f) => f.endsWith('.md')).sort();
ok('the only notes at the root are README.md and MVP_TEST_PLAN.md',
  JSON.stringify(rootMd) === JSON.stringify(['MVP_TEST_PLAN.md', 'README.md']), rootMd.join(', '));
const scriptDirs = fs.readdirSync(at('scripts'), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort();
ok('scripts/ holds only the gate and what it runs', JSON.stringify(scriptDirs) === JSON.stringify(['controls', 'facing', 'mvp']), scriptDirs.join(', '));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
