'use strict';

// Hardened Electron main process for Mini Drifters standalone edition.
// Zero third-party npm dependencies; serves the canonical Mini Drifters
// gameplay runtime over an allowlisted app://mini-drifters/ origin with:
//   - Chromium sandboxing and a gameplay-only bridge for normal application quit
//   - Full startup & per-request SHA-256 integrity and intermediate-symlink containment
//   - Default-deny external network firewall AND disabled Chromium background services
//     (spellcheck, dictionary downloads, component updates, domain reliability, sync,
//     telemetry/metrics upload, crashpad upload, autofill/media-router/translate)
//   - Profile-serialized transactional save import with write-ahead rollback journal
//     and atomic save export
//   - Controller-only Web Audio unlock and focus-preserving suspend/resume wake recovery.

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { app, BrowserWindow, dialog, ipcMain, Menu, powerMonitor, protocol, session } = require('electron');
const {
  EVALUATION_BUILD,
  APP_SCHEME,
  APP_ORIGIN,
  APP_ENTRY_URL,
  SAVE_KEY_ALLOWLIST,
  SAVE_JOURNAL_FORMAT,
  MAX_SAVE_BUNDLE_BYTES,
  findDisallowedChromiumSwitches,
  parseJsonStrict,
  parseSaveBundleJson,
  isAllowedNetworkUrl,
  isAllowedNavigation,
  isTrustedExitSender,
  resolveGameRequest,
  resolveContainedFilePath,
  responseHeaders,
  classifyInputEvent,
  verifyAssetManifest,
  createSaveBundle,
  validateSaveImportJournal,
  planSaveImport,
  applyTransactionalStorageWrites,
  restoreStorageFromPreImage,
  classifyDmiIdentity,
  readDmiIdentity,
  platformHintScript,
} = require('./policy.cjs');

const APP_ROOT = __dirname;
const GAME_ROOT = path.join(APP_ROOT, 'game');
const MANIFEST_PATH = path.join(APP_ROOT, 'manifest.json');
const ICON_PATH = path.join(APP_ROOT, 'assets', 'icon-512.png');
const INTERNAL_TRANSFER_PATH = '__save_transfer__.html';
const INTERNAL_TRANSFER_URL = `${APP_ORIGIN}/${INTERNAL_TRANSFER_PATH}`;
const SAVE_JOURNAL_FILENAME = 'save-import-journal.json';
const SAVE_TRANSFER_LOCK_FILENAME = '.mini-drifters-save-transfer.lock';
const APP_NAME = EVALUATION_BUILD?.name ?? 'Mini Drifters';
const FIXED_EVALUATION_PROFILE = Boolean(EVALUATION_BUILD && process.platform === 'linux');

function parseCli(argv) {
  const opts = {
    help: false,
    version: false,
    verifyAssets: false,
    windowed: false,
    devMode: false,
    size: null,
    userDataDir: null,
    exportSaves: null,
    importSaves: null,
    overwrite: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--app-help') opts.help = true;
    else if (arg === '--app-version') opts.version = true;
    else if (arg === '--verify-assets') opts.verifyAssets = true;
    else if (arg === '--windowed') opts.windowed = true;
    else if (arg === '--dev') opts.devMode = true;
    else if (arg === '--overwrite') opts.overwrite = true;
    else if (arg.startsWith('--size=')) opts.size = arg.slice('--size='.length);
    else if (arg.startsWith('--user-data-dir=')) opts.userDataDir = arg.slice('--user-data-dir='.length);
    else if (arg.startsWith('--export-saves=')) opts.exportSaves = arg.slice('--export-saves='.length);
    else if (arg.startsWith('--import-saves=')) opts.importSaves = arg.slice('--import-saves='.length);
  }
  return opts;
}

function parseWindowSize(sizeSpec) {
  if (!sizeSpec) return { width: 1280, height: 800 };
  const match = /^(\d{3,4})x(\d{3,4})$/i.exec(sizeSpec.trim());
  if (!match) return { width: 1280, height: 800 };
  return {
    width: Math.max(640, Math.min(3840, Number(match[1]))),
    height: Math.max(480, Math.min(2160, Number(match[2]))),
  };
}

function loadManifest() {
  const stat = fs.lstatSync(MANIFEST_PATH);
  if (!stat.isFile() || stat.isSymbolicLink()) {
    throw new Error('manifest.json must be a regular non-symlink file');
  }
  const raw = fs.readFileSync(MANIFEST_PATH, 'utf8');
  return parseJsonStrict(raw);
}

