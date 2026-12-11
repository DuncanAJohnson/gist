// Engine-switch drive. Began 2026-12-09 as a local port of the VM's p11-trap.mjs (O9) and
// p7-engine-edit.mjs (D5). O9 was '[pageerror] unreachable' on the debug-panel Rapier ->
// Planck switch, which rebuilt the world in place; since 2026-12-10 the switch reloads the
// page, and the first half checks that instead. D5 = Tweak-JSON engine change blanks the page.
// Route: /simulation/facing-ramps.
// Drives the user's installed Chrome (channel 'chrome'); never installs a browser.
// Creates nothing: ?nosave=1, and every non-GET request to Supabase / modal.run is aborted.
//   PLAYWRIGHT=/abs/.../playwright/index.mjs node scripts/engine_upgrade/o9d5_drive.mjs <base-url> <label> [trials]
// Playwright is NOT a gist dependency. Point PLAYWRIGHT at an out-of-repo install's
// index.mjs (e.g. .../node_modules/playwright/index.mjs). NEVER run
// `npx playwright install chrome`: its mac script starts with rm -rf on Chrome.app.
const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright');

const BASE = process.argv[2] ?? 'http://localhost:5175';
const LABEL = process.argv[3] ?? 'dev';
const N = +(process.argv[4] ?? 6);

const browser = await chromium.launch({ channel: 'chrome', headless: true });

async function session(query = '?simdebug=1&nosave=1') {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
  const p = await ctx.newPage();
  const all = [], writes = [];
  p.on('console', (m) => all.push(`[${m.type()}] ${m.text()}`));
  p.on('pageerror', (e) => all.push(`[pageerror] ${e.message}`));
  await p.route('**/*', (r) => {
    const req = r.request(), u = req.url();
    if (req.method() !== 'GET' && /supabase|modal\.run/.test(u)) { writes.push(`${req.method()} ${u}`); return r.abort(); }
    return r.continue();
  });
  await p.goto(`${BASE}/simulation/facing-ramps${query}`, { waitUntil: 'networkidle' });
  await p.waitForTimeout(800);
  return { ctx, p, all, writes };
}
async function debugOpen(p) {
  const dbg = p.getByRole('button', { name: /Debug Mode/ });
  if ((await dbg.innerText()).includes('▸')) { await dbg.click(); await p.waitForTimeout(300); }
}
async function saveBoxOn(p) {
  await debugOpen(p);
  return p.locator('xpath=//input[@type="checkbox"][contains(normalize-space(..), "Save edits to database")]').first().isChecked();
}

// O9, since the 2026-12-10 switcher change: choosing an engine RELOADS the page with
// ?engine=<kind>. One session per variant, switching back and forth N times. Each switch
// must be a full load (a marker on `window` is gone), keep the other query parameters,
// show the running engine in the select, never list rapier_wbt without ?simdebug, and
// leave no page error or blank page.
async function engineSelect(p) {
  await debugOpen(p);
  return p.locator('select').filter({ has: p.locator('option', { hasText: 'Planck' }) }).first();
}
async function switchTo(s, kind, { dialog } = {}) {
  const sel = await engineSelect(s.p);
  await s.p.evaluate(() => { window.__sameDocument = true; });
  const n0 = s.all.length;
  let asked = null;
  if (dialog) s.p.once('dialog', (d) => { asked = d.message(); d[dialog](); });
  await sel.selectOption(kind);
  await s.p.waitForTimeout(600);
  await s.p.waitForLoadState('networkidle');
  await s.p.waitForTimeout(1200);
  const reloaded = !(await s.p.evaluate(() => window.__sameDocument === true));
  const blank = (await s.p.locator('body').innerText()).trim().length === 0;
  const sel2 = blank ? null : await engineSelect(s.p);
  return {
    kind, reloaded, blank, asked,
    query: new URL(s.p.url()).search,
    selected: sel2 ? await sel2.inputValue() : null,
    options: sel2 ? await sel2.locator('option').allInnerTexts() : [],
    errors: s.all.slice(n0).filter((l) => /pageerror|\[error\]|unreachable/.test(l) && !/VITE_SIMULATION_AI_URL/.test(l)).map((l) => l.slice(0, 160)),
  };
}
const o9 = [];
for (const query of ['?nosave=1', '?simdebug=1&nosave=1&colliders=1']) {
  for (const play of [false, true]) {
    const s = await session(query);
    const steps = [];
    for (let i = 0; i < N; i++) {
      if (play) { await s.p.getByTitle('Play').first().click(); await s.p.waitForTimeout(1500); await s.p.getByTitle('Pause').first().click().catch(() => {}); }
      steps.push(await switchTo(s, i % 2 === 0 ? 'planck' : 'rapier'));
    }
    const keep = [...new URLSearchParams(query).keys()];
    const bad = steps.filter((t) => !t.reloaded || t.blank || t.errors.length || t.selected !== t.kind
      || !keep.every((k) => new URLSearchParams(t.query).has(k))
      || (!query.includes('simdebug') && t.options.some((o) => /experimental/.test(o))));
    o9.push({ query, play, n: steps.length, bad, last: steps.at(-1), writes: s.writes });
    await s.ctx.close();
  }
}
// Experimental engine: listed when it is the one running, gone again after switching away
// on a URL without ?simdebug.
const wbt = await session('?nosave=1&engine=rapier_wbt');
const wbtBefore = { selected: await (await engineSelect(wbt.p)).inputValue(), options: await (await engineSelect(wbt.p)).locator('option').allInnerTexts() };
const wbtAfter = await switchTo(wbt, 'planck');
await wbt.ctx.close();
// Unsaved edit: an in-place Tweak JSON edit (saving off) must raise a confirm. Dismiss =
// stay put with the edit; accept = reload.
const ed = await session('?nosave=1');
if (await saveBoxOn(ed.p)) throw new Error('ABORT: "Save edits to database" is ON');
await ed.p.getByRole('button', { name: 'Tweak Simulation JSON' }).click();
const eta = ed.p.locator('textarea').last(); await eta.waitFor();
const ej = JSON.parse(await eta.inputValue()); ej.title += ' EDITED';
await eta.fill(JSON.stringify(ej, null, 2));
await ed.p.getByRole('button', { name: 'Save' }).click();
await ed.p.waitForTimeout(1500);
const dismissed = await switchTo(ed, 'planck', { dialog: 'dismiss' });
const titleKept = (await ed.p.locator('body').innerText()).includes('EDITED');
const accepted = await switchTo(ed, 'planck', { dialog: 'accept' });
const noAskClean = await switchTo(ed, 'rapier', { dialog: 'accept' });
const edWrites = ed.writes.length;
await ed.ctx.close();

