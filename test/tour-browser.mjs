// Circuit Tour (v0.9.0) in real browsers, Chromium and Firefox:
//   - a production mode: the title button is there with no URL switch, second after Tracks, and
//     the title column and every Tour sheet fit 1024x600, 1280x720, 1366x768 and 1920x1080
//   - the Tour sheet by keyboard, mouse and a mocked standard controller; handling changes there;
//     the Joker's rules card on the sheet
//   - whole rounds driven by the repo's scripted driver through the game's own tick(), so every
//     score is a real run: the Joker (available, selected, used; the points shown doubled and the
//     result's breakdown), a paid restart and a free one, leaving from the grid (free), a page
//     reload while driving (costs a restart), no restarts left (Leave becomes a DNF), the final
//     sheet, Rematch (same circuits and posted scores), the Joker toggled by keyboard and by
//     controller, and Retire
//   - the Joker's last chance and its locked state in the double-points final, from saved Tours
//   - a Tour round sets the ordinary circuit records; the Tour keeps its own key and touches no
//     other; an R2 research save is never read or changed; damaged data is set aside
//   - denied storage: the Tour still plays and says it cannot be saved
//   - persistence and data integrity (v0.10.0 R2A), with the Tour key's reads or writes failing
//     inside real browser storage and two tabs sharing it: a retirement that cannot be written,
//     a paid restart and a round result kept in the window through the Tour menu and saved on
//     Continue, reload after a failed write, unreadable storage never written over, a v0.9.0 save
//     resumed with its history and bests, damaged data reported, a stale tab against a same-seed
//     Rematch, a Tour that was never saved, and a final round saved once when the next Tour starts
//   - no page errors and no request leaves the page
// Needs Playwright:  node test/tour-browser.mjs [/path/to/playwright/index.mjs]
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { RECORDS_KEY } from '../src/records.js';
import { TOUR_STORE_KEY, RESEARCH_TOUR_KEY, summarise } from '../src/tour-store.js';
import { SERIES_POINTS, TOUR_FIELDS, TOUR_LENGTHS, createTour, recordRound } from '../src/tour.js';

const { chromium, firefox } = await import(process.argv[2] ? pathToFileURL(process.argv[2]) : 'playwright');
const root = new URL('../', import.meta.url);
const artifact = (name) => fileURLToPath(new URL(`artifacts/tour-${name}`, root));
await mkdir(new URL('artifacts/', root), { recursive: true });
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.md': 'text/plain; charset=utf-8' };