function printHelp() {
  console.log([
    'Mini Drifters — Standalone Offline Edition',
    '',
    `Usage: ${EVALUATION_BUILD?.id ?? 'mini-drifters'} [options]`,
    '',
    'Options:',
    '  --version, -v             Print release, Electron and Chromium versions',
    '  --verify-assets           Verify all packaged gameplay files by SHA-256',
    '  --windowed                Launch in a window instead of fullscreen',
    '  --size=WxH                Initial window size when windowed (default 1280x800)',
    '  --export-saves=PATH       Export Mini Drifters saves to a JSON bundle',
    '  --import-saves=PATH       Import Mini Drifters saves from a JSON bundle',
    '  --overwrite               Allow --import-saves to replace conflicting keys',
    ...(FIXED_EVALUATION_PROFILE ? [] : ['  --user-data-dir=DIR       Override persistent storage directory']),
    '  --dev                     Allow DevTools shortcuts for local diagnostics',
    '  --help, -h                Show this help message',
  ].join('\n'));
}

const cli = parseCli(process.argv.slice(1));

// Refuse to run with sandbox-disabling or security-weakening Chromium flags.
const badSwitches = findDisallowedChromiumSwitches(
  (sw) => app.commandLine.hasSwitch(sw),
  (sw) => app.commandLine.getSwitchValue(sw),
);
if (badSwitches.length > 0) {
  console.error(`Mini Drifters error: refusing disallowed runtime switch(es): ${badSwitches.join(', ')}`);
  app.exit(1);
}

// The Linux evaluation edition requires one private location even on a direct
// binary launch. Windows harnesses may select a disposable test profile.
app.setName(EVALUATION_BUILD?.name ?? 'mini-drifters');
try {
  if (FIXED_EVALUATION_PROFILE) {
    if (['user-data-dir', 'log-net-log', 'disk-cache-dir', 'crash-dumps-dir'].some((name) => app.commandLine.hasSwitch(name))) {
      throw new Error('The evaluation edition requires its own storage and session paths.');
    }
    const home = process.env.HOME;
    if (!home || !path.isAbsolute(home) || path.normalize(home) !== home || home === '/') throw new Error('A valid HOME is required.');
    const userData = path.join(home, '.config', EVALUATION_BUILD.id);
    requireUnlinkedPath(userData);
    app.setPath('userData', userData);
  } else if (cli.userDataDir) {
    app.setPath('userData', path.resolve(cli.userDataDir));
  } else if (EVALUATION_BUILD) {
    app.setPath('userData', path.join(app.getPath('appData'), EVALUATION_BUILD.id));
  }
  if (EVALUATION_BUILD) {
    const sessionData = path.join(app.getPath('userData'), 'session');
    requireUnlinkedPath(sessionData);
    requirePrivateSessionTree(sessionData);
    app.setPath('sessionData', sessionData);
    if (process.platform === 'win32') app.setAppUserModelId(EVALUATION_BUILD.id);
  }
} catch (error) {
  console.error(`${APP_NAME}: ${error.message}`);
  app.exit(1);
}

// Enforce Chromium sandboxing globally, unlock Web Audio for controller-only
// handheld sessions, and disable background Chromium network services cleanly.
app.enableSandbox();
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('disable-background-networking');
app.commandLine.appendSwitch('disable-component-update');
app.commandLine.appendSwitch('disable-domain-reliability');
app.commandLine.appendSwitch('disable-sync');
app.commandLine.appendSwitch('disable-breakpad');
app.commandLine.appendSwitch('disable-default-apps');
app.commandLine.appendSwitch('no-first-run');
app.commandLine.appendSwitch('no-pings');
app.commandLine.appendSwitch('metrics-recording-only');
app.commandLine.appendSwitch(
  'disable-features',
  [
    'AutofillServerCommunication',
    'MediaRouter',
    'OptimizationHints',
    'Translate',
    'SpellCheck',
    'InterestFeedContentSuggestions',
    'NetworkTimeServiceQuerying',
    'SafeBrowsingEnhancedProtection',
  ].join(','),
);

// Register privileged app:// origin before app is ready so localStorage, fetch(),
// ES modules, Web Audio decodeAudioData and secure-context Gamepad API work offline.
protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: false,
    },
  },
]);

// Fast non-GUI CLI modes before acquiring the single-instance lock.
if (cli.help) {
  printHelp();
  app.exit(0);
}

