#!/usr/bin/env node
// Deterministically generates the Mini Drifters desktop application icons and
// Steam Library custom artwork package directly from Mini Drifters' own
// canonical renderer (src/render.js) and stylesheet design tokens (style.css).
//
// Outputs:
//   desktop/assets/icons/mini-drifters-512.png              (512x512)
//   desktop/assets/icons/mini-drifters-256.png              (256x256)
//   desktop/assets/steam-artwork/icon-256x256.png           (256x256)
//   desktop/assets/steam-artwork/cover-portrait-600x900.png (600x900)
//   desktop/assets/steam-artwork/cover-landscape-920x430.png(920x430)
//   desktop/assets/steam-artwork/hero-3840x1240.png         (3840x1240, art only)
//   desktop/assets/steam-artwork/logo-1280x720.png          (1280x720, transparent PNG)
//
// Usage:
//   node desktop/scripts/generate-artwork.mjs [path/to/playwright/index.mjs]
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startLocalServer } from '../../test/support/local-server.mjs';

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));
const ICONS_DIR = fileURLToPath(new URL('../assets/icons', import.meta.url));
const STEAM_DIR = fileURLToPath(new URL('../assets/steam-artwork', import.meta.url));

const pwPath = process.env.PLAYWRIGHT_PATH
  || process.argv[2]
  || 'D:/Projects/Steeped-in-Trouble/node_modules/playwright/index.mjs';

if (!existsSync(pwPath)) {
  throw new Error(`Playwright module not found at ${pwPath}. Pass path or set PLAYWRIGHT_PATH.`);
}

const playwright = await import(pathToFileURL(resolve(pwPath)).href);
const { chromium } = playwright;

mkdirSync(ICONS_DIR, { recursive: true });
mkdirSync(STEAM_DIR, { recursive: true });

function readPngSize(filePath) {
  const buf = readFileSync(filePath);
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), bytes: buf.length };
}

/**
 * Captures a clean, native-resolution poster frame directly from Mini Drifters'
 * own src/render.js title canvas (reduced motion enabled for deterministic pose,
 * zero UI buttons or badges).
 */
async function captureTitleCanvasDataUrl(browser, serverUrl, { width, height, deviceScaleFactor = 1 }) {
  const ctx = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor,
    reducedMotion: 'reduce',
  });
  const page = await ctx.newPage();
  await page.goto(serverUrl, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => Boolean(window.__miniDrifters && document.getElementById('view')));
  // Hide UI overlays so only the canonical hairpin + drifting Muscle car canvas shows.
  await page.addStyleTag({
    content: '#menu, #sound, #hud, #prompt { display: none !important; }',
  });
  // Allow two frames so resize/title poster settles cleanly.
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const pngBuffer = await page.locator('#view').screenshot({ type: 'png' });
  await ctx.close();
  return `data:image/png;base64,${pngBuffer.toString('base64')}`;
}

async function renderHtmlToPng(browser, { html, width, height, dest, omitBackground = false }) {
  const ctx = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
  });
  const page = await ctx.newPage();
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
  await page.screenshot({ path: dest, type: 'png', omitBackground });
  await ctx.close();
  const info = readPngSize(dest);
  if (info.width !== width || info.height !== height) {
    throw new Error(`Expected ${width}x${height} for ${dest}, got ${info.width}x${info.height}`);
  }
  console.log(`Generated ${dest} (${info.width}x${info.height}, ${(info.bytes / 1024).toFixed(1)} KiB)`);
}

const SHARED_CSS = `
  :root {
    --ink: #f6f1e4;
    --amber: #ffb627;
    --orange: #f2542d;
    --burnt: #cf4a1b;
    --charcoal: #131417;
    --poster: Impact, Haettenschweiler, "Arial Narrow Bold", "Liberation Sans Narrow", "DejaVu Sans Condensed", sans-serif;
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 100%; height: 100%; overflow: hidden; }
`;

const srv = await startLocalServer({ port: 0 });
const browser = await chromium.launch({ headless: true });

