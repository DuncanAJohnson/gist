// O9 / D5 repro — a local port of the VM's p11-trap.mjs (O9) and p7-engine-edit.mjs (D5), 2026-12-09.
// Route: /simulation/facing-ramps. O9 = '[pageerror] unreachable' on the debug-panel
// Rapier -> Planck switch; D5 = Tweak-JSON engine change blanks the page.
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
const URL_ = `${BASE}/simulation/facing-ramps?simdebug=1&nosave=1`;

const browser = await chromium.launch({ channel: 'chrome', headless: true });

async function session() {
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
  await p.goto(URL_, { waitUntil: 'networkidle' });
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

// O9: debug-panel ENGINE select, Rapier -> Planck, fresh page each trial.
const o9 = [];
for (let i = 0; i < N; i++) {
  const s = await session();
  const n0 = s.all.length;
  await debugOpen(s.p);
  const sel = s.p.locator('select').filter({ has: s.p.locator('option', { hasText: 'Planck' }) }).first();
  await sel.selectOption({ label: 'Planck' });
  await s.p.waitForTimeout(2500);
  const after = s.all.slice(n0);
  const blank = (await s.p.locator('body').innerText()).trim().length === 0;
  o9.push({ trap: after.some((l) => /unreachable/.test(l)), blank, errors: after.filter((l) => /pageerror|\[error\]/.test(l)).map((l) => l.slice(0, 160)), writes: s.writes });
  await s.ctx.close();
}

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
console.log(`${LABEL}  O9 traps ${o9.filter((t) => t.trap).length}/${N}  blank ${o9.filter((t) => t.blank).length}  writes ${o9.reduce((a, t) => a + t.writes.length, 0)}`);
for (const [i, t] of o9.entries()) if (t.errors.length) console.log(`  O9 #${i + 1}: ${t.errors.join(' || ')}`);
for (const r of D5) console.log(`${LABEL}  D5 ${r.name}: blank=${r.blank} writes=${r.writes.length}${r.errors.length ? '  ' + r.errors.slice(0, 3).join(' || ') : ''}`);
