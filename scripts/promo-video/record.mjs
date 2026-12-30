// Films the real extension for the promo video: loads dist/ into Chrome for Testing, uses it on demo
// pages, and saves what each page shows plus where the pointer was and which keys were down.
//
//   .promo/recording.json and .promo/frames/   (gitignored)
//
// Chrome's own window (tab strip, address bar) cannot be filmed this way, so stage.html draws it
// around the footage from the tab list recorded here.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { findChrome } from '../find-chrome.mjs';

const EXTENSION = resolve('dist');
const OUT = '.promo';
/** The page area in CSS pixels, and how sharp to film it. The stage zooms in up to 1.5 times. */
const VIEW = { width: 850, height: 430 };
const SCALE = 2.4;
const CHROME_UI = 87;
/** Key caps and page keys are the macOS ones, so the footage has to come from a Mac. */
if (process.platform !== 'darwin') throw new Error('Record the promo video on macOS: it shows the macOS keys.');

const page = (title, body, extra = '') => `<!doctype html><html lang="en"><meta charset="utf-8"><title>${title}</title><style>
  body { margin: 0; background: #f6f5f1; color: #1c1c1a; font: 16px/1.6 system-ui, sans-serif; }
  main { max-width: 740px; margin: 0 auto; padding: 34px 32px; }
  h1 { margin: 0 0 8px; font-size: 30px; line-height: 1.2; letter-spacing: -0.02em; width: max-content; max-width: 100%; }
  .lede { margin: 0 0 22px; color: #66665f; font-size: 17px; }
  .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; margin-bottom: 22px; }
  .card > * { pointer-events: none; } /* so the picker takes the whole card */
  .card { padding: 18px; border: 1px solid #e3e1d9; border-radius: 14px; background: #fff; }
  .card b { display: block; font-size: 26px; letter-spacing: -0.02em; }
  .card span { color: #66665f; font-size: 14px; display: block; }
  p { margin: 0 0 14px; } a { color: #2456c7; text-underline-offset: 3px; }
  ${extra}</style><main>${body}</main></html>`;
const article = 'main { max-width: 480px; } body { font-size: 17px; }';
const PAGES = {
  '/rings': page('The rings of Saturn', `<h1>The rings of Saturn</h1><p>The rings are mostly water ice, in pieces that range from dust grains to boulders the size of a house.</p><p>Gaps between them are kept open by <a id="link" href="/moons">small moons</a>, whose pull sweeps the lanes clear.</p><p>From edge to edge they span about 282,000 km, yet most are only around ten metres thick.</p>`, article),
  '/moons': page('Small moons', `<h1>Small moons</h1><p>Pan orbits inside the Encke Gap and keeps it clear of ring material.</p><p>Daphnis does the same in the narrower Keeler Gap, raising waves along its edges as it passes.</p>`, article),
  '/facts': page('Ring facts', `<h1>Ring facts</h1><p class="lede">Three numbers worth keeping.</p><div class="grid">
    <div class="card" id="one"><b>7</b><span>main rings, named in order of discovery</span></div>
    <div class="card" id="two"><b>282,000 km</b><span>reach of the ring system, edge to edge</span></div>
    <div class="card"><b>10 m</b><span>typical thickness of the main rings</span></div></div>`),
};
for (const name of ['Cassini mission', 'Ring gaps', 'Shopping list', 'Weather', 'Flight times']) PAGES[`/${name.split(' ')[0].toLowerCase()}`] = page(name, `<h1>${name}</h1><p class="lede">Another page, right where it was.</p>`);

