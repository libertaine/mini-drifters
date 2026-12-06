'use strict';

// Hardened Electron main process for Mini Drifters standalone edition.
// Zero third-party npm dependencies; serves the canonical Mini Drifters
// gameplay runtime over an allowlisted app://mini-drifters/ origin with
// Chromium sandboxing enabled, no preload/IPC bridge, a default-deny external
// network policy, controller-only Web Audio unlock, suspend/resume safety,
// and clean save-data flushing on exit.

const fs = require('node:fs');
const path = require('node:path');
const { app, BrowserWindow, dialog, Menu, powerMonitor, protocol, session } = require('electron');
const {
  APP_SCHEME,
  APP_ORIGIN,
  APP_ENTRY_URL,
  SAVE_KEY_ALLOWLIST,
  MAX_SAVE_BUNDLE_BYTES,
  isAllowedNetworkUrl,
  isAllowedNavigation,
  resolveGameRequest,
  resolveSafeFilePath,
  responseHeaders,
  classifyInputEvent,
  verifyAssetManifest,
  createSaveBundle,
  planSaveImport,
} = require('./policy.cjs');

const APP_ROOT = __dirname;
const GAME_ROOT = path.join(APP_ROOT, 'game');
const MANIFEST_PATH = path.join(APP_ROOT, 'manifest.json');
const ICON_PATH = path.join(APP_ROOT, 'assets', 'icon-512.png');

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
  const raw = fs.readFileSync(MANIFEST_PATH, 'utf8');
  return JSON.parse(raw);
}

function printHelp() {
  console.log([
    'Mini Drifters — Standalone Offline Edition',
    '',
    'Usage: mini-drifters [options]',
    '',
    'Options:',
    '  --version, -v             Print release, Electron and Chromium versions',
    '  --verify-assets           Verify all packaged gameplay files by SHA-256',
    '  --windowed                Launch in a window instead of fullscreen',
    '  --size=WxH                Initial window size when windowed (default 1280x800)',
    '  --export-saves=PATH       Export Mini Drifters saves to a JSON bundle',
    '  --import-saves=PATH       Import Mini Drifters saves from a JSON bundle',
    '  --overwrite               Allow --import-saves to replace conflicting keys',
    '  --user-data-dir=DIR       Override persistent storage directory',
    '  --dev                     Allow DevTools shortcuts for local diagnostics',
    '  --help, -h                Show this help message',
  ].join('\n'));
}

const cli = parseCli(process.argv.slice(1));

// Preserve stable application storage identity (`~/.config/mini-drifters` on Linux)
// across upgrades and from the accepted DECK-R2 prototype.
app.setName('mini-drifters');
if (cli.userDataDir) {
  app.setPath('userData', path.resolve(cli.userDataDir));
}

// Enforce Chromium sandboxing globally and unlock Web Audio for controller-only
// handheld sessions (Chromium does not treat Gamepad API presses as user gestures).
app.enableSandbox();
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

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
    console.log(
      `Mini Drifters v${manifest.gameVersion} (${manifest.edition}, Electron ${process.versions.electron}, Chromium ${process.versions.chrome})`,
    );
    app.exit(0);
  } catch (error) {
    console.error(`Mini Drifters error: unable to read manifest.json (${error.message})`);
    app.exit(1);
  }
}

if (cli.verifyAssets) {
  try {
    const manifest = loadManifest();
    const report = verifyAssetManifest(GAME_ROOT, manifest, { checkHashes: true });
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
if (!headlessTransfer) {
  const gotLock = app.requestSingleInstanceLock();
  if (!gotLock) {
    app.quit();
  }
}

let mainWindow = null;
let flushingOnQuit = false;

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

// Flush Chromium localStorage cleanly before quitting (including Steam Gaming Mode
// "Exit Game" SIGTERM shutdowns).
app.on('before-quit', (event) => {
  if (flushingOnQuit) return;
  flushingOnQuit = true;
  if (!app.isReady()) return;
  event.preventDefault();
  Promise.resolve()
    .then(() => session.defaultSession.flushStorageData())
    .catch(() => {})
    .finally(() => {
      app.quit();
    });
});

for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => {
    app.quit();
  });
}

function registerSecurityAndProtocol(manifest) {
  const allowlistSet = new Set(manifest.files.map((entry) => entry.path));
  const defaultSession = session.defaultSession;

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
    const resolved = resolveGameRequest(request.url, allowlistSet, request.method);
    if (!resolved.ok) {
      return new Response('Not found', {
        status: resolved.status,
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
      });
    }
    const targetPath = resolveSafeFilePath(GAME_ROOT, resolved.relativePath);
    if (!targetPath) {
      return new Response('Forbidden', {
        status: 403,
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
      });
    }
    try {
      const stat = await fs.promises.lstat(targetPath);
      if (!stat.isFile() || stat.isSymbolicLink()) {
        return new Response('Forbidden', {
          status: 403,
          headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
        });
      }
      const body = request.method.toUpperCase() === 'HEAD' ? null : await fs.promises.readFile(targetPath);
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
    // Before Steam Deck / Linux suspend: flush saves and notify the game window so
    // an active run pauses immediately and Web Audio silences cleanly before sleep.
    powerMonitor.on('suspend', () => {
      try {
        session.defaultSession.flushStorageData();
      } catch { /* ignore */ }
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.executeJavaScript("window.dispatchEvent(new Event('blur'))").catch(() => {});
      }
    });
    // On wake: restore window focus cleanly. Mini Drifters' focus handler re-arms
    // the controller neutral gate and leaves the run paused until the player resumes.
    powerMonitor.on('resume', () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.focus();
      }
    });
  } catch {
    // Minimal environments without systemd-logind / D-Bus simply skip powerMonitor hooks.
  }
}

