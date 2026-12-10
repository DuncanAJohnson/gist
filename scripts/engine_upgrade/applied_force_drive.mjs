// Applied-force drive, 2026-12-09: the setAppliedForce change in the real app.
//   PLAYWRIGHT=... node scripts/engine_upgrade/applied_force_drive.mjs <base-url> <label>
// appliedForce2D: 35 N against a 39.2 N breakaway must HOLD (x stays 1.00 m), both engines.
// aristotleBenches: push the medium cart 8 N, reset, back to 0 N: end velocities must match
// the never-pushed baseline (a persistent force must not outlive its slider).
// Measured 2026-12-09: before (987b053) Rapier crept 1.00 -> 1.04 m; after, 1.00 -> 1.00.
// Creates nothing: ?nosave=1 + non-GET Supabase/modal.run requests aborted.
// Playwright is NOT a gist dependency: PLAYWRIGHT=<out-of-repo .../playwright/index.mjs>.
// NEVER run `npx playwright install chrome` (its mac script starts with rm -rf on Chrome.app).
const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright');
const BASE = process.argv[2], LABEL = process.argv[3];
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const out = [];

async function open(route) {
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 1100 } });
  const p = await ctx.newPage();
  const errs = [], writes = [];
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 140)));
  p.on('console', (m) => { if (m.type() === 'error' && !/VITE_SIMULATION_AI_URL/.test(m.text())) errs.push(m.text().slice(0, 140)); });
  await p.route('**/*', (r) => { const q = r.request(); if (q.method() !== 'GET' && /supabase|modal\.run/.test(q.url())) { writes.push(q.url()); return r.abort(); } return r.continue(); });
  await p.goto(`${BASE}/simulation/${route}?simdebug=1&nosave=1`, { waitUntil: 'networkidle' });
  await p.waitForTimeout(800);
  return { ctx, p, errs, writes };
}
const setRange = (loc, v) => loc.evaluate((e, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, String(v)); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, v);
async function playToEnd(p) {
  await p.locator('button[title="Play"]').click();
  await p.locator('button[title="Pause"]').waitFor({ state: 'visible', timeout: 120000 });
  await p.locator('button[title="Pause"]').click();
  const scrub = p.locator('input[type="range"].accent-blue-500').first();
  await scrub.waitFor({ timeout: 10000 });
  const max = await scrub.getAttribute('max');
  await setRange(scrub, max);
  await p.waitForTimeout(400);
  return Number(max);
}
// Read every "<label> <number> <unit>" pair for a label, in DOM order.
async function readouts(p, label) {
  const t = await p.locator('body').innerText();
  const re = new RegExp(`(?:^|\\n)\\s*${label}\\s*[:\\n\\s]\\s*(-?[\\d.]+)`, 'g');
  return [...t.matchAll(re)].map((m) => Number(m[1]));
}
async function resetSim(p) {
  const b = p.locator('button[title="Reset"]');
  if (await b.count()) { await b.first().click(); await p.waitForTimeout(600); }
}
async function selectEngine(p, name) {
  const dbg = p.getByRole('button', { name: /Debug Mode/ });
  if ((await dbg.innerText()).includes('▸')) { await dbg.click(); await p.waitForTimeout(300); }
  await p.locator('select').filter({ has: p.locator('option', { hasText: name }) }).first().selectOption({ label: name });
  await p.waitForTimeout(2500);
}

// 1+2: appliedForce2D, 35 N against a 39.2 N breakaway, on each engine.
for (const engine of ['Rapier', 'Planck']) {
  const s = await open('applied-force-2d');
  if (engine === 'Planck') await selectEngine(s.p, 'Planck');
  const x0 = await readouts(s.p, 'x');
  const frames = await playToEnd(s.p);
  const x1 = await readouts(s.p, 'x');
  out.push(`${LABEL}  applied-force-2d ${engine.padEnd(6)} frames ${frames}  crate x ${x0[0]} -> ${x1[0]} m  errors ${s.errs.length} writes ${s.writes.length}${s.errs.length ? ' ' + s.errs.slice(0, 2).join(' | ') : ''}`);
  await s.ctx.close();
}

// 3: aristotleBenches. Baseline, then 8 N on the medium cart, then back to 0.
{
  const s = await open('aristotle-benches');
  await playToEnd(s.p);
  const base = await readouts(s.p, 'Velocity x');
  await resetSim(s.p);
  const slider = (i) => s.p.locator('input[type="range"]:not(.accent-blue-500)').nth(i);
  await setRange(slider(0), 8); await s.p.waitForTimeout(300);
  await playToEnd(s.p);
  const pushed = await readouts(s.p, 'Velocity x');
  await resetSim(s.p);
  await setRange(slider(0), 0); await s.p.waitForTimeout(300);
  await playToEnd(s.p);
  const back = await readouts(s.p, 'Velocity x');
  out.push(`${LABEL}  aristotle vx@end (medium, low, frictionless):  baseline ${base.join(', ')}  |  medium pushed 8 N ${pushed.join(', ')}  |  back to 0 N ${back.join(', ')}  errors ${s.errs.length} writes ${s.writes.length}${s.errs.length ? ' ' + s.errs.slice(0, 2).join(' | ') : ''}`);
  await s.ctx.close();
}
await browser.close();
console.log(out.join('\n'));
