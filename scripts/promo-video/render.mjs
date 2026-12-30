// Turns the footage from record.mjs into the promo video.
//
//   saturno-promo.mp4   1920x1080, 60 frames a second, with sound effects (gitignored)
//
// Needs ffmpeg. `node scripts/promo-video/render.mjs --stills 2 5.5` writes single frames to
// .promo/stills/ instead, to check a moment without rendering everything. `--sound` keeps the picture
// of the last render and only makes the sound again.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { cpus, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { findChrome } from '../find-chrome.mjs';
import { makeSound } from './sound.mjs';

const OUT = 'saturno-promo.mp4';
const FPS = 60;
const recording = JSON.parse(readFileSync('.promo/recording.json', 'utf8'));
const stills = process.argv[2] === '--stills' ? process.argv.slice(3).map(Number) : null;
const soundOnly = process.argv[2] === '--sound';
const frames = mkdtempSync(join(tmpdir(), 'saturno-video-'));
const workers = stills || soundOnly ? 1 : Math.max(1, Math.min(8, Math.floor((cpus().length * 2) / 3)));

/** One browser per worker: pages of the same browser take turns drawing. */
async function work(worker) {
  const browser = await chromium.launch({ executablePath: findChrome(), headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, colorScheme: 'light' });
    await page.goto(pathToFileURL(resolve('scripts/promo-video/stage.html')).href);
    const info = await page.evaluate((data) => start(data), recording);
    const draw = async (t, path) => {
      await page.evaluate((time) => seek(time), t);
      await page.screenshot({ path, type: 'jpeg', quality: 97 });
    };
    if (soundOnly) return info;
    if (stills) {
      console.log(JSON.stringify(info));
      mkdirSync('.promo/stills', { recursive: true });
      for (const [i, t] of stills.entries()) await draw(t, `.promo/stills/${String(i).padStart(2, '0')}.jpg`);
      return info;
    }
    for (let i = worker; i < info.duration * FPS; i += workers) await draw(i / FPS, join(frames, `${String(i).padStart(5, '0')}.jpg`));
    return info;
  } finally {
    await browser.close();
  }
}

try {
  const [info] = await Promise.all(Array.from({ length: workers }, (_, i) => work(i)));
  if (!stills) {
    const sound = join(frames, 'sound.wav');
    const made = join(frames, 'video.mp4');
    writeFileSync(sound, makeSound(info.cues, Math.ceil(info.duration * FPS) / FPS));
    const picture = soundOnly ? ['-i', OUT] : ['-framerate', String(FPS), '-i', join(frames, '%05d.jpg')];
    const video = soundOnly ? ['-c:v', 'copy'] : [
      '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
      '-c:v', 'libx264', '-preset', 'medium', '-crf', '15',
    ];
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...picture, '-i', sound, '-map', '0:v', '-map', '1:a', ...video, '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', made], { stdio: 'inherit' });
    writeFileSync('.promo/cues.json', JSON.stringify(info.cues));
    renameSync(made, OUT);
    console.log(`Video written to ${OUT}`);
  }
} finally {
  rmSync(frames, { recursive: true, force: true });
}