if (cli.version) {
  try {
    const manifest = loadManifest();
    const label = EVALUATION_BUILD?.version ?? `v${manifest.gameVersion}`;
    console.log(`${APP_NAME} ${label} (${manifest.edition}, Electron ${process.versions.electron}, Chromium ${process.versions.chrome})`);
    if (EVALUATION_BUILD) console.log(`Candidate commit ${manifest.sourceCommit}`);
    app.exit(0);
  } catch (error) {
    console.error(`Mini Drifters error: unable to read manifest.json (${error.message})`);
    app.exit(1);
  }
}

if (cli.verifyAssets) {
  try {
    const manifest = loadManifest();
    const report = verifyAssetManifest(GAME_ROOT, manifest, {
      checkHashes: true,
      checkUnexpected: true,
      requireFullMetadata: true,
    });
    console.log(JSON.stringify({
      gameVersion: manifest.gameVersion,
      edition: manifest.edition,
      sourceCommit: manifest.sourceCommit || null,
      ...report,
    }, null, 2));
    app.exit(report.ok ? 0 : 1);
  } catch (error) {
    console.error(`Mini Drifters integrity check failed: ${error.message}`);
    app.exit(1);
  }
}

const headlessTransfer = Boolean(cli.exportSaves || cli.importSaves);

// Serialize access to the selected userData profile across BOTH GUI sessions
// and headless save export/import operations.
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  if (headlessTransfer) {
    console.error('Save transfer failed: another Mini Drifters instance is currently using this profile. Close it first.');
    app.exit(1);
  } else {
    app.quit();
  }
}

let mainWindow = null;
let flushingOnQuit = false;
let exitRequested = false;
let allowInternalTransferDocument = false;
let inInternalTransferOrRecovery = false;
let pendingExitCode = null;

ipcMain.handle('mini-drifters:request-exit', (event, ...args) => {
  if (args.length || !mainWindow || mainWindow.isDestroyed()
    || !isTrustedExitSender(event, mainWindow.webContents)) return false;
  if (!exitRequested && !flushingOnQuit) {
    exitRequested = true;
    setImmediate(() => {
      if (!flushingOnQuit) app.quit();
    });
  }
  return true;
});

app.on('second-instance', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

// Defense-in-depth across every WebContents instance created by Electron.
app.on('web-contents-created', (_event, contents) => {
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  contents.on('will-attach-webview', (event) => {
    event.preventDefault();
  });
  contents.on('will-navigate', (event, url) => {
    if (!isAllowedNavigation(url)) event.preventDefault();
  });
  contents.on('will-redirect', (event, url) => {
    if (!isAllowedNavigation(url)) event.preventDefault();
  });
});

function flushSessionStorage() {
  try {
    // Electron's Session.flushStorageData() returns void and schedules
    // Chromium's StoragePartition DOMStorage flush to LevelDB.
    session.defaultSession.flushStorageData();
  } catch { /* ignore */ }
}

function shutdownGracefully(exitCode) {
  pendingExitCode = exitCode;
  process.exitCode = exitCode;
  inInternalTransferOrRecovery = false;
  flushSessionStorage();
  try {
    app.releaseSingleInstanceLock();
  } catch { /* ignore */ }
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) {
      try { win.destroy(); } catch { /* ignore */ }
    }
  }
  app.quit();
}

// Flush Chromium localStorage cleanly before quitting (including Steam Gaming Mode
// "Exit Game" SIGTERM shutdowns and headless save-transfer exits).
app.on('before-quit', (event) => {
  if (flushingOnQuit) return;
  flushingOnQuit = true;
  if (!app.isReady()) return;
  event.preventDefault();
  flushSessionStorage();
  setImmediate(() => {
    app.quit();
  });
});

// Electron's Browser::Quit() always exits with code 0 (ignoring Node's process.exitCode);
// propagating a nonzero code via app.exit(code) inside will-quit runs after before-quit
// and window teardown while still executing Browser::Shutdown() + StoragePartition::Flush().
app.on('will-quit', (event) => {
  flushSessionStorage();
  if (pendingExitCode !== null && pendingExitCode !== 0) {
    const code = pendingExitCode;
    pendingExitCode = null;
    event.preventDefault();
    app.exit(code);
  }
});

for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => {
    app.quit();
  });
}

// Walk existing components without following links. A missing suffix is allowed
// so Electron can create the private profile on first launch.
function requireUnlinkedPath(target, { file = false } = {}) {
  const root = path.parse(target).root;
  let current = root;
  for (const component of target.slice(root.length).split(path.sep)) {
    if (!component) continue;
    current = path.join(current, component);
    const stat = fs.lstatSync(current, { throwIfNoEntry: false });
    if (!stat) return;
    const regularFile = file && current === target;
    if (stat.isSymbolicLink() || (regularFile ? !stat.isFile() || stat.nlink !== 1 : !stat.isDirectory())) {
      throw new Error(`Evaluation path is linked or has an unexpected type: ${current}`);
    }
  }
}

