// End-to-end tests: loads dist/ into Chrome for Testing and drives the real extension.
// Run with `npm test`. Headless by default; set HEADFUL=1 to watch.
//
// Keys are sent to the page, so they exercise the page-level layer. The chrome.commands layer
// cannot be triggered from a test; its registration is checked, not its key presses.

import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { findChrome } from '../scripts/find-chrome.mjs';

const EXTENSION = resolve('dist');
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';

const PAGE = (name) => `<!doctype html><title>Page ${name}</title>
<body style="margin:0;font:16px sans-serif">
  <header id="fixed" style="position:fixed;top:0;left:0;right:0;height:40px;background:#222222;color:#fff;z-index:5">fixed header</header>
  <div style="height:60px"></div>
  <h1 id="title" style="margin:0;height:50px;width:400px;background:#ffddee">Page ${name}</h1>
  <a id="link1" href="/linked-1">one</a> <a id="link2" href="/linked-2">two</a>
  <div id="card" style="width:300px;height:120px;margin:20px;background:#ccffee"></div>
  <div id="tall" style="width:500px;height:2600px;background:linear-gradient(#ffffff,#3366cc)"></div>
  <div style="height:400px"></div>
</body>`;

/** A scrolling menu that closes, like most do, on a press outside itself. */
const MENU_PAGE = `<!doctype html><title>Menu</title>
<body style="margin:0;height:3000px;background:#ffffff">
  <div id="menu" style="position:fixed;left:400px;top:100px;width:300px;height:400px;overflow:auto;box-sizing:border-box;padding:10px;background:#223344">
    <div id="first" style="height:300px;background:#ccffee"></div>
    <div id="second" style="height:300px;background:#ffddee"></div>
  </div>
  <script>
    window.presses = [];
    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
      window.addEventListener(type, (e) => {
        window.presses.push(type);
        const menu = document.getElementById('menu');
        if (type === 'pointerdown' && menu && !menu.contains(e.target)) menu.remove();
      }, true);
    }
  </script>
</body>`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function until(check, what, timeoutMs = 8000) {
  const deadline = Date.now() + timeoutMs;
  let last;
  while (Date.now() < deadline) {
    try {
      last = await check();
      if (last) return last;
    } catch (e) {
      last = e;
    }
    await sleep(100);
  }
  throw new Error(`Timed out waiting for ${what}` + (last instanceof Error ? `: ${last.message}` : ''));
}

const server = http.createServer((req, res) => {
  res.setHeader('content-type', 'text/html');
  res.end(req.url === '/menu' ? MENU_PAGE : PAGE(req.url));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

const profile = mkdtempSync(join(tmpdir(), 'saturno-e2e-'));
const args = [`--disable-extensions-except=${EXTENSION}`, `--load-extension=${EXTENSION}`, '--window-size=1300,900'];
if (!process.env.HEADFUL) args.push('--headless=new');
const context = await chromium.launchPersistentContext(profile, {
  executablePath: findChrome(),
  headless: false, // headless mode comes from the flag above; Playwright's own would drop extensions
  viewport: null,
  args,
});
await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base });
const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker', { timeout: 15000 }));
const extensionId = new URL(worker.url()).host;

// ---- helpers that look at browser state through the extension's own service worker ----

const tabs = () =>
  worker.evaluate(async (base) => {
    const all = await chrome.tabs.query({});
    return all
      .sort((a, b) => a.index - b.index)
      .map((t) => ({ id: t.id, index: t.index, active: t.active, pinned: t.pinned, split: t.splitViewId, url: (t.url || t.pendingUrl || '').replace(base, '') }));
  }, base);
const tabByUrl = async (url) => (await tabs()).find((t) => t.url === url);
const splitTabs = async () => (await tabs()).filter((t) => t.split !== -1);
const lastCapture = () => worker.evaluate(() => globalThis.__saturnoLastCapture ?? null);
const resetCapture = () => worker.evaluate(() => void (globalThis.__saturnoLastCapture = null));

async function pageFor(url) {
  return until(() => context.pages().find((p) => p.url() === base + url || p.url() === url), `a page at ${url}`);
}

async function open(url) {
  const page = await context.newPage();
  await page.goto(base + url);
  await page.bringToFront();
  return page;
}

