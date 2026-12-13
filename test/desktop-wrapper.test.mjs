// Unit tests for Mini Drifters standalone desktop wrapper security policy,
// save-bundle validation, archive safety, artwork package, runtime pinning,
// and standalone CI workflow safeguards.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

const require = createRequire(import.meta.url);
const policy = require('../desktop/policy.cjs');

const REPO_ROOT = fileURLToPath(new URL('../', import.meta.url));
const DESKTOP_ROOT = join(REPO_ROOT, 'desktop');

function readPngHeader(filePath) {
  const buf = readFileSync(filePath);
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.ok(buf.length >= 26 && buf.subarray(0, 8).equals(sig), `${filePath} must have PNG signature`);
  assert.equal(buf.subarray(12, 16).toString('ascii'), 'IHDR', `${filePath} must start with IHDR`);
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
    colorType: buf[25],
  };
}

test('Exit Game IPC accepts only the current gameplay main frame and entry URL', () => {
  for (const id of ['mini-drifters', 'mini-drifters-ctrl-r2']) {
    const source = readFileSync(join(DESKTOP_ROOT, 'policy.cjs'), 'utf8');
    const loaded = { exports: {} };
    runInNewContext(source.replace('const EVALUATION_BUILD = null;',
      id === 'mini-drifters' ? 'const EVALUATION_BUILD = null;' : 'const EVALUATION_BUILD = { id: "mini-drifters-ctrl-r2" };'),
    { require, module: loaded, Buffer });
    const trusted = { url: 'app://' + id + '/index.html' };
    const contents = { mainFrame: trusted };
    const accepts = (sender, senderFrame) => loaded.exports.isTrustedExitSender({ sender, senderFrame }, contents);
    assert.equal(accepts(contents, trusted), true);
    assert.equal(accepts({}, trusted), false);
    assert.equal(accepts(contents, { ...trusted }), false, 'same-URL subframe');
    assert.equal(accepts(contents, null), false);
    for (const url of [
      'app://mini-drifters-foreign/index.html',
      'app://' + id + '.other/index.html',
      'app://' + id + '/__save_transfer__.html',
      'app://' + id + ':123/index.html',
      'app://user@' + id + '/index.html',
      'https://' + id + '/index.html',
      id === 'mini-drifters' ? 'app://mini-drifters-ctrl-r2/index.html' : 'app://mini-drifters/index.html',
    ]) {
      trusted.url = url;
      assert.equal(accepts(contents, trusted), false, url);
    }
  }
});

test('sandbox preload exposes one fixed no-argument operation to the gameplay main frame', async () => {
  const source = readFileSync(join(DESKTOP_ROOT, 'preload.cjs'), 'utf8');
  const expose = (isMainFrame, href) => {
    const exposed = {};
    const sent = [];
    runInNewContext(source, {
      process: { isMainFrame },
      location: { href },
      require(module) {
        assert.equal(module, 'electron');
        return {
          contextBridge: { exposeInMainWorld(name, bridge) { exposed[name] = bridge; } },
          ipcRenderer: { async invoke(...args) { sent.push(args); return true; } },
        };
      },
    });
    return { exposed, sent };
  };
  for (const id of ['mini-drifters', 'mini-drifters-ctrl-r2']) {
    const origin = 'app://' + id;
    const { exposed, sent } = expose(true, origin + '/index.html');
    assert.deepEqual(Object.keys(exposed), ['miniDriftersStandalone']);
    assert.deepEqual(Object.keys(exposed.miniDriftersStandalone), ['requestExit']);
    assert.equal(await exposed.miniDriftersStandalone.requestExit('ignored'), true);
    assert.deepEqual(sent, [['mini-drifters:request-exit']]);
    assert.deepEqual(expose(false, origin + '/index.html').exposed, {});
    assert.deepEqual(expose(true, origin + '/__save_transfer__.html').exposed, {});
    assert.deepEqual(expose(true, origin + '.other/index.html').exposed, {});
  }
  assert.deepEqual(expose(true, 'https://mini-drifters/index.html').exposed, {});
});

test('network and navigation allowlists strictly isolate app://mini-drifters', () => {
  assert.equal(policy.isAllowedNetworkUrl('app://mini-drifters/index.html'), true);
  assert.equal(policy.isAllowedNetworkUrl('app://mini-drifters/src/main.js'), true);
  assert.equal(policy.isAllowedNetworkUrl('https://cloud.umami.is/script.js'), false);
  assert.equal(policy.isAllowedNetworkUrl('https://libertaine.github.io/mini-drifters/'), false);
  assert.equal(policy.isAllowedNetworkUrl('http://127.0.0.1:4190/'), false);
  assert.equal(policy.isAllowedNetworkUrl('file:///etc/passwd'), false);
  assert.equal(policy.isAllowedNetworkUrl('app://other-host/index.html'), false);
  assert.equal(policy.isAllowedNetworkUrl('app://mini-drifters:8080/index.html'), false);
  assert.equal(policy.isAllowedNetworkUrl('app://user@mini-drifters/index.html'), false);

  assert.equal(policy.isAllowedNavigation('app://mini-drifters/'), true);
  assert.equal(policy.isAllowedNavigation('app://mini-drifters/index.html'), true);
  assert.equal(policy.isAllowedNavigation('app://mini-drifters/src/main.js'), false);
  assert.equal(policy.isAllowedNavigation('https://example.com/'), false);
  assert.equal(policy.isAllowedNavigation('file:///tmp/evil.html'), false);
});