function requirePrivateSessionTree(folder) {
  if (!fs.existsSync(folder)) return;
  for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
    const target = path.join(folder, entry.name);
    if (entry.isDirectory()) {
      requirePrivateSessionTree(target);
    } else if (!entry.isFile() || fs.lstatSync(target).nlink !== 1) {
      throw new Error(`Evaluation session data contains a linked or unsupported entry: ${target}`);
    }
  }
}

function resolveTransferPath(argument) {
  const target = path.resolve(argument);
  if (!FIXED_EVALUATION_PROFILE) return target;
  const folder = path.join(app.getPath('userData'), 'transfers');
  if (!path.isAbsolute(argument) || target !== argument || path.dirname(target) !== folder
    || !/^[a-zA-Z0-9][a-zA-Z0-9._-]*\.json$/.test(path.basename(target))) {
    throw new Error(`Evaluation transfers require a .json file directly inside ${folder}.`);
  }
  requireUnlinkedPath(target, { file: true });
  return target;
}

function writeFileAtomically(destPath, content) {
  const resolvedDest = path.resolve(destPath);
  const parentDir = path.dirname(resolvedDest);
  fs.mkdirSync(parentDir, { recursive: true });
  const tmpPath = `${resolvedDest}.tmp.${process.pid}.${Date.now()}`;
  let fd;
  try {
    fd = fs.openSync(tmpPath, 'wx', 0o600);
    fs.writeFileSync(fd, content, 'utf8');
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = null;
    fs.renameSync(tmpPath, resolvedDest);
  } catch (err) {
    if (fd !== null && fd !== undefined) {
      try { fs.closeSync(fd); } catch { /* ignore */ }
    }
    try { fs.rmSync(tmpPath, { force: true }); } catch { /* ignore */ }
    throw err;
  }
}

function acquireTransferLock(userDataDir) {
  fs.mkdirSync(userDataDir, { recursive: true });
  const lockPath = path.join(userDataDir, SAVE_TRANSFER_LOCK_FILENAME);
  const tryOpen = () => {
    const fd = fs.openSync(lockPath, 'wx', 0o600);
    try {
      fs.writeFileSync(fd, `${process.pid}\n`, 'utf8');
    } finally {
      fs.closeSync(fd);
    }
    return lockPath;
  };
  try {
    return tryOpen();
  } catch (err) {
    if (err.code !== 'EEXIST') throw err;
    let stat;
    try {
      stat = fs.lstatSync(lockPath);
    } catch (statErr) {
      if (statErr.code === 'ENOENT') {
        return tryOpen();
      }
      throw new Error(`Save transfer lock file is inaccessible (${statErr.code || statErr.message}).`);
    }
    if (stat.isSymbolicLink() || !stat.isFile()) {
      throw new Error(`Refusing non-regular or symlinked save transfer lock file: ${lockPath}`);
    }
    let rawPid;
    try {
      rawPid = fs.readFileSync(lockPath, 'utf8').trim();
    } catch (readErr) {
      if (readErr.code === 'ENOENT') {
        return tryOpen();
      }
      throw new Error(`Save transfer lock file is inaccessible (${readErr.code || readErr.message}).`);
    }
    if (!/^[1-9]\d{0,9}$/.test(rawPid)) {
      throw new Error(
        `Save transfer lock file is malformed (${lockPath}); refusing to override automatically. Close any running Mini Drifters instance and remove the lock file manually if stale.`,
      );
    }
    const existingPid = Number(rawPid);
    if (!Number.isSafeInteger(existingPid) || existingPid <= 0 || existingPid > 2147483647) {
      throw new Error(
        `Save transfer lock file contains an invalid PID (${lockPath}); refusing to override automatically.`,
      );
    }
    try {
      process.kill(existingPid, 0);
      throw new Error('Another save transfer is currently in progress for this profile.');
    } catch (killErr) {
      if (killErr.code === 'EPERM') {
        throw new Error('Another save transfer is currently in progress for this profile (lock owned by an active process).');
      }
      if (killErr.code !== 'ESRCH') throw killErr;
    }
    // Confirmed stale PID (ESRCH): remove stale lock file and re-acquire atomically.
    fs.unlinkSync(lockPath);
    return tryOpen();
  }
}

