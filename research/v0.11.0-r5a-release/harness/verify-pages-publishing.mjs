// Assembles the exact prospective GitHub Pages `_site` publishing tree matching
// `.github/workflows/ci.yml`'s deploy job, audits its complete inventory, and verifies
// live execution in Chromium and Firefox (including v0.11.0 display, Garage, gameplay,
// zero external requests, and 404 exclusion of non-published directories).
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, relative, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';

const [repoRoot, pwPath, outJsonPath] = process.argv.slice(2);
const { chromium, firefox } = await import(pathToFileURL(pwPath).href);

const stageRoot = join(tmpdir(), `md-r5a-pages-site-${Date.now()}`);
const siteDir = join(stageRoot, '_site');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.md': 'text/plain; charset=utf-8',
};

function walk(dir, base = dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full, base));
    else out.push(relative(base, full).replaceAll(sep, '/'));
  }
  return out.sort();
}

try {
  // Exact equivalent of `.github/workflows/ci.yml` deploy job lines 168-171:
  mkdirSync(join(siteDir, 'audio-lab', 'assets', 'coyote-local'), { recursive: true });
  cpSync(join(repoRoot, 'index.html'), join(siteDir, 'index.html'));
  cpSync(join(repoRoot, 'style.css'), join(siteDir, 'style.css'));
  cpSync(join(repoRoot, 'src'), join(siteDir, 'src'), { recursive: true });
  cpSync(join(repoRoot, 'radio'), join(siteDir, 'radio'), { recursive: true });
  for (const f of ['tire-foley.mp3', 'busted-voice.wav', 'ATTRIBUTION.md']) {
    cpSync(join(repoRoot, 'audio-lab', 'assets', f), join(siteDir, 'audio-lab', 'assets', f));
  }
  for (const f of ['idle.wav', 'mid.wav', 'load.wav', 'high.wav']) {
    cpSync(join(repoRoot, 'audio-lab', 'assets', 'coyote-local', f), join(siteDir, 'audio-lab', 'assets', 'coyote-local', f));
  }

  const files = walk(siteDir);
  const inventory = files.map((rel) => {
    const buf = readFileSync(join(siteDir, rel));
    return {
      path: rel,
      bytes: buf.length,
      sha256: crypto.createHash('sha256').update(buf).digest('hex'),
    };
  });
  const totalBytes = inventory.reduce((s, f) => s + f.bytes, 0);

  // Required inclusions (production core + all v0.11.0 vehicle, Garage, audio, Tour modules + assets)
  const required = [
    'index.html', 'style.css',
    'src/main.js', 'src/vehicles.js', 'src/vehicle-physics.js', 'src/vehicle-render.js',
    'src/vehicle-audio.js', 'src/vehicle-preferences.js', 'src/spinout-policy.js',
    'src/garage-ui.js', 'src/session-config.js', 'src/tour.js', 'src/tour-store.js',
    'src/tour-ui.js', 'src/medals.js', 'src/getaway-urban.js', 'src/getaway-driver.js',
    'src/analytics.js', 'src/analytics-tracker.js',
    'audio-lab/assets/tire-foley.mp3', 'audio-lab/assets/busted-voice.wav', 'audio-lab/assets/ATTRIBUTION.md',
    'audio-lab/assets/coyote-local/idle.wav', 'audio-lab/assets/coyote-local/mid.wav',
    'audio-lab/assets/coyote-local/load.wav', 'audio-lab/assets/coyote-local/high.wav',
    'radio/ATTRIBUTION.md',
  ];
  const fileSet = new Set(files);
  for (const req of required) assert.ok(fileSet.has(req), `Required production file present: ${req}`);

  // Forbidden exclusions
  const forbiddenPatterns = [
    /^research\//, /^test\//, /^docs\//, /^scripts\//, /^\.github\//, /^\.git\//,
    /^package\.json$/, /^server\.mjs$/, /^README\.md$/, /^CHANGELOG\.md$/, /^Start Game\.cmd$/,
    /^audio-lab\/[^/]+\.(html|js|css)$/, /engine-(low|high)\.wav$/, /Mustang|incar-reference/i,
  ];
  for (const rel of files) {
    for (const pat of forbiddenPatterns) {
      assert.doesNotMatch(rel, pat, `Forbidden non-published file leaked into _site: ${rel}`);
    }
  }

  // Serve `_site` under `/mini-drifters/` (matching GitHub Pages URL structure)
  const server = http.createServer((req, res) => {
    const pathname = new URL(req.url ?? '/', 'http://127.0.0.1').pathname;
    if (!pathname.startsWith('/mini-drifters/')) {
      res.writeHead(404); res.end('Not found'); return;
    }
    const rel = pathname === '/mini-drifters/' ? 'index.html' : pathname.slice('/mini-drifters/'.length);
    if (rel.includes('..') || !fileSet.has(rel)) {
      res.writeHead(404); res.end('Not found'); return;
    }
    res.writeHead(200, { 'Content-Type': MIME[extname(rel)] ?? 'application/octet-stream' });
    res.end(readFileSync(join(siteDir, rel)));
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const origin = `http://127.0.0.1:${port}`;
  const baseUrl = `${origin}/mini-drifters/`;

  // Verify excluded paths return 404
  const excluded404 = [];
  for (const probe of [
    'research/v0.11.0-r4-gameplay/REPORT.md',
    'test/support/v010/MANIFEST.json',
    'docs/RELEASE-v0.11.0.md',
    'audio-lab/index.html',
    'package.json',
    'server.mjs',
  ]) {
    const resp = await fetch(`${baseUrl}${probe}`);
    assert.equal(resp.status, 404, `Excluded path ${probe} must return 404`);
    excluded404.push({ path: probe, status: resp.status });
  }

  // Verify live serving in Chromium and Firefox
  const browserChecks = [];
  for (const [name, engine] of [['chromium', chromium], ['firefox', firefox]]) {
    const browser = await engine.launch({ headless: true });
    try {
      const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
      const page = await ctx.newPage();
      const errors = [];
      const failedResponses = [];
      const externalRequests = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
      page.on('response', (r) => { if (r.status() >= 400) failedResponses.push(`${r.status()} ${r.url()}`); });
      page.on('request', (r) => { if (new URL(r.url()).origin !== origin) externalRequests.push(r.url()); });

      await page.goto(baseUrl, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__miniDrifters);

      const title = await page.title();
      const badge = (await page.locator('.release-version').textContent()).trim();
      const tagline = (await page.locator('.tagline').textContent()).trim();
      assert.equal(title, 'Mini Drifters v0.11.0', `${name}: document.title`);
      assert.equal(badge, 'v0.11.0', `${name}: .release-version`);
      assert.equal(tagline, 'FOUR DRIFT CARS. ZERO GOOD IDEAS.', `${name}: tagline`);

      // Switch to Sport Power in Garage, launch a Circuit Tour round, drive briefly
      await page.keyboard.press('KeyV');
      await page.waitForSelector('#garage-menu:not([hidden])');
      await page.keyboard.press('Digit4');
      await page.waitForFunction(() => window.__miniDrifters.selectedVehicle() === 'sport');
      await page.keyboard.press('KeyH');
      await page.waitForFunction(() => window.__miniDrifters.selectedHandling() === 'revised');
      const s2Visible = await page.locator('#garage-s2-badge').isVisible();
      assert.equal(s2Visible, true, `${name}: Extended Recovery badge visible`);
      await page.click('#garage-back');
      await page.click('#tour-open');
      await page.waitForSelector('#tour-menu:not([hidden])');
      await page.click('#tour-start');
      await page.waitForSelector('#tour-round:not([hidden])');
      await page.click('#tour-drive');
      await page.waitForFunction(() => window.__miniDrifters.game.state === 'ready');
      await page.keyboard.down('ArrowUp');
      await page.waitForTimeout(450);
      await page.keyboard.up('ArrowUp');
      const driven = await page.evaluate(() => ({
        vehicle: window.__miniDrifters.activeVehicle(),
        handling: window.__miniDrifters.selectedHandling(),
        speed: window.__miniDrifters.game.car.speed,
        state: window.__miniDrifters.game.state,
      }));
      assert.equal(driven.vehicle, 'sport', `${name}: activeVehicle sport`);
      assert.equal(driven.handling, 'revised', `${name}: handling revised`);
      assert.ok(driven.speed > 1, `${name}: car accelerated (speed=${driven.speed})`);
      assert.deepEqual(errors, [], `${name}: zero console/page errors`);
      assert.deepEqual(failedResponses, [], `${name}: zero 4xx/5xx`);
      assert.deepEqual(externalRequests, [], `${name}: zero external requests`);

      browserChecks.push({ browser: name, title, badge, tagline, s2Visible, driven, errors: 0, failedResponses: 0, externalRequests: 0 });
    } finally {
      await browser.close();
    }
  }

  server.close();
  const result = {
    generatedAt: new Date().toISOString(),
    fileCount: inventory.length,
    totalBytes,
    totalMiB: Number((totalBytes / (1024 * 1024)).toFixed(3)),
    excluded404,
    browserChecks,
    inventory,
  };
  writeFileSync(outJsonPath, `${JSON.stringify(result, null, 2)}\n`);
  console.log(`Publishing verification PASSED: ${inventory.length} files (${result.totalMiB} MiB), 0 forbidden files, Chromium & Firefox v0.11.0 verified.`);
} finally {
  rmSync(stageRoot, { recursive: true, force: true });
}
