// Locates a Chrome for Testing build to run the icon script and the end-to-end tests.
// Regular Google Chrome will not do: since version 137 it ignores --load-extension.
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const CANDIDATES = [
  ['Library/Caches/ms-playwright', 'Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'],
  ['.cache/ms-playwright', 'chrome'],
];

export function findChrome() {
  if (process.env.SATURNO_CHROME) return process.env.SATURNO_CHROME;
  for (const [cacheDir, binary] of CANDIDATES) {
    const cache = join(homedir(), cacheDir);
    if (!existsSync(cache)) continue;
    const builds = readdirSync(cache)
      .filter((name) => /^chromium-\d+$/.test(name))
      .sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]));
    for (const build of builds) {
      for (const flavour of readdirSync(join(cache, build))) {
        const path = join(cache, build, flavour, binary);
        if (existsSync(path)) return path;
      }
    }
  }
  throw new Error(
    'No Chrome for Testing found. Run "npx playwright install chromium", or set SATURNO_CHROME to a Chrome for Testing 155+ binary.',
  );
}