const server = http.createServer(async (req, res) => {
  const file = new URL(req.url, 'http://localhost').pathname.slice(1) || 'index.html';
  if (!/^(?:index\.html|style\.css|src\/[\w-]+\.js|test\/support\/drivers\.mjs|radio\/.+|audio-lab\/assets\/.+)$/.test(file)) {
    res.writeHead(404).end();
    return;
  }
  try {
    res.writeHead(200, { 'Content-Type': mime[extname(file)] ?? 'application/octet-stream' }).end(await readFile(new URL(file, root)));
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}/`;
const SIZES = [[1024, 600], [1280, 720], [1366, 768], [1920, 1080]];
const GUARD = 560; // a Tour sheet that appears by itself ignores Enter and Space for 500 ms
const KNOWN_KEYS = new Set([RECORDS_KEY, 'mini-drifters-ghosts-v1', TOUR_STORE_KEY, RESEARCH_TOUR_KEY, 'mini-drifters-sound', 'mini-drifters-handling',
  'mini-drifters-audio', 'mini-drifters-ghost', 'mini-drifters-radio',
  // v0.13.0 CTRL-R2: the bounded controller-guidance progress (seen cues), kept apart from records.
  'mini-drifters-guidance-v1']);
const JOKER_HEADLINE = 'Double your championship points in one round. Choose wisely.';

// Sound off, a mocked standard gamepad, and frames only when the test asks for them.
function installHarness({ denyStorage }) {
  if (denyStorage) {
    Storage.prototype.setItem = function setItem() { throw new DOMException('denied', 'SecurityError'); };
  } else if (!sessionStorage.getItem('tour-seeded')) {
    localStorage.setItem('mini-drifters-sound', 'off');
    sessionStorage.setItem('tour-seeded', 'yes');
  }
  const buttons = Array.from({ length: 17 }, () => ({ value: 0, pressed: false }));
  window.__pad = { index: 0, id: 'Tour Test Pad', mapping: 'standard', connected: true, axes: [0, 0, 0, 0], buttons };
  window.__padOn = false;
  Object.defineProperty(navigator, 'getGamepads', { value: () => (window.__padOn ? [window.__pad] : []) });
  window.requestAnimationFrame = (cb) => { window.__raf = cb; return 1; };
  let now = 1000;
  window.__frames = (n = 2) => { for (let i = 0; i < n; i += 1) { now += 1000 / 60; window.__raf?.(now); } };
  window.__pressPad = (idx) => {
    buttons[idx] = { value: 1, pressed: true };
    window.__frames(2);
    buttons[idx] = { value: 0, pressed: false };
    window.__frames(2);
  };
}

async function run(engine, name) {
  console.log(`Checking ${name}...`);
  const step = (label) => console.log(`  ok: ${label}`);
  const browser = await engine.launch({ headless: true });
  const errors = [];
  const external = [];
  const watch = (page) => {
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('request', (req) => { if (!req.url().startsWith(base) && !req.url().startsWith('data:')) external.push(req.url()); });
  };
  try {
    const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    watch(page);
    await page.addInitScript(installHarness, { denyStorage: false });
    const frames = (n = 2) => page.evaluate((count) => window.__frames(count), n);
    const key = async (code) => { await page.keyboard.press(code); await frames(2); };
    const tour = () => page.evaluate(() => window.__miniDrifters.tour());
    const stored = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), TOUR_STORE_KEY);
    const focused = () => page.evaluate(() => document.activeElement.id || document.activeElement.name);
    const joker = () => page.evaluate(() => ({
      state: document.getElementById('tour-joker-panel').dataset.joker,
      badge: document.getElementById('tour-joker-badge').textContent,
      text: document.getElementById('tour-joker-text').textContent,
      button: !document.getElementById('tour-joker').hidden && document.getElementById('tour-joker').getClientRects().length > 0,
      label: document.getElementById('tour-joker').textContent,
      pressed: document.getElementById('tour-joker').getAttribute('aria-pressed'),
      head: document.getElementById('tour-marks-head').textContent,
      points: [...document.querySelectorAll('#tour-marks .tour-points')].map((el) => el.textContent),
    }));
    const drive = (condition) => page.evaluate(async (cond) => {
      const { driftDriver } = await import(new URL('test/support/drivers.mjs', document.baseURI).href);
      const { tick } = await import(new URL('src/game.js', document.baseURI).href);
      const g = window.__miniDrifters.game;
      if (!window.__driver || window.__driverRun !== g.runId) { window.__driver = driftDriver(); window.__driverRun = g.runId; }
      const done = new Function('g', `return ${cond};`);
      const limit = g.ticks + 120 * 600;
      while (!done(g) && g.state !== 'finished' && g.ticks < limit) tick(g, window.__driver(g));
      return { state: g.state, completed: g.laps.completed };
    }, condition);
    // Resize, then make sure the page's own resize handler (fitTitle) has run for the new size.
    const resizeTo = async (w, h) => {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForFunction(([ww, hh]) => innerWidth === ww && innerHeight === hh, [w, h], { polling: 20 });
      await page.evaluate(() => window.dispatchEvent(new Event('resize')));
      await frames(2);
    };
    const fit = (selector) => page.evaluate((sel) => {
      const overlay = document.querySelector(sel);
      const sheet = overlay.querySelector('.sheet') ?? overlay;
      const r = sheet.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, vw: innerWidth, vh: innerHeight, scroll: overlay.scrollHeight - overlay.clientHeight };
    }, selector);
    const assertFits = async (selector, label) => {
      for (const [w, h] of SIZES) {
        await resizeTo(w, h);
        const f = await fit(selector);
        assert.ok(f.top >= 0 && f.bottom <= f.vh + 0.5 && f.left >= 0 && f.right <= f.vw + 0.5 && f.scroll <= 0, `${label} fits ${w}x${h}: ${JSON.stringify(f)}`);
        await page.screenshot({ path: artifact(`${name}-${label}-${w}x${h}.png`) });
      }
      await resizeTo(1366, 768);
    };
    // Write a saved Tour straight into the Tour's key, keeping its history and bests.
    const saveActive = (build) => page.evaluate(async ([k, source]) => {
      const T = await import(new URL('src/tour.js', document.baseURI).href);
      const active = new Function('T', `return (${source})(T);`)(T);
      const cur = JSON.parse(localStorage.getItem(k) ?? 'null') ?? { version: 1, active: null, history: [], bests: {} };
      localStorage.setItem(k, JSON.stringify({ ...cur, active: { ...active, driving: null } }));
    }, [TOUR_STORE_KEY, build.toString()]);
    const reopenTourMenu = async () => {
      if (await page.locator('#tour-menu').isVisible()) await key('Escape');
      await page.locator('#tour-open').click();
      await frames(2);
    };

    // --- 1. A production mode: no URL switch, and a research save is ignored -------------------------
    await page.goto(base);
    await page.waitForFunction(() => window.__miniDrifters, null, { polling: 50 });
    await frames(3);
    assert.ok(await page.locator('#tour-open').isVisible(), 'Circuit Tour is on the title without ?research=tour');
    assert.deepEqual(await page.locator('.title-menu button').evaluateAll((b) => b.map((x) => x.childNodes[0].textContent.trim())),
      ['Tracks', 'Circuit Tour', 'Gymkhana', 'Getaway', 'Garage', 'How to play', 'Options']);
    assert.equal(await page.locator('template').count(), 0, 'nothing waits in a template');
    assert.equal(await page.evaluate(() => document.body.dataset.research ?? null), null);
    assert.equal(await stored(), null, 'nothing is written on load');
    // A save from the R2 research build stays where it is, and is never offered to continue.
    const research = JSON.stringify({ version: 1, active: { rules: 'tour-r2-1', format: 'series', seed: 7, code: '0000007', length: 'sprint', field: 'club', handling: 'classic',
      lineup: ['original', 'dockyard', 'switchback', 'runway-27'], marks: [], round: 0, results: [], restartsLeft: 2, jokerRound: null, finalDouble: true, status: 'active', driving: null }, history: [], bests: {} });
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [RESEARCH_TOUR_KEY, research]);
    await page.reload();
    await page.waitForFunction(() => window.__miniDrifters, null, { polling: 50 });
    await frames(3);
    for (const [w, h] of SIZES) {
      await resizeTo(w, h);
      const col = await page.evaluate(() => ({ title: document.querySelector('.title').getBoundingClientRect().top,
        note: document.getElementById('analytics-note').getBoundingClientRect().bottom, vh: innerHeight,
        tour: document.getElementById('tour-open').getBoundingClientRect().right, half: innerWidth / 2 }));
      assert.ok(col.title >= 0 && col.note <= col.vh + 0.5 && col.tour <= col.half, `title column fits ${w}x${h}: ${JSON.stringify(col)}`);
      await page.screenshot({ path: artifact(`${name}-title-${w}x${h}.png`) });
    }
    await resizeTo(1366, 768);
    step('Circuit Tour is a title button with no URL switch, second after Tracks; the title fits every size');

    // --- 2. The Tour sheet by keyboard, and the Joker's rules card ---------------------------------
    await page.locator('#tracks-open').focus();
    await key('ArrowDown');
    assert.equal(await focused(), 'tour-open');
    await key('Enter');
    assert.equal((await tour()).picker, 'tour');
    assert.ok(await page.locator('#tour-menu').isVisible());
    assert.equal(await focused(), 'tour-start');
    assert.equal(await page.locator('#tour-continue').isVisible(), false, 'the research save is not offered');
    assert.equal((await page.locator('#tour-notice').textContent()).trim(), '', 'nor reported as set aside');
    assert.equal(await page.locator('#tour-formats, #tour-compare').count(), 0, 'no research Scoring choice');
    assert.ok(await page.locator('#tour-joker-rules').isVisible());
    const rules = await page.locator('#tour-joker-rules').innerText();
    assert.ok(rules.includes(JOKER_HEADLINE), rules);
    assert.match(rules, /One per Tour\. Play it on a round.s sheet before you drive, in any round but the final, which already counts double for everyone\. Save it for a circuit you.re strong on\./);
    assert.match(await page.locator('#tour-choice-note').textContent(), /Places score 10-7-5-3-2-1, and the final round counts double for everyone\. 2 restarts for the whole Tour\./);
    // Up and Down walk the stops; Left and Right change the focused choice.
    await key('ArrowDown'); // Back
    await key('ArrowDown'); // wraps to the vehicle pill
    // v0.13.0 CTRL-R2: the vehicle pill is a stop at the top of the sheet (accepted CTRL-R0
    // treatments A/B/C); Enter on it opens the Garage.
    assert.equal(await focused(), 'tour-vehicle');
    await key('ArrowDown'); // Length
    assert.equal(await focused(), 'tour-length');
    await key('ArrowRight');
    assert.equal((await tour()).choice.length, 'grand');
    assert.match(await page.locator('#tour-choice-note').textContent(), /^7 circuits.*3 restarts/);
    await key('ArrowLeft');
    assert.equal((await tour()).choice.length, 'sprint');
    await key('ArrowDown');
    assert.equal(await focused(), 'tour-field');
    await key('ArrowRight');
    assert.equal((await tour()).choice.field, 'national');
    await key('ArrowLeft');
    await key('ArrowDown');
    assert.equal(await focused(), 'tour-start', 'Length, Field, Start, Back: no Scoring stop');
    await key('KeyH');
    assert.match(await page.locator('#tour-handling').textContent(), /^Power handling/);
    await key('KeyH');
    assert.match(await page.locator('#tour-handling').textContent(), /^Classic handling/);
    await assertFits('#tour-menu', 'menu');
    await key('Escape');
    assert.ok(await page.locator('#menu').isVisible());
    assert.equal(await focused(), 'tour-open');
    step('the Tour sheet by keyboard (Length, Field, Start, Back; H for handling), the Joker rules card, Esc back; it fits');

    // --- 3. Round 1 by mouse: the Joker, a free and a paid restart ------------------------------------
    await page.locator('#tour-open').click();
    await frames(2);
    await page.locator('#tour-start').click();
    await frames(3);
    let t = await tour();
    assert.equal(t.screen, 'intro');
    assert.equal(t.live, true);
    assert.deepEqual(await page.evaluate(() => [window.__miniDrifters.game.state, window.__miniDrifters.game.paused, window.__miniDrifters.game.track.id]),
      ['ready', true, t.state.lineup[0]]);
    assert.equal(await page.locator('#tour-marks li').count(), 5);
    assert.equal(await page.locator('#paused').isVisible(), false);
    assert.match(await page.locator('#tour-round-eyebrow').textContent(), /Round 1 of 4/);
    const lineupText = await page.locator('#tour-lineup').textContent();
    const names = await page.evaluate((ids) => ids.map((id) => document.querySelector(`#tracks label[data-track="${id}"] .track-name`).textContent), t.state.lineup);
    for (const n of names) assert.ok(lineupText.includes(n), `the lineup names ${n}`);
    assert.match(await page.locator('#tour-stakes').textContent(), /win the round and you lead the Tour/i);
    let j = await joker();
    assert.deepEqual([j.state, j.badge, j.button, j.label, j.pressed], ['available', 'Joker available', true, 'Play Joker', 'false']);
    assert.match(j.text, /^Play it to double your points in this round: a win would score 20 instead of 10\. One per Tour, never in the final\./);
    assert.deepEqual(j.points, SERIES_POINTS.slice(0, 5).map((p) => `${p} pts`.replace(/^1 pts$/, '1 pt')));
    await assertFits('#tour-round', 'intro');
    await page.locator('#tour-joker').click();
    await frames(2);
    assert.equal((await tour()).joker, true);
    j = await joker();
    assert.deepEqual([j.state, j.badge, j.label, j.pressed], ['selected', 'Joker selected ×2', 'Joker selected ×2', 'true']);
    assert.equal(j.head, 'Scores to beat · your points ×2');
    assert.deepEqual(j.points, SERIES_POINTS.slice(0, 5).map((p) => `${p * 2} pts`), 'the points column shows what each place is worth with the Joker');
    assert.match(j.text, /^Your points this round are doubled\. It is spent when you finish the round; leave the round and you keep it\./);
    await assertFits('#tour-round', 'intro-joker-selected');
    await page.screenshot({ path: artifact(`${name}-joker-selected.png`) });
    await page.locator('#tour-drive').click();
    await frames(2);
    assert.deepEqual(await page.evaluate(() => [window.__miniDrifters.game.paused, window.__miniDrifters.tour().screen]), [false, null]);
    // R on the grid is free.
    await key('KeyR');
    assert.equal((await tour()).state.restartsLeft, 2);
    // Once the car has moved, R uses one of the Tour's restarts.
    await drive('g.laps.completed >= 1');
    await frames(2);
    assert.equal((await tour()).driving, 0);
    assert.equal((await stored()).active.driving, 0, 'the store knows this round is being driven');
    assert.ok(await page.locator('#tour-hud').isVisible());
    assert.match(await page.locator('#tour-hud-round').textContent(), /^Round 1\/4 · Joker ×2$/);
    const hud = await page.evaluate(() => {
      const g = window.__miniDrifters.game;
      const t = window.__miniDrifters.tour().state;
      const score = g.scoring.score - g.forfeited;
      return { shown: document.getElementById('tour-hud-place').textContent, expected: `P${t.marks[0].filter((m) => m.score >= score).length + 1}` };
    });
    assert.equal(hud.shown, hud.expected);
    await page.screenshot({ path: artifact(`${name}-hud.png`) });
    await key('KeyR');
    await frames(2);
    t = await tour();
    assert.equal(t.state.restartsLeft, 1);
    assert.equal(t.driving, null);
    assert.equal(t.joker, true, 'a restart keeps the Joker selected for the round');
    assert.equal(t.state.jokerRound, null, 'and it is not spent yet');
    assert.equal(await page.evaluate(() => window.__miniDrifters.game.state), 'ready');
    assert.match(await page.locator('#banner').textContent(), /RESTART — 1 LEFT/);
    assert.equal((await stored()).active.restartsLeft, 1);
    step('round sheet over the paused grid; the Joker available then selected (points ×2); R free on the grid, paid once moving; the HUD');

    // Drive the round out: the result, the points, and the ordinary circuit records.
    await drive("g.state === 'finished'");
    await frames(3);
    t = await tour();
    assert.equal(t.screen, 'result');
    assert.ok(await page.locator('#tour-result').isVisible());
    assert.equal(await page.locator('#results').isVisible(), false, 'the ordinary results sheet stays hidden');
    assert.equal(await page.locator('#tour-hud').isVisible(), false);
    const r1 = t.state.results[0];
    const runScore = await page.evaluate(() => window.__miniDrifters.game.results.score);
    assert.equal(r1.score, runScore);
    assert.equal(r1.joker, true);
    assert.equal(t.state.jokerRound, 0);
    assert.equal(r1.points, SERIES_POINTS[r1.position - 1] * 2);
    const placePts = SERIES_POINTS[r1.position - 1];
    const ptsText = (n) => (n === 1 ? '1 pt' : `${n} pts`);
    assert.ok((await page.locator('#tour-result-line').textContent()).endsWith(`· P${r1.position} = ${ptsText(placePts)} × 2 Joker = ${ptsText(placePts * 2)}`));
    assert.match(await page.locator('#tour-result-notes').textContent(), new RegExp(`^Joker played: your ${ptsText(placePts)} for P${r1.position} became ${ptsText(placePts * 2)}\\. It is used for the rest of the Tour\\.`));
    assert.deepEqual(await page.locator('#tour-result-round li[data-player]').evaluate((li) => [li.dataset.joker, li.querySelector('.tour-points').textContent, li.querySelector('.tour-move').textContent]),
      ['true', `+${placePts * 2}`, '×2']);
    const records = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), RECORDS_KEY);
    assert.equal(records.tracks[r1.trackId].classic.scoring['scoring-2'].score, runScore, 'a Tour round sets the ordinary circuit record');
    assert.equal((await stored()).active.round, 1);
    assert.equal((await stored()).active.jokerRound, 0, 'the played Joker is saved');
    await page.screenshot({ path: artifact(`${name}-joker-result.png`) });
    await assertFits('#tour-result', 'result');
    step(`round 1 scored ${runScore} (P${r1.position}: ${placePts} × 2 Joker = ${r1.points}), explained on the result, and set the ordinary circuit record`);

    // --- 4. Round 2: the Joker used; leave from the grid (free), continue, reload while driving -------
    await page.waitForTimeout(GUARD);
    await key('Enter');
    t = await tour();
    assert.equal(t.screen, 'intro');
    assert.equal(t.state.round, 1);
    j = await joker();
    assert.deepEqual([j.state, j.badge, j.button], ['used', 'Joker used', false]);
    assert.match(j.text, new RegExp(`^Played in round 1 \\(.+: ${ptsText(placePts)} → ${ptsText(placePts * 2)}\\)\\.$`));
    assert.equal(j.head, 'Scores to beat');
    await page.screenshot({ path: artifact(`${name}-joker-used.png`) });
    await key('Escape');
    t = await tour();
    assert.equal(t.picker, 'tour');
    assert.ok(await page.locator('#tour-continue').isVisible());
    assert.match(await page.locator('#tour-continue-text').textContent(), /Round 2 of 4: .+\. P\d on \d+ pts?\. Joker used in round 1 \(/);
    assert.match(await page.locator('#tour-notice').textContent(), /Tour saved/);
    assert.equal(t.state.restartsLeft, 1, 'leaving from the grid costs nothing');
    assert.equal(await focused(), 'tour-resume');
    await key('Enter');
    assert.equal((await tour()).screen, 'intro');
    await page.waitForTimeout(GUARD);
    await key('Enter'); // Drive
    await drive('g.laps.completed >= 1');
    await frames(2);
    assert.equal((await stored()).active.driving, 1);
    await page.reload();
    await page.waitForFunction(() => window.__miniDrifters, null, { polling: 50 });
    await frames(3);
    await page.locator('#tour-open').click();
    await frames(2);
    await page.locator('#tour-resume').click();
    await frames(3);
    t = await tour();
    assert.equal(t.state.restartsLeft, 0, 'closing the page while driving used a restart');
    assert.equal(t.state.round, 1, 'and the round is driven again');
    assert.equal(t.state.jokerRound, 0, 'the Joker stays played across the reload');
    assert.equal(t.screen, 'intro');
    step('the Joker shows as used; leaving from the grid is free; a reload mid-round costs a restart on Continue');

    // --- 5. No restarts left: R refuses and Leave is a DNF; finish rounds 2 and 3 ---------------------
    await page.locator('#tour-drive').click();
    await frames(2);
    await drive('g.laps.completed >= 1');
    await frames(2);
    await key('KeyR');
    await frames(1);
    assert.match(await page.locator('#banner').textContent(), /NO RESTARTS LEFT/);
    assert.equal(await page.evaluate(() => window.__miniDrifters.game.laps.completed), 1, 'the run carries on');
    await key('KeyP');
    assert.ok(await page.locator('#paused').isVisible());
    assert.equal((await page.locator('#paused .return-title').textContent()).trim(), 'Leave (DNF)');
    assert.equal(await page.locator('#restart').isDisabled(), true);
    assert.match(await page.locator('#paused-note').textContent(), /DNF/);
    await page.screenshot({ path: artifact(`${name}-pause-no-restarts.png`) });
    await key('KeyP');
    await drive("g.state === 'finished'");
    await frames(3);
    assert.equal((await tour()).screen, 'result');
    assert.doesNotMatch(await page.locator('#tour-result-line').textContent(), /Joker/, 'only the Joker round shows it');
    await page.waitForTimeout(GUARD);
    await key('Enter');
    await page.waitForTimeout(GUARD);
    await key('Enter');
    await drive("g.state === 'finished'");
    await frames(3);
    assert.equal((await tour()).state.round, 3);
    assert.match(await page.locator('#tour-result-notes').textContent(), /Next: .+, the double-points final\./);
    step('with no restarts left, R refuses, Restart is disabled and leaving would be a DNF');

    // --- 6. Round 4 by controller, the final sheet, Rematch, the Joker by keyboard and controller -------
    await page.waitForTimeout(GUARD);
    await page.evaluate(() => { window.__padOn = true; window.__frames(3); });
    await page.evaluate(() => window.__pressPad(0)); // A: Next round
    await frames(2);
    assert.equal((await tour()).screen, 'intro');
    assert.match(await page.locator('#tour-stakes').textContent(), /^Final round: /);
    assert.match(await page.locator('#tour-round-eyebrow').textContent(), /Round 4 of 4 · Final round · double points$/);
    assert.deepEqual(await joker().then((x) => x.points), SERIES_POINTS.slice(0, 5).map((p) => `${p * 2} pts`), 'the final shows double points for every place');
    await page.screenshot({ path: artifact(`${name}-final-round-intro.png`) });
    await page.waitForTimeout(GUARD);
    await page.evaluate(() => window.__pressPad(0)); // A: Drive
    assert.equal((await tour()).screen, null);
    await page.evaluate(() => { window.__padOn = false; window.__frames(2); });
    await drive("g.state === 'finished'");
    await frames(3);
    t = await tour();
    assert.equal(t.screen, 'final');
    assert.equal(t.state.status, 'complete');
    const r4 = t.state.results[3];
    assert.equal(r4.points, SERIES_POINTS[r4.position - 1] * 2, 'the final counted double');
    const finalState = await stored();
    assert.equal(finalState.active, null);
    assert.equal(finalState.history[0].code, t.state.code);
    assert.equal(finalState.bests['sprint|club|classic'].finished, 1);
    const place = Number((await page.locator('#tour-final-standings li[data-player] .tour-place').textContent()).slice(1));
    assert.equal(finalState.history[0].outcome.place, place);
    assert.equal(await page.locator('#tour-final').getAttribute('data-trophy'), ['gold', 'silver', 'bronze'][place - 1] ?? '');
    assert.match(await page.locator('#tour-final-best').textContent(), /Joker used in round 1 \(/);
    assert.equal(await page.locator('#tour-final-rounds li[data-joker]').count(), 1);
    await assertFits('#tour-final', 'final');
    // Rematch: the same circuits against the same posted scores, and a fresh Joker.
    await page.waitForTimeout(GUARD);
    await key('Enter');
    const rematch = await tour();
    assert.equal(rematch.state.code, t.state.code);
    assert.deepEqual(rematch.state.lineup, t.state.lineup);
    assert.deepEqual(rematch.state.marks, t.state.marks);
    assert.equal(rematch.state.round, 0);
    assert.equal(rematch.state.jokerRound, null);
    assert.equal(rematch.state.restartsLeft, 2);
    assert.equal((await joker()).state, 'available');
    // The Joker by keyboard: Down to it, Enter to select, Enter again to take it back.
    await page.waitForTimeout(GUARD);
    await page.locator('#tour-drive').focus();
    await key('ArrowDown');
    assert.equal(await focused(), 'tour-joker');
    await key('Enter');
    assert.deepEqual([(await tour()).joker, (await joker()).state], [true, 'selected']);
    assert.equal(await focused(), 'tour-joker', 'the focus stays on the Joker');
    await key('Enter');
    assert.deepEqual([(await tour()).joker, (await joker()).state], [false, 'available']);
    // And by controller: Down to it, A to select, A to take it back.
    await page.locator('#tour-drive').focus();
    await page.evaluate(() => { window.__padOn = true; window.__frames(3); });
    await page.evaluate(() => window.__pressPad(13)); // Down
    assert.equal(await focused(), 'tour-joker');
    await page.evaluate(() => window.__pressPad(0));
    assert.deepEqual([(await tour()).joker, (await joker()).state], [true, 'selected']);
    await page.evaluate(() => window.__pressPad(0));
    assert.deepEqual([(await tour()).joker, (await joker()).state], [false, 'available']);
    await page.evaluate(() => { window.__padOn = false; window.__frames(2); });
    await page.locator('#tour-round-leave').click();
    await frames(2);
    assert.match(await page.locator('#tour-continue-text').textContent(), /Joker available\.$/);
    await page.locator('#tour-retire').click();
    await page.locator('#ctrl-confirm-accept').click(); // v0.13.0 CTRL-R2: Native Console confirms first
    await frames(2);
    const retired = await stored();
    assert.equal(retired.active, null);
    assert.equal(retired.history[0].status, 'retired');
    assert.equal(retired.bests['sprint|club|classic'].finished, 1, 'a retired Tour earns nothing');
    step(`round 4 by controller counted double; finished P${place}; Rematch repeats the field with a fresh Joker; the Joker toggles by keyboard and controller; Retire`);

    // --- 7. The Joker's last chance, and locked in the double-points final, from saved Tours -----------
    await saveActive((T) => [0, 1].reduce((x) => T.recordRound(x, { score: 0 }), T.createTour({ seed: 4242 })));
    await reopenTourMenu();
    await page.locator('#tour-resume').click();
    await frames(3);
    j = await joker();
    assert.deepEqual([j.state, j.badge, j.button], ['available', 'Joker · last chance', true]);
    assert.match(j.text, /The final counts double already, so this is the last round it can be played\.$/);
    await page.screenshot({ path: artifact(`${name}-joker-last-chance.png`) });
    await key('Escape');
    await saveActive((T) => [0, 1, 2].reduce((x) => T.recordRound(x, { score: 0 }), T.createTour({ seed: 4242 })));
    await reopenTourMenu();
    await page.locator('#tour-resume').click();
    await frames(3);
    j = await joker();
    assert.deepEqual([j.state, j.badge, j.button], ['locked', 'Joker unused', false]);
    assert.equal(j.text, 'The final already counts double for everyone, so the Joker cannot be played here.');
    await page.screenshot({ path: artifact(`${name}-joker-locked-final.png`) });
    await assertFits('#tour-round', 'intro-final');
    await key('Escape');
    await page.locator('#tour-retire').click();
    await page.locator('#ctrl-confirm-accept').click(); // v0.13.0 CTRL-R2: Native Console confirms first
    await frames(2);
    step('a saved Tour shows the Joker\'s last chance before the final, and locks it in the final');

    // --- 8. Storage: damaged data, the Tour's key and nobody else's, the research save untouched -------
    await page.evaluate((k) => localStorage.setItem(k, '{not json'), TOUR_STORE_KEY);
    await reopenTourMenu();
    assert.equal(await page.locator('#tour-continue').isVisible(), false);
    await page.locator('#tour-start').click();
    await frames(3);
    assert.equal((await tour()).screen, 'intro');
    assert.equal((await stored()).version, 1, 'damaged data is replaced by the next Tour');
    await key('Escape');
    await page.locator('#tour-retire').click();
    await page.locator('#ctrl-confirm-accept').click(); // v0.13.0 CTRL-R2: Native Console confirms first
    await frames(2);
    const keys = await page.evaluate(() => Object.keys(localStorage));
    for (const k of keys) assert.ok(KNOWN_KEYS.has(k), `unexpected storage key ${k}`);
    assert.ok(keys.includes(TOUR_STORE_KEY));
    assert.equal(await page.evaluate((k) => localStorage.getItem(k), RESEARCH_TOUR_KEY), research, 'the research save is untouched');
    step(`damaged data is set aside; storage keys: ${keys.sort().join(', ')}`);
    await context.close();

    // --- 9. Denied storage: the Tour still plays, and says so -----------------------------------------
    const denied = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' });
    const page2 = await denied.newPage();
    watch(page2);
    await page2.addInitScript(installHarness, { denyStorage: true });
    await page2.goto(base);
    await page2.waitForFunction(() => window.__miniDrifters, null, { polling: 50 });
    await page2.evaluate(() => window.__frames(3));
    await page2.locator('#tour-open').click();
    await page2.evaluate(() => window.__frames(2));
    await page2.locator('#tour-start').click();
    await page2.evaluate(() => window.__frames(2));
    // The first write fails as the Tour starts: back on the sheet, it says so, and the Tour is
    // still there to continue in this window.
    await page2.keyboard.press('Escape');
    await page2.evaluate(() => window.__frames(2));
    assert.match(await page2.locator('#tour-store-note').textContent(), /Tour storage is unavailable: a Tour can be driven, but not saved or resumed\./);
    assert.ok(await page2.locator('#tour-continue').isVisible());
    await page2.locator('#tour-resume').click();
    await page2.evaluate(() => window.__frames(2));
    await page2.locator('#tour-joker').click();
    await page2.locator('#tour-drive').click();
    await page2.evaluate(async () => {
      const { driftDriver } = await import(new URL('test/support/drivers.mjs', document.baseURI).href);
      const { tick } = await import(new URL('src/game.js', document.baseURI).href);
      const g = window.__miniDrifters.game;
      const d = driftDriver();
      while (g.state !== 'finished' && g.ticks < 120 * 600) tick(g, d(g));
      window.__frames(3);
    });
    assert.equal(await page2.evaluate(() => window.__miniDrifters.tour().screen), 'result');
    assert.match(await page2.locator('#tour-result-notes').textContent(), /could not be saved/);
    assert.equal(await page2.evaluate(() => window.__miniDrifters.tour().state.jokerRound), 0, 'the Joker still counts in this window');
    await denied.close();
    step('with storage denied the Tour plays on, the Joker still counts, and it says the round could not be saved');

    // --- 10. Persistence and data integrity (v0.10.0 R2A: MD-007, MD-016, MD-017, MD-018) ------------
    // Real browser storage, with the Tour key's reads or writes made to throw from inside the page
    // (as a full or blocked store throws), and two tabs sharing one origin's storage. Every
    // scenario runs in a fresh context; all of them run, and any failures are reported together.
    await persistenceScenarios(browser, { name, step, watch });

    assert.deepEqual(errors, [], 'no page errors');
    assert.deepEqual(external, [], 'no request leaves the page');
    step('no page errors, no external requests');
  } finally {
    await browser.close();
  }
}