/** The capture now on the clipboard: its size and the colour of chosen pixels. */
async function clipboardImage(page, points = []) {
  return page.evaluate(async (points) => {
    const items = await navigator.clipboard.read();
    const item = items.find((i) => i.types.includes('image/png'));
    if (!item) return null;
    const bitmap = await createImageBitmap(await item.getType('image/png'));
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext('2d');
    context.drawImage(bitmap, 0, 0);
    const pixels = points.map(([x, y]) => [...context.getImageData(x, y, 1, 1).data.slice(0, 3)]);
    return { width: bitmap.width, height: bitmap.height, pixels };
  }, points);
}

/** Waits for this capture to reach the clipboard; the page copies it just after the capture ends. */
function copiedImage(page, capture, points = []) {
  return until(async () => {
    const image = await clipboardImage(page, points);
    return image && image.width === capture.width && image.height === capture.height ? image : null;
  }, 'the capture on the clipboard');
}

async function startPicker(page) {
  await page.bringToFront();
  await resetCapture();
  await page.keyboard.press(`${MOD}+Shift+Digit2`);
  await page.waitForSelector('[data-saturno="picker"]', { state: 'attached', timeout: 5000 });
}

const finishedCapture = () => until(lastCapture, 'the capture to finish', 30000);

// ---- tests ----

const results = [];
async function test(name, body) {
  try {
    await body();
    results.push([true, name]);
    console.log(`  ok    ${name}`);
  } catch (e) {
    results.push([false, name]);
    console.log(`  FAIL  ${name}\n        ${String(e.message ?? e).split('\n').join('\n        ')}`);
  }
}

console.log(`Chrome: ${await worker.evaluate(() => navigator.userAgent.match(/Chrome\/[\d.]+/)[0])}\n`);

await test('registers every action as a Chrome command, four with default keys', async () => {
  // Chrome adds its own "_execute_action" entry for the toolbar button.
  const commands = (await worker.evaluate(() => chrome.commands.getAll())).filter((c) => !c.name.startsWith('_'));
  assert.equal(commands.length, 15);
  const assigned = commands.filter((c) => c.shortcut).map((c) => c.name).sort();
  assert.deepEqual(assigned, ['capture', 'clear-unpinned', 'split-focus-1', 'split-focus-2']);
});

const pageA = await open('/a');
const dpr = await pageA.evaluate(() => devicePixelRatio);
// Drop the blank tab Chrome starts with: content scripts do not run there.
for (const page of context.pages()) if (page !== pageA) await page.close();

await test('Option+click opens the link in split view', async () => {
  await pageA.click('#link1', { modifiers: ['Alt'] });
  const panes = await until(async () => ((await splitTabs()).length === 2 ? splitTabs() : null), 'two split tabs');
  assert.deepEqual(panes.map((t) => t.url), ['/a', '/linked-1']);
  assert.equal(panes[1].active, true, 'the new pane takes focus');
  assert.equal(pageA.url(), base + '/a', 'the original page did not navigate');
});

await test('Option+click in an existing split loads the link in the other pane', async () => {
  await pageA.click('#link2', { modifiers: ['Alt'] });
  await until(async () => (await splitTabs()).map((t) => t.url).join() === '/a,/linked-2', 'the other pane to load /linked-2');
  assert.equal((await tabs()).length, 2, 'no third pane or extra tab');
});

await test('Ctrl+Shift+[ ] and Ctrl+Shift+1 2 move focus between panes', async () => {
  const right = await pageFor('/linked-2');
  await right.keyboard.press('Control+Shift+BracketLeft');
  await until(async () => (await tabByUrl('/a')).active, 'the left pane to get focus');
  await pageA.keyboard.press('Control+Shift+BracketRight');
  await until(async () => (await tabByUrl('/linked-2')).active, 'the right pane to get focus');
  await right.keyboard.press('Control+Shift+Digit1');
  await until(async () => (await tabByUrl('/a')).active, 'pane 1 to get focus');
  await pageA.keyboard.press('Control+Shift+Digit2');
  await until(async () => (await tabByUrl('/linked-2')).active, 'pane 2 to get focus');
});

await test('a key set in the options is picked up by open pages (swap panes)', async () => {
  await worker.evaluate(() => chrome.storage.sync.set({ settings: { linkSplit: true, bindings: { 'split-swap': 'Ctrl+Shift+KeyS' } } }));
  await sleep(300);
  await pageA.keyboard.press('Control+Shift+KeyS');
  await until(async () => (await splitTabs()).map((t) => t.url).join() === '/linked-2,/a', 'the panes to swap');
  await worker.evaluate(() => chrome.storage.sync.remove('settings'));
  await sleep(300);
});

