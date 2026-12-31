/**
 * Takes the screenshots for the Welcome page and the tour of the simulation
 * window, and measures where the tour's numbered spots are. Run it again
 * whenever the site's look changes, then look at the pictures and commit them.
 * It needs no npm package and calls no server but the local preview; nothing
 * is sent to the model. It is not part of `npm run check`.
 *
 * Three terminals, from the repo root (the same first two as browser_smoke.mjs):
 *   1. npx vite build && npx vite preview --port 4173 --strictPort
 *   2. "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new \
 *        --remote-debugging-port=9333 --user-data-dir=/tmp/gist-smoke-profile about:blank
 *   3. node scripts/mvp/guide_shots.mjs
 *
 * Writes public/guide/*.jpg and src/pages/docs/guideShots.json (picture sizes
 * and the box around each tour stop, in page pixels at 1440 wide).
 *
 * One story runs through all of them: PROMPT is the prompt SkoleGPT was given
 * for the built-in simulation /simulation/box-on-floor.
 */
import fs from 'fs';
import { fileURLToPath } from 'url';
const BASE = process.env.GIST_URL ?? 'http://localhost:4173', CDP = process.env.CDP_URL ?? 'http://127.0.0.1:9333';
const at = (p) => fileURLToPath(new URL(`../../${p}`, import.meta.url));
const PROMPT = 'A box slides across a floor and comes to a stop. Let me change its starting speed and the friction.';
const REMIX = 'Make the box twice as heavy.';
const SIM = '/simulation/box-on-floor';
const WIDTH = 1440;