try {
  // Capture high-resolution native canvas scenes directly from src/render.js
  // 1) Standard 16:9 poster canvas at 2x (2732x1536) for icons, portrait, landscape
  const poster16x9 = await captureTitleCanvasDataUrl(browser, srv.url, { width: 1366, height: 768, deviceScaleFactor: 2 });
  // 2) Ultra-wide 3840x1240 native canvas for the Steam Library Hero (zero upscaling!)
  const posterHero = await captureTitleCanvasDataUrl(browser, srv.url, { width: 3840, height: 1240, deviceScaleFactor: 1 });

  // 1. Application Icon (512x512 & 256x256) + Steam Shortcut Icon (256x256)
  // Tight, balanced crop of the drifting Muscle car on the kerbed hairpin with tire smoke,
  // plus a crisp subtle motorsport corner stripe framing the top edge.
  const makeIconHtml = (size) => `<!doctype html>
  <html><head><style>
    ${SHARED_CSS}
    body { background: var(--charcoal); position: relative; }
    .scene {
      position: absolute;
      width: ${Math.round(size * (1366 / 550))}px;
      height: ${Math.round(size * (768 / 550))}px;
      left: ${-Math.round(size * (752 / 550))}px;
      top: ${-Math.round(size * (162 / 550))}px;
    }
    .stripe {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: ${Math.max(8, Math.round(size * 0.032))}px;
      background: linear-gradient(100deg, var(--burnt) 0 56%, var(--charcoal) 56% 59%, var(--amber) 59% 80%, var(--charcoal) 80% 83%, var(--ink) 83%);
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.5);
    }
  </style></head>
  <body>
    <img class="scene" src="${poster16x9}" alt="">
    <div class="stripe"></div>
  </body></html>`;

  const icon512 = join(ICONS_DIR, 'mini-drifters-512.png');
  const icon256 = join(ICONS_DIR, 'mini-drifters-256.png');
  const steamIcon = join(STEAM_DIR, 'icon-256x256.png');

  await renderHtmlToPng(browser, { html: makeIconHtml(512), width: 512, height: 512, dest: icon512 });
  await renderHtmlToPng(browser, { html: makeIconHtml(256), width: 256, height: 256, dest: icon256 });
  copyFileSync(icon256, steamIcon);
  console.log(`Copied ${steamIcon} (256x256)`);

  // 2. Portrait Library Cover / Vertical Capsule (600x900, 2:3)
  const portraitHtml = `<!doctype html>
  <html><head><style>
    ${SHARED_CSS}
    body { background: var(--charcoal); position: relative; }
    .scene {
      position: absolute;
      width: 1460px;
      height: 821px;
      left: -790px;
      top: 210px;
    }
    .header-bg {
      position: absolute;
      top: -60px;
      left: -60px;
      right: -60px;
      height: 454px;
      background: var(--charcoal);
      transform: skewY(-5.5deg);
      transform-origin: left bottom;
      box-shadow: 0 12px 28px rgba(0, 0, 0, 0.55);
    }
    .header-stripe {
      position: absolute;
      top: 390px;
      left: -60px;
      right: -60px;
      height: 26px;
      transform: skewY(-5.5deg);
      transform-origin: left bottom;
      background: linear-gradient(180deg, var(--burnt) 0 42%, var(--charcoal) 42% 52%, var(--amber) 52% 76%, var(--charcoal) 76% 85%, var(--ink) 85%);
      box-shadow: 0 6px 16px rgba(0, 0, 0, 0.5);
    }
    .brand {
      position: relative;
      z-index: 2;
      padding: 36px 36px 0 44px;
    }
    .wordmark {
      font-family: var(--poster);
      font-weight: 400;
      font-size: 120px;
      line-height: 0.9;
      letter-spacing: 0.012em;
      color: var(--ink);
      transform: skewX(-9deg);
      transform-origin: left bottom;
      text-shadow: 0 6px 18px rgba(0, 0, 0, 0.5);
    }
    .wordmark span { display: block; }
    .wordmark span + span { color: var(--orange); }
    .tagline {
      margin-top: 18px;
      font: 400 22px/1.15 var(--poster);
      letter-spacing: 0.055em;
      color: var(--amber);
      transform: skewX(-5.5deg);
      transform-origin: left bottom;
    }
  </style></head>
  <body>
    <img class="scene" src="${poster16x9}" alt="">
    <div class="header-bg"></div>
    <div class="header-stripe"></div>
    <div class="brand">
      <div class="wordmark"><span>MINI</span><span>DRIFTERS</span></div>
      <div class="tagline">FOUR DRIFT CARS. ZERO GOOD IDEAS.</div>
    </div>
  </body></html>`;

  await renderHtmlToPng(browser, {
    html: portraitHtml,
    width: 600,
    height: 900,
    dest: join(STEAM_DIR, 'cover-portrait-600x900.png'),
  });

  // 3. Landscape Library Cover / Wide Grid Header (920x430)
  const landscapeHtml = `<!doctype html>
  <html><head><style>
    ${SHARED_CSS}
    body { background: var(--charcoal); position: relative; }
    .scene {
      position: absolute;
      width: 920px;
      height: 517px;
      left: 40px;
      top: -42px;
    }
    .panel-bg {
      position: absolute;
      top: -20px;
      bottom: -20px;
      left: -120px;
      width: 604px;
      background: var(--charcoal);
      transform: skewX(-8deg);
      box-shadow: 10px 0 28px rgba(0, 0, 0, 0.55);
    }
    .panel-stripe {
      position: absolute;
      top: -20px;
      bottom: -20px;
      left: 482px;
      width: 30px;
      transform: skewX(-8deg);
      background: linear-gradient(90deg, var(--burnt) 0 38%, var(--charcoal) 38% 50%, var(--amber) 50% 72%, var(--charcoal) 72% 84%, var(--ink) 84%);
      box-shadow: 6px 0 18px rgba(0, 0, 0, 0.45);
    }
    .brand {
      position: relative;
      z-index: 2;
      width: 458px;
      height: 100%;
      padding: 0 20px 0 40px;
      display: flex;
      flex-direction: column;
      justify-content: center;
    }
    .wordmark {
      font-family: var(--poster);
      font-weight: 400;
      font-size: 98px;
      line-height: 0.91;
      letter-spacing: 0.012em;
      color: var(--ink);
      transform: skewX(-9deg);
      transform-origin: left bottom;
    }
    .wordmark span { display: block; }
    .wordmark span + span { color: var(--orange); }
    .tagline {
      margin-top: 16px;
      padding-bottom: 14px;
      font: 400 19px/1.2 var(--poster);
      letter-spacing: 0.05em;
      color: var(--amber);
      background: repeating-linear-gradient(90deg, var(--amber) 0 16px, transparent 16px 32px) left bottom / 100% 3px no-repeat;
    }
  </style></head>
  <body>
    <img class="scene" src="${poster16x9}" alt="">
    <div class="panel-bg"></div>
    <div class="panel-stripe"></div>
    <div class="brand">
      <div class="wordmark"><span>MINI</span><span>DRIFTERS</span></div>
      <div class="tagline">FOUR DRIFT CARS. ZERO GOOD IDEAS.</div>
    </div>
  </body></html>`;

  await renderHtmlToPng(browser, {
    html: landscapeHtml,
    width: 920,
    height: 430,
    dest: join(STEAM_DIR, 'cover-landscape-920x430.png'),
  });

  // 4. Library Hero / Banner (3840x1240, pure artwork — NO text/logo baked in)
  // Left side provides clean motorsport dark contrast behind Steam's floating logo;
  // right side showcases the native 3840x1240 kerbed hairpin and drifting Muscle car.
  const heroHtml = `<!doctype html>
  <html><head><style>
    ${SHARED_CSS}
    body { background: var(--charcoal); position: relative; }
    .scene {
      position: absolute;
      inset: 0;
      width: 3840px;
      height: 1240px;
    }
    .left-panel {
      position: absolute;
      top: -60px;
      bottom: -60px;
      left: -240px;
      width: 1960px;
      background:
        repeating-linear-gradient(-22deg, rgba(255, 255, 255, 0.018) 0 120px, transparent 120px 240px),
        linear-gradient(90deg, #101114 0%, #131417 85%, #17191d 100%);
      transform: skewX(-8deg);
      box-shadow: 24px 0 64px rgba(0, 0, 0, 0.55);
    }
    .hero-stripe {
      position: absolute;
      top: -60px;
      bottom: -60px;
      left: 1716px;
      width: 96px;
      transform: skewX(-8deg);
      background: linear-gradient(90deg, var(--burnt) 0 38%, var(--charcoal) 38% 50%, var(--amber) 50% 72%, var(--charcoal) 72% 84%, var(--ink) 84%);
      box-shadow: 16px 0 42px rgba(0, 0, 0, 0.5);
    }
    .bottom-vignette {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      height: 160px;
      background: linear-gradient(180deg, transparent 0%, rgba(13, 14, 17, 0.55) 100%);
    }
  </style></head>
  <body>
    <img class="scene" src="${posterHero}" alt="">
    <div class="left-panel"></div>
    <div class="hero-stripe"></div>
    <div class="bottom-vignette"></div>
  </body></html>`;

  await renderHtmlToPng(browser, {
    html: heroHtml,
    width: 3840,
    height: 1240,
    dest: join(STEAM_DIR, 'hero-3840x1240.png'),
  });

  // 5. Transparent Library Logo (1280x720 transparent PNG)
  // Floats cleanly over the Hero banner in Steam Library / Gaming Mode.
  const logoHtml = `<!doctype html>
  <html><head><style>
    ${SHARED_CSS}
    html, body { background: transparent !important; }
    body {
      display: flex;
      flex-direction: column;
      justify-content: center;
      align-items: flex-start;
      padding: 36px 56px 36px 76px;
    }
    .wordmark {
      font-family: var(--poster);
      font-weight: 400;
      font-size: 274px;
      line-height: 0.89;
      letter-spacing: 0.012em;
      color: var(--ink);
      transform: skewX(-9deg);
      transform-origin: left bottom;
      filter: drop-shadow(0 12px 20px rgba(0, 0, 0, 0.85));
    }
    .wordmark span { display: block; }
    .wordmark span + span { color: var(--orange); }
    .tagline {
      margin-top: 26px;
      padding-bottom: 18px;
      font: 400 44px/1.15 var(--poster);
      letter-spacing: 0.06em;
      color: var(--amber);
      filter: drop-shadow(0 4px 10px rgba(0, 0, 0, 0.9));
      background: repeating-linear-gradient(90deg, var(--amber) 0 34px, transparent 34px 64px) left bottom / 100% 6px no-repeat;
    }
  </style></head>
  <body>
    <div class="wordmark"><span>MINI</span><span>DRIFTERS</span></div>
    <div class="tagline">FOUR DRIFT CARS. ZERO GOOD IDEAS.</div>
  </body></html>`;

  await renderHtmlToPng(browser, {
    html: logoHtml,
    width: 1280,
    height: 720,
    dest: join(STEAM_DIR, 'logo-1280x720.png'),
    omitBackground: true,
  });
} finally {
  await browser.close();
  await srv.stop();
}
