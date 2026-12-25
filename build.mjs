// Bundles the three entry points into dist/ and copies static files next to them.
import { build, context } from 'esbuild';
import { cp, mkdir, rm } from 'node:fs/promises';

const watch = process.argv.includes('--watch');
const options = {
  entryPoints: {
    background: 'src/background/index.ts',
    content: 'src/content/index.ts',
    options: 'src/options/options.ts',
  },
  outdir: 'dist',
  bundle: true,
  format: 'iife',
  target: 'chrome120',
  // tokens.css is adopted by the content script's shadow roots, so it is bundled as a string.
  loader: { '.css': 'text' },
  sourcemap: watch ? 'inline' : false,
  logLevel: 'info',
};

await rm('dist', { recursive: true, force: true });
await mkdir('dist', { recursive: true });
await cp('static', 'dist', { recursive: true });
// The options page links the same tokens as a stylesheet.
await cp('src/shared/tokens.css', 'dist/tokens.css');

if (watch) {
  const ctx = await context(options);
  await ctx.watch();
  console.log('Watching src/ (static/ and tokens.css are copied once at start)');
} else {
  await build(options);
}
