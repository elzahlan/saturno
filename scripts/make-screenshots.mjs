// Takes the README screenshots: loads dist/ into Chrome for Testing, once per colour scheme,
// and photographs the settings page, the capture picker and the toast that follows a capture.
//
//   docs/screenshots/{options,picker,toast}-{dark,light}.png
//
// Run with `npm run screenshots` (it builds first).
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { findChrome } from './find-chrome.mjs';

const EXTENSION = resolve('dist');
const OUT = 'docs/screenshots';
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const WIDTH = 1280;
const HEIGHT = 800;
// The picker and toast shots sit side by side in the README, so they are taken smaller to stay readable.
const DEMO_SIZE = { width: 760, height: 500 };

// A stand-in web page for the picker to work on. It follows the colour scheme like the extension.
const DEMO = `<!doctype html>
<html lang="en">
<meta charset="utf-8" />
<meta name="color-scheme" content="light dark" />
<title>Field notes: the rings of Saturn</title>
<style>
  :root { --bg: #f6f5f1; --card: #ffffff; --text: #1c1c1a; --muted: #66665f; --line: #e3e1d9; }
  @media (prefers-color-scheme: dark) {
    :root { --bg: #111213; --card: #1a1c1e; --text: #ecebe6; --muted: #9b9a93; --line: #2a2d30; }
  }
  body { margin: 0; background: var(--bg); color: var(--text); font: 16px/1.6 system-ui, sans-serif; }
  main { max-width: 860px; margin: 0 auto; padding: 36px 32px; }
  h1 { margin: 0 0 6px; font-size: 30px; letter-spacing: -0.02em; }
  .lede { margin: 0 0 24px; color: var(--muted); font-size: 17px; }
  .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; margin-bottom: 24px; }
  .card { padding: 18px; border: 1px solid var(--line); border-radius: 14px; background: var(--card); }
  .card b { display: block; font-size: 26px; letter-spacing: -0.02em; }
  .card span { color: var(--muted); font-size: 14px; }
  p { margin: 0 0 16px; }
</style>
<main>
  <h1>Field notes: the rings of Saturn</h1>
  <p class="lede">A short reading page, used here to show the capture picker at work.</p>
  <div class="grid">
    <div class="card"><b>7</b><span>main rings, named in order of discovery</span></div>
    <div class="card" id="target"><b>282,000 km</b><span>reach of the ring system, measured from the planet</span></div>
    <div class="card"><b>10 m</b><span>typical thickness of the main rings</span></div>
  </div>
  <p>The rings are mostly water ice, in pieces that range from dust grains to boulders the size of a house.</p>
  <p>Gaps between them are kept open by small moons, whose pull sweeps the lanes clear.</p>
</main>
</html>`;

const server = http.createServer((_req, res) => {
  res.setHeader('content-type', 'text/html');
  res.end(DEMO);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

mkdirSync(OUT, { recursive: true });

for (const scheme of ['dark', 'light']) {
  const profile = mkdtempSync(join(tmpdir(), 'saturno-shots-'));
  const context = await chromium.launchPersistentContext(profile, {
    executablePath: findChrome(),
    headless: false, // headless mode comes from the flag below; Playwright's own would drop extensions
    viewport: null,
    colorScheme: scheme,
    args: [
      `--disable-extensions-except=${EXTENSION}`,
      `--load-extension=${EXTENSION}`,
      `--window-size=${WIDTH},${HEIGHT}`,
      '--force-device-scale-factor=2',
      '--headless=new',
    ],
  });
  try {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base });
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker', { timeout: 15000 }));
    const extensionId = new URL(worker.url()).host;
    const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}-${scheme}.png` });

    const options = await context.newPage();
    await options.goto(`chrome-extension://${extensionId}/options.html`);
    await options.waitForSelector('.row .key');
    await options.waitForTimeout(900); // let the entrance animation finish
    await shot(options, 'options');
    await options.close();

    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setDeviceMetricsOverride', { ...DEMO_SIZE, deviceScaleFactor: 2, mobile: false });
    await page.goto(base);
    await page.bringToFront();
    await page.keyboard.press(`${MOD}+Shift+Digit2`);
    await page.waitForSelector('[data-saturno="picker"]', { state: 'attached', timeout: 5000 });
    const box = await page.locator('#target').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 });
    await page.waitForTimeout(500);
    await shot(page, 'picker');

    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForSelector('[data-saturno="toast"]', { state: 'attached', timeout: 15000 });
    await page.mouse.move(40, 40);
    await page.waitForTimeout(700);
    await shot(page, 'toast');
  } finally {
    await context.close();
    rmSync(profile, { recursive: true, force: true });
  }
}

server.close();
console.log(`Screenshots written to ${OUT}/`);