function createHardenedWindow({ show, fullscreen, width, height }) {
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
    title: 'Mini Drifters',
    icon: fs.existsSync(ICON_PATH) ? ICON_PATH : undefined,
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      nodeIntegrationInWorker: false,
      nodeIntegrationInSubFrames: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
      navigateOnDragDrop: false,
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

async function runSaveTransfer(manifest) {
  const win = createHardenedWindow({ show: false, fullscreen: false, width: 1024, height: 640 });
  try {
    await win.loadURL(APP_ENTRY_URL);
    const readAllScript = `(() => {
      const keys = ${JSON.stringify(SAVE_KEY_ALLOWLIST)};
      const out = {};
      for (const k of keys) {
        const v = window.localStorage.getItem(k);
        if (v !== null) out[k] = v;
      }
      return out;
    })()`;

    const existing = await win.webContents.executeJavaScript(readAllScript, true);

    if (cli.exportSaves) {
      const bundle = createSaveBundle(existing, { gameVersion: manifest.gameVersion, origin: APP_ORIGIN });
      const dest = path.resolve(cli.exportSaves);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, `${JSON.stringify(bundle, null, 2)}\n`, 'utf8');
      console.log(`Exported ${bundle.keyCount} Mini Drifters save key(s) to ${dest}`);
      app.exit(0);
      return;
    }

    if (cli.importSaves) {
      const src = path.resolve(cli.importSaves);
      const stat = fs.statSync(src);
      if (!stat.isFile()) {
        console.error(`Save import path is not a regular file: ${src}`);
        app.exit(1);
        return;
      }
      if (stat.size > MAX_SAVE_BUNDLE_BYTES) {
        console.error(`Save bundle exceeds maximum allowed size (${MAX_SAVE_BUNDLE_BYTES} bytes): ${src}`);
        app.exit(1);
        return;
      }
      const bundle = JSON.parse(fs.readFileSync(src, 'utf8'));
      const plan = planSaveImport(existing, bundle, { overwrite: cli.overwrite });
      if (!plan.ok) {
        if (plan.reason === 'conflicts') {
          console.error(
            `Refusing to overwrite existing save keys without --overwrite: ${plan.conflicts.join(', ')}`,
          );
          app.exit(2);
          return;
        }
        console.error(`Invalid save bundle: ${plan.errors.join('; ')}`);
        app.exit(1);
        return;
      }
      const writeScript = `((entries) => {
        for (const [k, v] of Object.entries(entries)) {
          window.localStorage.setItem(k, v);
        }
        return Object.keys(entries).length;
      })(${JSON.stringify(plan.writes)})`;
      const written = await win.webContents.executeJavaScript(writeScript, true);
      await session.defaultSession.flushStorageData();
      console.log(`Imported ${written} Mini Drifters save key(s) from ${src}`);
      win.destroy();
      flushingOnQuit = true;
      app.quit();
    }
  } catch (error) {
    console.error(`Save transfer failed: ${error.message}`);
    app.exit(1);
  }
}

app.whenReady().then(async () => {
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
    app.exit(1);
    return;
  }

  const check = verifyAssetManifest(GAME_ROOT, manifest, { checkHashes: false });
  if (!check.ok) {
    const details = [
      check.missing.length ? `Missing files (${check.missing.length}): ${check.missing.slice(0, 6).join(', ')}` : '',
      check.sizeMismatches.length ? `Size mismatches (${check.sizeMismatches.length}): ${check.sizeMismatches.slice(0, 4).map((m) => m.path).join(', ')}` : '',
      check.escaped.length ? `Invalid paths (${check.escaped.length}): ${check.escaped.slice(0, 4).join(', ')}` : '',
      !check.versionMatch ? `Version mismatch in index.html (expected v${manifest.gameVersion})` : '',
    ].filter(Boolean).join('\n');
    console.error(`Mini Drifters integrity check failed:\n${details}`);
    if (!headlessTransfer) {
      dialog.showErrorBox(
        'Mini Drifters — Missing or Corrupted Game Files',
        `Mini Drifters detected an incomplete or corrupted installation:\n\n${details}\n\nYour saved scores and ghosts in ${app.getPath('userData')} are untouched. Please re-extract or reinstall Mini Drifters cleanly.`,
      );
    }
    app.exit(1);
    return;
  }

  registerSecurityAndProtocol(manifest);

  if (headlessTransfer) {
    await runSaveTransfer(manifest);
    return;
  }

  registerPowerHandlers();

  const { width, height } = parseWindowSize(cli.size);
  const fullscreen = !cli.windowed;
  mainWindow = createHardenedWindow({ show: false, fullscreen, width, height });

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

  await mainWindow.loadURL(APP_ENTRY_URL);
});

app.on('window-all-closed', () => {
  app.quit();
});