function releaseTransferLock(lockPath) {
  if (!lockPath) return;
  try {
    const stat = fs.lstatSync(lockPath);
    if (!stat.isSymbolicLink() && stat.isFile()) {
      fs.unlinkSync(lockPath);
    }
  } catch { /* ignore */ }
}

function registerSecurityAndProtocol(manifest) {
  const allowlistSet = new Set(manifest.files.map((entry) => entry.path));
  const expectedHashes = new Map(manifest.files.map((entry) => [entry.path, entry.sha256]));
  const defaultSession = session.defaultSession;

  // Disable Electron/Chromium spellcheck and Hunspell dictionary downloads cleanly.
  if (typeof defaultSession.setSpellCheckerEnabled === 'function') {
    defaultSession.setSpellCheckerEnabled(false);
  }
  if (typeof defaultSession.setSpellCheckerLanguages === 'function') {
    try { defaultSession.setSpellCheckerLanguages([]); } catch { /* ignore */ }
  }

  // Default-deny every browser permission request (camera, mic, geolocation, etc.).
  // The W3C Gamepad API does not require a permission prompt.
  defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => {
    callback(false);
  });
  defaultSession.setPermissionCheckHandler(() => false);

  // Hard default-deny network firewall: cancel every request outside app://mini-drifters/.
  defaultSession.webRequest.onBeforeRequest((details, callback) => {
    callback({ cancel: !isAllowedNetworkUrl(details.url) });
  });

  protocol.handle(APP_SCHEME, async (request) => {
    // Minimal internal blank document on app://mini-drifters used ONLY during headless
    // save transfer or startup journal recovery (never exposed during normal gameplay).
    if (allowInternalTransferDocument && request.url === INTERNAL_TRANSFER_URL && request.method.toUpperCase() === 'GET') {
      return new Response('<!doctype html><meta charset="utf-8"><title>Mini Drifters Storage</title>', {
        status: 200,
        headers: responseHeaders('text/html; charset=utf-8', true),
      });
    }

    const resolved = resolveGameRequest(request.url, allowlistSet, request.method);
    if (!resolved.ok) {
      return new Response('Not found', {
        status: resolved.status,
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
      });
    }

    const contained = resolveContainedFilePath(GAME_ROOT, resolved.relativePath);
    if (!contained.ok) {
      const status = contained.reason === 'missing' ? 500 : 403;
      return new Response(status === 403 ? 'Forbidden' : 'Asset unavailable', {
        status,
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
      });
    }

    try {
      const bytes = await fs.promises.readFile(contained.path);
      const expectedHash = expectedHashes.get(resolved.relativePath);
      const actualHash = crypto.createHash('sha256').update(bytes).digest('hex');
      if (actualHash !== expectedHash) {
        return new Response('Forbidden', {
          status: 403,
          headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
        });
      }
      const body = request.method.toUpperCase() === 'HEAD' ? null : bytes;
      return new Response(body, {
        status: 200,
        headers: responseHeaders(resolved.contentType, resolved.isDocument),
      });
    } catch {
      return new Response('Asset unavailable', {
        status: 500,
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
      });
    }
  });
}

function registerPowerHandlers() {
  try {
    // Before Steam Deck / Linux suspend or screen lock: flush saves and notify the
    // game window so an active run pauses immediately and Web Audio silences cleanly.
    const handleSuspend = () => {
      flushSessionStorage();
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.executeJavaScript("window.dispatchEvent(new Event('blur'))").catch(() => {});
      }
    };

    // On wake / unlock: restore window focus and send an explicit idempotent renderer
    // focus notification when the window is already visible & focused. On focus-preserving
    // hosts (Steam Gaming Mode / simulated wake), OS focus() emits no DOM focus event,
    // which would otherwise leave controller polling paused after our synthetic suspend blur.
    // The game stays paused with the controller neutral gate re-armed until deliberate resume.
    const handleWake = () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.focus();
        mainWindow.webContents.focus();
        mainWindow.webContents.executeJavaScript(
          "if (!document.hidden && document.hasFocus()) { window.dispatchEvent(new Event('focus')); }",
        ).catch(() => {});
      }
    };

    powerMonitor.on('suspend', handleSuspend);
    powerMonitor.on('lock-screen', handleSuspend);
    powerMonitor.on('resume', handleWake);
    powerMonitor.on('unlock-screen', handleWake);
  } catch {
    // Minimal environments without systemd-logind / D-Bus simply skip powerMonitor hooks.
  }
}

