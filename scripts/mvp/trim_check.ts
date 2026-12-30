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

// The two docs pages kept "as written" hold the word Supabase in their prose,
// so the source search leaves src/pages/docs/ out and the bundle search looks
// for what only live code would contain.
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
ok('requests name provider skolegpt, model skolegpt-v3',
  /AI_PROVIDER = 'skolegpt'/.test(read('src/config/aiProviders.ts')) && /AI_MODEL = 'skolegpt-v3'/.test(read('src/config/aiProviders.ts')));
ok('the built site sends skolegpt-v3', count(bundle, 'skolegpt-v3') > 0);

console.log('\n== B. Simulation library removed, saves are in the browser ==');
none('no source file mentions supabase', srcHits('supabase'));
ok('the Supabase client, Library page and browser-id files are gone',
  !exists('src/lib/supabase.ts') && !exists('src/pages/Library.tsx') && !exists('src/lib/browserId.ts'));
ok('package.json and the lockfile have no @supabase package',
  count(read('package.json'), '@supabase') + count(read('package-lock.json'), '@supabase') === 0);
ok('the built site has no Supabase client code',
  ['supabase.co', '@supabase', 'VITE_SUPABASE', 'simulation_endorsements'].every((s) => count(bundle, s) === 0));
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

console.log('\n== E. Docs: the teacher guide as written, and the JSON guide for teachers ==');
const docs = walk(path.join('src', 'pages', 'docs')).map((f) => path.basename(f)).sort();
// 2026-12-23 (Bill, under M6): the JSON guide for teachers adds three pages and their shared
// parts, and a page that shows each picture with its collision shape (Pictures.tsx). They are
// new, written for this branch; none of the eight removed developer pages is back.
// 2026-12-28 (Bill): the ninth developer page, AuthoringJson.tsx, is removed too. It stays on bill_dev.
// 2026-12-28 (Bill, under M6): the first guide page with a live simulation, WhereThingsStart.tsx,
// and the part it shares with the pages to come, LiveLesson.tsx.
ok('src/pages/docs holds the index, the layout, Welcome, the tour, the teacher guide, the live page, the JSON guide and the pictures page only',
  JSON.stringify(docs) === JSON.stringify(['DocsIndex.tsx', 'DocsLayout.tsx', 'Facing.tsx', 'GuideShot.tsx',
    'JsonChange.tsx', 'JsonGuideParts.tsx', 'JsonHelp.tsx', 'JsonRead.tsx', 'LiveLesson.tsx', 'Pictures.tsx', 'Tour.tsx', 'Welcome.tsx', 'WhereThingsStart.tsx', 'guideShots.json', 'jsonGuidePages.ts']), docs.join(', '));
const sha = (f: string) => createHash('sha256').update(fs.readFileSync(at(f))).digest('hex');
// The files as they were on bill_dev b9bc403 (2026-12-15). Update a hash when its page is edited on purpose.
// Facing.tsx: one sentence of #falling step 5 differs from b9bc403 (2026-12-19, the slider lock:
// "greyed out from the moment you press Play. Press ⟲ before you move them.").
// 2026-12-28 (Bill): #containers is rewritten, shorter: a container starts by `seatOn` and `y` like
// every other object, and its `mode` is no longer needed. The old text became false with that change.
ok('Facing.tsx (teacher guide) is b9bc403 plus the slider-lock sentence and the new #containers',
  sha('src/pages/docs/Facing.tsx') === '0eb0d1cd87f124380f19e92ef7f7ee7f94bbd0ea57fd1edeefb1b8d6cbee8731');
ok('the developer page "Authoring sim JSON" is gone from the source and the built site',
  srcHits('AuthoringJson').length === 0 && count(bundle, 'authoring-json') === 0);
const docRoutes = [...read('src/App.tsx').matchAll(/path="(\/docs[^"]*)"/g)].map((m) => m[1]).sort();
ok('the docs routes are /docs, /docs/welcome, /docs/tour, /docs/facing, /docs/where-things-start, the three JSON guide pages and /docs/pictures',
  JSON.stringify(docRoutes) === JSON.stringify(['/docs', '/docs/facing',
    '/docs/json-change', '/docs/json-help', '/docs/json-read', '/docs/pictures', '/docs/tour', '/docs/welcome', '/docs/where-things-start']), docRoutes.join(', '));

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
// Vite inlines the endpoint addresses at build time and does not fail when one
// is missing, so a green build proves nothing about them.
ok('the built site holds the generate and remix endpoint addresses (.env.local was present at build)',
  count(bundle, 'modal.run') >= 2, 'no Modal address in the bundle: VITE_SIMULATION_AI_URL / VITE_SIMULATION_REMIX_URL were not set when it was built');

console.log('\n== development notes removed ==');
const rootMd = fs.readdirSync(ROOT).filter((f) => f.endsWith('.md')).sort();
ok('the only notes at the root are README.md and MVP_TEST_PLAN.md',
  JSON.stringify(rootMd) === JSON.stringify(['MVP_TEST_PLAN.md', 'README.md']), rootMd.join(', '));
const scriptDirs = fs.readdirSync(at('scripts'), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort();
ok('scripts/ holds only the gate and what it runs', JSON.stringify(scriptDirs) === JSON.stringify(['controls', 'facing', 'mvp']), scriptDirs.join(', '));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
