// Checks that the game still works when served from a subfolder of a case-sensitive
// static host (GitHub Pages), and that the local server still works.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RADIO_FILES, STATIONS } from '../src/radio-stations.js';
import * as CI_CONFIG from '../scripts/ci/test-plan.config.mjs';
import { globToRegExp } from '../scripts/ci/select-tests.mjs';
import { publishedSiteFiles, startLocalServer } from './support/local-server.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const sourceFiles = readdirSync(join(root, 'src')).map((name) => join(root, 'src', name));

function existsWithExactCase(path) {
  let current = root;
  return relative(root, path).split(sep).every((part) => {
    const found = readdirSync(current).includes(part);
    current = join(current, part);
    return found;
  });
}

test('the page loads its stylesheet and script by relative path', () => {
  const html = readFileSync(join(root, 'index.html'), 'utf8');
  const references = [...html.matchAll(/\b(?:href|src)="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(references.sort(), ['src/main.js', 'style.css']);
  for (const reference of references) assert.ok(existsWithExactCase(join(root, reference)), reference);
});

test('every module import is relative and matches the file name exactly', () => {
  let imports = 0;
  for (const file of sourceFiles) {
    const code = readFileSync(file, 'utf8');
    for (const [, target] of code.matchAll(/from\s+'([^']+)'/g)) {
      imports += 1;
      assert.ok(target.startsWith('./'), `${file} imports ${target}`);
      assert.ok(existsWithExactCase(resolve(dirname(file), target)), `${file} imports ${target}`);
    }
  }
  assert.ok(imports > 5);
});

// The one exception is the optional analytics loader (docs/ANALYTICS.md), checked on its own below.
const TRACKER_FILE = join(root, 'src', 'analytics-tracker.js');

test('gameplay needs no external services', () => {
  const files = [...sourceFiles.filter((file) => file !== TRACKER_FILE), join(root, 'index.html'), join(root, 'style.css')];
  assert.ok(files.length > 40);
  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    assert.doesNotMatch(text, /https?:\/\/|\bfetch\(|XMLHttpRequest|WebSocket|url\(/, file);
  }
});

test('analytics is the only outside service: one tracker address in one file, and nothing that stores or identifies', () => {
  const tracker = readFileSync(TRACKER_FILE, 'utf8');
  assert.deepEqual([...tracker.matchAll(/https?:\/\/[^'"\s)]+/g)].map((m) => m[0]), ['https://cloud.umami.is/script.js']);
  const analytics = readFileSync(join(root, 'src', 'analytics.js'), 'utf8');
  for (const [file, text] of [['analytics-tracker.js', tracker], ['analytics.js', analytics]]) {
    assert.doesNotMatch(text, /\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|document\.cookie|localStorage|sessionStorage|indexedDB/, file);
    assert.doesNotMatch(text, /identify\(|data-(errors|performance|distinct-id|auto-track|tag)\b/, file);
  }
  // Every event the game can send starts with md_, so it can't be mistaken for Steeped in Trouble's.
  const names = [...analytics.matchAll(/'(md_\w+|[a-z]+_[a-z0-9_]+)'/g)].map((m) => m[1]).filter((name) => /^(md_|engaged|game_|run_|lap_)/.test(name));
  assert.ok(names.length >= 8);
  for (const name of names) assert.match(name, /^md_/, name);
  // The page itself has no tracker tag: only the loader adds one, and only on the published page.
  const html = readFileSync(join(root, 'index.html'), 'utf8');
  assert.doesNotMatch(html, /umami\.is|data-website-id/i);
  assert.deepEqual([...html.matchAll(/<script\b[^>]*>/g)].map((m) => m[0]), ['<script type="module" src="src/main.js">']);
  assert.match(html, /<code>\?analytics=off<\/code>/);
  // main.js reaches analytics only through the loader, and never with the address.
  const main = readFileSync(join(root, 'src', 'main.js'), 'utf8');
  assert.equal(main.match(/startAnalytics\(/g).length, 1);
  assert.doesNotMatch(main, /umami/i);
});

test('the only network requests in the game are for its own sound files', () => {
  const requesters = sourceFiles.filter((file) => /\bfetcher\(/.test(readFileSync(file, 'utf8')));
  assert.deepEqual(requesters.map((file) => relative(join(root, 'src'), file)).sort(), ['audio-voices.js', 'coyote.js', 'radio.js']);
  for (const file of requesters) {
    for (const [, target] of readFileSync(file, 'utf8').matchAll(/fetcher\(new URL\(([^,]+), import\.meta\.url\)/g)) {
      assert.match(target, /^(TIRE_FILE|BUSTED_FILE|COYOTE_FOLDER \+ file|RADIO_ROOT \+ track\.file)$/, file);
    }
  }
  assert.match(readFileSync(join(root, 'src/audio-voices.js'), 'utf8'), /TIRE_FILE = '\.\.\/audio-lab\/assets\/tire-foley\.mp3'/);
  assert.match(readFileSync(join(root, 'src/audio-voices.js'), 'utf8'), /BUSTED_FILE = '\.\.\/audio-lab\/assets\/busted-voice\.wav'/);
  assert.match(readFileSync(join(root, 'src/coyote.js'), 'utf8'), /COYOTE_FOLDER = '\.\.\/audio-lab\/assets\/coyote-local\/'/);
});

const COYOTE_LOOPS = ['idle', 'mid', 'load', 'high'].map((key) => `audio-lab/assets/coyote-local/${key}.wav`);
const provenance = JSON.parse(readFileSync(join(root, 'docs/COYOTE-PROVENANCE.json'), 'utf8'));

test('Pages publishes the tire file, busted voice, the four authorized loops, the radio folder and their attribution, and nothing else', () => {
  const workflow = readFileSync(join(root, '.github/workflows/ci.yml'), 'utf8');
  const copies = workflow.split('\n').map((line) => line.trim()).filter((line) => /^(cp|mkdir|rsync|mv|tar)\b/.test(line));
  assert.deepEqual(copies, [
    'mkdir -p _site/audio-lab/assets/coyote-local',
    'cp -r index.html style.css src radio _site/',
    'cp audio-lab/assets/tire-foley.mp3 audio-lab/assets/busted-voice.wav audio-lab/assets/ATTRIBUTION.md _site/audio-lab/assets/',
    `cp ${COYOTE_LOOPS.join(' ')} _site/audio-lab/assets/coyote-local/`,
  ]);
  assert.doesNotMatch(workflow, /Mustang|incar-reference|engine-(low|high)\.wav|\*\.wav/i);
  assert.equal(workflow.match(/pull_request:\s+branches: \[([^\]]+)\]/)[1], 'main');
});

test('the shared Pages test fixture allowlist matches the deployed workflow contract exactly', async () => {
  const siteFiles = await publishedSiteFiles();
  const deployedMatchers = CI_CONFIG.DEPLOYED.map(globToRegExp);
  for (const file of siteFiles) {
    assert.ok(deployedMatchers.some((re) => re.test(file)), `${file} in publishedSiteFiles() is not covered by DEPLOYED`);
    assert.ok(existsWithExactCase(join(root, file)), `${file} exists with exact case`);
  }
  const expectedDeployed = [
    'index.html',
    'style.css',
    'audio-lab/assets/tire-foley.mp3',
    'audio-lab/assets/busted-voice.wav',
    'audio-lab/assets/ATTRIBUTION.md',
    ...COYOTE_LOOPS,
    ...RADIO_FILES,
    ...sourceFiles.map((f) => relative(root, f).replaceAll(sep, '/')),
  ].sort();
  assert.deepEqual([...siteFiles].sort(), expectedDeployed);

  // Guard against future inline siteFiles drift omitting busted-voice.wav in browser tests.
  const browserTests = readdirSync(join(root, 'test')).filter((f) => f.endsWith('-browser.mjs') || f === 'browser-check.mjs');
  for (const file of browserTests) {
    const text = readFileSync(join(root, 'test', file), 'utf8');
    if (/\bconst siteFiles\s*=\s*\[/.test(text)) {
      assert.ok(text.includes('busted-voice.wav'), `${file} defines inline siteFiles without busted-voice.wav`);
    }
  }
});

test('the published tire file is the attributed CC0 original, and the busted voice matches its Apache 2.0 attribution', () => {
  const attribution = readFileSync(join(root, 'audio-lab/assets/ATTRIBUTION.md'), 'utf8');
  const digest = createHash('sha256').update(readFileSync(join(root, 'audio-lab/assets/tire-foley.mp3'))).digest('hex');
  assert.match(attribution, new RegExp(`tire-foley\\.mp3 \\| \`${digest}\``));
  assert.match(attribution, /Joseph SARDIN/);
  assert.match(attribution, /CC0/);
  const bustedBytes = readFileSync(join(root, 'audio-lab/assets/busted-voice.wav'));
  const bustedDigest = createHash('sha256').update(bustedBytes).digest('hex');
  assert.match(attribution, new RegExp(`busted-voice\\.wav \\| \`${bustedDigest}\``));
  assert.match(attribution, /Apache License 2\.0/);
  assert.ok(bustedBytes.length > 10000 && bustedBytes.length < 100 * 1024, `busted-voice.wav size ${bustedBytes.length}`);
});

test('the published loops are exactly the ones in the provenance record', () => {
  let bytes = 0, seconds = 0;
  for (const file of COYOTE_LOOPS) {
    const name = file.split('/').pop();
    const entry = provenance.loops.find((loop) => loop.file === name);
    const data = readFileSync(join(root, file));
    assert.equal(createHash('sha256').update(data).digest('hex'), entry.sha256, file);
    assert.equal(data.length, entry.bytes, file);
    bytes += data.length;
    seconds += entry.seconds;
  }
  assert.equal(bytes, provenance.runtimeBytes);
  assert.ok(bytes < 250 * 1024, `${bytes} bytes`);
  // Short processed loops, nowhere near the 77-second master.
  assert.ok(seconds < 5, `${seconds} seconds of audio`);
});

test('the Mustang recordings keep their own terms: not MIT, not CC0 and no broader license', () => {
  const audio = readFileSync(join(root, 'LICENSE-AUDIO.md'), 'utf8');
  for (const file of COYOTE_LOOPS) assert.ok(audio.includes(file), file);
  assert.match(audio, /not MIT and not CC0/i);
  assert.match(audio, /No other license is granted/);
  assert.match(provenance.rights, /Not MIT and not CC0/);
  const section = readFileSync(join(root, 'audio-lab/assets/ATTRIBUTION.md'), 'utf8').split('## Mustang engine recordings')[1];
  assert.ok(section, 'the attribution has a Mustang section');
  assert.match(section, /owns all rights/);
  assert.match(section, /do not apply/);
  assert.doesNotMatch(section, /Creative Commons|creativecommons|public domain/i);
  assert.match(readFileSync(join(root, 'README.md'), 'utf8'), /LICENSE-AUDIO\.md/);
  assert.match(readFileSync(join(root, 'LICENSE'), 'utf8'), /MIT License/);
});

test('private recordings are ignored, untracked and not embedded in anything tracked', (t) => {
  const ignore = readFileSync(join(root, '.gitignore'), 'utf8');
  for (const pattern of ['.local/', 'audio-lab/assets/coyote-local/incar-reference.wav', 'audio-lab/assets/Mustang-Dyno*.wav']) {
    assert.ok(ignore.split(/\r?\n/).includes(pattern), pattern);
  }
  for (const file of sourceFiles) assert.doesNotMatch(readFileSync(file, 'utf8'), /data:audio|base64|UklGR/, file);
  let tracked;
  try {
    tracked = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split('\n');
  } catch {
    t.skip('git is unavailable here, so tracked files were not listed');
    return;
  }
  const audio = tracked.filter((file) => /\.(wav|mp3|ogg|flac|m4a|aac)$/i.test(file)).sort();
  const radio = RADIO_FILES.filter((file) => !file.endsWith('.md'));
  assert.deepEqual(audio, [...COYOTE_LOOPS, ...radio, 'audio-lab/assets/busted-voice.wav', 'audio-lab/assets/engine-high.wav', 'audio-lab/assets/engine-low.wav', 'audio-lab/assets/tire-foley.mp3'].sort());
  assert.equal(tracked.some((file) => /Mustang|incar-reference|^\.local\//.test(file)), false);
});

test('the radio folder holds exactly its attribution and the tracks in the station list', () => {
  const walk = (dir) => readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? walk(`${dir}/${entry.name}`) : [`${dir}/${entry.name}`]));
  assert.deepEqual(walk('radio').sort(), [...RADIO_FILES].sort());
  for (const file of RADIO_FILES) assert.ok(existsWithExactCase(join(root, file)), file);
});

test('every radio track has a recorded license and a matching attribution hash', () => {
  const attribution = readFileSync(join(root, 'radio/ATTRIBUTION.md'), 'utf8');
  const tracks = STATIONS.flatMap((station) => station.tracks);
  assert.ok(tracks.length >= 3);
  for (const track of tracks) {
    assert.ok(track.license, track.id);
    const digest = createHash('sha256').update(readFileSync(join(root, track.file))).digest('hex');
    assert.ok(attribution.includes(digest), `${track.file} is missing from the attribution, or changed`);
  }
  assert.match(readFileSync(join(root, 'LICENSE-AUDIO.md'), 'utf8'), /radio\/ATTRIBUTION\.md/);
});

test('generated loops stay described as provisional music', () => {
  for (const station of STATIONS) {
    for (const track of station.tracks) {
      if (track.file.startsWith('radio/test-tracks/')) {
        assert.equal(track.status, 'provisional', track.id);
        assert.match(track.title, /provisional/i, track.id);
      }
    }
  }
  assert.match(readFileSync(join(root, 'src/main.js'), 'utf8'), /Provisional built-in music/);
});

test('radio audio stays small enough for Pages', () => {
  const bytes = RADIO_FILES.filter((file) => !file.endsWith('.md')).reduce((sum, file) => sum + readFileSync(join(root, file)).length, 0);
  assert.ok(bytes < 40 * 1024 * 1024, `${bytes} bytes`);
});

test('the public fallback is never described as a recording', () => {
  const main = readFileSync(join(root, 'src/main.js'), 'utf8');
  assert.match(main, /synthesized fallback \(not a recording\)/);
  assert.match(main, /sound\.engine === 'coyote' \? 'Engine: Coyote Hybrid/);
  const audio = readFileSync(join(root, 'src/audio.js'), 'utf8');
  assert.match(audio, /s\.engineKind = coyote \? 'coyote' : 'fallback'/);
});

test('the local server serves the game and nothing else', async () => {
  const srv = await startLocalServer({ port: 0 });
  try {
    const status = async (path) => (await fetch(`${srv.base}${path}`)).status;
    assert.equal(await status('/'), 200);
    assert.equal(await status('/style.css'), 200);
    assert.equal(await status('/src/main.js'), 200);
    assert.equal(await status('/server.mjs'), 404);
    assert.equal(await status('/package.json'), 404);
    assert.equal(await status('/src/audio-telemetry.js'), 200);
    assert.equal(await status('/src/scenery-runway.js'), 200);
    assert.equal(await status('/src/scenery-mesa.js'), 200);
    assert.equal(await status('/src/scenery-headland.js'), 200);
    assert.equal(await status('/src/scenery-nightshift.js'), 200);
    // v0.9.0 Circuit Tour: published with the rest of src/ (the Pages step copies all of it).
    for (const file of ['tour.js', 'tour-store.js', 'tour-ui.js']) assert.equal(await status(`/src/${file}`), 200, file);
    assert.equal(await status('/radio/ATTRIBUTION.md'), 200);
    for (const file of RADIO_FILES) assert.equal(await status(`/${file}`), 200, file);
    for (const path of ['/radio/', '/radio/x.exe', '/radio/test-tracks/../../server.mjs', '/radio/test-tracks/Missing.wav']) assert.equal(await status(path), 404, path);
    for (const path of ['/src/../server.mjs', '/src/-audio.js', '/src/audio-.js', '/src/Audio.js', '/src/audio.mjs', '/src/x/audio.js', '/src/audio-telemetry.js.map']) {
      assert.equal(await status(path), 404, path);
    }
  } finally {
    await srv.stop();
  }
});

async function servedPage(env) {
  const srv = await startLocalServer({ port: 0, env });
  try {
    return await (await fetch(srv.url)).text();
  } finally {
    await srv.stop();
  }
}

test('the published page plays Coyote, and COYOTE_LOCAL=off plays the fallback', async () => {
  const tag = /<meta name="mini-drifters-engine" content="coyote-local">/;
  assert.match(readFileSync(join(root, 'index.html'), 'utf8'), tag);
  assert.match(await servedPage({ COYOTE_LOCAL: '' }), tag);
  assert.doesNotMatch(await servedPage({ COYOTE_LOCAL: 'off' }), /mini-drifters-engine/);
  for (const file of COYOTE_LOOPS) assert.ok(existsSync(join(root, file)), file);
});

test('browser-visible version metadata matches package.json version', () => {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const html = readFileSync(join(root, 'index.html'), 'utf8');
  assert.match(pkg.version, /^\d+\.\d+\.\d+$/);
  assert.ok(html.includes(`<title>Mini Drifters v${pkg.version}</title>`), `index.html <title> matches v${pkg.version}`);
  assert.ok(html.includes(`<span class="release-version">v${pkg.version}</span>`), `index.html .release-version matches v${pkg.version}`);
});
