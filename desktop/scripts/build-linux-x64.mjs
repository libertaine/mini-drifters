#!/usr/bin/env node
// Repeatable, zero-npm-dependency production packager for the Mini Drifters
// standalone Linux x64 edition (plus an optional local Windows Electron harness
// for automated qualification on Windows developer hosts).
//
// Runs natively on Linux (including GitHub Actions ubuntu-latest) and via WSL2
// on Windows so POSIX executable modes and symlinks inside the .tar.gz are
// always preserved.
//
// Usage:
//   node desktop/scripts/build-linux-x64.mjs --target=linux-x64
//   node desktop/scripts/build-linux-x64.mjs --target=win32-x64
//   node desktop/scripts/build-linux-x64.mjs --target=all
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  createWriteStream,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { finished } from 'node:stream/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { publishedSiteFiles } from '../../test/support/local-server.mjs';
import { EVALUATION_PROFILE, evaluationManifest, evaluationReadme, formatEvaluationLinuxScript, replaceOnce } from './evaluation-profile.mjs';

const require = createRequire(import.meta.url);
const policy = require('../policy.cjs');

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));
const DESKTOP_ROOT = fileURLToPath(new URL('../', import.meta.url));
const CACHE_DIR = join(REPO_ROOT, '.cache', 'electron');
const DEFAULT_DIST_ROOT = join(REPO_ROOT, 'dist', 'standalone');
const gitOptions = ['-c', 'core.fsmonitor=false', '-c', 'protocol.allow=never', '-c', 'gc.auto=0', '-c', 'maintenance.auto=false', '-C', REPO_ROOT];

function inspectGit(args) {
  return execFileSync('git', [...gitOptions, ...args], {
    encoding: 'utf8',
    env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' },
  }).trim();
}

export const RUNTIME_CONFIG = Object.freeze(
  JSON.parse(readFileSync(join(DESKTOP_ROOT, 'electron-runtime.json'), 'utf8')),
);
export const EDITION = 'standalone-linux-x64';

const REQUIRED_ARTWORK_SPECS = Object.freeze([
  { rel: 'assets/icons/mini-drifters-512.png', width: 512, height: 512 },
  { rel: 'assets/icons/mini-drifters-256.png', width: 256, height: 256 },
  { rel: 'assets/steam-artwork/icon-256x256.png', width: 256, height: 256 },
  { rel: 'assets/steam-artwork/cover-portrait-600x900.png', width: 600, height: 900 },
  { rel: 'assets/steam-artwork/cover-landscape-920x430.png', width: 920, height: 430 },
  { rel: 'assets/steam-artwork/hero-3840x1240.png', width: 3840, height: 1240 },
  { rel: 'assets/steam-artwork/logo-1280x720.png', width: 1280, height: 720 },
]);

const LINUX_SCRIPTS = Object.freeze([
  'mini-drifters',
  'install.sh',
  'install-desktop-entry.sh',
  'uninstall.sh',
]);

function sha256Buffer(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

function sha256File(filePath) {
  return sha256Buffer(readFileSync(filePath));
}

function readPngDimensions(filePath) {
  const buf = readFileSync(filePath);
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (buf.length < 24 || !buf.subarray(0, 8).equals(sig) || buf.subarray(12, 16).toString('ascii') !== 'IHDR') {
    throw new Error(`Invalid PNG file: ${filePath}`);
  }
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
    bytes: buf.length,
    sha256: sha256Buffer(buf),
  };
}

function toWslPath(winPath) {
  const normalized = resolve(winPath).replaceAll('\\', '/');
  const match = /^([A-Za-z]):\/(.*)$/.exec(normalized);
  if (!match) return normalized;
  return `/mnt/${match[1].toLowerCase()}/${match[2]}`;
}