const server = http.createServer((req, res) => {
  res.statusCode = PAGES[req.url] ? 200 : 404;
  res.setHeader('content-type', 'text/html');
  res.end(PAGES[req.url] ?? '');
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, 'frames'), { recursive: true });
const profile = mkdtempSync(join(tmpdir(), 'saturno-promo-'));
const context = await chromium.launchPersistentContext(profile, {
  executablePath: findChrome(),
  headless: false, // headless mode comes from the flag below; Playwright's own would drop extensions
  viewport: null,
  colorScheme: 'light',
  args: [
    `--disable-extensions-except=${EXTENSION}`, `--load-extension=${EXTENSION}`, '--headless=new',
    `--window-size=${VIEW.width},${VIEW.height + CHROME_UI}`, `--force-device-scale-factor=${SCALE}`, '--hide-scrollbars',
  ],
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => Date.now() / 1000;
const scenes = {};
let scene;
let files = 0;

/** Runs one scene; every time in its log counts from the scene's start. */
async function film(name, run) {
  scene = scenes[name] = { start: now(), streams: {}, cursor: [], clicks: [], keys: [], tabs: [], marks: {} };
  await run();
  scene.length = now() - scene.start;
  for (const stream of Object.values(scene.streams)) await stream.stop();
  const s = scene.start;
  for (const [key, stream] of Object.entries(scene.streams)) scene.streams[key] = stream.frames.map((f) => ({ ...f, t: f.t - s }));
  delete scene.start;
}
const mark = (name) => { scene.marks[name] = now() - scene.start; };

/** Films a page into the scene. Chrome sends a frame whenever the page's picture changes. */
async function cast(target, name) {
  const cdp = await context.newCDPSession(target);
  const frames = [];
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    const file = `frames/${String(files++).padStart(5, '0')}.jpg`;
    const bytes = Buffer.from(data, 'base64');
    writeFileSync(join(OUT, file), bytes);
    frames.push({ t: metadata.timestamp, file, wide: metadata.deviceWidth > VIEW.width * 0.75 });
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 95, everyNthFrame: 1 });
  scene.streams[name] = { frames, stop: () => cdp.detach().catch(() => {}) };
}