await test('Ctrl+Shift+- leaves split view and keeps both tabs', async () => {
  await pageA.keyboard.press('Control+Shift+Minus');
  await until(async () => (await splitTabs()).length === 0, 'the split to end');
  assert.ok(await tabByUrl('/a'));
  assert.ok(await tabByUrl('/linked-2'));
});

await test('Ctrl+Shift+= opens a new tab in split view', async () => {
  await pageA.bringToFront();
  await pageA.keyboard.press('Control+Shift+Equal');
  const panes = await until(async () => ((await splitTabs()).length === 2 ? splitTabs() : null), 'two split tabs');
  assert.ok(panes.some((t) => t.url === '/a'));
  const fresh = panes.find((t) => t.url !== '/a');
  assert.match(fresh.url, /^chrome:\/\/newtab/);
  await worker.evaluate((id) => chrome.tabs.remove(id), fresh.id);
  await until(async () => (await splitTabs()).length === 0, 'the split to end with its tab');
});

await test('Cmd+Shift+C copies the URL, with Option as Markdown', async () => {
  await pageA.bringToFront();
  await pageA.keyboard.press(`${MOD}+Shift+KeyC`);
  await until(async () => (await pageA.evaluate(() => navigator.clipboard.readText())) === base + '/a', 'the URL on the clipboard');
  await pageA.waitForSelector('[data-saturno="toast"]', { state: 'attached' });
  await pageA.keyboard.press(`${MOD}+Alt+Shift+KeyC`);
  await until(async () => (await pageA.evaluate(() => navigator.clipboard.readText())) === `[Page /a](${base}/a)`, 'the Markdown link on the clipboard');
});

await test('Cmd+D pins and unpins the tab', async () => {
  await pageA.keyboard.press(`${MOD}+KeyD`);
  await until(async () => (await tabByUrl('/a')).pinned === true, 'the tab to be pinned');
  await pageA.keyboard.press(`${MOD}+KeyD`);
  await until(async () => (await tabByUrl('/a')).pinned === false, 'the tab to be unpinned');
});

await test('Cmd+Option+↓ and ↑ step through tabs', async () => {
  await pageA.bringToFront();
  const before = await tabs();
  const from = before.findIndex((t) => t.url === '/a');
  const next = before[(from + 1) % before.length];
  await pageA.keyboard.press(`${MOD}+Alt+ArrowDown`);
  await until(async () => (await tabs()).find((t) => t.id === next.id).active, 'the next tab to be active');
  const nextPage = await pageFor(next.url);
  await nextPage.keyboard.press(`${MOD}+Alt+ArrowUp`);
  await until(async () => (await tabByUrl('/a')).active, 'the previous tab to be active');
});

await test('capture: click an element', async () => {
  await startPicker(pageA);
  const box = await pageA.locator('#card').boundingBox();
  await pageA.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await pageA.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  const capture = await finishedCapture();
  assert.deepEqual([capture.mode, capture.width, capture.height], ['single', 300 * dpr, 120 * dpr]);
  const image = await copiedImage(pageA, capture, [[150 * dpr, 60 * dpr]]);
  assert.deepEqual(image.pixels[0], [0xcc, 0xff, 0xee], 'the picker highlight is not in the screenshot');
  assert.equal(await pageA.locator('[data-saturno="picker"]').count(), 0);
});

await test('capture: drag a region', async () => {
  await startPicker(pageA);
  await pageA.mouse.move(100, 200);
  await pageA.mouse.down();
  await pageA.mouse.move(200, 280, { steps: 4 });
  await pageA.mouse.move(300, 350, { steps: 4 });
  await pageA.mouse.up();
  const capture = await finishedCapture();
  assert.deepEqual([capture.mode, capture.width, capture.height], ['single', 200 * dpr, 150 * dpr]);
});

await test('capture: a dragged region ends where the button is released', async () => {
  await startPicker(pageA);
  await pageA.mouse.move(100, 200);
  await pageA.mouse.down();
  await pageA.mouse.move(200, 280);
  // Release further on, with no move reported in between.
  const cdp = await context.newCDPSession(pageA);
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 300, y: 350, button: 'left', clickCount: 1 });
  await cdp.detach();
  const capture = await finishedCapture();
  assert.deepEqual([capture.mode, capture.width, capture.height], ['single', 200 * dpr, 150 * dpr]);
  await pageA.mouse.up(); // Playwright still thinks the button is down
});

