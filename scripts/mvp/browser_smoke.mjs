/**
 * Browser smoke drive of the BUILT site: the part of MVP_TEST_PLAN.md that a
 * script can do. It opens pages in a headless Chrome, clicks, and reads the
 * page. It needs no npm package: it speaks the Chrome DevTools Protocol over
 * Node's own WebSocket (Node 22 or later). It is not part of `npm run check`.
 *
 * Three terminals, from the repo root:
 *   1. npx vite build && npx vite preview --port 4173 --strictPort
 *   2. "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new \
 *        --remote-debugging-port=9333 --user-data-dir=/tmp/gist-smoke-profile about:blank
 *   3. node scripts/mvp/browser_smoke.mjs            (about 2 minutes)
 *      node scripts/mvp/browser_smoke.mjs site       (the first half: everything but the built-in
 *      node scripts/mvp/browser_smoke.mjs sims        simulations, then only those. To run both at
 *                                                     once, give each its own browser: another port
 *                                                     and profile in step 2, and CDP_URL here)
 *      node scripts/mvp/browser_smoke.mjs live       (one generation and one remix:
 *                                                     it calls the model, so it spends credit)
 *
 * The throwaway profile in step 2 keeps it out of your own browser's saved
 * simulations; the drive clears that profile's saves when it starts.
 * Screenshots go to a folder it prints at the end.
 *
 * It proves pages open, buttons do what they say and no page error is thrown.
 * It does not judge whether a simulation looks right.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
const BASE = process.env.GIST_URL ?? 'http://localhost:4173', CDP = process.env.CDP_URL ?? 'http://127.0.0.1:9333';
const repo = fileURLToPath(new URL('../..', import.meta.url));
const mode = process.argv[2] ?? 'offline';
const shots = fs.mkdtempSync(path.join(os.tmpdir(), 'gist-smoke-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const target = await (await fetch(`${CDP}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let seq = 0; const pending = new Map(); let errors = [];
ws.onmessage = (m) => {
  const msg = JSON.parse(m.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); return; }
  if (msg.method === 'Runtime.exceptionThrown') errors.push('EXCEPTION ' + (msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text).slice(0, 300));
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') errors.push('console.error ' + msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 300));
  // A new browser profile asks for /favicon.ico, which the site does not have.
  if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error' && !/favicon\.ico/.test(msg.params.entry.url ?? '')) errors.push('log ' + msg.params.entry.text.slice(0, 200) + ' ' + (msg.params.entry.url ?? ''));
};
const send = (method, params = {}) => new Promise((res) => { const id = ++seq; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false });
const js = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error('eval failed: ' + JSON.stringify(r.result.exceptionDetails).slice(0, 300));
  return r.result?.result?.value;
};
const nav = async (path) => { await send('Page.navigate', { url: BASE + path }); await sleep(700); };
const waitFor = async (expr, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await js(expr).catch(() => false)) return true; await sleep(200); } return false; };
const shot = async (name) => { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(`${shots}/${name}.png`, Buffer.from(r.result.data, 'base64')); };
const text = () => js('document.body.innerText');
const buttons = () => js('[...document.querySelectorAll("button, nav a")].map(b => b.innerText.trim()).filter(Boolean)');
const clickText = (t) => js(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.innerText.trim() === ${JSON.stringify(t)}); if (!b) return false; b.click(); return true; })()`);
const setTextarea = (v, ph = 'Describe') => js(`(() => { const ta = [...document.querySelectorAll('textarea')].find(t => (t.placeholder || '').includes(${JSON.stringify(ph)})); if (!ta) return false; Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(ta, ${JSON.stringify(v)}); ta.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);

let pass = 0, fail = 0;
const ok = (label, good, detail = '') => { good ? pass++ : fail++; console.log(`  ${good ? 'ok  ' : 'FAIL'} ${label}${good || !detail ? '' : '\n       ' + detail}`); };
const takeErrors = () => { const e = errors; errors = []; return e; };

/** Open a simulation page, press Play, let it run, report. */
async function playSim(path, label, wait = 2500) {
  takeErrors();
  await nav(path);
  const ready = await waitFor('!!document.querySelector(\'button[title="Play"]\') && document.querySelectorAll("canvas").length > 0', 20000);
  if (!ready) { ok(`${label}: opens with a canvas and a Play button`, false, (await text()).slice(0, 200)); return null; }
  const title = await js('document.querySelector("h1")?.innerText ?? ""');
  await js('document.querySelector(\'button[title="Play"]\').click()');
  await sleep(wait);
  const info = await js(`({ canvases: document.querySelectorAll('canvas').length, graphs: document.querySelectorAll('svg.recharts-surface').length, graphLines: document.querySelectorAll('path.recharts-line-curve').length, infoBox: !!document.querySelector('[data-testid="sim-info-box"]') })`);
  const errs = takeErrors();
  ok(`${label}: plays with no page error (${title.replace(/\n/g, ' ').slice(0, 50)}; ${info.graphs} graphs, ${info.graphLines} lines drawn)`, errs.length === 0 && info.canvases > 0 && info.infoBox, errs.join(' | '));
  return { title, info };
}

