// Bundles the Cloudflare Worker (server/worker.js and everything it imports) into one file.
import { build } from 'esbuild';

await build({
  entryPoints: ['server/worker.js'],
  outfile: 'dist/server/index.js',
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  logLevel: 'warning',
});
