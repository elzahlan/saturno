// Builds the extension icons and the page logo from brand/saturn-512.png
// (the Saturn mark shared with the JustWatch Tracker project: black line art on white).
//
//   static/icons/icon{16,32,48,128}.png  the mark on a white rounded plate, so it reads on
//                                        light and dark toolbars alike
//   static/icons/logo.png                the mark alone on transparency, for the settings page
//
// The source has no alpha, so ink coverage is taken from darkness. Small sizes get a
// coverage boost: the strokes are a fiftieth of the mark wide and would fade out at 16 px.
import { readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { findChrome } from './find-chrome.mjs';

const SOURCE = 'brand/saturn-512.png';
const ICONS = [
  // size, share of the plate the mark fills, coverage boost
  { size: 16, fill: 0.9, boost: 3.4 },
  { size: 32, fill: 0.86, boost: 2.2 },
  { size: 48, fill: 0.84, boost: 1.6 },
  { size: 128, fill: 0.8, boost: 1 },
];
const LOGO_SIZE = 192;

const source = `data:image/png;base64,${(await readFile(SOURCE)).toString('base64')}`;
const browser = await chromium.launch({ executablePath: findChrome(), headless: true });
try {
  const page = await browser.newPage();
  const files = await page.evaluate(
    async ({ source, ICONS, LOGO_SIZE }) => {
      const image = new Image();
      image.src = source;
      await image.decode();

      // Ink coverage (0..1) per source pixel, and the box the ink sits in.
      const full = new OffscreenCanvas(image.width, image.height);
      const fullCtx = full.getContext('2d');
      fullCtx.drawImage(image, 0, 0);
      const pixels = fullCtx.getImageData(0, 0, image.width, image.height);
      let left = image.width, top = image.height, right = 0, bottom = 0;
      for (let i = 0, p = 0; i < pixels.data.length; i += 4, p++) {
        const luma = (pixels.data[i] * 299 + pixels.data[i + 1] * 587 + pixels.data[i + 2] * 114) / 1000;
        const ink = 255 - luma;
        pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = 0;
        pixels.data[i + 3] = ink;
        if (ink > 96) {
          const x = p % image.width, y = Math.floor(p / image.width);
          left = Math.min(left, x); right = Math.max(right, x);
          top = Math.min(top, y); bottom = Math.max(bottom, y);
        }
      }
      fullCtx.putImageData(pixels, 0, 0);
      const side = Math.max(right - left, bottom - top) + 1;
      const originX = (left + right + 1 - side) / 2;
      const originY = (top + bottom + 1 - side) / 2;

      /** The mark alone, scaled to `size` px square. Halves in steps: one big jump drops thin strokes. */
      const mark = (size) => {
        let current = new OffscreenCanvas(side, side);
        current.getContext('2d').drawImage(full, -originX, -originY);
        while (current.width / 2 >= size) {
          const half = new OffscreenCanvas(Math.ceil(current.width / 2), Math.ceil(current.width / 2));
          const ctx = half.getContext('2d');
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(current, 0, 0, half.width, half.height);
          current = half;
        }
        const out = new OffscreenCanvas(size, size);
        const ctx = out.getContext('2d');
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(current, 0, 0, size, size);
        return out;
      };

      const boosted = (canvas, boost) => {
        if (boost === 1) return canvas;
        const ctx = canvas.getContext('2d');
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
        for (let i = 3; i < data.data.length; i += 4) {
          data.data[i] = Math.round(255 * (1 - (1 - data.data[i] / 255) ** boost));
        }
        ctx.putImageData(data, 0, 0);
        return canvas;
      };

      const toBase64 = async (canvas) => {
        const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer());
        let binary = '';
        for (const byte of bytes) binary += String.fromCharCode(byte);
        return btoa(binary);
      };

      const files = {};
      for (const { size, fill, boost } of ICONS) {
        const canvas = new OffscreenCanvas(size, size);
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.roundRect(0, 0, size, size, size * 0.22);
        ctx.fill();
        const inner = Math.round(size * fill);
        const offset = Math.round((size - inner) / 2);
        ctx.drawImage(boosted(mark(inner), boost), offset, offset);
        files[`icon${size}.png`] = await toBase64(canvas);
      }
      files['logo.png'] = await toBase64(mark(LOGO_SIZE));
      return files;
    },
    { source, ICONS, LOGO_SIZE },
  );
  for (const [name, base64] of Object.entries(files)) {
    await writeFile(`static/icons/${name}`, Buffer.from(base64, 'base64'));
  }
} finally {
  await browser.close();
}
console.log('Icons written to static/icons/');