const target = await (await fetch(`${CDP}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let seq = 0; const pending = new Map();
ws.onmessage = (m) => { const msg = JSON.parse(m.data); if (msg.id) { pending.get(msg.id)?.(msg); pending.delete(msg.id); } };
const send = (method, params = {}) => new Promise((res) => { const id = ++seq; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const js = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error('eval failed: ' + JSON.stringify(r.result.exceptionDetails).slice(0, 300));
  return r.result.result.value;
};
const must = async (what, expr, ms = 20000) => {
  for (const t = Date.now(); Date.now() - t < ms; await sleep(200)) if (await js(expr).catch(() => false)) return;
  throw new Error(`Not found: ${what}. Nothing after this step was written.`);
};
const nav = async (p) => { await send('Page.navigate', { url: BASE + p }); await sleep(800); };
const setField = (find, v) => js(`(() => { const f = ${find}; const proto = f.tagName === 'TEXTAREA' ? HTMLTextAreaElement : HTMLInputElement; Object.getOwnPropertyDescriptor(proto.prototype, 'value').set.call(f, ${JSON.stringify(v)}); f.dispatchEvent(new Event('input', { bubbles: true })); f.dispatchEvent(new Event('change', { bubbles: true })); f.blur(); })()`);

const pictures = {};
/** Saves the part [x, y, w, h] of the page, in page pixels. */
async function shot(name, [x, y, width, height]) {
  const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 80, captureBeyondViewport: true, clip: { x, y, width, height, scale: 1 } });
  const bytes = Buffer.from(r.result.data, 'base64');
  fs.writeFileSync(at(`public/guide/${name}.jpg`), bytes);
  pictures[name] = { width, height };
  console.log(`  ${name}.jpg  ${width} x ${height}  ${Math.round(bytes.length / 1024)} KB`);
}

// Finders that run in the page. A box is [x, y, width, height].
const LIB = `
  const box = (e) => { if (!e) return null; const b = e.getBoundingClientRect(); return [b.x + scrollX, b.y + scrollY, b.width, b.height].map(Math.round); };
  const around = (...es) => { const bs = es.map(box); if (bs.some((b) => !b)) return null; const x = Math.min(...bs.map((b) => b[0])), y = Math.min(...bs.map((b) => b[1])); return [x, y, Math.max(...bs.map((b) => b[0] + b[2])) - x, Math.max(...bs.map((b) => b[1] + b[3])) - y]; };
  const panel = (t) => [...document.querySelectorAll('h3')].find((h) => h.textContent.trim() === t)?.parentElement;
  const button = (t) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim().includes(t));
`;
const inPage = (body) => js(`(() => { ${LIB} return (${body}); })()`);

fs.mkdirSync(at('public/guide'), { recursive: true });
await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: 900, deviceScaleFactor: 1.25, mobile: false });
await nav('/'); await js('localStorage.clear()'); await nav('/');


// 1. The home page with the prompt typed.
await must('the prompt box', '!!document.querySelector("textarea")');
await setField('document.querySelector("textarea")', PROMPT); await sleep(400);
const promptBox = await inPage('around(document.querySelector("h1"), document.querySelector("textarea").closest(".bg-white"))');
await shot('home', [promptBox[0] - 20, promptBox[1] - 24, promptBox[2] + 40, promptBox[3] + 48]);

// 2. The amber box, before Play. In a narrower window, so all of it fits in a
// picture whose words are still large enough to read on the page.
await send('Emulation.setDeviceMetricsOverride', { width: 900, height: 900, deviceScaleFactor: 1.25, mobile: false });
await nav(SIM); await must('the Play button', '!!document.querySelector(\'button[title="Play"]\') && !!document.querySelector("canvas")'); await sleep(1200);
const amber = await inPage('box(document.querySelector("[data-testid=sim-info-box]"))');
await shot('amber', [amber[0] - 16, amber[1] - 14, amber[2] + 32, amber[3] + 28]);
await send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: 900, deviceScaleFactor: 1.25, mobile: false });
await nav(SIM); await must('the Play button', '!!document.querySelector(\'button[title="Play"]\') && !!document.querySelector("canvas")'); await sleep(1200);

// 3. A 6-second run, stopped at exactly 2.00 s with the time bar.
await setField('document.querySelector("input[type=number]")', '6'); await sleep(300);
await js(`document.querySelector('button[title="Play"]').click()`);
await must('the run to start', '/[12]\\.\\d\\ds \\/ 6\\.00s/.test(document.body.innerText) && !!document.querySelector(\'button[title="Pause"]\')');
await must('the end of the run', '/6\\.00s \\/ 6\\.00s/.test(document.body.innerText) && !!document.querySelector(\'button[title="Play"]\')');
await sleep(500); // the last frame is still settling: a time bar moved now can jump back
await inPage(`(() => { const bar = panel('Playback').querySelector('input[type=range]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(bar, '120'); bar.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
await sleep(600); await must('the time bar resting at 2.00 s', '/2\\.00s \\/ 6\\.00s/.test(document.body.innerText)', 1000);

const stops = await inPage(`({
  amber: box(document.querySelector('[data-testid=sim-info-box]')),
  canvas: box(document.querySelector('canvas')),
  playback: box(panel('Playback')),
  controls: box(panel('Controls')),
  readouts: box([...document.querySelectorAll('*')].filter((e) => /^Box Stats/.test(e.innerText ?? '') && e.getBoundingClientRect().width > 600)[0]),
  graph: around(...['Velocity vs Time', 'Position vs Time'].map((t) => [...document.querySelectorAll('*')].filter((e) => (e.innerText ?? '').startsWith(t)).find((e) => getComputedStyle(e).backgroundColor === 'rgb(255, 255, 255)'))),
  change: around(document.querySelector('[data-testid=export-sim]'), button('Remix')),
  scale: box([...document.querySelectorAll('div')].filter((e) => /^scale/i.test(e.innerText ?? '') && e.querySelector('input[type=range]')).find((e) => getComputedStyle(e).backgroundColor !== 'rgba(0, 0, 0, 0)')),
  download: box(panel('Download Data')),
  debug: box(button('Debug Mode')),
})`);
for (const [k, b] of Object.entries(stops)) if (!b || b[2] < 40 || b[3] < 20) throw new Error(`The tour stop "${k}" was not found (${JSON.stringify(b)}).`);
await shot('window', [0, 0, WIDTH, await js('document.documentElement.scrollHeight')]);
await shot('run', [stops.playback[0] - 12, stops.canvas[1] - 12, stops.canvas[0] + stops.canvas[2] - stops.playback[0] + 24, stops.canvas[3] + 24]);
const r = stops.readouts;
await shot('readouts', [r[0] + Math.round(r[2] / 2) - 300, r[1] - 12, 600, r[3] + 24]);

// 4. The Remix box with a request typed.
await inPage(`(button('Remix').click(), true)`); await must('the Remix box', '!!document.querySelector("textarea")');
await setField('document.querySelector("textarea")', REMIX); await sleep(400);
const remix = await inPage('around(button("Edit JSON"), button("Remix"), document.querySelector("textarea").closest(".bg-white"))');
await shot('remix', [remix[0] - 24, remix[1] - 20, remix[2] + 48, remix[3] + 40]);

fs.writeFileSync(at('src/pages/docs/guideShots.json'), JSON.stringify({ pictures, stops }, null, 2).replace(/\[\s+([\d,\s]+?)\s+\]/g, (_, n) => `[${n.replace(/\s+/g, ' ')}]`) + '\n');
console.log(stops); ws.close();