function runPython(code, { useWsl, windowsPython }) {
  if (useWsl) {
    return execFileSync('wsl', ['-e', 'python3', '-c', code], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  }
  const [python, ...args] = windowsPython ? ['py', '-3'] : ['python3'];
  return execFileSync(python, [...args, '-c', code], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
}

function verifyDesktopPreconditions() {
  const rootPkg = JSON.parse(readFileSync(join(REPO_ROOT, 'package.json'), 'utf8'));
  const desktopPkg = JSON.parse(readFileSync(join(DESKTOP_ROOT, 'package.json'), 'utf8'));
  const html = readFileSync(join(REPO_ROOT, 'index.html'), 'utf8');

  if (!/^\d+\.\d+\.\d+$/.test(rootPkg.version)) {
    throw new Error(`Invalid package.json version: ${rootPkg.version}`);
  }
  if (desktopPkg.version !== rootPkg.version) {
    throw new Error(`desktop/package.json version (${desktopPkg.version}) does not match package.json (${rootPkg.version})`);
  }
  if (!html.includes(`<title>Mini Drifters v${rootPkg.version}</title>`)
    || !html.includes(`<span class="release-version">v${rootPkg.version}</span>`)) {
    throw new Error(`index.html version metadata does not match package.json v${rootPkg.version}`);
  }

  for (const name of LINUX_SCRIPTS) {
    const raw = readFileSync(join(DESKTOP_ROOT, 'linux', name), 'utf8');
    if (raw.includes('\r')) {
      throw new Error(`desktop/linux/${name} contains CR (CRLF) line endings; LF-only is required`);
    }
    if (/exec\s+.*--no-sandbox/i.test(raw)) {
      throw new Error(`desktop/linux/${name} must never pass --no-sandbox`);
    }
  }

  const artworkInventory = [];
  for (const spec of REQUIRED_ARTWORK_SPECS) {
    const abs = join(DESKTOP_ROOT, spec.rel);
    if (!existsSync(abs)) {
      throw new Error(`Missing required artwork asset: desktop/${spec.rel}. Run desktop/scripts/generate-artwork.mjs first.`);
    }
    const meta = readPngDimensions(abs);
    if (meta.width !== spec.width || meta.height !== spec.height) {
      throw new Error(`Artwork ${spec.rel} has dimensions ${meta.width}x${meta.height}, expected ${spec.width}x${spec.height}`);
    }
    artworkInventory.push({
      path: spec.rel,
      width: meta.width,
      height: meta.height,
      bytes: meta.bytes,
      sha256: meta.sha256,
    });
  }

  const thirdPartyLic = join(DESKTOP_ROOT, 'THIRD-PARTY-LICENSES.md');
  if (!existsSync(thirdPartyLic)) {
    throw new Error(`Missing required third-party license inventory: ${thirdPartyLic}`);
  }

  return { version: rootPkg.version, artworkInventory };
}

async function ensureElectronZip(target) {
  const spec = RUNTIME_CONFIG.releases[target];
  if (!spec) throw new Error(`Unsupported target: ${target}`);
  mkdirSync(CACHE_DIR, { recursive: true });
  const zipPath = join(CACHE_DIR, spec.filename);
  if (existsSync(zipPath)) {
    const existingHash = sha256File(zipPath);
    if (existingHash === spec.sha256) {
      console.log(`Using verified cached ${spec.filename} (${existingHash.slice(0, 12)}...)`);
      return { zipPath, spec };
    }
    console.warn(`Cached ${spec.filename} SHA-256 mismatch; re-downloading.`);
    rmSync(zipPath, { force: true });
  }
  console.log(`Downloading ${spec.url} ...`);
  const res = await fetch(spec.url, { redirect: 'follow' });
  if (!res.ok || !res.body) {
    throw new Error(`Failed to download ${spec.url}: HTTP ${res.status}`);
  }
  const tmpPath = `${zipPath}.part`;
  await finished(Readable.fromWeb(res.body).pipe(createWriteStream(tmpPath)));
  const actualHash = sha256File(tmpPath);
  if (actualHash !== spec.sha256) {
    rmSync(tmpPath, { force: true });
    throw new Error(`SHA-256 verification failed for ${spec.filename}: expected ${spec.sha256}, got ${actualHash}`);
  }
  copyFileSync(tmpPath, zipPath);
  rmSync(tmpPath, { force: true });
  console.log(`Verified ${spec.filename} SHA-256: ${actualHash}`);
  return { zipPath, spec };
}

async function collectGameInventory(version, artworkInventory, { requireCleanGit = false, allowNoGit = false } = {}) {
  let sourceCommit;
  let sourceRef;
  let sourceDirty = false;
  try {
    sourceCommit = inspectGit(['rev-parse', 'HEAD']);
    sourceRef = inspectGit(['rev-parse', '--abbrev-ref', 'HEAD']);
    sourceDirty = Boolean(inspectGit(['diff-index', '--cached', '--name-only', 'HEAD'])
      || inspectGit(['diff-files', '--name-only'])
      || (requireCleanGit && inspectGit(['ls-files', '--others', '--exclude-standard'])));
  } catch (err) {
    if (!allowNoGit) {
      throw new Error(`Unable to determine exact git source commit (pass --allow-no-git only for non-release local tests): ${err.message}`);
    }
    sourceCommit = 'unknown';
    sourceRef = 'unknown';
  }
  if (!allowNoGit && !/^[0-9a-f]{40}$/.test(sourceCommit)) {
    throw new Error(`Invalid git source commit SHA: ${sourceCommit}`);
  }
  if (requireCleanGit && sourceDirty) {
    throw new Error('Refusing --require-clean-git build from a dirty working tree; commit or stash tracked changes first.');
  }

  const siteFiles = [...await publishedSiteFiles()].sort();
  let totalBytes = 0;
  const files = siteFiles.map((relPath) => {
    const absPath = join(REPO_ROOT, relPath);
    const raw = readFileSync(absPath);
    // Normalize text files to canonical LF so packages built on Windows and Linux
    // carry the exact byte-for-byte SHA-256 payloads published to GitHub Pages.
    const isBinary = /\.(wav|mp3|png|jpg|gif)$/i.test(relPath);
    const bytes = isBinary ? raw : Buffer.from(raw.toString('utf8').replace(/\r\n/g, '\n'), 'utf8');
    totalBytes += bytes.length;
    return {
      path: relPath,
      bytes: bytes.length,
      sha256: sha256Buffer(bytes),
    };
  });

  return {
    manifestSchemaVersion: policy.MANIFEST_SCHEMA_VERSION,
    gameVersion: version,
    edition: EDITION,
    electronVersion: RUNTIME_CONFIG.electronVersion,
    chromiumVersion: RUNTIME_CONFIG.chromiumVersion,
    nodeVersion: RUNTIME_CONFIG.nodeVersion,
    electronLinuxSha256: RUNTIME_CONFIG.releases['linux-x64'].sha256,
    sourceCommit,
    sourceRef,
    sourceDirty,
    builtAt: new Date().toISOString(),
    fileCount: files.length,
    totalBytes,
    artwork: artworkInventory,
    files,
  };
}

function stageAppPayload(appDir, manifest) {
  rmSync(appDir, { recursive: true, force: true });
  mkdirSync(join(appDir, 'assets'), { recursive: true });
  mkdirSync(join(appDir, 'game'), { recursive: true });

  for (const name of ['package.json', 'main.cjs', 'policy.cjs', 'preload.cjs']) {
    let content = readFileSync(join(DESKTOP_ROOT, name), 'utf8').replace(/\r\n/g, '\n');
    if (manifest.evaluation && name === 'policy.cjs') {
      content = replaceOnce(content, 'const EVALUATION_BUILD = null;',
        `const EVALUATION_BUILD = Object.freeze(${JSON.stringify(EVALUATION_PROFILE)});`);
    }
    if (manifest.evaluation && name === 'package.json') {
      const pkg = JSON.parse(content);
      pkg.name = EVALUATION_PROFILE.id;
      pkg.productName = EVALUATION_PROFILE.name;
      pkg.version = EVALUATION_PROFILE.version.slice(1);
      content = `${JSON.stringify(pkg, null, 2)}\n`;
    }
    writeFileSync(join(appDir, name), content, 'utf8');
  }

  copyFileSync(join(DESKTOP_ROOT, 'assets', 'icons', 'mini-drifters-512.png'), join(appDir, 'assets', 'icon-512.png'));
  copyFileSync(join(DESKTOP_ROOT, 'assets', 'icons', 'mini-drifters-256.png'), join(appDir, 'assets', 'icon-256.png'));

  writeFileSync(join(appDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

  for (const entry of manifest.files) {
    const src = join(REPO_ROOT, entry.path);
    const dest = join(appDir, 'game', entry.path);
    mkdirSync(dirname(dest), { recursive: true });
    const raw = readFileSync(src);
    const isBinary = /\.(wav|mp3|png|jpg|gif)$/i.test(entry.path);
    const bytes = isBinary ? raw : Buffer.from(raw.toString('utf8').replace(/\r\n/g, '\n'), 'utf8');
    writeFileSync(dest, bytes);
  }
}

function stageDocsArtworkAndLicenses(stageDir, manifest) {
  const licDir = join(stageDir, 'licenses');
  mkdirSync(licDir, { recursive: true });
  const copyLf = (src, dest) => {
    writeFileSync(dest, readFileSync(src, 'utf8').replace(/\r\n/g, '\n'), 'utf8');
  };
  copyLf(join(DESKTOP_ROOT, 'THIRD-PARTY-LICENSES.md'), join(licDir, 'THIRD-PARTY-LICENSES.md'));
  copyLf(join(REPO_ROOT, 'LICENSE'), join(licDir, 'LICENSE-MINI-DRIFTERS.txt'));
  copyLf(join(REPO_ROOT, 'LICENSE-AUDIO.md'), join(licDir, 'LICENSE-AUDIO.md'));
  copyLf(join(REPO_ROOT, 'audio-lab', 'assets', 'ATTRIBUTION.md'), join(licDir, 'AUDIO-ATTRIBUTION.md'));
  copyLf(join(REPO_ROOT, 'radio', 'ATTRIBUTION.md'), join(licDir, 'RADIO-ATTRIBUTION.md'));

  const artDir = join(stageDir, 'artwork');
  mkdirSync(artDir, { recursive: true });
  for (const file of [
    'icon-256x256.png',
    'cover-portrait-600x900.png',
    'cover-landscape-920x430.png',
    'hero-3840x1240.png',
    'logo-1280x720.png',
  ]) {
    copyFileSync(join(DESKTOP_ROOT, 'assets', 'steam-artwork', file), join(artDir, file));
  }
  if (manifest.evaluation) {
    const artworkReadme = readFileSync(join(DESKTOP_ROOT, 'assets', 'steam-artwork', 'README.txt'), 'utf8').replace(/\r\n/g, '\n')
      .replaceAll('MiniDrifters', EVALUATION_PROFILE.installLeaf)
      .replaceAll('Mini Drifters', EVALUATION_PROFILE.name);
    writeFileSync(join(artDir, 'README.txt'), artworkReadme, 'utf8');
    writeFileSync(join(stageDir, 'README-STEAMDECK.txt'), evaluationReadme(manifest.sourceCommit), 'utf8');
    return;
  }
  copyLf(join(DESKTOP_ROOT, 'assets', 'steam-artwork', 'README.txt'), join(artDir, 'README.txt'));

  const readme = [
    `Mini Drifters v${manifest.gameVersion} — Standalone Offline Edition (Linux x64 / Steam Deck)`,
    '',
    'QUICK START ON STEAM DECK (NO ROOT / NO INTERNET REQUIRED AFTER EXTRACTION):',
    '  1. Extract this archive into any folder in your home directory (e.g. ~/Downloads).',
    '  2. Run ./install.sh (right-click install.sh -> Run in Konsole, or run in terminal).',
    '     This installs Mini Drifters into ~/Applications/MiniDrifters and creates the',
    '     desktop application entry and icons without modifying Steam or Chrome settings.',
    '     (Alternatively, keep this folder anywhere and run ./install-desktop-entry.sh.)',
    '  3. Open Steam in Desktop Mode -> Games -> Add a Non-Steam Game to My Library:',
    '     - Tick "Mini Drifters" (or click Browse and choose ~/Applications/MiniDrifters/mini-drifters).',
    '     - Leave Compatibility / Proton UNCHECKED (native Linux build).',
    '  4. Optional Steam library artwork:',
    '     Ready-to-use icons, covers, hero banner and transparent logo are in:',
    '       ~/Applications/MiniDrifters/artwork/',
    '     See artwork/README.txt for quick Desktop Mode Steam artwork steps.',
    '  5. Switch to Gaming Mode, set Controller layout to "Gamepad with Joystick Trackpad"',
    '     (or "Gamepad"), and launch Mini Drifters.',
    '',
    'CONTROLS & EXIT:',
    '  - Gamepad: Left Stick steer, R2 gas, L2 brake/reverse, A handbrake/confirm,',
    '    B back, X ghost/retry, Y radio, Menu pause, D-pad menus.',
    '  - Keyboard: Arrows + Space, F11 or Alt+Enter toggles fullscreen, Alt+F4 or Ctrl+Q exits.',
    '  - Exit Game is available on the title and Pause menus. Confirm to close the app.',
    '  - Steam overlay Exit Game remains available in Gaming Mode.',
    '',
    'SAVES, UPGRADES & REMOVAL:',
    '  - Saves live separately from the app folder in: ~/.config/mini-drifters',
    '  - Upgrading: extract a newer release and run ./install.sh. Upgrades replace the',
    '    ~/Applications/MiniDrifters folder (do not store personal files inside it), while',
    '    your saves in ~/.config/mini-drifters, Steam shortcut, controller layout and',
    '    Steam artwork are preserved automatically.',
    '  - Removing: run ~/Applications/MiniDrifters/uninstall.sh to remove the app and desktop',
    '    entry while keeping ~/.config/mini-drifters saves and any unowned files intact.',
    '    Pass --purge-saves only if you want to erase saved scores, ghosts and settings.',
    '',
    'CLI DIAGNOSTICS & SAVE TRANSFER:',
    '  ./mini-drifters --version',
    '  ./mini-drifters --verify-assets',
    '  ./mini-drifters --export-saves="$HOME/mini-drifters-saves.json"',
    '  ./mini-drifters --import-saves="$HOME/mini-drifters-saves.json"',
    '',
    'LICENSES:',
    '  - Complete runtime and asset license inventory: licenses/THIRD-PARTY-LICENSES.md',
    '  - Mini Drifters code: MIT (licenses/LICENSE-MINI-DRIFTERS.txt)',
    '  - Audio terms & Mustang recordings: licenses/LICENSE-AUDIO.md (not MIT, not CC0)',
    '  - Electron & Chromium notices: LICENSE and LICENSES.chromium.html',
    '',
  ].join('\n');
  writeFileSync(join(stageDir, 'README-STEAMDECK.txt'), readme, 'utf8');
}

function buildLinuxX64(zipPath, manifest, distRoot) {
  const windowsPython = process.platform === 'win32' && process.argv.includes('--windows-native-archive');
  const useWsl = process.platform === 'win32' && !windowsPython;
  if (!useWsl && !windowsPython && process.platform !== 'linux') {
    throw new Error(`Linux x64 packaging requires Linux or Windows+WSL2 (current platform: ${process.platform})`);
  }

  const launcher = manifest.evaluation?.launcher ?? 'mini-drifters';
  const bundleName = manifest.evaluation
    ? `mini-drifters-${manifest.evaluation.version}-${manifest.sourceCommit.slice(0, 12)}-linux-x64`
    : `mini-drifters-v${manifest.gameVersion}-linux-x64`;
  mkdirSync(distRoot, { recursive: true });
  const tarHost = join(distRoot, `${bundleName}.tar.gz`);
  const shaHost = `${tarHost}.sha256`;
  const manifestHost = join(distRoot, `${bundleName}.manifest.json`);

  const buildWork = mkdtempSync(join(distRoot, '_linux-build-'));
  const payloadStageHost = join(buildWork, 'payload');
  const extrasStageHost = join(buildWork, 'extras');

  stageAppPayload(payloadStageHost, manifest);
  rmSync(extrasStageHost, { recursive: true, force: true });
  mkdirSync(extrasStageHost, { recursive: true });
  for (const scriptName of LINUX_SCRIPTS) {
    const source = readFileSync(join(DESKTOP_ROOT, 'linux', scriptName), 'utf8').replace(/\r\n/g, '\n');
    const content = manifest.evaluation ? formatEvaluationLinuxScript(scriptName, source) : source;
    writeFileSync(join(extrasStageHost, scriptName === 'mini-drifters' ? launcher : scriptName), content, 'utf8');
  }
  stageDocsArtworkAndLicenses(extrasStageHost, manifest);

  const stageRoot = join(buildWork, 'archive');
  const linuxWork = useWsl ? toWslPath(stageRoot) : resolve(stageRoot);
  const linuxStage = `${linuxWork}/${bundleName}`;
  const linuxZip = useWsl ? toWslPath(zipPath) : resolve(zipPath);
  const linuxPayload = useWsl ? toWslPath(payloadStageHost) : resolve(payloadStageHost);
  const linuxExtras = useWsl ? toWslPath(extrasStageHost) : resolve(extrasStageHost);
  const linuxTar = useWsl ? toWslPath(tarHost) : resolve(tarHost);

  const pyExtractAndPack = `
import hashlib, json, os, shutil, stat, tarfile, zipfile

linux_work = ${JSON.stringify(linuxWork)}
linux_stage = ${JSON.stringify(linuxStage)}
linux_zip = ${JSON.stringify(linuxZip)}
linux_payload = ${JSON.stringify(linuxPayload)}
linux_extras = ${JSON.stringify(linuxExtras)}
linux_tar = ${JSON.stringify(linuxTar)}
bundle_name = ${JSON.stringify(bundleName)}
scripts = ${JSON.stringify(LINUX_SCRIPTS.map((name) => name === 'mini-drifters' ? launcher : name))}
launcher = ${JSON.stringify(launcher)}
executable_paths = set(scripts + [launcher + '-bin'])

os.makedirs(linux_stage)

# Extract Electron Linux zip preserving POSIX permissions and symlinks.
with zipfile.ZipFile(linux_zip, 'r') as zf:
    for info in zf.infolist():
        dest = os.path.join(linux_stage, info.filename)
        mode = (info.external_attr >> 16) & 0o177777
        if info.is_dir():
            os.makedirs(dest, exist_ok=True)
            continue
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        if stat.S_ISLNK(mode):
            target = zf.read(info).decode('utf-8')
            if os.path.lexists(dest):
                os.unlink(dest)
            os.symlink(target, dest)
        else:
            with zf.open(info, 'r') as src, open(dest, 'wb') as out:
                shutil.copyfileobj(src, out)
            if mode & 0o111 and info.filename != 'electron':
                executable_paths.add(info.filename)

# Rename Electron binary so players launch the matching script.
os.rename(os.path.join(linux_stage, 'electron'), os.path.join(linux_stage, launcher + '-bin'))

# Remove Electron sample default_app.asar.
default_asar = os.path.join(linux_stage, 'resources', 'default_app.asar')
if os.path.exists(default_asar):
    os.remove(default_asar)

# Stage the canonical game files, hardened wrapper, icons and manifest.
app_dest = os.path.join(linux_stage, 'resources', 'app')
shutil.copytree(linux_payload, app_dest)
for root, dirs, files in os.walk(app_dest):
    os.chmod(root, 0o755)
    for f in files:
        os.chmod(os.path.join(root, f), 0o644)

# Stage POSIX launcher, installer, desktop-entry helper, and uninstaller (+x).
for script in scripts:
    src = os.path.join(linux_extras, script)
    dst = os.path.join(linux_stage, script)
    shutil.copyfile(src, dst)
    os.chmod(dst, 0o755)

shutil.copyfile(os.path.join(linux_extras, 'README-STEAMDECK.txt'), os.path.join(linux_stage, 'README-STEAMDECK.txt'))
os.chmod(os.path.join(linux_stage, 'README-STEAMDECK.txt'), 0o644)

for folder in ('licenses', 'artwork'):
    dest_dir = os.path.join(linux_stage, folder)
    shutil.copytree(os.path.join(linux_extras, folder), dest_dir)
    for root, dirs, files in os.walk(dest_dir):
        os.chmod(root, 0o755)
        for f in files:
            os.chmod(os.path.join(root, f), 0o644)

# Generate complete package ownership & integrity inventory (SHA-256 of every regular file).
inv_rel = 'resources/app/install-inventory.sha256'
inv_lines = []
unpacked = 0
for root, dirs, files in os.walk(linux_stage):
    dirs.sort()
    for f in sorted(files):
        p = os.path.join(root, f)
        rel = os.path.relpath(p, linux_stage).replace(os.sep, '/')
        if os.path.islink(p):
            raise RuntimeError(f'Unexpected symlink inside staged package: {rel}')
        if rel == inv_rel:
            continue
        with open(p, 'rb') as fp:
            data = fp.read()
        unpacked += len(data)
        inv_lines.append(f'{hashlib.sha256(data).hexdigest()}  {rel}')
inv_lines.sort(key=lambda line: line[66:])
inv_path = os.path.join(linux_stage, inv_rel)
inv_bytes = ('\\n'.join(inv_lines) + '\\n').encode('utf-8')
with open(inv_path, 'wb') as fp:
    fp.write(inv_bytes)
os.chmod(inv_path, 0o644)
unpacked += len(inv_bytes)

os.makedirs(os.path.dirname(linux_tar), exist_ok=True)
# Archive modes are explicit so WSL builds can stage on the approved Windows
# project drive even when drvfs does not store chmod metadata.
def archive_metadata(member):
    relative = member.name[len(bundle_name) + 1:]
    member.uid = member.gid = 0
    member.uname = member.gname = ''
    member.mode = 0o755 if member.isdir() or relative in executable_paths else 0o644
    return member

with tarfile.open(linux_tar, 'w:gz', compresslevel=6) as tf:
    tf.add(linux_stage, arcname=bundle_name, filter=archive_metadata)

# Inspect the built archive immediately with strict member-type classification.
entries = []
with tarfile.open(linux_tar, 'r:gz') as tf:
    for m in tf.getmembers():
        if m.issym():
            kind = 'symlink'
        elif m.islnk():
            kind = 'hardlink'
        elif m.isdir():
            kind = 'dir'
        elif m.isreg():
            kind = 'file'
        else:
            kind = 'special'
        entries.append({
            'name': m.name,
            'type': kind,
            'mode': m.mode,
            'linkname': m.linkname if (m.issym() or m.islnk()) else '',
        })

print('UNPACKED_BYTES=' + str(unpacked))
print('TAR_ENTRIES_JSON=' + json.dumps(entries))
shutil.rmtree(linux_work)
`;

  let out;
  try {
    out = runPython(pyExtractAndPack, { useWsl, windowsPython });
  } finally {
    rmSync(buildWork, { recursive: true, force: true });
  }

  const unpackedMatch = /^UNPACKED_BYTES=(\d+)$/m.exec(out);
  const unpackedBytes = unpackedMatch ? Number(unpackedMatch[1]) : 0;
  const entriesMatch = /^TAR_ENTRIES_JSON=(.+)$/m.exec(out);
  if (!entriesMatch) {
    rmSync(tarHost, { force: true });
    throw new Error('Failed to inspect built tar.gz entries');
  }
  const tarEntries = JSON.parse(entriesMatch[1]);
  const tarCheck = policy.validateTarEntries(tarEntries, bundleName, launcher);
  if (!tarCheck.ok) {
    rmSync(tarHost, { force: true });
    throw new Error(`Archive validation rejected incomplete or unsafe package:\n  - ${tarCheck.errors.join('\n  - ')}`);
  }

  const tarBytes = statSync(tarHost).size;
  const tarSha = sha256File(tarHost);
  writeFileSync(shaHost, `${tarSha}  ${bundleName}.tar.gz\n`, 'utf8');

  const releaseManifest = {
    ...manifest,
    artifact: {
      filename: `${bundleName}.tar.gz`,
      checksumFile: `${bundleName}.tar.gz.sha256`,
      target: 'linux-x64',
      format: 'tar.gz',
      repeatableBuild: true,
      byteForByteReproducible: false,
      compressedBytes: tarBytes,
      unpackedBytes,
      entryCount: tarCheck.entryCount,
      sha256: tarSha,
    },
  };
  writeFileSync(manifestHost, `${JSON.stringify(releaseManifest, null, 2)}\n`, 'utf8');

  console.log(`Built Linux x64 release candidate: ${tarHost}`);
  console.log(`  Compressed: ${(tarBytes / (1024 * 1024)).toFixed(2)} MiB (${tarBytes} bytes)`);
  console.log(`  Unpacked:   ${(unpackedBytes / (1024 * 1024)).toFixed(2)} MiB (${unpackedBytes} bytes)`);
  console.log(`  Entries:    ${tarCheck.entryCount} verified`);
  console.log(`  SHA-256:    ${tarSha}`);
  console.log(`  Manifest:   ${manifestHost}`);

  return {
    target: 'linux-x64',
    tarPath: tarHost,
    shaPath: shaHost,
    manifestPath: manifestHost,
    tarBytes,
    unpackedBytes,
    entryCount: tarCheck.entryCount,
    sha256: tarSha,
  };
}

function buildWin32TestHarness(zipPath, manifest, distRoot) {
  mkdirSync(distRoot, { recursive: true });
  const harnessDir = join(distRoot, 'win32-test-harness');
  rmSync(harnessDir, { recursive: true, force: true });
  mkdirSync(harnessDir, { recursive: true });

  // Extract official Windows x64 Electron binary solely for local Windows automated qualification.
  execFileSync('python', [
    '-c',
    'import zipfile, sys; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])',
    zipPath,
    harnessDir,
  ], { stdio: 'inherit' });

  rmSync(join(harnessDir, 'resources', 'default_app.asar'), { force: true });
  stageAppPayload(join(harnessDir, 'resources', 'app'), manifest);
  stageDocsArtworkAndLicenses(harnessDir, manifest);

  const exePath = join(harnessDir, 'electron.exe');
  if (!existsSync(exePath)) {
    throw new Error(`Expected Windows Electron qualification harness executable missing: ${exePath}`);
  }
  console.log(`Built Windows local qualification harness: ${harnessDir}`);
  return { target: 'win32-x64', harnessDir, exePath };
}

async function main() {
  const targetArg = process.argv.find((a) => a.startsWith('--target='))?.slice('--target='.length) || 'linux-x64';
  const profile = process.argv.find((arg) => arg.startsWith('--profile='))?.slice('--profile='.length) ?? 'production';
  if (!['production', 'ctrl-r2-evaluation'].includes(profile)) throw new Error(`Unknown standalone profile: ${profile}`);
  const evaluation = profile === 'ctrl-r2-evaluation';
  const out = process.argv.find((arg) => arg.startsWith('--out='))?.slice('--out='.length);
  if (evaluation && !out) throw new Error('Evaluation builds require a fresh --out directory.');
  const distRoot = out ? resolve(out) : DEFAULT_DIST_ROOT;
  const requireCleanGit = evaluation || process.argv.includes('--require-clean-git');
  const allowNoGit = process.argv.includes('--allow-no-git');
  if (evaluation && allowNoGit) throw new Error('Evaluation builds require a clean, committed Git source.');
  const targets = targetArg === 'all' ? ['linux-x64', 'win32-x64'] : [targetArg];
  const { version, artworkInventory } = verifyDesktopPreconditions();
  const manifest = await collectGameInventory(version, artworkInventory, { requireCleanGit, allowNoGit });
  if (evaluation) {
    manifest.evaluation = evaluationManifest();
    mkdirSync(distRoot);
  }
  console.log(
    `Verified ${manifest.fileCount} canonical game assets (${manifest.totalBytes} bytes, v${manifest.gameVersion}, commit ${manifest.sourceCommit.slice(0, 12)}, dirty=${manifest.sourceDirty})`,
  );

  const results = [];
  for (const target of targets) {
    const { zipPath } = await ensureElectronZip(target);
    if (target === 'linux-x64') results.push(buildLinuxX64(zipPath, manifest, distRoot));
    else if (target === 'win32-x64') results.push(buildWin32TestHarness(zipPath, manifest, distRoot));
    else throw new Error(`Unknown target: ${target}`);
  }

  writeFileSync(
    join(distRoot, 'build-summary.json'),
    `${JSON.stringify({
      builtAt: manifest.builtAt,
      gameVersion: manifest.gameVersion,
      electronVersion: manifest.electronVersion,
      chromiumVersion: manifest.chromiumVersion,
      sourceCommit: manifest.sourceCommit,
      fileCount: manifest.fileCount,
      totalBytes: manifest.totalBytes,
      results,
    }, null, 2)}\n`,
    'utf8',
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