// The Tour key's own reads and writes can be made to fail, as a blocked or full store fails.
function installTourFaults(storeKey) {
  const getItem = Storage.prototype.getItem;
  const setItem = Storage.prototype.setItem;
  Storage.prototype.getItem = function get(k) {
    if (k === storeKey && window.__failTourRead) throw new DOMException('The operation is insecure.', 'SecurityError');
    return getItem.call(this, k);
  };
  Storage.prototype.setItem = function set(k, v) {
    if (k === storeKey && window.__failTourWrite) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    return setItem.call(this, k, v);
  };
  window.__rawTour = () => { const was = window.__failTourRead; window.__failTourRead = false; try { return localStorage.getItem(storeKey); } finally { window.__failTourRead = was; } };
}

// A saved Tour as the store keeps it. `attempt` is left out for a Tour exactly as v0.9.0 saved it.
const savedTour = (t, attemptId) => ({ ...t, ...(attemptId ? { attempt: attemptId } : {}), driving: null });
const legacyStore = () => {
  const done = [0, 1, 2, 3].reduce((t) => recordRound(t, { score: 999999 }), createTour({ seed: 900 }));
  return {
    version: 1,
    active: savedTour(recordRound(createTour({ seed: 4510 }), { score: 5000 })),
    history: [summarise(done)],
    bests: { 'sprint|club|classic': { finished: 3, champion: 1, podium: 2, sweeps: 1, bestPlace: 1, bestTrophy: 'gold', bestPoints: 50 } },
  };
};

