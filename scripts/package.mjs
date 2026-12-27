// Zips dist/ into saturno-<version>.zip, the file the Chrome Web Store takes.
// Run with `npm run package` (it builds first).
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const { version } = JSON.parse(readFileSync('dist/manifest.json', 'utf8'));
if (!/^\d+(\.\d+){3}$/.test(version)) throw new Error(`Expected a four-number version, got ${version}`);

for (const file of readdirSync('dist').filter((name) => name.endsWith('.js'))) {
  if (readFileSync(`dist/${file}`, 'utf8').includes('sourceMappingURL')) {
    throw new Error(`dist/${file} is a watch build with a source map. Run "npm run package".`);
  }
}

const out = resolve(`saturno-${version}.zip`);
rmSync(out, { force: true });
// The manifest has to sit at the root of the zip, so zip from inside dist/.
execFileSync('zip', ['-r', '-X', '-q', out, '.', '-x', '*.DS_Store'], { cwd: 'dist', stdio: 'inherit' });
console.log(`Wrote ${out}`);
