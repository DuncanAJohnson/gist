/**
 * Assemble the installable plugin after
 * `vite build -c wordpress-plugin/vite.config.ts` (`npm run build:wordpress`
 * runs both):
 *
 *   wordpress-plugin/gist/            PHP source
 * + wordpress-plugin/build/app/       Vite output (renderables/ included)
 * + prompts/gist-prompts.json         exported from modal_functions/ (python3)
 * → dist-wordpress/gist/              unzipped, e.g. to copy into a dev WordPress
 * → dist-wordpress/gist.zip           Plugins → Add New → Upload Plugin
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const pluginSrc = path.join(root, 'wordpress-plugin/gist');
const appSrc = path.join(root, 'wordpress-plugin/build/app');
const outRoot = path.join(root, 'dist-wordpress');
const outPlugin = path.join(outRoot, 'gist');
const rel = (p) => path.relative(root, p);

if (!fs.existsSync(path.join(appSrc, '.vite/manifest.json'))) {
  console.error('Missing build output: run vite build -c wordpress-plugin/vite.config.ts first.');
  process.exit(1);
}

fs.rmSync(outRoot, { recursive: true, force: true });
fs.mkdirSync(outRoot, { recursive: true });
fs.cpSync(pluginSrc, outPlugin, { recursive: true });
fs.cpSync(appSrc, path.join(outPlugin, 'app'), { recursive: true });
fs.rmSync(path.join(outPlugin, 'app', 'index.html'), { force: true }); // PHP renders its own document.

const run = (args) => {
  const r = spawnSync('python3', args, { cwd: root, stdio: 'inherit' });
  if (r.status !== 0) {
    console.error(`python3 ${args[0]} failed`);
    process.exit(1);
  }
};

fs.mkdirSync(path.join(outPlugin, 'prompts'), { recursive: true });
run([path.join(root, 'wordpress-plugin/tools/export_prompts.py'), path.join(outPlugin, 'prompts/gist-prompts.json')]);

// Zip with python's zipfile (no extra npm dependency): folder `gist/` at the top.
const zipPath = path.join(outRoot, 'gist.zip');
run(['-c', `
import os, sys, zipfile
src, dst = sys.argv[1], sys.argv[2]
base = os.path.dirname(src)
with zipfile.ZipFile(dst, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for d, _, files in os.walk(src):
        for f in sorted(files):
            p = os.path.join(d, f)
            z.write(p, os.path.relpath(p, base))
`, outPlugin, zipPath]);

console.log(`Plugin folder: ${rel(outPlugin)}`);
console.log(`Plugin zip:    ${rel(zipPath)} (${(fs.statSync(zipPath).size / 1024).toFixed(0)} KB)`);
