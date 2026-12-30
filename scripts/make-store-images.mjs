// Builds the Chrome Web Store images from the README screenshots, at the exact sizes the store takes.
//
//   docs/store/screenshot-{1..5}.png  1280x800
//   docs/store/promo-small.png        440x280
//   docs/store/promo-marquee.png      1400x560
//
// Run `npm run screenshots` first if the settings page, picker or toast changed.
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { findChrome } from './find-chrome.mjs';

const OUT = 'docs/store';
const data = (path) => `data:image/png;base64,${readFileSync(path).toString('base64')}`;
const shot = (name) => data(`docs/screenshots/${name}.png`);
const tokens = readFileSync('src/shared/tokens.css', 'utf8');
const logo = data('static/icons/logo.png');

const STYLE = `
  ${tokens}
  * { box-sizing: border-box; }
  body { margin: 0; height: 100vh; overflow: hidden; background: var(--bg); color: var(--text); font-family: var(--font-sans); }
  body::before { content: ''; position: fixed; inset: 0; background:
    radial-gradient(620px 460px at 6% 0%, color-mix(in srgb, var(--blob-1) 24%, transparent), transparent),
    radial-gradient(700px 520px at 100% 100%, color-mix(in srgb, var(--blob-2) 34%, transparent), transparent); }
  .stage { position: relative; height: 100%; display: flex; flex-direction: column; align-items: center; padding-top: 52px; }
  h1 { margin: 0; font-size: 46px; line-height: 1.1; letter-spacing: -0.03em; }
  .sub { margin: 12px 0 34px; font-size: 21px; color: var(--muted); }
  .frame { display: block; border-radius: 16px; border: 1px solid var(--line-strong); box-shadow: var(--pop-shadow); overflow: hidden; background: var(--surface); }
  img { display: block; width: 100%; }
  .logo { filter: var(--logo-filter); }
  kbd { font: 500 0.82em var(--font-mono); padding: 3px 9px; border: 1px solid var(--line-strong); border-bottom-width: 2px; border-radius: 8px; background: var(--surface); color: var(--text); }
  .split { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; width: 1120px; height: 540px; }
  .pane { padding: 40px 38px; border-radius: 16px; border: 1px solid var(--line-strong); background: var(--surface); box-shadow: var(--pop-shadow); font-size: 23px; line-height: 1.6; color: var(--text-2); }
  .pane.on { outline: 3px solid var(--accent); outline-offset: -1px; }
  .pane h2 { margin: 0 0 20px; font-size: 38px; line-height: 1.2; letter-spacing: -0.02em; color: var(--text); }
  .pane p { margin: 0 0 16px; }
  .link { color: var(--accent); text-decoration: underline; text-underline-offset: 3px; }
  .promo { height: 100%; position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; }
  .promo h1 { margin-top: 12px; font-size: 44px; }
  .promo p { margin: 8px 0 0; font-size: 18px; color: var(--muted); }
  .marquee { position: relative; height: 100%; display: grid; grid-template-columns: 1fr 720px; align-items: center; gap: 56px; padding: 0 80px 0 96px; }
  .marquee::before { content: ''; position: absolute; inset: 0; background:
    radial-gradient(900px 620px at 0% 0%, color-mix(in srgb, var(--blob-1) 30%, transparent), transparent),
    radial-gradient(1000px 700px at 100% 100%, color-mix(in srgb, var(--blob-2) 48%, transparent), transparent); }
  .marquee > * { position: relative; }
  .marquee h1 { margin-top: 18px; font-size: 92px; line-height: 1; letter-spacing: -0.04em; }
  .marquee .tag { margin: 18px 0 0; font-size: 34px; line-height: 1.25; letter-spacing: -0.01em; color: var(--text-2); }
  .marquee .split { width: 720px; height: 330px; gap: 12px; }
  .marquee .pane { padding: 34px 32px; font-size: 25px; line-height: 1.5; }
  .marquee .pane h2 { font-size: 36px; margin-bottom: 16px; }
  .marquee .keys { position: absolute; left: 50%; bottom: -30px; transform: translateX(-50%); display: flex; align-items: center; gap: 12px; padding: 12px 22px; border-radius: 999px; border: 1px solid var(--line-strong); background: var(--surface); box-shadow: var(--pop-shadow); font-size: 25px; white-space: nowrap; }
`;

const framed = (title, sub, image, width) => `<div class="stage"><h1>${title}</h1><p class="sub">${sub}</p>
  <div class="frame" style="width:${width}px"><img src="${shot(image)}" /></div></div>`;

const IMAGES = [
  {
    name: 'screenshot-1', scheme: 'light',
    body: `<div class="stage"><h1>Open links side by side</h1><p class="sub"><kbd>Option</kbd> or <kbd>Alt</kbd> + click a link to read it in Chrome’s split view</p>
      <div class="split">
        <div class="pane"><h2>Field notes: the rings of Saturn</h2><p>The rings are mostly water ice, in pieces that range from dust grains to boulders the size of a house.</p><p>Gaps between them are kept open by <span class="link">small moons</span>, whose pull sweeps the lanes clear.</p></div>
        <div class="pane on"><h2>Small moons</h2><p>Pan orbits inside the Encke Gap and keeps it clear of ring material.</p><p>Daphnis does the same in the narrower Keeler Gap, raising waves along its edges as it passes.</p></div>
      </div></div>`,
  },
  { name: 'screenshot-2', scheme: 'light', body: framed('Capture exactly what you want', 'Point at an element, drag a region, or take the full page', 'picker-light', 880) },
  { name: 'screenshot-3', scheme: 'light', body: framed('Copied, and ready to paste', 'Every capture goes to the clipboard. Save the PNG if you need the file', 'toast-light', 880) },
  { name: 'screenshot-4', scheme: 'light', body: framed('Every shortcut is yours to change', 'Rebind a key, or switch it off. Clashes are pointed out', 'options-light', 1040) },
  { name: 'screenshot-5', scheme: 'dark', body: framed('At home in the dark', 'No account, no tracking, no network requests', 'options-dark', 1040) },
  {
    name: 'promo-small', scheme: 'light', width: 440, height: 280,
    body: `<div class="promo"><img class="logo" style="width:96px" src="${logo}" /><h1>Saturno</h1><p>Browse from the keyboard</p></div>`,
  },
  {
    name: 'promo-marquee', scheme: 'light', width: 1400, height: 560,
    body: `<div class="marquee">
      <div><img class="logo" style="width:132px" src="${logo}" /><h1>Saturno</h1><p class="tag">Browse from<br />the keyboard</p></div>
      <div><div class="split">
        <div class="pane"><h2>Rings of Saturn</h2><p>Mostly water ice, with gaps kept open by <span class="link">small moons</span>.</p></div>
        <div class="pane on"><h2>Small moons</h2><p>Pan orbits inside the Encke Gap and keeps it clear.</p></div>
      </div><div class="keys"><kbd>Option</kbd> + click</div></div></div>`,
  },
];

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: findChrome(), headless: true });
try {
  await Promise.all(
    IMAGES.map(async ({ name, scheme, body, width = 1280, height = 800 }) => {
      const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1, colorScheme: scheme });
      await page.setContent(`<!doctype html><meta charset="utf-8"><style>${STYLE}</style><body>${body}</body>`);
      await page.evaluate(() => Promise.all([...document.images].map((image) => image.decode())));
      await page.screenshot({ path: `${OUT}/${name}.png` });
    }),
  );
} finally {
  await browser.close();
}
console.log(`Store images written to ${OUT}/`);