async function persistenceScenarios(browser, { name, step, watch }) {
  const failures = [];
  const open = async (context) => {
    const page = await context.newPage();
    watch(page);
    await page.addInitScript(installHarness, { denyStorage: false });
    await page.addInitScript(installTourFaults, TOUR_STORE_KEY);
    await page.goto(base);
    await page.waitForFunction(() => window.__miniDrifters, null, { polling: 50 });
    await page.evaluate(() => window.__frames(3));
    return page;
  };
  const kit = (page) => {
    const frames = (n = 2) => page.evaluate((count) => window.__frames(count), n);
    const click = async (selector) => { await page.locator(selector).click(); await frames(2); };
    return {
      frames, click,
      key: async (code) => { await page.keyboard.press(code); await frames(2); },
      tour: () => page.evaluate(() => window.__miniDrifters.tour()),
      raw: () => page.evaluate(() => window.__rawTour()),
      stored: () => page.evaluate(() => JSON.parse(window.__rawTour() ?? 'null')),
      write: (data) => page.evaluate(([k, v]) => localStorage.setItem(k, v), [TOUR_STORE_KEY, typeof data === 'string' ? data : JSON.stringify(data)]),
      fail: (what, on) => page.evaluate(([w, v]) => { window[w === 'read' ? '__failTourRead' : '__failTourWrite'] = v; }, [what, on]),
      notice: () => page.locator('#tour-notice').textContent(),
      storeNote: () => page.locator('#tour-store-note').textContent(),
      continueShown: () => page.locator('#tour-continue').isVisible(),
      continueText: () => page.locator('#tour-continue-text').textContent(),
      focused: () => page.evaluate(() => document.activeElement.id),
      // v0.13.0 CTRL-R2: Native Console (the default) asks before retiring a Tour, with focus on
      // Keep Tour (accepted CTRL-R0 treatment B); confirming runs the same retirement as before.
      retire: async () => {
        await click('#tour-retire');
        assert.ok(await page.locator('#ctrl-confirm-modal').isVisible(), 'Retire asks first');
        assert.equal(await page.evaluate(() => document.activeElement.id), 'ctrl-confirm-cancel', 'focus starts on Keep Tour');
        await click('#ctrl-confirm-accept');
      },
      reload: async () => {
        await page.reload();
        await page.waitForFunction(() => window.__miniDrifters, null, { polling: 50 });
        await frames(3);
      },
      menu: async () => {
        if (await page.locator('#tour-menu').isVisible()) { await page.keyboard.press('Escape'); await frames(2); }
        await click('#tour-open');
      },
      drive: (condition) => page.evaluate(async (cond) => {
        const { driftDriver } = await import(new URL('test/support/drivers.mjs', document.baseURI).href);
        const { tick } = await import(new URL('src/game.js', document.baseURI).href);
        const g = window.__miniDrifters.game;
        if (!window.__driver || window.__driverRun !== g.runId) { window.__driver = driftDriver(); window.__driverRun = g.runId; }
        const done = new Function('g', `return ${cond};`);
        const limit = g.ticks + 120 * 600;
        while (!done(g) && g.state !== 'finished' && g.ticks < limit) tick(g, window.__driver(g));
        window.__frames(3);
        return g.state;
      }, condition),
    };
  };
  const scenario = async (label, body) => {
    const started = Date.now();
    const seconds = () => ((Date.now() - started) / 1000).toFixed(1);
    const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' });
    try {
      await body(context);
      step(`${label} (${seconds()} s)`);
    } catch (error) {
      failures.push(`${label}: ${error.message.split('\n')[0]}`);
      console.log(`  FAILED: ${label} (${seconds()} s)\n    ${error.message.split('\n').slice(0, 8).join('\n    ')}`);
      const pages = context.pages();
      if (pages.length) await pages[pages.length - 1].screenshot({ path: artifact(`${name}-failed-${label.split(' ')[0]}.png`) }).catch(() => {});
    } finally {
      await context.close();
    }
  };

  await scenario('D-01: Continue shows the active Tour settings for every supported combination', async (context) => {
    const k = kit(await open(context));
    for (const length of Object.values(TOUR_LENGTHS)) {
      for (const field of Object.values(TOUR_FIELDS)) {
        for (const [handling, name] of [['classic', 'Classic'], ['revised', 'Power']]) {
          const active = savedTour(createTour({ seed: 4510, length: length.id, field: field.id, handling }));
          await k.write({ version: 1, active, history: [], bests: {} });
          await k.menu();
          assert.equal(await k.focused(), 'tour-resume');
          assert.ok((await k.continueText()).startsWith(`${length.name} · ${field.name} · ${name} · Round 1 of ${length.rounds}: `));
        }
      }
    }
  });

  await scenario('Continue reconciles a removed Tour and replaces the stale saved notice', async (context) => {
    const page = await open(context);
    const k = kit(page);
    await k.click('#tour-open');
    await k.click('#tour-start');
    await k.key('Escape');
    assert.match(await k.notice(), /^Tour saved\./);
    await page.evaluate((key) => localStorage.removeItem(key), TOUR_STORE_KEY);
    assert.ok(await k.continueShown());
    await k.click('#tour-resume');
    assert.equal(await k.continueShown(), false);
    assert.match(await k.notice(), /^The saved Tour changed\./);
    assert.doesNotMatch(await k.notice(), /Tour saved/);
    assert.equal(await k.focused(), 'tour-start');
  });

  await scenario('D-03: missing or protected storage cannot retire the Tour and leaves visible focus', async (context) => {
    const page = await open(context);
    const a = kit(page);
    const otherPage = await open(context);
    const b = kit(otherPage);
    const active = savedTour(createTour({ seed: 4510 }), 'retirement-conflict');
    const data = { version: 1, active, history: [], bests: {} };

    for (const [replacement, description] of [
      [null, /saved Tour was removed/],
      ['{damaged', /saved Tour data is damaged/],
      [JSON.stringify({ ...data, version: 999 }), /incompatible version or rules/],
    ]) {
      await b.write(data);
      await a.menu();
      assert.ok(await a.continueShown());
      if (replacement === null) await otherPage.evaluate((key) => localStorage.removeItem(key), TOUR_STORE_KEY);
      else await b.write(replacement);
      await page.locator('#tour-retire').focus();
      if (replacement === null) {
        await page.evaluate(() => { window.__padOn = true; window.__frames(3); });
        await page.evaluate(() => window.__pressPad(0));
        // v0.13.0 CTRL-R2: the confirm opens on Keep Tour; Right then A retires.
        assert.equal(await a.focused(), 'ctrl-confirm-cancel');
        await page.evaluate(() => window.__pressPad(15));
        assert.equal(await a.focused(), 'ctrl-confirm-accept');
        await page.evaluate(() => window.__pressPad(0));
        await a.frames(2);
      } else {
        await a.key('Enter');
        // v0.13.0 CTRL-R2: the confirm opens on Keep Tour; Right then Enter retires.
        assert.equal(await a.focused(), 'ctrl-confirm-cancel');
        await a.key('ArrowRight');
        await a.key('Enter');
      }
      assert.match(await a.notice(), description);
      assert.equal(await a.raw(), replacement);
      assert.equal(await a.continueShown(), false);
      assert.equal(await a.focused(), 'tour-start');
      assert.ok(await page.locator('#tour-start').isVisible());
    }
    await b.write(data);
    await a.menu();
    await a.fail('read', true);
    await a.retire();
    assert.match(await a.notice(), /storage could not be read/);
    assert.deepEqual(await a.stored(), data);
    assert.equal(await a.focused(), 'tour-retire');
  });

  await scenario('R2A-1 (MD-007): a retirement that cannot be written says so, keeps the Tour, and a retry records it once', async (context) => {
    const page = await open(context);
    const k = kit(page);
    await k.click('#tour-open');
    await k.click('#tour-start');
    await k.click('#tour-round-leave');
    const before = await k.raw();
    await k.fail('write', true);
    await k.retire();
    const notice = await k.notice();
    assert.doesNotMatch(notice, /kept in your Tour history/, 'no claim of a retirement that was not saved');
    assert.match(notice, /could not be retired/);
    assert.equal(await k.raw(), before, 'the saved Tour is exactly as it was');
    assert.ok(await k.continueShown(), 'the Tour is still there to continue');
    assert.equal(await k.focused(), 'tour-retire', 'Retire keeps the focus, ready to try again');
    assert.ok(JSON.parse(before).active.attempt, 'a new Tour is saved with an attempt of its own');
    // The Tour menu, read again, still offers it; a retry with working storage records it once.
    await k.menu();
    assert.ok(await k.continueShown());
    await k.fail('write', false);
    await k.retire();
    assert.match(await k.notice(), /Tour retired\. It is kept in your Tour history\./);
    let s = await k.stored();
    assert.equal(s.active, null);
    assert.deepEqual(s.history.map((h) => h.status), ['retired']);
    assert.equal(await k.continueShown(), false);
    await k.reload();
    await k.click('#tour-open');
    assert.equal(await k.continueShown(), false);
    s = await k.stored();
    assert.equal(s.history.length, 1, 'one retirement, recorded once');
  });

  await scenario('R2A-2 (MD-016): a restart paid while writes fail survives the Tour menu, is saved by Continue, and reload resumes as the sheet says', async (context) => {
    const page = await open(context);
    const k = kit(page);
    await k.click('#tour-open');
    await k.click('#tour-start');
    await k.click('#tour-drive');
    await k.drive('g.laps.completed >= 1');
    assert.equal((await k.stored()).active.driving, 0);
    const savedBytes = await k.raw();
    await k.fail('write', true);
    await k.key('KeyR');
    assert.equal((await k.tour()).state.restartsLeft, 1);
    await k.key('KeyP');
    await k.click('#paused .return-title'); // Save & leave: free on the grid after the restart
    let t = await k.tour();
    assert.equal(t.picker, 'tour');
    assert.equal(t.state.restartsLeft, 1, 'the restart paid in this window is still paid after the Tour menu reads storage');
    assert.match(await k.continueText(), /Round 1 of 4/);
    const notice = await k.notice();
    assert.doesNotMatch(notice, /Tour saved/, 'no claim of a save that failed');
    assert.match(notice, /could not be saved/);
    assert.match(notice, /after a reload, the Tour would resume from its last save after charging the interrupted round \(round 1, 1 restart left\)/);
    assert.equal(await k.raw(), savedBytes, 'storage still holds the last save');
    await k.menu();
    assert.equal((await k.tour()).state.restartsLeft, 1, 'and again on a second visit');
    // Storage works again: Continue saves what the window holds, without charging the round again.
    await k.fail('write', false);
    await k.click('#tour-resume');
    t = await k.tour();
    assert.equal(t.screen, 'intro');
    assert.equal(t.state.restartsLeft, 1);
    let s = await k.stored();
    assert.deepEqual([s.active.restartsLeft, s.active.driving, s.active.round], [1, null, 0]);
    await k.key('Escape');
    assert.match(await k.notice(), /^Tour saved\./);
    await k.reload();
    await k.click('#tour-open');
    await k.click('#tour-resume');
    assert.equal((await k.tour()).state.restartsLeft, 1, 'the reload resumes what the window had');
    // A reload before storage recovers resumes from the last save, as the sheet said it would.
    await k.click('#tour-drive');
    await k.fail('write', true);
    await k.drive('g.laps.completed >= 1');
    assert.equal((await k.stored()).active.driving, null, 'the driving marker could not be saved either');
    await k.key('KeyP');
    await k.click('#paused .return-title'); // Leave (uses a restart)
    assert.equal((await k.tour()).state.restartsLeft, 0);
    assert.match(await k.notice(), /after a reload, the Tour would resume from its last save \(round 1, 1 restart left\)/);
    await k.reload();
    await k.click('#tour-open');
    await k.click('#tour-resume');
    s = await k.stored();
    assert.equal((await k.tour()).state.restartsLeft, 1, 'the last save, as the sheet said');
    assert.equal(s.active.restartsLeft, 1);
  });

  await scenario('R2A-3 (MD-016): a round result that cannot be written stays in the window through the menu and is saved on Continue', async (context) => {
    const page = await open(context);
    const k = kit(page);
    await k.click('#tour-open');
    await k.click('#tour-start');
    await k.click('#tour-drive');
    await k.fail('write', true);
    assert.equal(await k.drive("g.state === 'finished'"), 'finished');
    const t = await k.tour();
    assert.equal(t.screen, 'result');
    assert.match(await page.locator('#tour-result-notes').textContent(), /could not be saved/);
    await k.click('#tour-result-leave');
    assert.equal((await k.tour()).state.round, 1, 'the round driven here is kept');
    assert.match(await k.continueText(), /Round 2 of 4/);
    assert.match(await k.notice(), /could not be saved/);
    assert.equal((await k.stored()).active.round, 0);
    await k.menu();
    assert.equal((await k.tour()).state.round, 1);
    await k.fail('write', false);
    await k.click('#tour-resume');
    const s = await k.stored();
    assert.deepEqual([s.active.round, s.active.results.length, s.active.results[0].score], [1, 1, t.state.results[0].score]);
    assert.equal((await k.tour()).screen, 'intro');
  });

  await scenario('R2A-4 (MD-017): unreadable storage is reported, never written over, and the v0.9.0 save comes back intact', async (context) => {
    const page = await open(context);
    const k = kit(page);
    const legacy = JSON.stringify(legacyStore());
    await k.write(legacy);
    await k.fail('read', true);
    await k.click('#tour-open');
    assert.equal(await k.continueShown(), false);
    await k.click('#tour-start'); // a Tour for this window only
    assert.equal((await k.tour()).screen, 'intro');
    await k.key('Escape');
    assert.equal(await k.raw(), legacy, 'the unreadable save is exactly as it was');
    assert.doesNotMatch(await k.notice(), /Tour saved/);
    assert.match(await k.notice(), /could not be saved/);
    assert.match(await k.storeNote(), /Saved Tours could not be read/);
    await k.reload();
    await k.click('#tour-open');
    assert.equal((await k.storeNote()).trim(), '');
    assert.ok(await k.continueShown(), 'the v0.9.0 Tour is there to continue');
    assert.match(await k.continueText(), /Round 2 of 4/);
    assert.match(await page.locator('#tour-best').textContent(), /3 Tours finished/);
    // It plays on as before: a round, saved, with history and bests kept and no attempt added.
    await k.click('#tour-resume');
    await k.click('#tour-drive');
    await k.drive("g.state === 'finished'");
    const s = await k.stored();
    const was = JSON.parse(legacy);
    assert.equal(s.active.round, 2);
    assert.equal('attempt' in s.active, false);
    assert.deepEqual(s.history, was.history);
    assert.deepEqual(s.bests, was.bests);
  });

  await scenario('R2A-5: damaged Tour data is reported before a new Tour replaces it', async (context) => {
    const page = await open(context);
    const k = kit(page);
    await k.write('{not json');
    await k.click('#tour-open');
    assert.match(await k.storeNote(), /damaged.*Starting a new Tour will replace it/);
    assert.equal(await k.raw(), '{not json', 'not on load');
    await k.click('#tour-start');
    assert.equal((await k.stored()).version, 1);
  });

  await scenario('R2A-6 (MD-018): a stale tab cannot change a same-seed Rematch made in another tab', async (context) => {
    const a = await open(context);
    const b = await open(context);
    const A = kit(a);
    const B = kit(b);
    await A.click('#tour-open');
    await A.click('#tour-start'); // A waits on round 1's sheet, holding the Tour
    const first = (await A.tour()).state;
    // B continues the same Tour, drives all four rounds, and plays a Rematch.
    await B.click('#tour-open');
    await B.click('#tour-resume');
    for (let round = 0; round < 4; round += 1) {
      await B.click('#tour-drive');
      assert.equal(await B.drive("g.state === 'finished'"), 'finished');
      if (round < 3) await B.click('#tour-next');
    }
    assert.equal((await B.tour()).screen, 'final');
    await B.click('#tour-rematch');
    const rematch = (await B.tour()).state;
    assert.equal(rematch.code, first.code);
    assert.deepEqual([rematch.round, rematch.restartsLeft], [first.round, first.restartsLeft], 'the stale Tour matches its code, round and restarts');
    const replacement = await B.raw();
    // A drives its stale round: neither the driving marker nor a paid restart reaches B's Tour.
    await A.click('#tour-drive');
    await A.drive('g.laps.completed >= 1');
    assert.equal(await A.raw(), replacement, 'the stale driving marker was not written');
    await A.key('KeyR');
    const t = await A.tour();
    assert.equal(t.picker, 'tour', 'A is sent to the Tour menu');
    assert.match(await A.notice(), /carried on in another tab or window/);
    assert.match(await A.continueText(), /Round 1 of 4: .+Not started/);
    assert.equal(t.state.restartsLeft, 2, 'A now shows B\'s Tour');
    assert.equal(await A.raw(), replacement, 'B\'s Rematch is exactly as B left it');
    const s = await A.stored();
    assert.equal(s.history.length, 1);
    assert.equal(s.history[0].status, 'complete');
    assert.equal(s.bests['sprint|club|classic'].finished, 1, 'the finished Tour counted once');
    // B carries on as normal.
    await B.click('#tour-round-leave');
    assert.match(await B.notice(), /^Tour saved\./);
  });

  await scenario('R2A-7: a Tour that could never be saved is not called saved, and retiring it says it is not in history', async (context) => {
    const page = await open(context);
    const k = kit(page);
    await k.fail('write', true);
    await k.click('#tour-open');
    await k.click('#tour-start');
    await k.key('Escape');
    const notice = await k.notice();
    assert.doesNotMatch(notice, /Tour saved/);
    assert.match(notice, /could not be saved.*cannot be resumed after a reload/);
    assert.ok(await k.continueShown());
    await k.retire();
    assert.match(await k.notice(), /never saved, so it is not in your Tour history/);
    assert.equal(await k.continueShown(), false);
    assert.equal(await k.raw(), null, 'nothing was written');
  });

  await scenario('R2A-8: a final round that cannot be written is kept, then saved once when the next Tour starts', async (context) => {
    const page = await open(context);
    const k = kit(page);
    const base0 = legacyStore();
    const nearly = [0, 1, 2].reduce((x) => recordRound(x, { score: 8000 }), createTour({ seed: 31337 }));
    await k.write({ ...base0, active: savedTour(nearly, 'final1') });
    await k.click('#tour-open');
    await k.click('#tour-resume');
    await k.click('#tour-drive');
    await k.fail('write', true);
    await k.drive("g.state === 'finished'");
    assert.equal((await k.tour()).screen, 'final');
    assert.match(await page.locator('#tour-final').textContent(), /could not be saved/);
    await k.click('#tour-exit');
    assert.equal(await k.continueShown(), false, 'the Tour is finished in this window');
    assert.match(await k.notice(), /finished, but its result could not be saved/);
    assert.equal((await k.stored()).active.round, 3);
    await k.fail('write', false);
    await k.click('#tour-start');
    const s = await k.stored();
    const finished = s.history.filter((h) => h.code === nearly.code);
    assert.equal(finished.length, 1, 'the finished Tour is in history once');
    assert.equal(finished[0].status, 'complete');
    assert.equal(s.history.length, base0.history.length + 1, 'and nothing else was added');
    assert.equal(s.bests['sprint|club|classic'].finished, 4, 'and counted in the bests once');
    assert.notEqual(s.active.attempt, 'final1');
    await k.key('Escape');
    await k.retire();
    const after = await k.stored();
    assert.equal(after.bests['sprint|club|classic'].finished, 4);
    assert.equal(after.history.filter((h) => h.code === nearly.code).length, 1);
  });


  await scenario('R2A-C MD-016: failed New Tour keeps a pending round until a durable replacement can proceed', async (context) => {
    const page = await open(context);
    const k = kit(page);
    const legacy = legacyStore();
    await k.write(legacy);
    await k.click('#tour-open');
    await k.click('#tour-resume');
    await k.fail('write', true);
    await k.click('#tour-drive');
    await k.drive("g.state === 'finished'");
    await k.click('#tour-result-leave');
    const pending = (await k.tour()).state;
    const durable = await k.raw();
    for (let i = 0; i < 2; i += 1) {
      await k.click('#tour-start');
      assert.deepEqual((await k.tour()).state, pending, 'failed New Tour keeps the original pending attempt and results');
      assert.equal(await k.raw(), durable);
    }
    await k.fail('write', false);
    await k.click('#tour-start');
    const after = await k.stored();
    assert.notEqual(after.active.code, pending.code);
    assert.deepEqual(after.history[0].rounds.map((r) => r.score), pending.results.map((r) => r.score));
    assert.equal(after.history.filter((h) => h.code === pending.code).length, 1);
    assert.deepEqual(after.bests, legacy.bests);
  });

  await scenario('R2A-C MD-016: Rematch waits for settlement and retries a failed replacement without double-counting', async (context) => {
    const page = await open(context);
    const k = kit(page);
    const nearly = [0, 1, 2].reduce((x) => recordRound(x, { score: 8000 }), createTour({ seed: 31337 }));
    const legacy = legacyStore();
    await k.write({ ...legacy, active: savedTour(nearly, 'prior-final') });
    await k.click('#tour-open');
    await k.click('#tour-resume');
    await k.fail('write', true);
    await k.click('#tour-drive');
    await k.drive("g.state === 'finished'");
    const pending = (await k.tour()).state;
    const durable = await k.raw();
    await k.fail('write', false);
    await page.evaluate((key) => {
      const original = Storage.prototype.setItem;
      window.__failStage = 'finish';
      Storage.prototype.setItem = function setItem(k, value) {
        if (k === key) {
          const stored = JSON.parse(value);
          const { active, history } = stored;
          if ((window.__failStage === 'finish' && !active && history[0]?.status === 'complete')
              || (window.__failStage === 'start' && active && active.attempt !== 'prior-final')) {
            throw new DOMException('scoped regression fault', 'QuotaExceededError');
          }
        }
        return original.call(this, k, value);
      };
    }, TOUR_STORE_KEY);
    await k.click('#tour-rematch');
    assert.equal(await k.raw(), durable, 'failed settlement must prevent an otherwise writable replacement');
    assert.deepEqual((await k.tour()).state, pending);
    assert.equal((await k.tour()).screen, 'final');
    assert.match(await page.locator('#tour-final-summary').textContent(), /3 Tours finished here/);
    assert.doesNotMatch(await page.locator('#tour-final-summary').textContent(), /New Tour best here/);
    await page.evaluate(() => { window.__failStage = 'start'; });
    await k.click('#tour-rematch');
    assert.equal((await k.tour()).screen, 'final');
    assert.equal((await k.stored()).active, null);
    assert.equal((await k.stored()).history.length, 2);
    assert.match(await page.locator('#tour-final-summary').textContent(), /4 Tours finished here/);
    assert.doesNotMatch(await page.locator('#tour-final-summary').textContent(), /New Tour best here/);
    await page.evaluate(() => { window.__failStage = ''; });
    await k.click('#tour-rematch');
    const after = await k.stored();
    assert.equal(after.active.code, pending.code);
    assert.deepEqual(after.active.marks, pending.marks);
    assert.notEqual(after.active.attempt, 'prior-final');
    assert.equal(after.history.length, 2);
    assert.deepEqual(after.history[0].rounds.map((r) => r.score), pending.results.map((r) => r.score));
    assert.equal(after.bests['sprint|club|classic'].finished, 4);
  });

  await scenario('R2A-C MD-017: damaged bytes changed after display need a fresh warning', async (context) => {
    const a = kit(await open(context));
    const b = kit(await open(context));
    const broken = '{malformed after display';
    const damaged = '{"version":1,"active":null,"history":{},"bests":[]}';
    await a.click('#tour-open');
    await b.write(broken);
    await a.click('#tour-start');
    assert.equal(await a.raw(), broken, 'empty view cannot authorize destructive replacement');
    assert.match(await a.storeNote(), /replace it/);
    await b.write(damaged);
    await a.click('#tour-start');
    assert.equal(await a.raw(), damaged, 'the malformed-data warning cannot authorize the changed v1 envelope');
    assert.match(await a.storeNote(), /damaged.*replace it/);
    await a.fail('read', true);
    await a.click('#tour-start');
    assert.equal(await a.raw(), damaged);
    assert.equal((await a.tour()).screen, null);
    await a.fail('read', false);
    await a.click('#tour-start');
    assert.equal(await a.raw(), damaged);
    await a.click('#tour-start');
    assert.equal((await a.stored()).version, 1);
  });

  await scenario('R2A-C MD-018: stale New Tour and Continue show the new attempt before writing', async (context) => {
    const a = kit(await open(context));
    const b = kit(await open(context));
    await a.write(legacyStore());
    await a.click('#tour-open');
    await b.click('#tour-open');
    await b.click('#tour-start');
    await b.click('#tour-round-leave');
    const replacement = await b.raw();
    await a.click('#tour-start');
    assert.equal(await a.raw(), replacement, 'stale New Tour leaves the latest attempt unchanged');
    assert.equal((await a.tour()).state.attempt, (await b.stored()).active.attempt);
    await b.click('#tour-resume');
    await b.click('#tour-drive');
    await b.drive('g.laps.completed >= 1');
    const driving = await b.raw();
    await a.click('#tour-resume');
    assert.equal(await a.raw(), driving, 'stale Continue cannot charge driving from an unseen revision');
    assert.equal((await a.tour()).picker, 'tour');
    await a.retire();
    const after = await a.stored();
    assert.equal(after.active, null);
    assert.equal(after.history[0].code, JSON.parse(replacement).active.code);
  });

  await scenario('R2A-C MD-018: a stale final Rematch protects a same-seed replacement', async (context) => {
    const a = kit(await open(context));
    const b = kit(await open(context));
    const nearly = [0, 1, 2].reduce((x) => recordRound(x, { score: 8000 }), createTour({ seed: 31337 }));
    await a.write({ version: 1, active: savedTour(nearly, 'prior-final'), history: [], bests: {} });
    await a.click('#tour-open');
    await a.click('#tour-resume');
    await a.click('#tour-drive');
    await a.drive("g.state === 'finished'");
    const current = await b.stored();
    const same = savedTour(createTour({ seed: nearly.seed }), 'same-seed-other-tab');
    await b.write({ ...current, active: same });
    const bytes = await b.raw();
    await a.click('#tour-rematch');
    assert.equal(await a.raw(), bytes, 'matching public codes cannot authorize a stale Rematch');
    assert.equal((await a.tour()).state.attempt, same.attempt);
    assert.deepEqual((await a.stored()).bests, current.bests);
  });



  await scenario('R2A-C2 MD-017: damage appearing mid-round blocks settlement and recovery', async (context) => {
    const a = kit(await open(context));
    const b = kit(await open(context));
    const original = legacyStore();
    const nearly = [0, 1, 2].reduce((t) => recordRound(t, { score: 6000 }), createTour({ seed: 627 }));
    await b.write({ ...original, active: savedTour(nearly, 'damaged-final') });
    await a.click('#tour-open');
    await a.click('#tour-resume');
    await a.click('#tour-drive');
    await a.drive("g.laps.completed >= 1");
    const durable = await b.raw();
    const damaged = JSON.parse(durable);
    delete damaged.bests['sprint|club|classic'].finished;
    const bytes = JSON.stringify(damaged);
    await b.write(bytes);
    await a.drive("g.state === 'finished'");
    const pending = (await a.tour()).state;
    assert.equal((await a.tour()).screen, 'final');
    assert.equal(pending.results.length, 4);
    assert.equal(await b.raw(), bytes);
    await a.click('#tour-rematch');
    assert.equal(await b.raw(), bytes);
    assert.deepEqual((await a.tour()).state.results, pending.results);
    assert.match(await a.notice(), /result could not be saved/);
    assert.match(await a.storeNote(), /damaged/);
    assert.doesNotMatch(await a.storeNote(), /will replace it/);
    await a.click('#tour-start');
    assert.equal(await b.raw(), bytes);
    await b.write(durable);
    await a.click('#tour-start');
    assert.equal(await b.raw(), durable, 'restored bytes must be shown first');
    await a.click('#tour-start');
    const saved = await b.stored();
    assert.equal(saved.bests['sprint|club|classic'].finished, original.bests['sprint|club|classic'].finished + 1);
    assert.equal(saved.history.filter((h) => h.code === nearly.code).length, 1);
    assert.deepEqual(saved.history[0].rounds.map((r) => r.score), pending.results.map((r) => r.score));
  });

  await scenario('R2A-C2 MD-016: missing and unreadable checkpoints keep pending results and avoid promising reload', async (context) => {
    const page = await open(context);
    const a = kit(page);
    const b = kit(await open(context));
    await b.write(legacyStore());
    await a.click('#tour-open');
    await a.click('#tour-resume');
    await a.fail('write', true);
    await a.click('#tour-drive');
    await a.drive("g.state === 'finished'");
    const pending = (await a.tour()).state;
    const durable = await b.raw();
    await a.fail('read', true);
    await a.click('#tour-result-leave');
    assert.match(await a.notice(), /reload recovery cannot be confirmed/);
    assert.doesNotMatch(await a.notice(), /would resume/);
    assert.deepEqual((await a.tour()).state.results, pending.results);
    await a.fail('read', false);
    await page.evaluate((key) => localStorage.removeItem(key), TOUR_STORE_KEY);
    await a.menu();
    assert.equal(await b.raw(), null);
    assert.match(await a.notice(), /previous checkpoint is no longer available/);
    assert.deepEqual((await a.tour()).state.results, pending.results);
    await a.click('#tour-start');
    assert.equal(await b.raw(), null);
    await a.fail('write', false);
    await b.write(durable);
    await a.click('#tour-start');
    assert.equal(await b.raw(), durable);
    await a.click('#tour-resume');
    assert.deepEqual((await b.stored()).active.results, pending.results);
  });

  await scenario('R2A-C2 MD-018: recovered storage shows the same-seed saved Tour beside the local Tour', async (context) => {
    const page = await open(context);
    const a = kit(page);
    const b = kit(await open(context));
    await a.fail('read', true);
    await a.click('#tour-open');
    await a.click('#tour-start');
    await a.click('#tour-drive');
    await a.drive("g.state === 'finished'");
    await a.click('#tour-result-leave');
    const local = (await a.tour()).state;
    const saved = savedTour(createTour({ seed: local.seed }), 'durable-same-seed');
    await b.write({ version: 1, active: saved, history: [], bests: {} });
    const bytes = await b.raw();
    await a.fail('read', false);
    await a.click('#tour-start');
    assert.equal(await a.raw(), bytes);
    assert.match(await a.continueText(), /^Window Tour: Sprint Tour · Club · Classic · Round 2/);
    const savedView = page.locator('#tour-saved-elsewhere');
    assert.ok(await savedView.isVisible());
    assert.ok((await savedView.textContent()).includes(saved.code));
    assert.match(await savedView.textContent(), /Saved Tour: .*Round 1/);
    assert.deepEqual((await a.tour()).state.results, local.results);
    await a.click('#tour-start');
    assert.equal(await b.raw(), bytes);
    await a.retire();
    assert.equal(await b.raw(), bytes);
    assert.equal((await a.tour()).state.attempt, saved.attempt);
    assert.equal(await savedView.isVisible(), false);
  });

  await scenario('R2A-C2 MD-016: returning from a completed window-only Tour leaves a protected key intact', async (context) => {
    const page = await open(context);
    const a = kit(page);
    const bytes = JSON.stringify({ version: 2, opaque: 'keep' });
    await a.write(bytes);
    await a.click('#tour-open');
    await a.click('#tour-start');
    const initial = (await a.tour()).state;
    for (let i = 0; i < initial.lineup.length; i += 1) {
      await a.click('#tour-drive');
      await a.drive("g.state === 'finished'");
      if (i < initial.lineup.length - 1) await a.click('#tour-next');
    }
    assert.match(await page.locator('#tour-final-storage').textContent(), /Returning to the Tour menu ends this window-only result/);
    await a.click('#tour-rematch');
    assert.equal((await a.tour()).screen, 'final');
    assert.equal(await a.raw(), bytes);
    await a.click('#tour-exit');
    assert.equal(await a.raw(), bytes);
    assert.match(await a.notice(), /result was never saved/);
    await a.click('#tour-start');
    assert.equal((await a.tour()).screen, 'intro');
    assert.equal(await a.raw(), bytes);
  });



  await scenario('R2A-C2 MD-016 and MD-017: final exit rechecks which protected bytes cannot take its result', async (context) => {
    const a = kit(await open(context));
    const b = kit(await open(context));
    const newer = JSON.stringify({ version: 2, opaque: 'keep' });
    await b.write(newer);
    await a.click('#tour-open');
    await a.click('#tour-start');
    const initial = (await a.tour()).state;
    for (let i = 0; i < initial.lineup.length; i += 1) {
      await a.click('#tour-drive');
      await a.drive("g.state === 'finished'");
      if (i < initial.lineup.length - 1) await a.click('#tour-next');
    }
    const pending = (await a.tour()).state;
    const damaged = '{corrupt after the final was shown';
    await b.write(damaged);
    await a.click('#tour-exit');
    assert.equal((await a.tour()).screen, 'final', 'refresh the changed bytes before ending the local result');
    assert.deepEqual((await a.tour()).state, pending);
    assert.equal(await b.raw(), damaged);
    await a.click('#tour-exit');
    assert.equal(await b.raw(), damaged, 'ending a window-only result never replaces damaged data');
    assert.match(await a.notice(), /result was never saved/);
    assert.match(await a.storeNote(), /will replace it/);
    await a.click('#tour-start');
    const saved = await b.stored();
    assert.ok(saved.active);
    assert.deepEqual(saved.history, []);
    assert.deepEqual(saved.bests, {});
  });


  if (failures.length) throw new Error(`${failures.length} persistence scenario(s) failed in ${name}:\n  ${failures.join('\n  ')}`);
}

try {
  const failures = [];
  for (const [engine, name] of [[chromium, 'chromium'], [firefox, 'firefox']]) {
    try { await run(engine, name); } catch (error) { failures.push(error); }
  }
  if (failures.length) throw new AggregateError(failures, 'Circuit Tour browser checks failed');
  console.log('Circuit Tour browser checks passed.');
} finally {
  server.close();
}