const ease = (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
let pointer = [VIEW.width * 0.8, VIEW.height * 0.85];
async function place(target, x, y) {
  pointer = [x, y];
  await target.mouse.move(x, y);
  scene.cursor.push([now() - scene.start, x, y]);
}
async function glide(target, [x, y], seconds) {
  const [x0, y0] = pointer;
  const began = now();
  scene.cursor.push([0.001 + began - scene.start, x0, y0]);
  for (let k = 0; k < 1; ) {
    k = Math.min(1, (now() - began) / seconds);
    // A slight arc looks like a hand, not a ruler.
    const bow = Math.sin(Math.PI * ease(k)) * 14;
    await place(target, x0 + (x - x0) * ease(k), y0 + (y - y0) * ease(k) - bow);
    await sleep(12);
  }
}
async function click(target) {
  scene.clicks.push(now() - scene.start);
  await target.mouse.down();
  await sleep(60);
  await target.mouse.up();
}
async function hold(target, key) {
  scene.keys.push([now() - scene.start, key, true]);
  await target.keyboard.down(key);
}
async function release(target, key) {
  scene.keys.push([now() - scene.start, key, false]);
  await target.keyboard.up(key);
}
async function chord(target, ...keys) {
  for (const key of keys) { await hold(target, key); await sleep(70); }
  await sleep(280);
  for (const key of keys.reverse()) await release(target, key).catch(() => {});
}
const middle = async (locator, dx = 0, dy = 0) => {
  const box = await locator.boundingBox();
  return [box.x + box.width / 2 + dx, box.y + box.height / 2 + dy];
};
const open = async (path) => {
  const tab = await context.newPage();
  await tab.goto(path.startsWith('chrome') ? path : base + path);
  return tab;
};
async function until(check, what) {
  for (let i = 0; i < 160; i++) {
    const value = await check();
    if (value) return value;
    await sleep(25);
  }
  throw new Error(`Timed out waiting for ${what}`);
}

try {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base });
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker', { timeout: 15000 }));
  const extension = `chrome-extension://${new URL(worker.url()).host}`;
  const tabs = () => worker.evaluate(async () => (await chrome.tabs.query({ currentWindow: true })).sort((a, b) => a.index - b.index)
    .map((t) => ({ id: t.id, title: t.title, pinned: t.pinned, active: t.active, split: t.splitViewId !== -1, url: t.url })));
  const logTabs = async () => scene.tabs.push([now() - scene.start, (await tabs()).filter((t) => !t.url.startsWith('about:'))]);
  const toastButton = (tab) => tab.locator('[data-saturno="toast"] button');

  // Clear of Chrome's first blank tab, which would otherwise show up in the strip.
  const rings = await open('/rings');
  for (const tab of context.pages()) if (tab !== rings) await tab.close();
  await rings.bringToFront();
  await sleep(500);

  await film('split', async () => {
    await cast(rings, 'main');
    await logTabs();
    await place(rings, 640, 360);
    await sleep(1300);
    await glide(rings, await middle(rings.locator('#link')), 0.9);
    await sleep(150);
    await hold(rings, 'Alt');
    await sleep(350);
    mark('act');
    await click(rings);
    const moons = await until(() => context.pages().find((p) => p.url() === `${base}/moons`), 'the second pane');
    await until(async () => (await tabs()).filter((t) => t.split).length === 2, 'split view');
    await logTabs();
    await cast(moons, 'side');
    mark('open');
    await sleep(250);
    await release(rings, 'Alt');
    await sleep(1500);
    mark('focus');
    await chord(moons, 'Control', 'Shift', 'Digit1');
    await until(async () => (await tabs()).find((t) => t.active)?.title === 'The rings of Saturn', 'focus on the left pane');
    await logTabs();
    await sleep(1300);
    await moons.close();
  });
  await rings.close().catch(() => {});

  const facts = await open('/facts');
  await facts.bringToFront();
  await sleep(500);
  await film('capture', async () => {
    await cast(facts, 'main');
    await logTabs();
    await place(facts, 300, 56);
    await sleep(1100);
    mark('act');
    await chord(facts, 'Meta', 'Shift', 'Digit2');
    await sleep(250);
    await glide(facts, await middle(facts.locator('#one'), 20, 14), 0.7);
    await sleep(250);
    await glide(facts, await middle(facts.locator('#two'), 24, 16), 0.6);
    await sleep(500);
    await click(facts);
    await facts.waitForSelector('[data-saturno="toast"]', { state: 'attached', timeout: 8000 });
    mark('toast');
    await sleep(2300);
  });

  for (const path of ['/cassini', '/ring', '/shopping', '/weather', '/flight']) await open(path);
  await worker.evaluate(async () => { const all = await chrome.tabs.query({}); await chrome.tabs.update(all.find((t) => t.title === 'Ring facts').id, { pinned: true, active: true }); });
  await facts.bringToFront();
  await sleep(6500); // let the capture toast go
  await film('tabs', async () => {
    await cast(facts, 'main');
    await logTabs();
    await place(facts, 640, 330);
    await sleep(1400);
    mark('act');
    await chord(facts, 'Meta', 'Shift', 'KeyK');
    await until(async () => (await tabs()).length === 1, 'the tabs to close');
    await logTabs();
    const undo = toastButton(facts);
    await undo.waitFor({ state: 'visible', timeout: 5000 });
    mark('toast');
    await sleep(900);
    await glide(facts, await middle(undo), 0.8);
    await sleep(200);
    await click(facts);
    await until(async () => (await tabs()).length === 6, 'the tabs to come back');
    await logTabs();
    // Chrome moves to a tab it restores, so film the page that is in front now.
    const landed = await until(async () => {
      const front = (await tabs()).find((t) => t.active);
      return front && context.pages().find((p) => p.url() === front.url);
    }, 'the page in front');
    if (landed !== facts) await cast(landed, 'after');
    mark('undo');
    await sleep(1500);
  });
  for (const tab of context.pages()) if (tab !== facts) await tab.close();

  const options = await open(`${extension}/options.html`);
  await options.bringToFront();
  await options.waitForSelector('.row .key');
  const off = options.locator('.key.off').first();
  await off.evaluate((key) => window.scrollTo(0, key.getBoundingClientRect().top + scrollY - 215));
  await sleep(1200);
  await film('keys', async () => {
    await cast(options, 'main');
    await logTabs();
    await place(options, 620, 350);
    await sleep(1200);
    await glide(options, await middle(off, 8, 6), 0.8);
    await sleep(150);
    mark('act');
    await click(options);
    await sleep(700);
    await chord(options, 'Control', 'Shift', 'KeyF');
    await sleep(1600);
  });

  writeFileSync(join(OUT, 'recording.json'), JSON.stringify({ view: VIEW, scenes }));
  for (const [name, s] of Object.entries(scenes)) console.log(name.padEnd(8), `${s.length.toFixed(1)}s`, Object.entries(s.streams).map(([k, f]) => `${k}: ${f.length} frames`).join(', '), JSON.stringify(s.marks));
} finally {
  await context.close();
  server.close();
  rmSync(profile, { recursive: true, force: true });
}