test('resolveGameRequest and resolveSafeFilePath enforce exact allowlist, HTTP method, MIME and traversal defense', () => {
  const allow = new Set([
    'index.html',
    'style.css',
    'src/main.js',
    'audio-lab/assets/tire-foley.mp3',
    'audio-lab/assets/coyote-local/idle.wav',
    'radio/ATTRIBUTION.md',
  ]);

  const rootReq = policy.resolveGameRequest('app://mini-drifters/', allow, 'GET');
  assert.equal(rootReq.ok, true);
  assert.equal(rootReq.relativePath, 'index.html');
  assert.equal(rootReq.contentType, 'text/html; charset=utf-8');
  assert.equal(rootReq.isDocument, true);

  const mp3Req = policy.resolveGameRequest('app://mini-drifters/audio-lab/assets/tire-foley.mp3', allow, 'HEAD');
  assert.equal(mp3Req.ok, true);
  assert.equal(mp3Req.contentType, 'audio/mpeg');
  assert.equal(mp3Req.isDocument, false);

  assert.equal(policy.resolveGameRequest('app://mini-drifters/index.html', allow, 'POST').status, 405);
  assert.equal(policy.resolveGameRequest('app://mini-drifters/package.json', allow, 'GET').status, 404);
  assert.equal(policy.resolveGameRequest('app://mini-drifters/server.mjs', allow, 'GET').status, 404);
  assert.equal(policy.resolveGameRequest('app://mini-drifters/../main.cjs', allow, 'GET').ok, false);
  assert.equal(policy.resolveGameRequest('app://mini-drifters/src/../index.html', allow, 'GET').status, 403);
  assert.equal(policy.resolveGameRequest('app://mini-drifters/./index.html', allow, 'GET').status, 403);
  assert.equal(policy.resolveGameRequest('app://mini-drifters/src//main.js', allow, 'GET').status, 403);
  assert.equal(policy.resolveGameRequest('app://mini-drifters/%2e%2e/main.cjs', allow, 'GET').status, 403);
  assert.equal(policy.resolveGameRequest('app://mini-drifters/src%5cmain.js', allow, 'GET').status, 403);
  assert.equal(policy.resolveGameRequest('app://mini-drifters/index.html%00.txt', allow, 'GET').status, 403);
  assert.equal(policy.resolveGameRequest('https://evil.example/index.html', allow, 'GET').status, 403);
  assert.equal(policy.resolveGameRequest('app://user@mini-drifters/index.html', allow, 'GET').status, 403);

  assert.equal(policy.resolveSafeFilePath('/opt/app/game', '../main.cjs'), null);
  assert.ok(policy.resolveSafeFilePath('/opt/app/game', 'src/main.js'));

  const docHeaders = policy.responseHeaders('text/html; charset=utf-8', true);
  assert.match(docHeaders['Content-Security-Policy'], /default-src 'none'/);
  assert.match(docHeaders['Content-Security-Policy'], /script-src 'self'/);
  assert.equal(docHeaders['X-Content-Type-Options'], 'nosniff');
  assert.equal(docHeaders['Cache-Control'], 'no-store');
});

test('classifyInputEvent blocks browser interference while preserving all gameplay keys, quit and fullscreen', () => {
  const gameKeys = [
    { type: 'keyDown', key: 'ArrowUp' },
    { type: 'keyDown', key: 'ArrowDown' },
    { type: 'keyDown', key: 'ArrowLeft' },
    { type: 'keyDown', key: 'ArrowRight' },
    { type: 'keyDown', key: ' ' },
    { type: 'keyDown', key: 'Enter' },
    { type: 'keyDown', key: 'Escape' },
    { type: 'keyDown', key: 'r' },
    { type: 'keyDown', key: 'p' },
    { type: 'keyDown', key: 'g' },
    { type: 'keyDown', key: 'n' },
    { type: 'keyDown', key: 'o' },
    { type: 'keyDown', key: 'v' },
    { type: 'keyDown', key: 'h' },
    { type: 'keyDown', key: 'H', shift: true },
    { type: 'keyDown', key: 'd' },
    { type: 'keyDown', key: 'Tab' },
  ];
  for (const ev of gameKeys) {
    assert.equal(policy.classifyInputEvent(ev), 'allow', JSON.stringify(ev));
  }

  assert.equal(policy.classifyInputEvent({ type: 'keyDown', key: 'F4', alt: true }), 'quit');
  assert.equal(policy.classifyInputEvent({ type: 'keyDown', key: 'q', control: true }), 'quit');
  assert.equal(policy.classifyInputEvent({ type: 'keyDown', key: 'F11' }), 'toggle-fullscreen');
  assert.equal(policy.classifyInputEvent({ type: 'keyDown', key: 'Enter', alt: true }), 'toggle-fullscreen');

  const blocked = [
    { type: 'keyDown', key: 'ArrowLeft', alt: true },
    { type: 'keyDown', key: 'ArrowRight', alt: true },
    { type: 'keyDown', key: 'BrowserBack' },
    { type: 'keyDown', key: 'BrowserForward' },
    { type: 'keyDown', key: 'F5' },
    { type: 'keyDown', key: 'r', control: true },
    { type: 'keyDown', key: 'w', control: true },
    { type: 'keyDown', key: 't', control: true },
    { type: 'keyDown', key: 'l', control: true },
    { type: 'keyDown', key: '+', control: true },
    { type: 'keyDown', key: '-', control: true },
    { type: 'keyDown', key: '0', control: true },
    { type: 'keyDown', key: 'F12' },
    { type: 'keyDown', key: 'I', control: true, shift: true },
  ];
  for (const ev of blocked) {
    assert.equal(policy.classifyInputEvent(ev), 'block', JSON.stringify(ev));
  }

  assert.equal(policy.classifyInputEvent({ type: 'keyDown', key: 'F12' }, { devMode: true }), 'allow');
  assert.equal(policy.classifyInputEvent({ type: 'keyDown', key: 'I', control: true, shift: true }, { devMode: true }), 'allow');
  assert.equal(policy.classifyInputEvent({ type: 'keyUp', key: 'r', control: true }), 'allow');
});