function createHardenedWindow({ show, fullscreen, width, height, gameplay = false }) {
  const win = new BrowserWindow({
    width,
    height,
    minWidth: 1024,
    minHeight: 600,
    fullscreen,
    fullscreenable: true,
    autoHideMenuBar: true,
    show,
    backgroundColor: '#131417',
    title: APP_NAME,
    icon: fs.existsSync(ICON_PATH) ? ICON_PATH : undefined,
    webPreferences: {
      ...(gameplay ? { preload: path.join(APP_ROOT, 'preload.cjs') } : {}),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      nodeIntegrationInWorker: false,
      nodeIntegrationInSubFrames: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
      navigateOnDragDrop: false,
      spellcheck: false,
      devTools: cli.devMode,
      autoplayPolicy: 'no-user-gesture-required',
    },
  });

  const wc = win.webContents;
  wc.setVisualZoomLevelLimits(1, 1).catch(() => {});
  wc.setZoomFactor(1);
  wc.on('context-menu', (event) => event.preventDefault());
  wc.on('before-input-event', (event, input) => {
    const action = classifyInputEvent(input, { devMode: cli.devMode });
    if (action === 'quit') {
      event.preventDefault();
      app.quit();
    } else if (action === 'toggle-fullscreen') {
      event.preventDefault();
      win.setFullScreen(!win.isFullScreen());
    } else if (action === 'block') {
      event.preventDefault();
    }
  });

  return win;
}

async function withTransferWindow(fn) {
  allowInternalTransferDocument = true;
  const win = createHardenedWindow({ show: false, fullscreen: false, width: 1024, height: 640 });
  try {
    await win.loadURL(INTERNAL_TRANSFER_URL);
    return await fn(win);
  } finally {
    allowInternalTransferDocument = false;
    if (!win.isDestroyed()) win.destroy();
  }
}

async function readAllowlistedStorage(win) {
  const readAllScript = `(() => {
    const keys = ${JSON.stringify(SAVE_KEY_ALLOWLIST)};
    const out = {};
    for (const k of keys) {
      const v = window.localStorage.getItem(k);
      if (v !== null) out[k] = v;
    }
    return out;
  })()`;
  return win.webContents.executeJavaScript(readAllScript, true);
}

async function recoverPendingSaveJournalIfPresent() {
  const userDataDir = app.getPath('userData');
  const journalPath = path.join(userDataDir, SAVE_JOURNAL_FILENAME);
  if (!fs.existsSync(journalPath)) return;

  let lockPath = null;
  try {
    lockPath = acquireTransferLock(userDataDir);
    if (!fs.existsSync(journalPath)) return;
    const stat = fs.lstatSync(journalPath);
    if (stat.isSymbolicLink() || !stat.isFile()) {
      throw new Error('Save import recovery journal is not a regular non-symlink file');
    }
    if (stat.size > MAX_SAVE_BUNDLE_BYTES) {
      throw new Error(`Save import recovery journal exceeds maximum allowed size (${MAX_SAVE_BUNDLE_BYTES} bytes)`);
    }
    const raw = fs.readFileSync(journalPath, 'utf8');
    const journal = parseJsonStrict(raw);
    const validation = validateSaveImportJournal(journal);
    if (!validation.ok) {
      throw new Error(`Corrupted or invalid save import recovery journal: ${validation.errors.join('; ')}`);
    }
    await withTransferWindow(async (win) => {
      const restoreScript = `((preImage) => {
        const restore = ${restoreStorageFromPreImage.toString()};
        return restore(window.localStorage, preImage);
      })(${JSON.stringify(journal.preImage)})`;
      const outcome = await win.webContents.executeJavaScript(restoreScript, true);
      if (!outcome?.ok) {
        throw new Error(`Journal recovery failed: ${(outcome?.errors || []).join('; ')}`);
      }
      flushSessionStorage();
    });
    fs.rmSync(journalPath, { force: true });
    console.error('Notice: recovered from interrupted prior save import; pre-import save state restored.');
  } finally {
    releaseTransferLock(lockPath);
  }
}