await test('capture: an element taller than the viewport is scrolled and stitched', async () => {
  await pageA.evaluate(() => scrollTo(0, 300));
  await startPicker(pageA);
  await pageA.mouse.move(250, 500);
  await pageA.mouse.click(250, 500);
  const capture = await finishedCapture();
  assert.deepEqual([capture.mode, capture.width, capture.height, capture.truncated], ['element', 500 * dpr, 2600 * dpr, false]);
  // The gradient must run smoothly down the whole image: no repeated tiles, no fixed header in it.
  const ys = [20, 400, 900, 1300, 1800, 2200, 2580].map((y) => y * dpr);
  const image = await copiedImage(pageA, capture, ys.map((y) => [250 * dpr, y]));
  const reds = image.pixels.map((p) => p[0]);
  assert.deepEqual([...reds].sort((a, b) => b - a), reds, `red should fall steadily, got ${reds}`);
  assert.ok(reds[0] > 240 && reds.at(-1) < 70, `gradient ends are wrong: ${reds}`);
  const state = await pageA.evaluate(() => ({ y: scrollY, header: getComputedStyle(document.getElementById('fixed')).visibility }));
  assert.deepEqual(state, { y: 300, header: 'visible' }, 'the page is put back as it was');
});

await test('capture: F in the picker captures the full page', async () => {
  await pageA.evaluate(() => scrollTo(0, 0));
  await startPicker(pageA);
  await pageA.keyboard.press('KeyF');
  const capture = await finishedCapture();
  // Scrollbars are hidden while capturing, so the image spans the whole window width.
  const page = await pageA.evaluate(() => ({ w: innerWidth, h: document.documentElement.scrollHeight }));
  assert.deepEqual([capture.mode, capture.width, capture.height], ['full', page.w * dpr, page.h * dpr]);
  // Fixed header once at the top, and not repeated further down where the tiles join.
  const image = await copiedImage(pageA, capture, [[600 * dpr, 20 * dpr], [600 * dpr, 1500 * dpr], [600 * dpr, 2500 * dpr]]);
  assert.deepEqual(image.pixels[0], [0x22, 0x22, 0x22]);
  assert.deepEqual(image.pixels.slice(1), [[255, 255, 255], [255, 255, 255]]);
});

await test('capture: Save on the toast downloads the PNG', async () => {
  await pageA.click('[data-saturno="toast"] button:has-text("Save")');
  const download = await until(async () => {
    const items = await worker.evaluate(() => chrome.downloads.search({}));
    return items.find((d) => d.state === 'complete');
  }, 'a finished download');
  assert.equal(download.mime, 'image/png');
  assert.ok(download.fileSize > 1000);
});

await test('capture: Esc closes the picker without capturing', async () => {
  await startPicker(pageA);
  await pageA.keyboard.press('Escape');
  await until(async () => (await pageA.locator('[data-saturno="picker"]').count()) === 0, 'the picker to close');
  assert.equal(await lastCapture(), null);
});

const menuPage = await open('/menu');

await test('capture: clicking an open menu captures it and leaves it open', async () => {
  await startPicker(menuPage);
  await menuPage.mouse.move(404, 300);
  await menuPage.mouse.click(404, 300);
  const capture = await finishedCapture();
  assert.deepEqual([capture.mode, capture.width, capture.height], ['single', 300 * dpr, 400 * dpr]);
  const image = await copiedImage(menuPage, capture, [[4 * dpr, 200 * dpr], [100 * dpr, 100 * dpr]]);
  assert.deepEqual(image.pixels, [[0x22, 0x33, 0x44], [0xcc, 0xff, 0xee]]);
  assert.equal(await menuPage.locator('#menu').count(), 1);
});

await test('capture: dragging around an open menu captures it', async () => {
  await startPicker(menuPage);
  await menuPage.mouse.move(390, 90);
  await menuPage.mouse.down();
  await menuPage.mouse.move(500, 300, { steps: 4 });
  await menuPage.mouse.move(710, 510, { steps: 4 });
  await menuPage.mouse.up();
  const capture = await finishedCapture();
  assert.deepEqual([capture.width, capture.height], [320 * dpr, 420 * dpr]);
  const image = await copiedImage(menuPage, capture, [[5 * dpr, 5 * dpr], [110 * dpr, 110 * dpr]]);
  assert.deepEqual(image.pixels, [[255, 255, 255], [0xcc, 0xff, 0xee]]);
  assert.deepEqual(await menuPage.evaluate(() => window.presses), [], 'the page sees no press made in the picker');
});