// D5: Tweak JSON edit of environment.physicsEngine, plus a title-only control.
async function d5(name, edit) {
  const s = await session();
  if (await saveBoxOn(s.p)) throw new Error('ABORT: "Save edits to database" is ON');
  const n0 = s.all.length;
  await s.p.getByRole('button', { name: 'Tweak Simulation JSON' }).click();
  const ta = s.p.locator('textarea').last(); await ta.waitFor();
  const j = edit(JSON.parse(await ta.inputValue()));
  await ta.fill(JSON.stringify(j, null, 2));
  await s.p.getByRole('button', { name: 'Save' }).click();
  await s.p.waitForTimeout(3000);
  const blank = (await s.p.locator('body').innerText()).trim().length === 0;
  const after = s.all.slice(n0);
  const r = { name, blank, errors: after.filter((l) => /pageerror|\[error\]|not initialized/.test(l)).map((l) => l.slice(0, 200)), writes: s.writes };
  await s.ctx.close();
  return r;
}
const D5 = [];
for (let i = 0; i < 3; i++) D5.push(await d5(`engine->planck #${i + 1}`, (j) => { j.environment.physicsEngine = 'planck'; return j; }));
D5.push(await d5('title-only control', (j) => { j.title += ' x'; return j; }));

await browser.close();
for (const v of o9) {
  console.log(`${LABEL}  switch ${v.query} play=${v.play}: ${v.n - v.bad.length}/${v.n} clean reloads, writes ${v.writes.length}; last: selected=${v.last.selected} query=${v.last.query} options=[${v.last.options.join(', ')}]`);
  for (const t of v.bad) console.log(`    BAD -> ${JSON.stringify(t)}`);
}
console.log(`${LABEL}  ?engine=rapier_wbt (no simdebug): selected=${wbtBefore.selected} options=[${wbtBefore.options.join(', ')}]`);
console.log(`${LABEL}    then -> planck: reloaded=${wbtAfter.reloaded} query=${wbtAfter.query} options=[${wbtAfter.options.join(', ')}] errors=${wbtAfter.errors.length}`);
console.log(`${LABEL}  unsaved edit, dismiss: asked=${JSON.stringify(dismissed.asked)} reloaded=${dismissed.reloaded} selected=${dismissed.selected} editKept=${titleKept}`);
console.log(`${LABEL}  unsaved edit, accept : asked=${accepted.asked !== null} reloaded=${accepted.reloaded} selected=${accepted.selected} errors=${accepted.errors.length}`);
console.log(`${LABEL}  no edit after reload : asked=${noAskClean.asked !== null} reloaded=${noAskClean.reloaded} selected=${noAskClean.selected}  writes ${edWrites}`);
for (const r of D5) console.log(`${LABEL}  D5 ${r.name}: blank=${r.blank} writes=${r.writes.length}${r.errors.length ? '  ' + r.errors.slice(0, 3).join(' || ') : ''}`);