async function runSaveTransfer(manifest) {
  const userDataDir = app.getPath('userData');
  const journalPath = path.join(userDataDir, SAVE_JOURNAL_FILENAME);
  let lockPath = null;
  let exitCode = 1;
  try {
    lockPath = acquireTransferLock(userDataDir);
    if (cli.exportSaves) {
      const existing = await withTransferWindow((win) => readAllowlistedStorage(win));
      const bundle = createSaveBundle(existing, { gameVersion: manifest.gameVersion, origin: APP_ORIGIN });
      const dest = resolveTransferPath(cli.exportSaves);
      writeFileAtomically(dest, `${JSON.stringify(bundle, null, 2)}\n`);
      console.log(`Exported ${bundle.keyCount} Mini Drifters save key(s) to ${dest}`);
      exitCode = 0;
    } else if (cli.importSaves) {
      const src = resolveTransferPath(cli.importSaves);
      const stat = fs.statSync(src);
      if (!stat.isFile()) {
        console.error(`Save import path is not a regular file: ${src}`);
        exitCode = 1;
      } else if (stat.size > MAX_SAVE_BUNDLE_BYTES) {
        console.error(`Save bundle exceeds maximum allowed size (${MAX_SAVE_BUNDLE_BYTES} bytes): ${src}`);
        exitCode = 1;
      } else {
        const bundle = parseSaveBundleJson(fs.readFileSync(src, 'utf8'));

        exitCode = await withTransferWindow(async (win) => {
          const existing = await readAllowlistedStorage(win);
          const plan = planSaveImport(existing, bundle, { overwrite: cli.overwrite });
          if (!plan.ok) {
            if (plan.reason === 'conflicts') {
              console.error(
                `Refusing to overwrite existing save keys without --overwrite: ${plan.conflicts.join(', ')}`,
              );
              return 2;
            }
            console.error(`Invalid save bundle: ${plan.errors.join('; ')}`);
            return 1;
          }

          const writeKeys = Object.keys(plan.writes);
          if (writeKeys.length === 0) {
            console.log(`Imported 0 Mini Drifters save key(s) from ${src}`);
            return 0;
          }

          // Write durable rollback journal to disk BEFORE modifying localStorage.
          const preImage = {};
          for (const k of writeKeys) {
            preImage[k] = Object.prototype.hasOwnProperty.call(existing, k) ? existing[k] : null;
          }
          const journal = {
            format: SAVE_JOURNAL_FORMAT,
            startedAt: new Date().toISOString(),
            keys: writeKeys,
            preImage,
          };
          writeFileAtomically(journalPath, `${JSON.stringify(journal, null, 2)}\n`);

          const applyScript = `((writes) => {
            const apply = ${applyTransactionalStorageWrites.toString()};
            return apply(window.localStorage, writes);
          })(${JSON.stringify(plan.writes)})`;

          const outcome = await win.webContents.executeJavaScript(applyScript, true);
          if (!outcome || !outcome.ok) {
            flushSessionStorage();
            const postFailure = await readAllowlistedStorage(win);
            const restoredCleanly = outcome?.verified === true
              && writeKeys.every((k) => {
                const observed = Object.prototype.hasOwnProperty.call(postFailure, k) ? postFailure[k] : null;
                return observed === preImage[k];
              });
            if (restoredCleanly) {
              fs.rmSync(journalPath, { force: true });
            }
            const detail = outcome
              ? `${outcome.errorName}: ${outcome.errorMessage} (key=${outcome.failedKey})`
              : 'unknown storage write failure';
            console.error(`Save transfer failed (${detail}); existing saves preserved.`);
            return 1;
          }

          flushSessionStorage();
          const postCommit = await readAllowlistedStorage(win);
          const committedCleanly = writeKeys.every((k) => postCommit[k] === plan.writes[k]);
          if (!committedCleanly) {
            // Leave journal on disk so next startup deterministically restores preImage.
            console.error('Save transfer failed post-flush verification; rollback journal retained for recovery.');
            return 1;
          }

          // Commit point: all writes persisted and verified; discard rollback journal.
          fs.rmSync(journalPath, { force: true });
          console.log(`Imported ${outcome.written} Mini Drifters save key(s) from ${src}`);
          return 0;
        });
      }
    }
  } catch (error) {
    console.error(`Save transfer failed: ${error.message}`);
    exitCode = 1;
  } finally {
    releaseTransferLock(lockPath);
  }
  shutdownGracefully(exitCode);
}

