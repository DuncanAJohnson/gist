/**
 * Build config for the WordPress plugin (`npm run build:wordpress`).
 *
 * The site's own vite.config.ts plus a relative base and a manifest, so the
 * PHP plugin can find the hashed entry files wherever WordPress installs it.
 * Output goes to wordpress-plugin/build/app; tools/package.mjs then assembles
 * dist-wordpress/gist/ and dist-wordpress/gist.zip.
 *
 * Run from the repository root (the npm script does).
 */
import { defineConfig, mergeConfig } from 'vite'
import baseConfig from '../vite.config'

export default mergeConfig(
  baseConfig,
  defineConfig({
    base: './',
    build: {
      outDir: 'wordpress-plugin/build/app',
      emptyOutDir: true,
      manifest: true,
      // Skip the gzip size report: it is only output, and on a small VM
      // (4 GB, no swap) it is where the build runs out of memory.
      reportCompressedSize: false,
    },
  }),
)
