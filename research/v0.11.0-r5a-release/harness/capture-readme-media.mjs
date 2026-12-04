// Captures refreshed v0.11.0 README media from the actual R5A candidate served via startPagesServer:
//   1. docs/media/title_screen.png — v0.11.0 title screen (1366x768)
//   2. docs/media/garage.png — four-car production Garage with Sport Power + Extended Recovery (1366x768)
//   3. docs/media/mini_drifter1.gif — concise multi-vehicle gameplay montage (Muscle, Roadster,
//      Street, and Sport Power in Circuit Tour) encoded via ffmpeg two-pass palettegen/paletteuse.
//
// Usage:
//   node research/v0.11.0-r5a-release/harness/capture-readme-media.mjs [path/to/playwright/index.mjs]
import { mkdirSync, rmSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { startPagesServer } from '../../../test/support/local-server.mjs';
import { driftDriver } from '../../../test/support/drivers.mjs';
import { trackById } from '../../../src/track.js';

const pwArg = process.argv[2] || process.env.PLAYWRIGHT_PATH || 'D:/Projects/Steeped-in-Trouble/node_modules/playwright/index.mjs';
const { chromium } = await import(pathToFileURL(pwArg).href);

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const MEDIA_DIR = join(ROOT, 'docs', 'media');
const FRAMES_DIR = join(tmpdir(), `md-r5a-media-${Date.now()}`);
mkdirSync(FRAMES_DIR, { recursive: true });

const DIGIT_FOR = { muscle: 'Digit1', roadster: 'Digit2', street: 'Digit3', sport: 'Digit4' };

const server = await startPagesServer({ root: new URL('../../../', import.meta.url) });
const browser = await chromium.launch({ headless: true });

async function selectVehicleAndHandling(page, vehicleId, handlingId) {
  await page.waitForSelector('#menu:not([hidden])');
  await page.keyboard.press('KeyV');
  await page.waitForSelector('#garage-menu:not([hidden])');
  await page.keyboard.press(DIGIT_FOR[vehicleId]);
  await page.waitForFunction((v) => window.__miniDrifters.selectedVehicle() === v, vehicleId);
  const currentHandling = await page.evaluate(() => window.__miniDrifters.selectedHandling());
  if (currentHandling !== handlingId) {
    await page.keyboard.press('KeyH');
    await page.waitForFunction((h) => window.__miniDrifters.selectedHandling() === h, handlingId);
  }
  await page.click('#garage-back');
  await page.waitForSelector('#menu:not([hidden])');
}

async function captureDrivingClip(page, {
  vehicleId,
  handlingId,
  trackId,
  mode = 'tracks',
  warmupSeconds = 8,
  clipSeconds = 2.2,
  fps = 14,
  frameStartIdx,
}) {
  await selectVehicleAndHandling(page, vehicleId, handlingId);

  if (mode === 'tour') {
    await page.click('#tour-open');
    await page.waitForSelector('#tour-menu:not([hidden])');
    await page.click('#tour-start');
    await page.waitForSelector('#tour-round:not([hidden])');
    // Arm Joker on Round 1 so the Circuit Tour HUD shows the active Joker x2 badge too!
    const jokerBtn = page.locator('#tour-joker');
    if (await jokerBtn.isEnabled()) await jokerBtn.click();
    await page.click('#tour-drive');
  } else {
    await page.click('#tracks-open');
    await page.waitForSelector('#tracks-menu:not([hidden])');
    await page.locator(`#tracks input[value="${trackId}"]`).click({ force: true });
    await page.waitForTimeout(80);
    await page.click('#start');
  }

  await page.waitForFunction(() => window.__miniDrifters.game.state === 'ready' || window.__miniDrifters.game.state === 'racing');

  const activeTrackId = await page.evaluate(() => window.__miniDrifters.game.track.id);
  const track = trackById(activeTrackId);
  const drvOpts = vehicleId === 'roadster' ? { lateral: 10.4, tapTime: 0.36 }
    : vehicleId === 'street' ? { lateral: 9.1, tapTime: 0.28 }
    : vehicleId === 'sport' ? { lateral: 9.1, tapTime: 0.26 }
    : {};
  const drv = driftDriver(drvOpts);

  const applyKeys = async (prev, next) => {
    const map = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', handbrake: 'Space' };
    for (const [k, code] of Object.entries(map)) {
      if (!!next[k] !== !!prev[k]) {
        if (next[k]) await page.keyboard.down(code);
        else await page.keyboard.up(code);
      }
    }
  };

  let curKeys = { up: false, down: false, left: false, right: false, handbrake: false };
  const releaseAll = async () => {
    await applyKeys(curKeys, { up: false, down: false, left: false, right: false, handbrake: false });
    curKeys = { up: false, down: false, left: false, right: false, handbrake: false };
  };

  const stepDriverForMs = async (ms, onSample = null) => {
    const start = Date.now();
    let nextFrameAt = start;
    const frameInterval = 1000 / fps;
    while (Date.now() - start < ms) {
      const snap = await page.evaluate(() => {
        const g = window.__miniDrifters.game;
        if (!g || g.state === 'finished') return null;
        const c = g.car;
        return {
          ticks: g.ticks,
          car: { x: c.x, y: c.y, vx: c.vx, vy: c.vy, speed: c.speed, heading: c.heading, slipAngle: c.slipAngle },
        };
      });
      if (!snap) break;
      const inp = drv({ ...snap, track });
      await applyKeys(curKeys, inp);
      curKeys = inp;
      const now = Date.now();
      if (onSample && now >= nextFrameAt) {
        await onSample();
        nextFrameAt = Math.max(now + frameInterval * 0.5, nextFrameAt + frameInterval);
      } else {
        await new Promise((r) => setTimeout(r, 25));
      }
    }
  };

  // Warmup until the car is actively drifting into a corner (carrying slip & building combo)
  const warmupStart = Date.now();
  while (Date.now() - warmupStart < warmupSeconds * 1000) {
    await stepDriverForMs(100);
    const ready = await page.evaluate(() => {
      const g = window.__miniDrifters.game;
      return g.runTime >= 2.0 && g.scoring.drifting && Math.abs(g.car.slipAngle) > 0.30;
    });
    if (ready) break;
  }

  let idx = frameStartIdx;
  const maxFrames = Math.round(clipSeconds * fps);
  let count = 0;
  await stepDriverForMs(clipSeconds * 1000 + 1200, async () => {
    if (count >= maxFrames) return;
    const outFile = join(FRAMES_DIR, `frame_${String(idx).padStart(4, '0')}.png`);
    await page.screenshot({ path: outFile });
    idx += 1;
    count += 1;
  });

  await releaseAll();
  // Reload cleanly between clips so each clip starts with crisp state
  await page.goto(server.url, { waitUntil: 'networkidle' });
  await page.waitForSelector('#menu:not([hidden])');
  return idx;
}

try {
  // 1. Title Screen (1366x768) + 2. Four-Car Garage Screenshot (1366x768)
  {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    await page.goto(server.url, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1400);
    const titlePath = join(MEDIA_DIR, 'title_screen.png');
    await page.screenshot({ path: titlePath });
    console.log(`Captured ${titlePath} (${statSync(titlePath).size} bytes)`);

    await page.keyboard.press('KeyV');
    await page.waitForSelector('#garage-menu:not([hidden])');
    await page.keyboard.press('Digit4'); // Sport
    await page.waitForFunction(() => window.__miniDrifters.selectedVehicle() === 'sport');
    await page.keyboard.press('KeyH'); // Power -> shows Extended Recovery badge
    await page.waitForFunction(() => window.__miniDrifters.selectedHandling() === 'revised');
    await page.waitForTimeout(800);
    const garagePath = join(MEDIA_DIR, 'garage.png');
    await page.screenshot({ path: garagePath });
    console.log(`Captured ${garagePath} (${statSync(garagePath).size} bytes)`);
    await ctx.close();
  }

  // 3. Multi-Vehicle Gameplay Montage GIF (960x540 viewport -> 760x428 GIF @ 14 fps)
  {
    const ctx = await browser.newContext({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    await page.goto(server.url, { waitUntil: 'networkidle' });
    await page.waitForSelector('#menu:not([hidden])');

    let frameIdx = 0;
    const clipRanges = [];
    const clips = [
      { label: 'Muscle Classic on Original', vehicleId: 'muscle', handlingId: 'classic', trackId: 'original', mode: 'tracks', warmupSeconds: 8, clipSeconds: 2.2 },
      { label: 'Roadster Classic on Switchback', vehicleId: 'roadster', handlingId: 'classic', trackId: 'switchback', mode: 'tracks', warmupSeconds: 8, clipSeconds: 2.2 },
      { label: 'Street Power on Dockyard', vehicleId: 'street', handlingId: 'revised', trackId: 'dockyard', mode: 'tracks', warmupSeconds: 8, clipSeconds: 2.2 },
      { label: 'Sport Power in Circuit Tour', vehicleId: 'sport', handlingId: 'revised', trackId: 'original', mode: 'tour', warmupSeconds: 8, clipSeconds: 2.4 },
    ];

    for (const clip of clips) {
      const before = frameIdx;
      frameIdx = await captureDrivingClip(page, { ...clip, fps: 14, frameStartIdx: frameIdx });
      clipRanges.push({ label: clip.label, start: before, end: frameIdx - 1, frames: frameIdx - before });
      console.log(`Captured clip "${clip.label}": ${frameIdx - before} frames (${before}..${frameIdx - 1})`);
    }
    await ctx.close();

    // Two-pass palettegen + paletteuse for crisp colors and compact size (< 4 MiB)
    const palettePath = join(FRAMES_DIR, 'palette.png');
    const gifPath = join(MEDIA_DIR, 'mini_drifter1.gif');
    const inputPattern = join(FRAMES_DIR, 'frame_%04d.png');

    const p1 = spawnSync('ffmpeg', [
      '-y', '-framerate', '14', '-i', inputPattern,
      '-vf', 'scale=760:-1:flags=lanczos,palettegen=max_colors=192:stats_mode=diff',
      palettePath,
    ], { encoding: 'utf8' });
    if (p1.status !== 0) throw new Error(`ffmpeg palettegen failed: ${p1.stderr}`);

    const p2 = spawnSync('ffmpeg', [
      '-y', '-framerate', '14', '-i', inputPattern, '-i', palettePath,
      '-lavfi', 'scale=760:-1:flags=lanczos[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=3:diff_mode=rectangle',
      '-loop', '0',
      gifPath,
    ], { encoding: 'utf8' });
    if (p2.status !== 0) throw new Error(`ffmpeg paletteuse failed: ${p2.stderr}`);

    const gifBytes = statSync(gifPath).size;
    console.log(`Encoded ${gifPath} (${(gifBytes / (1024 * 1024)).toFixed(2)} MiB, ${frameIdx} frames @ 14 fps)`);

    // Save 4 representative inspection frames (midpoint of each clip) under research/v0.11.0-r5a-release/media/
    const sampleDir = join(ROOT, 'research', 'v0.11.0-r5a-release', 'media');
    mkdirSync(sampleDir, { recursive: true });
    for (let i = 0; i < clipRanges.length; i += 1) {
      const mid = Math.floor((clipRanges[i].start + clipRanges[i].end) / 2);
      const srcF = join(FRAMES_DIR, `frame_${String(mid).padStart(4, '0')}.png`);
      const dstF = join(sampleDir, `gif-sample-clip${i + 1}.png`);
      spawnSync('ffmpeg', ['-y', '-i', srcF, dstF], { encoding: 'utf8' });
    }
  }
} finally {
  await browser.close();
  await server.stop();
  rmSync(FRAMES_DIR, { recursive: true, force: true });
}