app.whenReady().then(async () => {
  if (!gotLock) return;
  Menu.setApplicationMenu(null);

  let manifest;
  try {
    manifest = loadManifest();
  } catch (error) {
    console.error(`Mini Drifters installation is incomplete (manifest.json unreadable): ${error.message}`);
    if (!headlessTransfer) {
      dialog.showErrorBox(
        'Mini Drifters — Incomplete Installation',
        `Required manifest.json could not be read (${error.message}). Please re-extract or reinstall the Mini Drifters archive cleanly.\n\nYour saved scores and ghosts in ${app.getPath('userData')} are untouched.`,
      );
    }
    shutdownGracefully(1);
    return;
  }

  const check = verifyAssetManifest(GAME_ROOT, manifest, {
    checkHashes: true,
    checkUnexpected: true,
    requireFullMetadata: true,
  });
  if (!check.ok) {
    const details = [
      check.schemaErrors.length ? `Manifest schema errors (${check.schemaErrors.length}): ${check.schemaErrors.slice(0, 4).join('; ')}` : '',
      check.missing.length ? `Missing files (${check.missing.length}): ${check.missing.slice(0, 6).join(', ')}` : '',
      check.sizeMismatches.length ? `Size mismatches (${check.sizeMismatches.length}): ${check.sizeMismatches.slice(0, 4).map((m) => m.path).join(', ')}` : '',
      check.hashMismatches.length ? `Hash mismatches (${check.hashMismatches.length}): ${check.hashMismatches.slice(0, 4).map((m) => m.path).join(', ')}` : '',
      check.escaped.length ? `Invalid or symlinked paths (${check.escaped.length}): ${check.escaped.slice(0, 4).join(', ')}` : '',
      check.unexpectedFiles.length ? `Unexpected files (${check.unexpectedFiles.length}): ${check.unexpectedFiles.slice(0, 4).join(', ')}` : '',
      !check.versionMatch ? `Version mismatch in index.html (expected v${manifest.gameVersion})` : '',
    ].filter(Boolean).join('\n');
    console.error(`Mini Drifters integrity check failed:\n${details}`);
    if (!headlessTransfer) {
      dialog.showErrorBox(
        'Mini Drifters — Missing or Corrupted Game Files',
        `Mini Drifters detected an incomplete or corrupted installation:\n\n${details}\n\nYour saved scores and ghosts in ${app.getPath('userData')} are untouched. Please re-extract or reinstall Mini Drifters cleanly.`,
      );
    }
    shutdownGracefully(1);
    return;
  }

  registerSecurityAndProtocol(manifest);

  // Recover from any prior crashed/interrupted save import before serving gameplay or transfer CLI.
  inInternalTransferOrRecovery = true;
  try {
    await recoverPendingSaveJournalIfPresent();
  } catch (error) {
    console.error(`Mini Drifters save recovery error: ${error.message}`);
    shutdownGracefully(1);
    return;
  }

  if (headlessTransfer) {
    await runSaveTransfer(manifest);
    return;
  }

  registerPowerHandlers();

  const { width, height } = parseWindowSize(cli.size);
  const fullscreen = !cli.windowed;
  mainWindow = createHardenedWindow({ show: false, fullscreen, width, height, gameplay: true });
  inInternalTransferOrRecovery = false;

  let shown = false;
  const reveal = () => {
    if (shown || !mainWindow || mainWindow.isDestroyed()) return;
    shown = true;
    mainWindow.show();
    mainWindow.focus();
  };
  mainWindow.once('ready-to-show', reveal);
  setTimeout(reveal, 1500);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // v0.13.0 presentation platform hint: whether this is a Steam Deck, from the unprivileged DMI
  // identity, sent as one of two constant scripts after each load of the game page. The page
  // honours it only on its own app:// origin, and it only changes what "Automatic" defaults mean.
  const hintScript = platformHintScript(classifyDmiIdentity(readDmiIdentity()));
  mainWindow.webContents.on('did-finish-load', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (!mainWindow.webContents.getURL().startsWith(`${APP_ORIGIN}/`)) return;
    mainWindow.webContents.executeJavaScript(hintScript).catch(() => {});
    if (EVALUATION_BUILD) {
      const commit = /^[a-f0-9]{40}$/.test(manifest.sourceCommit) ? manifest.sourceCommit : 'missing';
      const badge = JSON.stringify(EVALUATION_BUILD.version);
      const title = JSON.stringify(`${APP_NAME} ${EVALUATION_BUILD.version}`);
      const buildInfo = JSON.stringify(`Candidate commit ${commit}`);
      mainWindow.webContents.executeJavaScript(`{
        document.title = ${title};
        const version = document.querySelector('.release-version');
        version.textContent = ${badge};
        version.title = ${buildInfo};
      }`).catch(() => {});
    }
  });

  await mainWindow.loadURL(APP_ENTRY_URL);
}).catch((error) => {
  console.error(`Mini Drifters fatal startup error: ${error?.message || error}`);
  shutdownGracefully(1);
});

app.on('window-all-closed', () => {
  if (inInternalTransferOrRecovery) return;
  app.quit();
});