if (mode === 'offline' || mode === 'site') {
  console.log('== Home ==');
  await nav('/'); await waitFor('document.body.innerText.includes("My simulations")');
  await js('localStorage.clear()'); await send('Page.reload'); await sleep(800);
  await waitFor('document.body.innerText.includes("My simulations")');
  let t = await text(); let b = await buttons();
  ok('Home shows "My simulations" and the empty message', t.includes('My simulations') && t.includes('No saved simulations yet'));
  ok('no Library, no Top Endorsed, no AI Provider', !/Simulation Library|Top Endorsed|AI Provider|OpenAI/i.test(t), t.slice(0, 300));
  ok('top bar is Create, Docs, DA, EN', JSON.stringify(b.filter((x) => ['Create New Simulation', 'Docs', 'DA', 'EN', 'Simulation Library'].includes(x))) === JSON.stringify(['Create New Simulation', 'Docs', 'DA', 'EN']), b.join(' / '));
  await shot('home_empty');
  const banner = '!!document.querySelector("[data-testid=welcome-banner]")';
  ok('the prompt box is centred under the heading', await js('(() => { const mid = (e) => { const b = e.getBoundingClientRect(); return b.x + b.width / 2; }; return Math.abs(mid(document.querySelector("h1")) - mid(document.querySelector("textarea").closest(".bg-white"))) < 1; })()'));
  ok('the Welcome banner links to /docs/welcome', await js('document.querySelector("[data-testid=welcome-banner] a")?.getAttribute("href") === "/docs/welcome"'));
  await js('document.querySelector("[data-testid=welcome-banner] a").click()'); await waitFor('location.pathname === "/docs/welcome"');
  await nav('/'); ok('  it is still there after a visit to the page', await waitFor(banner, 5000));
  await js('document.querySelector("[data-testid=welcome-dismiss]").click()'); await sleep(200);
  const gone = !(await js(banner));
  await send('Page.reload'); await sleep(800); await waitFor('document.body.innerText.includes("My simulations")');
  ok('  "All set" hides it, and it stays hidden after a reload', gone && !(await js(banner)));
  await js('localStorage.clear()'); await send('Page.reload'); await sleep(800);
  ok('  clearing the browser\'s data brings it back', await waitFor(banner, 5000));

  console.log('\n== paste JSON: save, open, list, delete ==');
  const demo = fs.readFileSync(`${repo}/src/simulations/demo1733.json`, 'utf8');
  await clickText('Create New Simulation'); await sleep(300);
  ok('"Import a simulation" is offered in the Create dialog', await clickText('Import a simulation'));
  await sleep(200); ok('JSON pasted', await setTextarea(demo, 'Paste the simulation')); await sleep(200);
  ok('"Import this text" pressed', await clickText('Import this text'));
  ok('lands on /simulation/1', await waitFor('location.pathname === "/simulation/1"'), await js('location.pathname'));
  await waitFor('!!document.querySelector(\'button[title="Play"]\')', 20000);
  t = await text(); b = await buttons();
  ok('title carries the number', /Cart Collision\s*- #1/.test(t), t.slice(0, 120));
  ok('Remix is there; Publish, Give Feedback and Import Experimental Data are not', b.includes('Remix') && !b.some((x) => /Publish|Feedback|Experimental|♡|♥/.test(x)), b.join(' / '));
  ok('Edit JSON, beside Remix, opens the editor panel with this simulation\'s text', b.includes('Edit JSON') && await js('(() => { document.querySelector(\'[data-testid="edit-json"]\').click(); return true; })()') && await waitFor('(document.querySelector("textarea.font-mono")?.value ?? "").includes("\\"title\\"")', 4000));
  { const broken = JSON.parse(demo); delete broken.environment; await js(`(() => { const ta = document.querySelector('textarea.font-mono'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(ta, ${JSON.stringify(JSON.stringify(broken))}); ta.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await clickText('Save'); ok('  Save refuses text that would open as a blank page, with the reason', await waitFor('document.body.innerText.includes("would not open, so it was not saved: \\"environment\\" is missing")', 3000)); }
  ok('Cancel closes it and saves nothing', await clickText('Cancel') && await waitFor('!document.querySelector("textarea.font-mono")', 3000) && await js('JSON.parse(localStorage.getItem("gist.sims.index")).length === 1'));
  ok('localStorage holds the record', await js('!!localStorage.getItem("gist.sim.1") && JSON.parse(localStorage.getItem("gist.sims.index")).length === 1'));
  await js('document.querySelector(\'button[title="Play"]\').click()'); await sleep(3000);
  { const e = takeErrors(); ok('it plays with no page error', e.length === 0, e.join(' | ')); }
  await shot('saved_sim_1_playing');
  await send('Page.reload'); await sleep(800);
  ok('after a reload it still opens', await waitFor('document.body.innerText.includes("Cart Collision") && !!document.querySelector(\'button[title="Play"]\')', 20000));
  await nav('/'); await waitFor('!!document.querySelector(\'[data-testid="saved-sim-delete"]\')');
  t = await text();
  ok('Home lists it with its number', t.includes('Cart Collision') && t.includes('#1') && t.includes('New Simulation'), t.slice(0, 400));
  await shot('home_one_saved');
  await js('window.confirm = () => true; document.querySelector(\'[data-testid="saved-sim-delete"]\').click()');
  ok('Delete empties the list', await waitFor('document.body.innerText.includes("No saved simulations yet")'));
  await nav('/simulation/1'); await waitFor('document.body.innerText.includes("not saved in this browser")', 5000);
  ok('its old address says it is not saved in this browser', (await text()).includes('not saved in this browser'), (await text()).slice(0, 200));
  await nav('/'); await waitFor('document.body.innerText.includes("My simulations")');
  await clickText('Create New Simulation'); await sleep(300);
  await clickText('Import a simulation'); await sleep(200); await setTextarea(demo, 'Paste the simulation'); await sleep(200); await clickText('Import this text');
  ok('the next save is #2, not #1 again', await waitFor('location.pathname === "/simulation/2"'), await js('location.pathname'));
  takeErrors();

  console.log('\n== export to a file, import from a file ==');
  // The download is caught in the page: its name and text, no file is written.
  await waitFor('!!document.querySelector("[data-testid=export-sim]")', 20000);
  await js(`(() => { const make = URL.createObjectURL; URL.createObjectURL = (b) => { b.text().then((x) => { window.__file = x; }); return make.call(URL, b); };
    HTMLAnchorElement.prototype.click = function () { window.__name = this.download; }; document.querySelector('[data-testid=export-sim]').click(); })()`);
  await waitFor('!!window.__file', 3000);
  const file = await js('window.__file'), fileName = await js('window.__name');
  ok('Export makes a file named after the simulation', /^[^/]*Cart Collision[^/]*\.json$/.test(fileName ?? ''), String(fileName));
  const chooseFile = (body) => js(`(() => { const f = document.querySelector('[data-testid=import-file]'); const d = new DataTransfer(); d.items.add(new File([${JSON.stringify(body)}], 'from-a-colleague.json')); f.files = d.files; f.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  const saved = 'JSON.parse(localStorage.getItem("gist.sims.index")).length';
  await nav('/'); await waitFor('!!document.querySelector("[data-testid=import-sim]")');
  await js('document.querySelector("[data-testid=import-sim]").click()');
  ok('Import, beside "My simulations", opens the import dialog', await waitFor('!!document.querySelector("[data-testid=import-file]")', 3000));
  await shot('import_dialog');
  const before = await js(saved);
  const says = (part) => waitFor(`(document.querySelector('[data-testid=import-error]')?.textContent ?? '').includes(${JSON.stringify(part)})`, 3000);
  { const broken = JSON.parse(file); delete broken.environment; await chooseFile(JSON.stringify(broken));
    ok('  a file that would open as a blank page is refused, with the reason', await says('"environment" is missing')); }
  await chooseFile('Hello'); ok('  a file that is not a simulation is refused', await says('Invalid JSON'));
  await chooseFile(''); ok('  an empty file is refused', await says('no text'));
  ok('  nothing was saved by those three', await js(saved) === before);
  await chooseFile(file);
  ok('  the exported file opens as #3', await waitFor('location.pathname === "/simulation/3" && !!document.querySelector(\'button[title="Play"]\')', 20000), await js('location.pathname'));
  ok('  it is the same simulation, word for word', await js(`JSON.stringify(JSON.parse(localStorage.getItem('gist.sim.3')).json, null, 2) === ${JSON.stringify(file)} && JSON.stringify(JSON.parse(localStorage.getItem('gist.sim.2')).json, null, 2) === ${JSON.stringify(file)}`));
  { const e = takeErrors(); ok('  no page error', e.length === 0, e.join(' | ')); }
  await clickText('Create New Simulation'); await sleep(300);
  ok('Create New Simulation still opens on the prompt', await js('!document.querySelector("[data-testid=import-file]") && document.body.innerText.includes("Example prompts:")'));
  takeErrors();

  console.log('\n== pages ==');
  await nav('/docs'); await waitFor('document.querySelectorAll("main a[href^=\\"/docs/\\"]").length > 0');
  ok('/docs has eight cards', (await js('[...document.querySelectorAll("main a[href^=\\"/docs/\\"]")].map(a => a.getAttribute("href"))')).join() === '/docs/welcome,/docs/tour,/docs/facing,/docs/where-things-start,/docs/json-read,/docs/json-change,/docs/json-help,/docs/pictures');
  await shot('docs_index');
  const picturesLoad = `(() => { const p = [...document.querySelectorAll('main img')]; p.forEach((i) => { i.loading = 'eager'; }); return p.length > 0 && p.every((i) => i.naturalWidth > 0); })()`;
  await nav('/docs/welcome'); ok('/docs/welcome opens with five steps and its pictures', await waitFor(`document.querySelectorAll('[data-testid=welcome-step]').length === 5 && ${picturesLoad}`, 15000));
  await js('window.scrollTo(0, document.documentElement.scrollHeight)'); await sleep(200);
  { const low = await js('scrollY'); await js('document.querySelector("main a[href=\\"/docs/json-read\\"].block, a.block[href=\\"/docs/json-read\\"]").click()');
    ok('a link at the foot of the Welcome page opens the next page at its top', low > 500 && await waitFor('location.pathname === "/docs/json-read" && document.querySelectorAll("main svg g[tabindex]").length === 6', 15000) && await js('scrollY') === 0, `scrolled ${low}, then ${await js('scrollY')}`);
    await js('history.back()'); ok('  Back returns to the same place', await waitFor(`location.pathname === "/docs/welcome" && Math.abs(scrollY - ${low}) < 5`, 5000), String(await js('scrollY'))); }
  await nav('/docs/tour'); ok('/docs/tour opens with its picture and ten numbers', await waitFor(`document.querySelectorAll('[data-testid=tour-picture] button').length === 10 && ${picturesLoad}`, 15000));
  await clickText('Next'); ok('/docs/tour: Next goes to stop 2', await waitFor('document.querySelector("[data-testid=tour-card]").innerText.includes("Stop 2 of 10")', 3000));
  await js('document.querySelector("[aria-label^=\\"Stop 10\\"]").click()'); ok('/docs/tour: pressing number 10 shows Debug Mode', await waitFor('document.querySelector("[data-testid=tour-card] h2").innerText === "Debug Mode"', 3000));
  await nav('/docs/facing'); ok('/docs/facing opens', await waitFor('document.querySelector("h1")?.innerText.length > 0 && !!document.getElementById("falling")', 15000));
  await nav('/docs/where-things-start'); await waitFor('!!document.querySelector("[data-testid=live-lesson] canvas") && !!document.querySelector("[data-testid=live-lesson] button[title=Play]")', 15000);
  { const press = (t) => js(`[...document.querySelectorAll('[data-testid=live-lesson] button')].find(b => b.textContent.trim() === ${JSON.stringify(t)}).click()`);
    // The ball on the table is the only orange there: the canvas is 880 x 680, 100 px to a metre.
    const onTable = '(() => { const c = document.querySelector("[data-testid=live-lesson] canvas"); const d = c.getContext("2d").getImageData(530, 380, 120, 110).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 230 && d[i + 1] > 95 && d[i + 1] < 130 && d[i + 2] < 50) n++; return n > 500; })()';
    const saves = await js('localStorage.length');
    await press('The ball'); await press('On the table');
    ok('/docs/where-things-start: a button moves the ball and rewrites its block', await waitFor(`${onTable} && JSON.parse(document.getElementById('lesson-block').value).seatOn === 'table'`, 5000));
    await js('document.querySelector("[data-testid=live-lesson] button[title=Play]").click()'); await sleep(2000);
    ok('  Play starts from the new place, and nothing is saved', await js(onTable) && await js('localStorage.length') === saves); }
  await shot('docs_where_things_start');
  await nav('/docs/json-read'); ok('/docs/json-read opens with the drawing and the six parts', await waitFor('document.querySelectorAll("main svg g[tabindex]").length === 6 && document.body.innerText.includes(\'"defaultValue": 20\')', 15000));
  await nav('/docs/json-change'); ok('/docs/json-change opens', await waitFor('document.body.innerText.includes("The five rules of JSON") && !!document.querySelector("main svg")', 15000));
  await nav('/docs/json-help'); ok('/docs/json-help opens', await waitFor('document.querySelectorAll("main table").length === 3', 15000));
  const pictures = JSON.parse(fs.readFileSync(path.join(repo, 'public', 'renderables', 'manifest.json'), 'utf8')).items.filter((i) => i.name && (!i.status || i.status === 'approved')).length;
  await nav('/docs/pictures'); ok(`/docs/pictures lists every picture in the manifest (${pictures})`, await waitFor(`document.querySelectorAll("[data-testid=picture-row]").length === ${pictures}`, 15000), await js('document.querySelectorAll("[data-testid=picture-row]").length'));
  await js('[...document.querySelectorAll("[data-testid=picture-row]")].find(b => b.innerText.trim() === "skier_side_view").click()');
  ok('pressing a name shows that picture with its collision shape', await waitFor('document.querySelector("[data-testid=picture-detail] h2")?.innerText === "skier_side_view" && document.querySelector("[data-testid=collider-outline]")?.tagName === "polygon" && location.hash === "#skier_side_view"', 5000));
  await js('document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true }))');
  ok('the down arrow then moves to the next name in the list', await waitFor('(() => { const rows = [...document.querySelectorAll("[data-testid=picture-row]")]; const at = rows.findIndex(b => b.innerText.trim() === "skier_side_view"); const next = rows[at + 1]; return document.querySelector("[data-testid=picture-detail] h2")?.innerText === next.innerText.trim() && document.activeElement === next; })()', 5000), await js('document.querySelector("[data-testid=picture-detail] h2")?.innerText'));
  for (const p of ['/library', '/docs/authoring-json', '/docs/physics-stack', '/nowhere']) { await nav(p); ok(`${p} shows "Page not found"`, await waitFor('document.body.innerText.includes("Page not found")', 5000)); }
  ok('no page error on the docs and not-found pages', takeErrors().length === 0, errors.join(' | '));
  await nav('/simulation/demo-1733?simdebug=1'); await waitFor('!!document.querySelector(\'button[title="Play"]\')', 20000);
  t = await text();
  ok('?simdebug=1 shows the debug panel', /debug/i.test(t), t.slice(0, 300));
  await js('(() => { const b = [...document.querySelectorAll("button")].find(b => /debug/i.test(b.innerText)); if (b) b.click(); })()'); await sleep(400);
  t = await text();
  ok('opened, it has the engine menu, colliders, Save edits and Tweak JSON', /Tweak Simulation JSON/.test(t) && /Save edits/.test(t) && /colliders/i.test(t) && !/database/i.test(t), t.slice(0, 600));
  await shot('debug_panel');
  await nav('/'); await waitFor('document.body.innerText.includes("My simulations")'); await clickText('DA'); await sleep(300);
  t = await text(); ok('Danish: "Mine simuleringer" and "Slet"', t.includes('Mine simuleringer') && t.includes('Slet'), t.slice(0, 300)); await clickText('EN');

  console.log('\n== the AI does not answer, or changes nothing (the reply is faked in the page; nothing is sent) ==');
  // One reply per way of failing: an error event from the back end, and no connection.
  const events = (...e) => `return new Response(${JSON.stringify(e.map((x) => `data: ${JSON.stringify(x)}\n\n`).join(''))}, { status: 200 });`;
  const failAi = (how) => js(`window.__said = []; window.alert = (m) => window.__said.push(m); window.fetch = async () => { ${answers[how]} }; true`);
  const answers = {
    event: events({ type: 'error', error: 'Connection timeout to host https://example.invalid' }),
    connection: 'throw new TypeError("Failed to fetch");',
    'cut off': events({ type: 'progress', stage: 'objects', status: 'started' }),
    unchanged: events({ type: 'content', content: JSON.stringify(JSON.parse(fs.readFileSync(`${repo}/src/simulations/boxOnFloor.json`, 'utf8'))) }, { type: 'done' }),
  };
  const noAnswer = ['The AI did not answer. Wait a minute and try again.', 'The AI did not answer. Your simulation is unchanged. Wait a minute and try again.'];
  const expected = {
    event: noAnswer, connection: noAnswer,
    'cut off': ['The AI did not finish its answer. Nothing was saved. Press Generate to try again.', 'The AI did not finish its answer. Your simulation is unchanged. Press Generate to try again.'],
    unchanged: [null, 'The AI changed nothing. What you asked for may already be there. If it is not, ask in other words.'], // Remix only
  };
  const said = 'window.__said.join("|")';
  const kept = (v) => `[...document.querySelectorAll('textarea')].some((x) => x.value === ${JSON.stringify(v)})`;
  for (const [how, [home, remix]] of Object.entries(expected)) {
    if (home) { await nav('/'); await waitFor('!!document.querySelector("textarea")'); await failAi(how);
    await setTextarea('A ball rolls.'); await sleep(200); await clickText('Generate');
    ok(`Generate (${how}): a plain message, and the request stays in the box`, await waitFor(`${said} === ${JSON.stringify(home)} && ${kept('A ball rolls.')}`, 5000), await js(said)); }
    await nav('/simulation/box-on-floor'); await waitFor('!!document.querySelector(\'button[title="Play"]\')', 20000); await failAi(how);
    await clickText('Remix'); await sleep(400); await setTextarea('Make the box twice as heavy.'); await sleep(200); await clickText('Generate');
    ok(`Remix (${how}): a plain message, and the request stays in the box`, await waitFor(`${said} === ${JSON.stringify(remix)} && ${kept('Make the box twice as heavy.')} && location.pathname === '/simulation/box-on-floor'`, 5000), await js(said));
  }
  takeErrors();

}
if (mode === 'offline' || mode === 'sims') {
  console.log('\n== every built-in simulation: open, Play, look for page errors ==');
  const app = fs.readFileSync(`${repo}/src/App.tsx`, 'utf8');
  const builtins = [...app.matchAll(/path="(\/simulation\/[a-z0-9-]+)"/g)].map((m) => m[1]).filter((p) => p !== '/simulation/dynamic');
  const demos = ['1611', '1646', '1649', '1650', '1651', '1710', '1711', '1733'].map((n) => `/simulation/demo-${n}`);
  for (const p of [...demos, ...builtins]) {
    await playSim(p, p.replace('/simulation/', ''));
    if (p.includes('demo-') || /bowling|marble/.test(p)) await shot(p.replace('/simulation/', 'sim_'));
  }
}
if (mode === 'live') {
  console.log('== one live generation and one remix (SkoleGPT through Modal) ==');
  await nav('/'); await waitFor('document.body.innerText.includes("My simulations")');
  await js('localStorage.clear()');
  await setTextarea('A box sliding down a ramp. Let me change the angle of the ramp.');
  await sleep(200); const t0 = Date.now();
  ok('Generate pressed', await clickText('Generate'));
  const done = await waitFor('/^\\/simulation\\/\\d+$/.test(location.pathname)', 150000);
  ok(`a generated simulation opened at ${await js('location.pathname')} after ${Math.round((Date.now() - t0) / 1000)} s`, done, (await text()).slice(0, 400));
  if (done) {
    await waitFor('!!document.querySelector(\'button[title="Play"]\')', 20000);
    console.log('       title:', (await js('document.querySelector("h1")?.innerText')).replace(/\n/g, ' '));
    await js('document.querySelector(\'button[title="Play"]\').click()'); await sleep(4000);
    { const e = takeErrors(); ok('it plays with no page error', e.length === 0, e.join(' | ')); }
    await shot('live_generated');
    const first = await js('location.pathname');
    await clickText('Remix'); await sleep(400);
    await setTextarea('Make the box twice as heavy.'); await sleep(200); const t1 = Date.now();
    ok('Remix request sent', await clickText('Generate'));
    const remixed = await waitFor(`/^\\/simulation\\/\\d+$/.test(location.pathname) && location.pathname !== ${JSON.stringify(first)}`, 150000);
    ok(`the remix opened at ${await js('location.pathname')} after ${Math.round((Date.now() - t1) / 1000)} s`, remixed, (await text()).slice(0, 400));
    await waitFor('!!document.querySelector(\'button[title="Play"]\')', 20000);
    await shot('live_remixed');
    await nav('/'); await waitFor('!!document.querySelector(\'[data-testid="saved-sim-delete"]\')');
    const t = await text();
    ok('Home lists both, the second as remixed from the first', /Remixed from Simulation 1/.test(t), t.slice(0, 500));
    await shot('home_after_live');
    ok('no page error during the live run', takeErrors().length === 0, errors.join(' | '));
  }
}
console.log(`\nscreenshots: ${shots}`);
console.log(`${pass} passed, ${fail} failed`);
await fetch(`${CDP}/json/close/${target.id}`);
process.exit(fail ? 1 : 0);