test('verifyAssetManifest detects missing, size-mismatched, tampered and version-mismatched files', () => {
  const dir = mkdtempSync(join(tmpdir(), 'md-manifest-test-'));
  try {
    mkdirSync(join(dir, 'src'), { recursive: true });
    const html = '<title>Mini Drifters v0.12.0</title><span class="release-version">v0.12.0</span>';
    const js = 'export const ok = true;\n';
    writeFileSync(join(dir, 'index.html'), html, 'utf8');
    writeFileSync(join(dir, 'src', 'main.js'), js, 'utf8');

    const manifest = {
      gameVersion: '0.12.0',
      files: [
        { path: 'index.html', bytes: Buffer.byteLength(html), sha256: createHash('sha256').update(html).digest('hex') },
        { path: 'src/main.js', bytes: Buffer.byteLength(js), sha256: createHash('sha256').update(js).digest('hex') },
      ],
    };

    const good = policy.verifyAssetManifest(dir, manifest, { checkHashes: true });
    assert.equal(good.ok, true);
    assert.equal(good.checked, 2);

    // Same-length byte mutation -> caught by SHA-256 check
    writeFileSync(join(dir, 'src', 'main.js'), 'export const ok = 1234;\n'.slice(0, js.length), 'utf8');
    const badHash = policy.verifyAssetManifest(dir, manifest, { checkHashes: true });
    assert.equal(badHash.ok, false);
    assert.equal(badHash.hashMismatches.length, 1);

    // Unexpected extra file -> caught when checkUnexpected is enabled
    writeFileSync(join(dir, 'src', 'main.js'), js, 'utf8');
    writeFileSync(join(dir, 'src', 'extra.js'), '// unexpected\n', 'utf8');
    const unexpected = policy.verifyAssetManifest(dir, manifest, { checkHashes: true, checkUnexpected: true });
    assert.equal(unexpected.ok, false);
    assert.deepEqual(unexpected.unexpectedFiles, ['src/extra.js']);
    rmSync(join(dir, 'src', 'extra.js'));

    // Duplicate manifest path -> rejected by schema validation
    const dupManifest = { ...manifest, files: [manifest.files[0], manifest.files[0]] };
    assert.equal(policy.verifyAssetManifest(dir, dupManifest, { checkHashes: true }).ok, false);

    // Intermediate directory symlink -> rejected by resolveContainedFilePath (when OS permits symlinks)
    const outsideDir = mkdtempSync(join(tmpdir(), 'md-outside-'));
    try {
      writeFileSync(join(outsideDir, 'main.js'), js, 'utf8');
      rmSync(join(dir, 'src'), { recursive: true, force: true });
      let linkCreated = false;
      try {
        symlinkSync(outsideDir, join(dir, 'src'), 'dir');
        linkCreated = true;
      } catch {
        // Windows without Developer Mode / symlink privilege may deny directory symlinks; tested unconditionally in WSL2/Linux.
      }
      if (linkCreated) {
        const symCheck = policy.resolveContainedFilePath(dir, 'src/main.js');
        assert.equal(symCheck.ok, false);
        assert.equal(symCheck.reason, 'symlink-parent');
        const manifestSym = policy.verifyAssetManifest(dir, manifest, { checkHashes: true });
        assert.equal(manifestSym.ok, false);
        assert.ok(manifestSym.escaped.includes('src/main.js'));
      }
    } finally {
      rmSync(outsideDir, { recursive: true, force: true });
    }

    // Missing file -> caught immediately
    rmSync(join(dir, 'src'), { recursive: true, force: true });
    mkdirSync(join(dir, 'src'), { recursive: true });
    const missing = policy.verifyAssetManifest(dir, manifest, { checkHashes: false });
    assert.equal(missing.ok, false);
    assert.deepEqual(missing.missing, ['src/main.js']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('save export and import validate schemas, refuse disallowed/malformed keys, and prevent silent overwrites', () => {
  const bundle = policy.createSaveBundle({
    'mini-drifters-vehicle': 'sport',
    'mini-drifters-handling': 'revised',
    'mini-drifters-records-v3': JSON.stringify({ version: 3, tracks: {} }),
    'unrelated-secret': 'ignore-me',
  }, { gameVersion: '0.12.0' });

  assert.equal(bundle.format, 'mini-drifters-saves-v1');
  assert.equal(bundle.keyCount, 3);
  assert.deepEqual(
    Object.keys(bundle.keys).sort(),
    ['mini-drifters-handling', 'mini-drifters-records-v3', 'mini-drifters-vehicle'],
  );

  // Import into empty target succeeds
  const cleanPlan = policy.planSaveImport({}, bundle);
  assert.equal(cleanPlan.ok, true);
  assert.deepEqual(cleanPlan.writes, bundle.keys);

  // Import over conflicting value refuses without --overwrite
  const conflictPlan = policy.planSaveImport({ 'mini-drifters-vehicle': 'muscle' }, bundle, { overwrite: false });
  assert.equal(conflictPlan.ok, false);
  assert.equal(conflictPlan.reason, 'conflicts');
  assert.deepEqual(conflictPlan.conflicts, ['mini-drifters-vehicle']);

  // Explicit overwrite permits replacing conflicting key
  const overwritePlan = policy.planSaveImport({ 'mini-drifters-vehicle': 'muscle' }, bundle, { overwrite: true });
  assert.equal(overwritePlan.ok, true);
  assert.equal(overwritePlan.writes['mini-drifters-vehicle'], 'sport');

  // Disallowed keys, invalid scalar values, malformed JSON, and prototype-pollution keys fail validation
  assert.equal(policy.planSaveImport({}, { format: 'mini-drifters-saves-v1', keys: { 'evil-key': '1' } }).ok, false);
  assert.equal(policy.planSaveImport({}, { format: 'mini-drifters-saves-v1', keys: { 'mini-drifters-vehicle': 'tank' } }).ok, false);
  assert.equal(policy.planSaveImport({}, { format: 'mini-drifters-saves-v1', keys: { 'mini-drifters-records-v3': '{broken' } }).ok, false);
  assert.equal(policy.planSaveImport({}, { format: 'mini-drifters-saves-v1', keys: { 'mini-drifters-records-v3': '[]' } }).ok, false);
  const protoBundle = JSON.parse('{"format":"mini-drifters-saves-v1","keys":{"__proto__":"bad"}}');
  assert.equal(policy.planSaveImport({}, protoBundle).ok, false);
});

test('validateTarEntries rejects traversal, absolute paths, escaping symlinks, missing executables, and default_app.asar', () => {
  const root = 'mini-drifters-v0.12.0-linux-x64';
  const goodEntries = [
    { name: `${root}/`, type: 'dir', mode: 0o755 },
    { name: `${root}/mini-drifters`, type: 'file', mode: 0o755 },
    { name: `${root}/mini-drifters-bin`, type: 'file', mode: 0o755 },
    { name: `${root}/install.sh`, type: 'file', mode: 0o755 },
    { name: `${root}/install-desktop-entry.sh`, type: 'file', mode: 0o755 },
    { name: `${root}/uninstall.sh`, type: 'file', mode: 0o755 },
    { name: `${root}/chrome-sandbox`, type: 'file', mode: 0o755 },
    { name: `${root}/chrome_crashpad_handler`, type: 'file', mode: 0o755 },
    { name: `${root}/LICENSE`, type: 'file', mode: 0o644 },
    { name: `${root}/LICENSES.chromium.html`, type: 'file', mode: 0o644 },
    { name: `${root}/README-STEAMDECK.txt`, type: 'file', mode: 0o644 },
    { name: `${root}/licenses/THIRD-PARTY-LICENSES.md`, type: 'file', mode: 0o644 },
    { name: `${root}/licenses/LICENSE-MINI-DRIFTERS.txt`, type: 'file', mode: 0o644 },
    { name: `${root}/licenses/LICENSE-AUDIO.md`, type: 'file', mode: 0o644 },
    { name: `${root}/licenses/AUDIO-ATTRIBUTION.md`, type: 'file', mode: 0o644 },
    { name: `${root}/licenses/RADIO-ATTRIBUTION.md`, type: 'file', mode: 0o644 },
    { name: `${root}/artwork/icon-256x256.png`, type: 'file', mode: 0o644 },
    { name: `${root}/artwork/cover-portrait-600x900.png`, type: 'file', mode: 0o644 },
    { name: `${root}/artwork/cover-landscape-920x430.png`, type: 'file', mode: 0o644 },
    { name: `${root}/artwork/hero-3840x1240.png`, type: 'file', mode: 0o644 },
    { name: `${root}/artwork/logo-1280x720.png`, type: 'file', mode: 0o644 },
    { name: `${root}/artwork/README.txt`, type: 'file', mode: 0o644 },
    { name: `${root}/resources/app/package.json`, type: 'file', mode: 0o644 },
    { name: `${root}/resources/app/main.cjs`, type: 'file', mode: 0o644 },
    { name: `${root}/resources/app/policy.cjs`, type: 'file', mode: 0o644 },
    { name: `${root}/resources/app/preload.cjs`, type: 'file', mode: 0o644 },
    { name: `${root}/resources/app/manifest.json`, type: 'file', mode: 0o644 },
    { name: `${root}/resources/app/install-inventory.sha256`, type: 'file', mode: 0o644 },
    { name: `${root}/resources/app/assets/icon-512.png`, type: 'file', mode: 0o644 },
    { name: `${root}/resources/app/assets/icon-256.png`, type: 'file', mode: 0o644 },
    { name: `${root}/resources/app/game/index.html`, type: 'file', mode: 0o644 },
  ];

  assert.equal(policy.validateTarEntries(goodEntries, root).ok, true);
  assert.equal(policy.validateTarEntries(goodEntries.filter((e) => !e.name.endsWith('/preload.cjs')), root).ok, false);
  assert.equal(policy.validateTarEntries([...goodEntries, { name: `${root}/../escape`, type: 'file', mode: 0o644 }], root).ok, false);
  assert.equal(policy.validateTarEntries([...goodEntries, { name: '/etc/passwd', type: 'file', mode: 0o644 }], root).ok, false);
  assert.equal(policy.validateTarEntries([...goodEntries, { name: `${root}/badlink`, type: 'symlink', linkname: '../../etc/passwd' }], root).ok, false);
  assert.equal(policy.validateTarEntries([...goodEntries, { name: `${root}/resources/default_app.asar`, type: 'file', mode: 0o644 }], root).ok, false);
  assert.equal(policy.validateTarEntries([...goodEntries, { name: `${root}/LICENSE`, type: 'file', mode: 0o644 }], root).ok, false);
  assert.equal(policy.validateTarEntries([...goodEntries, { name: `${root}/hardlink`, type: 'hardlink', linkname: `${root}/LICENSE` }], root).ok, false);
  assert.equal(policy.validateTarEntries([...goodEntries, { name: `${root}/fifo`, type: 'special', mode: 0o644 }], root).ok, false);

  const nonExec = goodEntries.map((e) => (e.name === `${root}/mini-drifters` ? { ...e, mode: 0o644 } : e));
  assert.equal(policy.validateTarEntries(nonExec, root).ok, false);
  const nonExecSandbox = goodEntries.map((e) => (e.name === `${root}/chrome-sandbox` ? { ...e, mode: 0o644 } : e));
  assert.equal(policy.validateTarEntries(nonExecSandbox, root).ok, false);
});

test('desktop metadata, pinned Electron runtime, POSIX scripts and main.cjs security invariants hold', () => {
  const rootPkg = JSON.parse(readFileSync(join(REPO_ROOT, 'package.json'), 'utf8'));
  const desktopPkg = JSON.parse(readFileSync(join(DESKTOP_ROOT, 'package.json'), 'utf8'));
  assert.equal(desktopPkg.version, rootPkg.version);
  assert.equal(desktopPkg.dependencies, undefined);
  assert.equal(desktopPkg.devDependencies, undefined);

  const runtime = JSON.parse(readFileSync(join(DESKTOP_ROOT, 'electron-runtime.json'), 'utf8'));
  assert.match(runtime.electronVersion, /^\d+\.\d+\.\d+$/);
  assert.match(runtime.releases['linux-x64'].sha256, /^[0-9a-f]{64}$/);
  assert.match(runtime.releases['win32-x64'].sha256, /^[0-9a-f]{64}$/);

  for (const rel of [
    'linux/mini-drifters',
    'linux/install.sh',
    'linux/install-desktop-entry.sh',
    'linux/uninstall.sh',
    'scripts/verify-linux-package.sh',
  ]) {
    const raw = readFileSync(join(DESKTOP_ROOT, rel), 'utf8');
    assert.equal(raw.includes('\r'), false, `${rel} must use LF-only line endings`);
    assert.doesNotMatch(raw, /exec\s+.*--no-sandbox/, `${rel} must never pass --no-sandbox`);
  }

  const mainSrc = readFileSync(join(DESKTOP_ROOT, 'main.cjs'), 'utf8');
  assert.match(mainSrc, /app\.enableSandbox\(\)/);
  assert.match(mainSrc, /sandbox:\s*true/);
  assert.match(mainSrc, /spellcheck:\s*false/);
  assert.match(mainSrc, /setSpellCheckerEnabled\(false\)/);
  assert.match(mainSrc, /disable-background-networking/);
  assert.match(mainSrc, /disable-component-update/);
  assert.match(mainSrc, /disable-domain-reliability/);
  assert.match(mainSrc, /findDisallowedChromiumSwitches/);
  assert.match(mainSrc, /contextIsolation:\s*true/);
  assert.match(mainSrc, /nodeIntegration:\s*false/);
  assert.match(mainSrc, /web-contents-created/);
  assert.match(mainSrc, /powerMonitor/);
  assert.match(mainSrc, /flushStorageData/);
  assert.match(mainSrc, /recoverPendingSaveJournalIfPresent/);
  assert.match(mainSrc, /validateSaveImportJournal/);
  assert.match(mainSrc, /shutdownGracefully/);
  assert.match(mainSrc, /releaseSingleInstanceLock/);
  assert.match(mainSrc, /app\.on\('will-quit'/);
  assert.match(mainSrc, /\}\)\.catch\(\(error\)/);
  assert.match(mainSrc, /writeFileAtomically/);
  assert.doesNotMatch(mainSrc, /no-sandbox/i);
  assert.match(mainSrc, /gameplay \? \{ preload: path\.join\(APP_ROOT, 'preload\.cjs'\)/);

  const launcherSrc = readFileSync(join(DESKTOP_ROOT, 'linux', 'mini-drifters'), 'utf8');
  assert.match(launcherSrc, /NODE_OPTIONS/);
  assert.match(launcherSrc, /ELECTRON_EXTRA_LAUNCH_ARGS/);
  assert.match(launcherSrc, /Unsupported or disallowed launch argument/);

  assert.deepEqual(policy.findDisallowedChromiumSwitches((sw) => sw === 'disable-web-security'), ['disable-web-security']);
  assert.deepEqual(policy.findDisallowedChromiumSwitches((sw) => sw === 'remote-debugging-port', () => '9222'), ['remote-debugging-port']);
  assert.deepEqual(policy.findDisallowedChromiumSwitches((sw) => sw === 'remote-debugging-port', () => '0'), []);
  assert.deepEqual(policy.findDisallowedChromiumSwitches(() => false), []);
});

test('application icons and Steam library artwork exist with exact dimensions and valid formats', () => {
  const expected = [
    ['assets/icons/mini-drifters-512.png', 512, 512],
    ['assets/icons/mini-drifters-256.png', 256, 256],
    ['assets/steam-artwork/icon-256x256.png', 256, 256],
    ['assets/steam-artwork/cover-portrait-600x900.png', 600, 900],
    ['assets/steam-artwork/cover-landscape-920x430.png', 920, 430],
    ['assets/steam-artwork/hero-3840x1240.png', 3840, 1240],
    ['assets/steam-artwork/logo-1280x720.png', 1280, 720],
  ];
  for (const [rel, width, height] of expected) {
    const full = join(DESKTOP_ROOT, rel);
    assert.ok(existsSync(full), `Missing artwork asset desktop/${rel}`);
    const hdr = readPngHeader(full);
    assert.equal(hdr.width, width, `${rel} width`);
    assert.equal(hdr.height, height, `${rel} height`);
    if (rel.endsWith('logo-1280x720.png')) {
      assert.equal(hdr.colorType, 6, 'Transparent Steam logo must be RGBA PNG (colorType 6)');
    }
  }
  assert.ok(existsSync(join(DESKTOP_ROOT, 'assets/steam-artwork/README.txt')));
});

test('third-party license inventory covers Mini Drifters, audio terms, Electron, Chromium and Node', () => {
  const licPath = join(DESKTOP_ROOT, 'THIRD-PARTY-LICENSES.md');
  assert.ok(existsSync(licPath), 'desktop/THIRD-PARTY-LICENSES.md must exist');
  const text = readFileSync(licPath, 'utf8');
  const runtime = JSON.parse(readFileSync(join(DESKTOP_ROOT, 'electron-runtime.json'), 'utf8'));
  assert.ok(text.includes(`v${runtime.electronVersion}`), 'must record exact Electron version');
  assert.ok(text.includes(runtime.chromiumVersion), 'must record exact Chromium version');
  assert.ok(text.includes(runtime.releases['linux-x64'].sha256), 'must record pinned Electron SHA-256');
  assert.match(text, /NOT MIT and NOT CC0/i);
  assert.match(text, /CC0 1\.0/);
  assert.match(text, /Apache License 2\.0/);
  assert.match(text, /LICENSES\.chromium\.html/);
});

test('standalone qualification workflow is strictly read-only, pinned, and isolated from release staging', () => {
  const wfPath = join(REPO_ROOT, '.github/workflows/standalone-linux.yml');
  assert.ok(existsSync(wfPath), 'standalone-linux.yml must exist');
  const wf = readFileSync(wfPath, 'utf8').replace(/\r\n/g, '\n');

  assert.match(wf, /^permissions:\n {2}contents: read\n/m);
  assert.doesNotMatch(wf, /:\s*write\b/, 'qualification workflow must have zero write permissions');
  assert.doesNotMatch(wf, /gh release/, 'qualification workflow must never interact with GitHub Releases');
  assert.doesNotMatch(wf, /stage-draft-release/, 'release staging must be isolated in its own workflow');
  assert.doesNotMatch(wf, /ubuntu-latest/, 'runner OS must be pinned rather than floating ubuntu-latest');
  assert.match(wf, /runs-on:\s*ubuntu-24\.04/);
  assert.match(wf, /--require-clean-git/);
  assert.match(wf, /--github-hosted/);
  assert.match(wf, /--expected-sha256/);
  assert.match(wf, /\.github\/scripts\/\*\*/);
  assert.match(wf, /\.github\/workflows\/stage-standalone-release\.yml/);
  assert.match(wf, /persist-credentials:\s*false/);
  assert.doesNotMatch(wf, /research\/\*\*/);
  assert.doesNotMatch(wf, /docs\/\*\*/);
  assert.doesNotMatch(wf, /actions\/deploy-pages/);

  // Every `uses:` action reference must be pinned to a full 40-char commit SHA.
  const uses = [...wf.matchAll(/uses:\s*([^\s#]+)/g)].map((m) => m[1]);
  assert.ok(uses.length >= 3, 'expected pinned checkout, setup-node, upload-artifact');
  for (const ref of uses) {
    assert.match(ref, /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+@[0-9a-f]{40}$/, `unpinned action reference: ${ref}`);
  }
});

test('draft-release staging workflow enforces environment approval, exact SHA/digest binding, and zero clobbering', () => {
  const wfPath = join(REPO_ROOT, '.github/workflows/stage-standalone-release.yml');
  assert.ok(existsSync(wfPath), 'stage-standalone-release.yml must exist');
  const wf = readFileSync(wfPath, 'utf8').replace(/\r\n/g, '\n');

  assert.match(wf, /^on:\n {2}workflow_dispatch:/m);
  assert.doesNotMatch(wf, /^\s+(push|pull_request):/m, 'staging workflow must be manual workflow_dispatch only');
  assert.match(wf, /^permissions:\n {2}contents: read\n/m);
  assert.match(wf, /group:\s*standalone-release-stage-\$\{\{\s*inputs\.release_tag\s*\}\}/);
  assert.match(wf, /cancel-in-progress:\s*false/);
  assert.match(wf, /environment:\n\s+name:\s*standalone-release-staging/);
  assert.match(wf, /github\.ref == 'refs\/heads\/main' \|\| github\.ref == format\('refs\/tags\/\{0\}', inputs\.release_tag\)/);
  assert.match(wf, /expected_source_sha:/);
  assert.match(wf, /qualification_run_id:/);
  assert.match(wf, /expected_archive_sha256:/);
  assert.match(wf, /git rev-list -n 1 "refs\/tags\/\$TAG"/);
  assert.match(wf, /--draft/);
  assert.match(wf, /refusing to modify published release assets/i);
  assert.doesNotMatch(wf, /--clobber/, 'implicit asset clobbering must be forbidden');
  assert.doesNotMatch(wf, /build-linux-x64\.mjs/, 'staging workflow must promote the already-qualified artifact without rebuilding');
  assert.doesNotMatch(wf, /ubuntu-latest/);
  assert.match(wf, /runs-on:\s*ubuntu-24\.04/);
  assert.match(wf, /--github-hosted/);
  assert.match(wf, /persist-credentials:\s*false/);
  assert.doesNotMatch(wf, /actions\/deploy-pages/);

  const uses = [...wf.matchAll(/uses:\s*([^\s#]+)/g)].map((m) => m[1]);
  assert.ok(uses.length >= 3);
  for (const ref of uses) {
    assert.match(ref, /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+@[0-9a-f]{40}$/, `unpinned action reference: ${ref}`);
  }
  assert.match(wf, /release not found\|HTTP 404/, 'must distinguish HTTP 404 from transient gh release view API errors');
});

test('standalone qualification upload and draft-staging download obey exact flat artifact LCA contract', () => {
  const qualWf = readFileSync(join(REPO_ROOT, '.github/workflows/standalone-linux.yml'), 'utf8').replace(/\r\n/g, '\n');
  const stageWf = readFileSync(join(REPO_ROOT, '.github/workflows/stage-standalone-release.yml'), 'utf8').replace(/\r\n/g, '\n');
  const pkgVer = JSON.parse(readFileSync(join(REPO_ROOT, 'package.json'), 'utf8')).version;

  // Verify the exact actions/upload-artifact v7.0.2 commit SHA (not the typo'd f4646cd9 digest).
  assert.match(qualWf, /uses:\s*actions\/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9\b/);
  assert.doesNotMatch(qualWf, /cf430e030ddbb5b0abf93d22962f4752f4646cd9/);

  // Extract upload-artifact path input and download-artifact path input directly from YAML.
  const uploadBlock = qualWf.slice(qualWf.indexOf('uses: actions/upload-artifact@'));
  const uploadPathMatch = /path:\s*([^\n]+)\n/.exec(uploadBlock);
  assert.ok(uploadPathMatch, 'upload-artifact must specify a single-line assembled directory path');
  const uploadPath = uploadPathMatch[1].trim();
  assert.notEqual(uploadPath, '|', 'upload-artifact must upload a single assembled directory rather than multi-directory paths');
  assert.equal(uploadPath, 'dist/standalone-artifact');

  const downloadBlock = stageWf.slice(stageWf.indexOf('uses: actions/download-artifact@'));
  const downloadPathMatch = /path:\s*([^\n]+)\n/.exec(downloadBlock);
  assert.ok(downloadPathMatch);
  const downloadPath = downloadPathMatch[1].trim();
  assert.equal(downloadPath, 'staged-release');

  // Replicate actions/upload-artifact@v7.0.2 src/shared/search.ts LCA/rootDirectory resolution
  // over an actual assembled temporary workspace and verify every path consumed by stage-standalone-release.yml.
  const expectedFiles = [
    `mini-drifters-v${pkgVer}-linux-x64.tar.gz`,
    `mini-drifters-v${pkgVer}-linux-x64.tar.gz.sha256`,
    `mini-drifters-v${pkgVer}-linux-x64.manifest.json`,
    'runner-provenance.json',
    'THIRD-PARTY-LICENSES.md',
  ];

  const computeUploadArchiveEntries = (workspaceRoot, searchPaths) => {
    const absPaths = searchPaths.map((p) => join(workspaceRoot, p));
    const normSplit = (p) => p.replace(/\\/g, '/').replace(/\/+$/, '').split('/');
    let rootDir;
    if (absPaths.length > 1) {
      const splits = absPaths.map(normSplit);
      const minLen = Math.min(...splits.map((s) => s.length));
      const common = [];
      for (let i = 0; i < minLen; i += 1) {
        if (splits.every((s) => s[i] === splits[0][i])) common.push(splits[0][i]);
        else break;
      }
      rootDir = common.join('/');
    } else {
      rootDir = absPaths[0].replace(/\\/g, '/').replace(/\/+$/, '');
    }
    const entries = [];
    for (const relFile of expectedFiles) {
      const full = join(workspaceRoot, uploadPath, relFile).replace(/\\/g, '/');
      entries.push(full.slice(rootDir.length + 1));
    }
    return { rootDir, entries: entries.sort() };
  };

  const simWs = mkdtempSync(join(tmpdir(), 'md-artifact-contract-'));
  try {
    const assembledDir = join(simWs, uploadPath);
    mkdirSync(assembledDir, { recursive: true });
    for (const f of expectedFiles) writeFileSync(join(assembledDir, f), `fixture:${f}\n`, 'utf8');

    const { entries } = computeUploadArchiveEntries(simWs, [uploadPath]);
    assert.deepEqual(entries, [...expectedFiles].sort(), 'single assembled directory must yield flat root entries');

    // Simulate download-artifact extracting into `staged-release` and verify every path expected by stage-standalone-release.yml.
    const stagedDir = join(simWs, downloadPath);
    mkdirSync(stagedDir, { recursive: true });
    for (const rel of entries) {
      writeFileSync(join(stagedDir, rel), readFileSync(join(assembledDir, rel)));
    }
    for (const rel of expectedFiles) {
      assert.ok(existsSync(join(stagedDir, rel)), `downloaded staged-release missing ${rel}`);
      assert.ok(stageWf.includes(`staged-release/${rel.replace(pkgVer, '${VER}')}`), `staging workflow must reference staged-release/${rel}`);
    }

    // Negative control: confirm old multi-path R3C layout (dist/standalone/* + desktop/THIRD-PARTY-LICENSES.md)
    // produces repository-root LCA (non-flat paths), proving this contract test catches R3CV-01!
    const oldMulti = [
      `dist/standalone/mini-drifters-v${pkgVer}-linux-x64.tar.gz`,
      'desktop/THIRD-PARTY-LICENSES.md',
    ].map((p) => join(simWs, p).replace(/\\/g, '/').split('/'));
    const minLen = Math.min(...oldMulti.map((s) => s.length));
    const common = [];
    for (let i = 0; i < minLen; i += 1) {
      if (oldMulti.every((s) => s[i] === oldMulti[0][i])) common.push(oldMulti[0][i]);
      else break;
    }
    assert.equal(common.join('/'), simWs.replace(/\\/g, '/'), 'multi-directory R3C upload paths had workspace-root LCA, breaking flat downloads');
  } finally {
    rmSync(simWs, { recursive: true, force: true });
  }
});

test('shared GitHub-hosted Ubuntu 24.04 sandbox verifier stays scoped, unprivileged, and never weakens host AppArmor globally', () => {
  const runtimePath = join(REPO_ROOT, '.github/scripts/verify-hosted-linux-runtime.sh');
  const rendererPath = join(REPO_ROOT, '.github/scripts/verify-hosted-linux-renderer.py');
  assert.ok(existsSync(runtimePath), '.github/scripts/verify-hosted-linux-runtime.sh must exist');
  assert.ok(existsSync(rendererPath), '.github/scripts/verify-hosted-linux-renderer.py must exist');

  const rt = readFileSync(runtimePath, 'utf8');
  const rd = readFileSync(rendererPath, 'utf8');
  assert.ok(!rt.includes('\r'), 'verify-hosted-linux-runtime.sh must use LF-only line endings');
  assert.ok(!rd.includes('\r'), 'verify-hosted-linux-renderer.py must use LF-only line endings');

  // Must remain strictly scoped to disposable GitHub-hosted runners and non-root execution.
  assert.match(rt, /GITHUB_ACTIONS:-.*!= true/);
  assert.match(rt, /RUNNER_ENVIRONMENT:-.*!= github-hosted/);
  assert.match(rt, /runner_uid.*== 0/);
  assert.match(rt, /abi <abi\/4\.0>/);
  assert.match(rt, /apparmor_parser --skip-cache --replace/);
  assert.match(rt, /apparmor_parser --remove/);
  assert.match(rt, /0:0:755/);
  assert.doesNotMatch(rt, /4755/, 'must never configure setuid chrome-sandbox');
  assert.doesNotMatch(rt, /apparmor_restrict_unprivileged_userns\s*=\s*0/, 'must never globally disable Ubuntu AppArmor userns restriction');
  assert.doesNotMatch(rt, /systemctl\s+(stop|disable)\s+apparmor/i, 'must never disable AppArmor service');

  // Renderer audit must prove active Chromium sandbox layers without --no-sandbox.
  assert.match(rd, /renderer\["NoNewPrivs"\] == "1"/);
  assert.match(rd, /renderer\["Seccomp"\] == "2"/);
  assert.match(rd, /renderer\["CapEff"\] == "0000000000000000"/);
  assert.match(rd, /len\(renderer\["NSpid"\]\.split\(\)\) > len\(main\["NSpid"\]\.split\(\)\)/);
  assert.match(rd, /b"--no-sandbox" not in args/);
});
