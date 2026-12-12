// Browser qualification suite for Mini Drifters v0.11.0 R2C
// (Production Garage UI, Four Vehicle Previews, Persistent Selection,
//  Cross-Input Navigation, Menu Integration & Title Screen Refresh).
// Runs in Chromium and Firefox:
//   node test/garage-r2c-browser.mjs [/path/to/playwright/index.mjs]
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { publishedSiteFiles, startPagesServer } from './support/local-server.mjs';

const { chromium, firefox } = await import(process.argv[2] ? pathToFileURL(process.argv[2]) : 'playwright');
const root = new URL('../', import.meta.url);
const siteFiles = await publishedSiteFiles({ root });
const pagesSrv = await startPagesServer({ root, files: siteFiles });
const ORIGIN = new URL(pagesSrv.url).origin;

const SIZES = [[1024, 600], [1280, 720], [1366, 768], [1920, 1080]];

function attachCollectors(page) {
  const errors = [];
  const external = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });
  page.on('request', (r) => {
    const u = r.url();
    if (!u.startsWith('data:') && !u.startsWith('blob:') && new URL(u).origin !== ORIGIN) external.push(u);
  });
  page.on('requestfailed', (r) => errors.push(`requestfailed: ${r.url()}`));
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()}: ${r.url()}`); });
  return { errors, external };
}

async function canvasHash(page, selector, region = null) {
  return page.evaluate(([sel, reg]) => {
    const canvas = document.querySelector(sel);
    const ctx = canvas.getContext('2d');
    const sx = reg ? Math.floor(canvas.width * reg[0]) : 0;
    const sy = reg ? Math.floor(canvas.height * reg[1]) : 0;
    const sw = reg ? Math.floor(canvas.width * reg[2]) : canvas.width;
    const sh = reg ? Math.floor(canvas.height * reg[3]) : canvas.height;
    const data = ctx.getImageData(sx, sy, sw, sh).data;
    let hash = 2166136261;
    let nonZero = 0;
    for (let i = 0; i < data.length; i += 16) {
      const v = data[i] ^ (data[i + 1] << 8) ^ (data[i + 2] << 16);
      if (v) nonZero += 1;
      hash = Math.imul(hash ^ v, 16777619) >>> 0;
    }
    return { hash: hash.toString(16), nonZero };
  }, [selector, region]);
}

async function checkGarageLayout(page, width, height, label) {
  await page.setViewportSize({ width, height });
  await page.waitForTimeout(90);
  const fit = await page.evaluate(() => {
    const overlay = document.getElementById('garage-menu');
    const sheet = document.getElementById('garage-sheet');
    const sr = sheet.getBoundingClientRect();
    const controls = [
      ...document.querySelectorAll('#garage-vehicles .garage-card'),
      ...document.querySelectorAll('#garage-handlings .mode'),
      document.getElementById('garage-drive'),
      document.getElementById('garage-back'),
    ];
    const items = controls.map((el) => {
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return {
        id: el.id || el.dataset.vehicle || el.textContent.trim(),
        left: r.left, top: r.top, right: r.right, bottom: r.bottom,
        reachable: el.contains(hit),
      };
    });
    const overlaps = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
    const clashes = [];
    for (let i = 0; i < items.length; i += 1) {
      for (let j = i + 1; j < items.length; j += 1) {
        if (overlaps(items[i], items[j])) clashes.push(`${items[i].id} x ${items[j].id}`);
      }
    }
    const badge = document.getElementById('garage-s2-badge');
    const footprint = document.getElementById('garage-car-footprint');
    if (badge && footprint && !badge.hidden) {
      const br = badge.getBoundingClientRect();
      const fr = footprint.getBoundingClientRect();
      const bay = document.querySelector('.garage-bay').getBoundingClientRect();
      if (overlaps(br, fr)) clashes.push('garage-car-footprint x garage-s2-badge');
      if (br.right > bay.right + 0.5 || br.left < bay.left - 0.5) clashes.push('garage-s2-badge outside bay');
    }
    const out = items.filter((it) => it.left < -0.5 || it.top < -0.5 || it.right > innerWidth + 0.5 || it.bottom > innerHeight + 0.5);
    return {
      overlayScrolls: overlay.scrollHeight > overlay.clientHeight + 1,
      sheetFits: sr.top >= -0.5 && sr.bottom <= innerHeight + 0.5 && sr.left >= -0.5 && sr.right <= innerWidth + 0.5,
      unreachable: items.filter((it) => !it.reachable).map((it) => it.id),
      out: out.map((it) => it.id),
      clashes,
    };
  });
  assert.equal(fit.overlayScrolls, false, `${label} ${width}x${height} scrolls`);
  assert.equal(fit.sheetFits, true, `${label} ${width}x${height} sheet fits viewport`);
  assert.deepEqual(fit.unreachable, [], `${label} ${width}x${height} all controls reachable`);
  assert.deepEqual(fit.out, [], `${label} ${width}x${height} all controls inside viewport`);
  assert.deepEqual(fit.clashes, [], `${label} ${width}x${height} zero overlapping controls`);
}

async function checkBrowser(name, engine) {
  console.log(`\nChecking ${name}...`);
  const browser = await engine.launch({ headless: true });
  try {
    // -------------------------------------------------------------------------
    // 1. Title refresh, Garage previews, keyboard/mouse flows, persistence,
    //    cross-menu integration, Tour lock badge, responsive layouts (default + Arial)
    // -------------------------------------------------------------------------
    {
      const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' });
      const page = await ctx.newPage();
      const { errors, external } = attachCollectors(page);
      await page.goto(pagesSrv.url);
      await page.waitForFunction(() => window.__miniDrifters);
      await page.waitForTimeout(100);

      // Title screen refresh & zero writes on initial load
      assert.equal(await page.locator('.tagline').textContent(), 'FOUR DRIFT CARS. ZERO GOOD IDEAS.');
      assert.equal(await page.locator('#garage-active-chip').textContent(), 'Muscle · V');
      assert.equal(await page.evaluate(() => localStorage.getItem('mini-drifters-vehicle')), null, 'no storage write on load');
      assert.equal(await page.evaluate(() => !!document.getElementById('r2b-dev-bar')), false, 'no dev bar');

      // Capture Title poster right-half pixel hash for Muscle
      const posterHashes = new Map();
      posterHashes.set('muscle', (await canvasHash(page, '#view', [0.5, 0.1, 0.5, 0.85])).hash);

      // Open Garage with keyboard shortcut V
      await page.keyboard.press('KeyV');
      await page.waitForSelector('#garage-menu:not([hidden])');
      assert.equal(await page.evaluate(() => window.__miniDrifters.garage().open), true);

      // Verify all 4 mini thumbnails render non-blank, distinct art
      const thumbHashes = await page.evaluate(() => [...document.querySelectorAll('#garage-vehicles .garage-thumb')].map((c) => {
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        let h = 2166136261;
        let nz = 0;
        for (let i = 0; i < d.length; i += 8) {
          const v = d[i] ^ (d[i + 1] << 8) ^ (d[i + 2] << 16);
          if (v) nz += 1;
          h = Math.imul(h ^ v, 16777619) >>> 0;
        }
        return { h: h.toString(16), nz };
      }));
      assert.equal(thumbHashes.length, 4, '4 vehicle thumbnail cards');
      assert.ok(thumbHashes.every((t) => t.nz > 50), 'all 4 thumbs non-blank');
      assert.equal(new Set(thumbHashes.map((t) => t.h)).size, 4, 'all 4 vehicle thumbs distinct');

      // Verify reduced-motion stage stays pixel-identical across frames
      const stageA = await canvasHash(page, '#garage-stage');
      await page.waitForTimeout(160);
      const stageB = await canvasHash(page, '#garage-stage');
      assert.equal(stageA.hash, stageB.hash, 'reduced-motion keeps Garage stage completely still');

      // Cycle through all 4 vehicles via ArrowRight & Digit keys; verify distinct stage previews,
      // metadata, S2 badge scoping, and distinct dynamic Title poster cars
      const stageHashes = new Map();
      for (const [idx, vid, expectedTourLocked] of [
        [0, 'muscle', 'false'],
        [1, 'roadster', 'false'],
        [2, 'street', 'false'],
        [3, 'sport', 'false'],
      ]) {
        await page.keyboard.press(`Digit${idx + 1}`);
        await page.waitForFunction((v) => window.__miniDrifters.selectedVehicle() === v, vid);
        await page.waitForTimeout(80);
        const stage = await canvasHash(page, '#garage-stage');
        assert.ok(stage.nonZero > 100, `${vid} stage canvas non-blank`);
        stageHashes.set(vid, stage.hash);

        const ui = await page.evaluate(() => ({
          name: document.getElementById('garage-car-name').textContent,
          protectedAttr: document.getElementById('garage-status-note').dataset.protected,
          tourLockedAttr: document.getElementById('garage-status-note').dataset.tourLocked,
          s2Hidden: document.getElementById('garage-s2-badge').hidden,
        }));
        assert.ok(ui.name.length > 3, `${vid} has display name`);
        assert.equal(ui.protectedAttr, 'false', `${vid} R3 persistence enabled`);
        assert.equal(ui.tourLockedAttr, expectedTourLocked, `${vid} tour lock flag`);
        assert.equal(ui.s2Hidden, true, `${vid} Classic hides S2 badge`);
      }
      assert.equal(new Set(stageHashes.values()).size, 4, 'all 4 Garage stage renders distinct');

      // Press H inside Garage -> switches to Power -> Sport Power reveals Extended Recovery badge!
      await page.keyboard.press('KeyH');
      await page.waitForFunction(() => window.__miniDrifters.selectedHandling() === 'revised');
      const badgeState = await page.evaluate(() => {
        const el = document.getElementById('garage-s2-badge');
        return { hidden: el.hidden, text: el.textContent.trim(), rendered: getComputedStyle(el).textTransform };
      });
      assert.equal(badgeState.hidden, false, 'Sport Power shows Extended Recovery badge');
      assert.equal(badgeState.text.toUpperCase(), 'EXTENDED RECOVERY', 'Badge reads EXTENDED RECOVERY');
      assert.equal(await page.evaluate(() => document.getElementById('garage-sheet').dataset.s2), 'true');
      await checkGarageLayout(page, 1024, 600, `${name} Sport Power badge`);
      await page.setViewportSize({ width: 1366, height: 768 });

      // ArrowLeft from Sport -> Street Power -> Extended Recovery badge hides immediately!
      await page.keyboard.press('ArrowLeft');
      await page.waitForFunction(() => window.__miniDrifters.selectedVehicle() === 'street');
      assert.equal(await page.evaluate(() => document.getElementById('garage-s2-badge').hidden), true, 'Street Power hides Extended Recovery badge');

      // Responsive layout across all 4 viewports with BOTH default fonts AND Arial fallback
      for (const fallback of [false, true]) {
        await page.evaluate((fb) => {
          for (const v of ['--poster', '--body']) {
            if (fb) document.documentElement.style.setProperty(v, 'Arial, sans-serif');
            else document.documentElement.style.removeProperty(v);
          }
          window.dispatchEvent(new Event('resize'));
        }, fallback);
        for (const [w, h] of SIZES) {
          await checkGarageLayout(page, w, h, fallback ? `${name} Arial` : name);
        }
      }
      await page.evaluate(() => {
        document.documentElement.style.removeProperty('--poster');
        document.documentElement.style.removeProperty('--body');
        window.dispatchEvent(new Event('resize'));
      });
      await page.setViewportSize({ width: 1366, height: 768 });

      // Close Garage with Escape -> returns to Title focused on #garage-open with Street active
      await page.keyboard.press('Escape');
      await page.waitForSelector('#menu:not([hidden])');
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'garage-open');
      assert.equal(await page.locator('#garage-active-chip').textContent(), 'Street · V');
      await page.waitForTimeout(80);
      posterHashes.set('street', (await canvasHash(page, '#view', [0.5, 0.1, 0.5, 0.85])).hash);

      // Verify Roadster and Sport also produce distinct Title poster cars
      for (const vid of ['roadster', 'sport']) {
        await page.click('#garage-open');
        await page.click(`#garage-vehicles label[data-vehicle="${vid}"]`);
        await page.click('#garage-back');
        await page.waitForSelector('#menu:not([hidden])');
        await page.waitForTimeout(80);
        posterHashes.set(vid, (await canvasHash(page, '#view', [0.5, 0.1, 0.5, 0.85])).hash);
      }
      assert.equal(new Set(posterHashes.values()).size, 4, `Title poster reflects all 4 cars distinctly: ${JSON.stringify([...posterHashes])}`);

      // Cross-menu integration: Tracks pill -> Garage -> switch to Roadster -> Back to Tracks
      await page.click('#tracks-open');
      await page.waitForSelector('#tracks-menu:not([hidden])');
      assert.equal(await page.locator('#tracks-vehicle').textContent(), 'Sport · V');
      await page.click('#tracks-vehicle');
      await page.waitForSelector('#garage-menu:not([hidden])');
      assert.match(await page.locator('#garage-drive').textContent(), /Back to Tracks/);
      await page.click('#garage-vehicles label[data-vehicle="roadster"]');
      await page.click('#garage-drive');
      await page.waitForSelector('#tracks-menu:not([hidden])');
      assert.equal(await page.locator('#tracks-vehicle').textContent(), 'Roadster · V');
      await page.click('#tracks-back');

      // Gymkhana quick-switch via KeyV + R3 independent Roadster personal-best UI
      await page.click('#gymkhana');
      await page.waitForSelector('#gymkhana-menu:not([hidden])');
      assert.equal(await page.locator('#gymkhana-vehicle').textContent(), 'Roadster · V');
      assert.equal(await page.locator('#gymkhana-records-note').textContent(), '', 'Roadster Gymkhana storage is writable in R3');
      assert.match(await page.locator('#challenge-best-label').textContent(), /Personal best · Roadster/i);
      assert.match(await page.locator('#challenge-next').textContent(), /No medal yet\. Bronze:/i);
      assert.equal(await page.locator('#challenge-targets li').count(), 3, 'Roadster shows calibrated medal targets in R4');
      await page.keyboard.press('KeyV');
      await page.waitForSelector('#garage-menu:not([hidden])');
      assert.match(await page.locator('#garage-drive').textContent(), /Back to Gymkhana/);
      await page.click('#garage-vehicles label[data-vehicle="sport"]');
      await page.keyboard.press('Escape');
      await page.waitForSelector('#gymkhana-menu:not([hidden])');
      assert.equal(await page.locator('#gymkhana-vehicle').textContent(), 'Sport · V');
      await page.click('#gymkhana-back');

      // Circuit Tour vehicle pill: shows active vehicle & opens Garage returning to Circuit Tour (R4)
      await page.click('#tour-open');
      await page.waitForSelector('#tour-menu:not([hidden])');
      assert.equal(await page.locator('#tour-vehicle').isVisible(), true);
      assert.equal(await page.locator('#tour-vehicle').textContent(), 'Sport · V');
      await page.click('#tour-vehicle');
      await page.waitForSelector('#garage-menu:not([hidden])');
      assert.match(await page.locator('#garage-drive').textContent(), /Back to Circuit Tour/);
      await page.click('#garage-drive');
      await page.waitForSelector('#tour-menu:not([hidden])');
      await page.click('#tour-back');

      // How to Play documents V shortcut
      await page.click('#how-to-play');
      await page.waitForSelector('#help:not([hidden])');
      assert.match(await page.locator('#help-keys').textContent(), /Garage, from a menu/);
      await page.click('#help-back');

      // Persistence across reload (Sport saved in mini-drifters-vehicle)
      assert.equal(await page.evaluate(() => localStorage.getItem('mini-drifters-vehicle')), 'sport');
      await page.reload();
      await page.waitForFunction(() => window.__miniDrifters);
      const afterReload = await page.evaluate(() => ({
        selected: window.__miniDrifters.selectedVehicle(),
        chip: document.getElementById('garage-active-chip').textContent,
        audioVehicle: window.__miniDrifters.audio().vehicleId,
      }));
      assert.equal(afterReload.selected, 'sport');
      assert.equal(afterReload.chip, 'Sport · V');
      assert.equal(afterReload.audioVehicle, 'sport');

      // Corrupt/retired storage value falls back safely to Muscle
      await page.evaluate(() => localStorage.setItem('mini-drifters-vehicle', 'roadster-c'));
      await page.reload();
      await page.waitForFunction(() => window.__miniDrifters);
      assert.equal(await page.evaluate(() => window.__miniDrifters.selectedVehicle()), 'muscle');
      assert.equal(await page.locator('#garage-active-chip').textContent(), 'Muscle · V');
      // Verify Tour pill shows Muscle · V when Muscle is active (R4 multi-vehicle Circuit Tour)
      await page.click('#tour-open');
      await page.waitForSelector('#tour-menu:not([hidden])');
      assert.equal(await page.locator('#tour-vehicle').isVisible(), true, 'Tour vehicle pill shown for Muscle');
      assert.equal(await page.locator('#tour-vehicle').textContent(), 'Muscle · V');

      assert.deepEqual(errors, [], `${name} errors`);
      assert.deepEqual(external, [], `${name} external requests`);
      await ctx.close();
      console.log(`  ok: Garage previews, S2 indicator, 4x2 responsive layouts, title poster, persistence & cross-menu flows passed`);
    }

    // -------------------------------------------------------------------------
    // 2. Standard Gamepad controller navigation into & through Garage
    // -------------------------------------------------------------------------
    {
      const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
      await ctx.addInitScript(() => {
        window.__mockPad = null;
        Object.defineProperty(navigator, 'getGamepads', {
          configurable: true,
          value: () => (window.__mockPad ? [window.__mockPad] : []),
        });
      });
      const page = await ctx.newPage();
      const { errors, external } = attachCollectors(page);
      await page.goto(pagesSrv.url);
      await page.waitForFunction(() => window.__miniDrifters);

      const tap = async (btnIndex) => {
        await page.evaluate((idx) => {
          window.__mockPad.buttons[idx] = { pressed: true, value: 1 };
        }, btnIndex);
        await page.waitForTimeout(85);
        await page.evaluate((idx) => {
          window.__mockPad.buttons[idx] = { pressed: false, value: 0 };
        }, btnIndex);
        await page.waitForTimeout(85);
      };

      // Connect neutral gamepad
      await page.evaluate(() => {
        const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
        window.__mockPad = { index: 0, id: 'Mock R2C Pad', mapping: 'standard', connected: true, axes: [0, 0, 0, 0], buttons };
      });
      await page.waitForTimeout(90);

      // From tracks-open: D-pad Down x4 -> tour-open -> gymkhana -> getaway -> garage-open
      for (let i = 0; i < 4; i += 1) await tap(13);
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'garage-open', 'D-pad reaches Garage button');

      // Press A (0) -> opens Garage with checked vehicle radio focused
      await tap(0);
      await page.waitForSelector('#garage-menu:not([hidden])');
      assert.equal(await page.evaluate(() => document.activeElement?.name), 'garage-vehicle');

      // D-pad Right x2 -> Muscle -> Roadster -> Street
      await tap(15);
      assert.equal(await page.evaluate(() => window.__miniDrifters.selectedVehicle()), 'roadster');
      await tap(15);
      assert.equal(await page.evaluate(() => window.__miniDrifters.selectedVehicle()), 'street');

      // D-pad Down -> Garage handling radio, D-pad Right -> Power
      await tap(13);
      assert.equal(await page.evaluate(() => document.activeElement?.name), 'garage-handling');
      await tap(15);
      assert.equal(await page.evaluate(() => window.__miniDrifters.selectedHandling()), 'revised');

      // D-pad Down -> Drive Tracks button, A -> opens Tracks sheet with Street + Power!
      await tap(13);
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'garage-drive');
      await tap(0);
      await page.waitForSelector('#tracks-menu:not([hidden])');
      // v0.13.0 CTRL-R2: with a controller in use the keyboard-only "· V" hint is left off the
      // vehicle pill (accepted CTRL-R0 treatments A/B/C); A on the pill opens the Garage instead.
      assert.equal(await page.locator('#tracks-vehicle').textContent(), 'Street');

      // B (1) -> returns cleanly to Title
      await tap(1);
      await page.waitForSelector('#menu:not([hidden])');

      assert.deepEqual(errors, [], `${name} controller errors`);
      assert.deepEqual(external, [], `${name} controller external requests`);
      await ctx.close();
      console.log(`  ok: standard Gamepad controller navigates into & inside Garage cleanly`);
    }
  } finally {
    await browser.close();
  }
}

try {
  await checkBrowser('Chromium', chromium);
  await checkBrowser('Firefox', firefox);
  console.log('\nR2C Garage browser qualification PASSED in Chromium and Firefox.');
} finally {
  await pagesSrv.stop();
}