await test('capture: an element cut off by a scrolling parent is cropped to it', async () => {
  await startPicker(menuPage);
  await menuPage.mouse.move(500, 450);
  await menuPage.keyboard.press('Enter');
  const capture = await finishedCapture();
  // It starts 310px down the 400px menu; the rest is scrolled out of view.
  assert.deepEqual([capture.mode, capture.height], ['single', 90 * dpr]);
  const image = await copiedImage(menuPage, capture, [[100 * dpr, 2 * dpr], [100 * dpr, 88 * dpr]]);
  assert.deepEqual(image.pixels, [[0xff, 0xdd, 0xee], [0xff, 0xdd, 0xee]]);
});

await test('capture: presses reach the page again once the picker is closed', async () => {
  await menuPage.mouse.click(100, 600);
  assert.deepEqual(await menuPage.evaluate(() => window.presses), ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']);
  assert.equal(await menuPage.locator('#menu').count(), 0);
});

await menuPage.close();

await test('Cmd+Shift+K closes unpinned tabs and Undo brings them back', async () => {
  await pageA.bringToFront();
  await pageA.keyboard.press(`${MOD}+KeyD`); // pin /a so it survives
  await until(async () => (await tabByUrl('/a')).pinned, 'the tab to be pinned');
  await open('/b');
  await open('/c');
  await pageA.bringToFront();
  const before = (await tabs()).length;
  await pageA.keyboard.press(`${MOD}+Shift+KeyK`);
  await until(async () => (await tabs()).length === 1, 'the unpinned tabs to close');
  assert.equal((await tabs())[0].url, '/a');
  await pageA.click('[data-saturno="toast"] button:has-text("Undo")');
  const after = await until(async () => ((await tabs()).length === before ? tabs() : null), 'the tabs to come back');
  assert.ok(after.some((t) => t.url === '/b') && after.some((t) => t.url === '/c'));
});

await test('options page lists every action and records a new key', async () => {
  const options = await context.newPage();
  await options.goto(`chrome-extension://${extensionId}/options.html`);
  await options.waitForSelector('.row .key');
  assert.equal(await options.locator('.row:not(.head)').count(), 15);
  const row = options.locator('.row', { hasText: 'Swap panes' });
  assert.equal(await row.locator('.key').textContent(), 'Off');
  await row.locator('.key').click();
  assert.equal(await row.locator('.key').textContent(), 'Press keys…');
  await options.keyboard.press('Control+Shift+KeyY');
  await until(async () => (await row.locator('.key').textContent()) !== 'Press keys…', 'the key to be recorded');
  const stored = await worker.evaluate(async () => (await chrome.storage.sync.get('settings')).settings);
  assert.equal(stored.bindings['split-swap'], 'Ctrl+Shift+KeyY');
  await row.locator('.reset').click();
  await until(async () => (await row.locator('.key').textContent()) === 'Off', 'the key to reset');

  // A key two actions share is said in words on both rows.
  const other = options.locator('.row', { hasText: 'Focus left pane' });
  assert.equal(await options.locator('.pill.bad:visible').count(), 0);
  await row.locator('.key').click();
  await options.keyboard.press('Control+Shift+Digit1');
  await until(async () => (await options.locator('.pill.bad:visible').count()) === 2, 'both rows to show the clash');
  assert.equal(await other.locator('.pill.bad').textContent(), 'Key used twice');
  await row.locator('.reset').click();
  await until(async () => (await options.locator('.pill.bad:visible').count()) === 0, 'the clash to clear');

  // The Option+click switch stores its state.
  const toggle = options.locator('#link-split');
  const linkSplit = async () => (await worker.evaluate(async () => (await chrome.storage.sync.get('settings')).settings)).linkSplit;
  assert.equal(await toggle.getAttribute('aria-checked'), 'true');
  await toggle.click();
  await until(async () => (await toggle.getAttribute('aria-checked')) === 'false', 'the switch to turn off');
  assert.equal(await linkSplit(), false);
  await toggle.press('Space');
  await until(async () => (await toggle.getAttribute('aria-checked')) === 'true', 'the switch to turn back on');
  assert.equal(await linkSplit(), true);
  await options.close();
});

await context.close();
server.close();
rmSync(profile, { recursive: true, force: true });

const failed = results.filter(([ok]) => !ok).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
