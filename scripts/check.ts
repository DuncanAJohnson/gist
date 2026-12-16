/**
 * `npm run check` — the one gate to run before every deploy and every handoff
 * note (cross-repo punch list M2, 2026-12-12).
 *
 * It runs the fast instruments, the type check, the production build and the
 * MVP trim check, one after another, prints one line per step, and ends with a single PASSED or
 * FAILED line and a non-zero exit on failure. `vite build` does not
 * type-check, so before this a type error never blocked a deploy.
 *
 * Deliberately left out: `facing/mirror_stability.ts --sweep` (about 2
 * minutes), `facing/regress.ts` and `npm run lint` (known react-refresh
 * errors). Run those by hand when the work touches them. The engine-upgrade
 * and resting-contact dossiers are not on this branch; they are on `bill_dev`.
 *
 * Paths are resolved from this file, never the cwd, so it runs from anywhere.
 */
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

/**
 * THE EXPECTED COLLIDER HASH. This is the one place it is kept.
 * `facing/overcap_split.ts` prints a hash of every collider over a sweep of
 * sizes; it moves only if some collider changes at some size. After a library
 * export, or a deliberate change to collider code, it WILL move: read the
 * instrument's other lines, and if the change is the one you meant, update
 * this constant by hand in the same commit. Never update it to make the check
 * pass without knowing why it moved.
 */
const EXPECTED_COLLIDER_HASH = '4ad1febd88b95b23';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

interface Step {
  name: string;
  cmd: string[];
  /** Beyond a zero exit code. Returns a short detail for the line, or throws. */
  judge?: (output: string) => string;
}

const lastMatch = (out: string, re: RegExp) => {
  const all = [...out.matchAll(re)];
  return all.length ? all[all.length - 1] : null;
};

/** "N passed, 0 failed", as the three counting instruments print it. */
const passedCount = (out: string) => {
  const m = lastMatch(out, /(\d+) passed, (\d+) failed/g);
  if (!m) throw new Error('no "N passed, M failed" line in the output');
  if (m[2] !== '0') throw new Error(`${m[2]} failed`);
  return `${m[1]} passed`;
};

const steps: Step[] = [
  {
    name: 'fixtures parse',
    cmd: ['npx', 'tsx', 'scripts/facing/validate.ts'],
    judge: (out) => {
      const n = (out.match(/^ {2}ok {3}/gm) ?? []).length;
      if (!out.includes('all fixtures parse')) throw new Error('a fixture does not parse');
      return `${n} fixtures`;
    },
  },
  { name: 'facing seam', cmd: ['npx', 'tsx', 'scripts/facing/verify.ts'], judge: passedCount },
  { name: 'toggle writes', cmd: ['npx', 'tsx', 'scripts/controls/toggle_check.ts'], judge: passedCount },
  { name: 'control safety net', cmd: ['npx', 'tsx', 'scripts/controls/safety_net_check.ts'], judge: passedCount },
  { name: 'browser saves', cmd: ['npx', 'tsx', 'scripts/mvp/local_store_check.ts'], judge: passedCount },
  {
    name: 'collider hash',
    cmd: ['npx', 'tsx', 'scripts/facing/overcap_split.ts'],
    judge: (out) => {
      const m = out.match(/sha256 of every shape\s*:\s*([0-9a-f]+)/);
      if (!m) throw new Error('no hash line in the output');
      if (m[1] !== EXPECTED_COLLIDER_HASH) {
        throw new Error(
          `hash is ${m[1]}, expected ${EXPECTED_COLLIDER_HASH}. A collider changed. ` +
            `If that was intended, update EXPECTED_COLLIDER_HASH in scripts/check.ts.`,
        );
      }
      return m[1];
    },
  },
  { name: 'type check', cmd: ['npx', 'tsc', '--noEmit'], judge: () => 'no errors' },
  // Heap capped so the build fits a small VM (4 GB, no swap): uncapped, Node
  // grows past what is free and the kernel kills it (exit code 137).
  { name: 'production build', cmd: ['node', '--max-old-space-size=1024', 'node_modules/vite/bin/vite.js', 'build'], judge: () => 'built' },
  // Reads dist/, so it must follow the build.
  { name: 'MVP trim', cmd: ['npx', 'tsx', 'scripts/mvp/trim_check.ts'], judge: passedCount },
];

/**
 * Under Node the manifest loader prints "failed to load manifest ... Failed to
 * parse URL" with a stack. That is expected noise, not a failure, so it is
 * dropped from what is shown when a step does fail.
 */
const withoutKnownNoise = (out: string) => {
  const i = out.indexOf('renderableManifest: failed to load manifest');
  return (i === -1 ? out : out.slice(0, i)).trimEnd();
};

const failed: string[] = [];
const t0 = Date.now();
for (const step of steps) {
  const t = Date.now();
  const r = spawnSync(step.cmd[0], step.cmd.slice(1), { cwd: ROOT, encoding: 'utf8' });
  const out = `${r.stdout ?? ''}\n${r.stderr ?? ''}`;
  const secs = `${((Date.now() - t) / 1000).toFixed(1)} s`;
  let detail = '';
  let problem = '';
  if (r.error) problem = r.error.message;
  else if (r.status !== 0) problem = `exit code ${r.status}`;
  try {
    // Judge even after a bad exit code: its message is the more useful one.
    detail = step.judge ? step.judge(out) : '';
  } catch (e) {
    problem = (e as Error).message;
  }
  if (!problem) {
    console.log(`  ok    ${step.name.padEnd(20)} ${detail.padEnd(18)} ${secs}`);
    continue;
  }
  failed.push(step.name);
  console.log(`  FAIL  ${step.name.padEnd(20)} ${problem}  (${secs})`);
  const tail = withoutKnownNoise(out).split('\n').slice(-25).join('\n');
  console.log(tail.replace(/^/gm, '        | '));
  console.log(`        run it alone: ${step.cmd.join(' ')}`);
}

const total = `${Math.round((Date.now() - t0) / 1000)} s`;
if (failed.length === 0) {
  console.log(`\nCHECK PASSED: ${steps.length} of ${steps.length} steps, collider hash ${EXPECTED_COLLIDER_HASH} (${total})`);
} else {
  console.log(`\nCHECK FAILED: ${failed.length} of ${steps.length} steps (${failed.join(', ')}) (${total})`);
}
process.exit(failed.length === 0 ? 0 : 1);
