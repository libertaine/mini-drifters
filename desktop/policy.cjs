'use strict';

// Pure, zero-Electron security, protocol, input, asset-integrity, save-transfer,
// and archive-safety policy for Mini Drifters standalone desktop packaging.
// Kept independent of Electron APIs so every invariant is directly unit-testable
// via `node --test` and straightforward to adapt for future browser-based games.

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const APP_SCHEME = 'app';
const APP_HOST = 'mini-drifters';
const APP_ORIGIN = `${APP_SCHEME}://${APP_HOST}`;
const APP_ENTRY_URL = `${APP_ORIGIN}/index.html`;
const MANIFEST_SCHEMA_VERSION = 1;

const MIME_TYPES = Object.freeze({
  html: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  wav: 'audio/wav',
  mp3: 'audio/mpeg',
  md: 'text/plain; charset=utf-8',
});

// Strict Content Security Policy for the offline game document.
// Inline styles are permitted only because the HUD sets element.style.left and
// element.style.transform for the drift-angle needle and combo grace bar.
const DOCUMENT_CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "connect-src 'self'",
  "media-src 'self'",
  "img-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

// Exact localStorage keys used by Mini Drifters (v0.11.0 / v0.12.0, including
// legacy Muscle v0.2.0-v0.10.0 compatibility keys).
const SAVE_KEY_ALLOWLIST = Object.freeze([
  'mini-drifters-sound',
  'mini-drifters-audio',
  'mini-drifters-handling',
  'mini-drifters-vehicle',
  'mini-drifters-ghost-mode',
  'mini-drifters-records-v3',
  'mini-drifters-records-v2',
  'mini-drifters-records',
  'mini-drifters-vehicle-records-v1',
  'mini-drifters-ghosts-v1',
  'mini-drifters-ghosts-roadster-v1',
  'mini-drifters-ghosts-street-v1',
  'mini-drifters-ghosts-sport-v1',
  'mini-drifters-gymkhana-v1',
  'mini-drifters-vehicle-gymkhana-v1',
  'mini-drifters-getaway-v1',
  'mini-drifters-vehicle-getaway-v1',
  'mini-drifters-getaway-driver-v1',
  'mini-drifters-vehicle-getaway-driver-v1',
  'mini-drifters-tour-v1',
  'mini-drifters-tour-roadster-v1',
  'mini-drifters-tour-street-v1',
  'mini-drifters-tour-sport-v1',
]);

// Scalar string preference keys and their known valid enum values.
const SCALAR_SAVE_KEYS = Object.freeze({
  'mini-drifters-sound': Object.freeze(['on', 'off']),
  'mini-drifters-handling': Object.freeze(['classic', 'revised']),
  'mini-drifters-vehicle': Object.freeze(['muscle', 'roadster', 'street', 'sport']),
  'mini-drifters-ghost-mode': Object.freeze(['previous', 'reference', 'off']),
});

const SAVE_KEY_SET = new Set(SAVE_KEY_ALLOWLIST);
const SAVE_BUNDLE_FORMAT = 'mini-drifters-saves-v1';
const MAX_SAVE_BUNDLE_BYTES = 16 * 1024 * 1024; // 16 MiB
const MAX_SAVE_VALUE_BYTES = 6 * 1024 * 1024;   // 6 MiB per key

function isAllowedNetworkUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === `${APP_SCHEME}:`
      && parsed.hostname === APP_HOST
      && parsed.port === ''
      && parsed.username === ''
      && parsed.password === '';
  } catch {
    return false;
  }
}

function isAllowedNavigation(rawUrl) {
  if (!isAllowedNetworkUrl(rawUrl)) return false;
  const parsed = new URL(rawUrl);
  return parsed.pathname === '/' || parsed.pathname === '/index.html';
}

function resolveGameRequest(rawUrl, allowlistSet, method = 'GET') {
  const upperMethod = String(method || 'GET').toUpperCase();
  if (upperMethod !== 'GET' && upperMethod !== 'HEAD') {
    return { ok: false, status: 405, reason: 'method-not-allowed' };
  }
  if (typeof rawUrl !== 'string') {
    return { ok: false, status: 400, reason: 'invalid-url' };
  }
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, status: 400, reason: 'invalid-url' };
  }
  if (
    parsed.protocol !== `${APP_SCHEME}:`
    || parsed.hostname !== APP_HOST
    || parsed.port !== ''
    || parsed.username !== ''
    || parsed.password !== ''
  ) {
    return { ok: false, status: 403, reason: 'disallowed-origin' };
  }
  // Reject encoded traversal, backslashes or null bytes on both raw URL and parsed path.
  if (/(?:%2e|%2f|%5c|%00|\\)/i.test(rawUrl) || /(?:%2e|%2f|%5c|%00|\\)/i.test(parsed.pathname)) {
    return { ok: false, status: 403, reason: 'unsafe-path' };
  }
  const normalized = parsed.pathname === '/' ? 'index.html' : parsed.pathname.replace(/^\/+/, '');
  if (!normalized || normalized.includes('..') || normalized.includes('\\') || normalized.includes('\0')) {
    return { ok: false, status: 403, reason: 'unsafe-path' };
  }
  if (!allowlistSet.has(normalized)) {
    return { ok: false, status: 404, reason: 'not-allowlisted' };
  }
  const ext = path.posix.extname(normalized).slice(1).toLowerCase();
  const contentType = MIME_TYPES[ext];
  if (!contentType) {
    return { ok: false, status: 403, reason: 'unsupported-mime' };
  }
  return { ok: true, status: 200, relativePath: normalized, contentType, isDocument: ext === 'html' };
}

function resolveSafeFilePath(gameRoot, relativePath) {
  const resolvedRoot = path.resolve(gameRoot);
  const rootPrefix = resolvedRoot.endsWith(path.sep) ? resolvedRoot : resolvedRoot + path.sep;
  const target = path.resolve(resolvedRoot, relativePath);
  if (!target.startsWith(rootPrefix)) {
    return null;
  }
  return target;
}

function responseHeaders(contentType, isDocument) {
  const headers = {
    'Content-Type': contentType,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Cross-Origin-Resource-Policy': 'same-origin',
  };
  if (isDocument) {
    headers['Content-Security-Policy'] = DOCUMENT_CSP;
  }
  return headers;
}

const BLOCKED_BROWSER_KEYS = new Set([
  'BrowserBack',
  'BrowserForward',
  'BrowserRefresh',
  'BrowserHome',
  'BrowserSearch',
  'GoBack',
  'GoForward',
  'F5',
]);

const BLOCKED_CTRL_KEYS = new Set([
  'r', 'w', 't', 'n', 'l', 'u', 'p', 's', 'o', 'f', 'h', 'j',
  '+', '=', '-', '_', '0', 'tab', 'pageup', 'pagedown',
]);

const DEVTOOLS_CTRL_SHIFT_KEYS = new Set(['i', 'j', 'c']);

/**
 * Decides how Electron's main process handles a keyboard event before it reaches
 * the renderer. Blocks accidental browser navigation, zoom, reload and tab shortcuts
 * while preserving every Mini Drifters gameplay key, Alt+F4 / Ctrl+Q exit, and
 * F11 / Alt+Enter fullscreen toggling.
 */
function classifyInputEvent(input, { devMode = false } = {}) {
  if (!input || input.type !== 'keyDown') return 'allow';
  const key = String(input.key || '');
  const lower = key.toLowerCase();
  const ctrlOrMeta = Boolean(input.control || input.meta);
  const alt = Boolean(input.alt);
  const shift = Boolean(input.shift);

  // Clean application exit
  if ((alt && !ctrlOrMeta && key === 'F4') || (ctrlOrMeta && !alt && !shift && lower === 'q')) {
    return 'quit';
  }
  // Fullscreen toggle (primarily useful in Desktop Mode)
  if ((!ctrlOrMeta && !alt && !shift && key === 'F11') || (alt && !ctrlOrMeta && !shift && key === 'Enter')) {
    return 'toggle-fullscreen';
  }
  // Browser navigation keys
  if (BLOCKED_BROWSER_KEYS.has(key)) return 'block';
  if (alt && !ctrlOrMeta && (key === 'ArrowLeft' || key === 'ArrowRight')) return 'block';
  // DevTools shortcuts (blocked in production, allowed only with --dev)
  if (key === 'F12') return devMode ? 'allow' : 'block';
  if (ctrlOrMeta && shift && DEVTOOLS_CTRL_SHIFT_KEYS.has(lower)) return devMode ? 'allow' : 'block';
  // Browser reload / tab / window / zoom / print / save / history shortcuts
  if (ctrlOrMeta && BLOCKED_CTRL_KEYS.has(lower)) return 'block';
  return 'allow';
}

function verifyAssetManifest(gameRoot, manifest, { checkHashes = false } = {}) {
  const result = {
    ok: false,
    checked: 0,
    expectedCount: Array.isArray(manifest?.files) ? manifest.files.length : 0,
    missing: [],
    escaped: [],
    sizeMismatches: [],
    hashMismatches: [],
    versionMatch: false,
  };
  if (!manifest || !Array.isArray(manifest.files) || manifest.files.length === 0) {
    return result;
  }
  const resolvedRoot = path.resolve(gameRoot);

  for (const entry of manifest.files) {
    result.checked += 1;
    const rel = entry?.path;
    if (typeof rel !== 'string' || !rel || rel.includes('\\') || rel.includes('\0')) {
      result.escaped.push(String(rel));
      continue;
    }
    const full = resolveSafeFilePath(resolvedRoot, rel);
    if (!full) {
      result.escaped.push(rel);
      continue;
    }
    let stat;
    try {
      stat = fs.lstatSync(full);
    } catch {
      result.missing.push(rel);
      continue;
    }
    if (!stat.isFile() || stat.isSymbolicLink()) {
      result.escaped.push(rel);
      continue;
    }
    if (typeof entry.bytes === 'number' && stat.size !== entry.bytes) {
      result.sizeMismatches.push({ path: rel, expected: entry.bytes, actual: stat.size });
    }
    if (checkHashes && typeof entry.sha256 === 'string') {
      const actual = crypto.createHash('sha256').update(fs.readFileSync(full)).digest('hex');
      if (actual !== entry.sha256) {
        result.hashMismatches.push({ path: rel, expected: entry.sha256, actual });
      }
    }
  }

  try {
    const html = fs.readFileSync(path.join(resolvedRoot, 'index.html'), 'utf8');
    const ver = manifest.gameVersion;
    result.versionMatch = typeof ver === 'string'
      && /^\d+\.\d+\.\d+$/.test(ver)
      && html.includes(`<title>Mini Drifters v${ver}</title>`)
      && html.includes(`<span class="release-version">v${ver}</span>`);
  } catch {
    result.versionMatch = false;
  }

  result.ok = result.missing.length === 0
    && result.escaped.length === 0
    && result.sizeMismatches.length === 0
    && result.hashMismatches.length === 0
    && result.versionMatch;
  return result;
}

function createSaveBundle(rawEntries, { gameVersion, origin = APP_ORIGIN, exportedAt = new Date().toISOString() } = {}) {
  const keys = {};
  for (const key of SAVE_KEY_ALLOWLIST) {
    if (Object.prototype.hasOwnProperty.call(rawEntries, key) && typeof rawEntries[key] === 'string') {
      keys[key] = rawEntries[key];
    }
  }
  return {
    format: SAVE_BUNDLE_FORMAT,
    gameVersion: gameVersion || null,
    origin,
    exportedAt,
    keyCount: Object.keys(keys).length,
    keys,
  };
}

function validateSaveBundle(bundle) {
  const errors = [];
  if (!bundle || typeof bundle !== 'object' || Array.isArray(bundle)) {
    return { ok: false, errors: ['Save bundle must be a JSON object'] };
  }
  if (bundle.format !== SAVE_BUNDLE_FORMAT) {
    errors.push(`Unsupported save bundle format: ${String(bundle.format)} (expected ${SAVE_BUNDLE_FORMAT})`);
  }
  if (!bundle.keys || typeof bundle.keys !== 'object' || Array.isArray(bundle.keys)) {
    errors.push('Save bundle must contain a "keys" object');
    return { ok: false, errors };
  }

  let totalValueBytes = 0;
  for (const k of Object.keys(bundle.keys)) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') {
      errors.push(`Disallowed save key: ${k}`);
      continue;
    }
    if (!SAVE_KEY_SET.has(k)) {
      errors.push(`Disallowed save key: ${k}`);
      continue;
    }
    const v = bundle.keys[k];
    if (typeof v !== 'string') {
      errors.push(`Save value for ${k} must be a string`);
      continue;
    }
    const valueBytes = Buffer.byteLength(v, 'utf8');
    totalValueBytes += valueBytes;
    if (valueBytes > MAX_SAVE_VALUE_BYTES) {
      errors.push(`Save value for ${k} exceeds maximum size (${MAX_SAVE_VALUE_BYTES} bytes)`);
      continue;
    }
    if (Object.prototype.hasOwnProperty.call(SCALAR_SAVE_KEYS, k)) {
      if (!SCALAR_SAVE_KEYS[k].includes(v)) {
        errors.push(`Invalid value for ${k}: ${JSON.stringify(v)}`);
      }
    } else {
      try {
        const parsed = JSON.parse(v);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          errors.push(`Structured save key ${k} must contain a JSON object`);
        }
      } catch {
        errors.push(`Structured save key ${k} contains malformed JSON`);
      }
    }
  }
  if (totalValueBytes > MAX_SAVE_BUNDLE_BYTES) {
    errors.push(`Total save payload exceeds maximum size (${MAX_SAVE_BUNDLE_BYTES} bytes)`);
  }
  return { ok: errors.length === 0, errors };
}

function planSaveImport(existingEntries, bundle, { overwrite = false } = {}) {
  const validation = validateSaveBundle(bundle);
  if (!validation.ok) {
    return { ok: false, reason: 'invalid-bundle', errors: validation.errors, conflicts: [], writes: {} };
  }
  const conflicts = [];
  const writes = {};
  for (const [k, v] of Object.entries(bundle.keys)) {
    const hasExisting = Object.prototype.hasOwnProperty.call(existingEntries, k)
      && typeof existingEntries[k] === 'string'
      && existingEntries[k] !== v;
    if (hasExisting && !overwrite) {
      conflicts.push(k);
    } else {
      writes[k] = v;
    }
  }
  if (conflicts.length > 0) {
    return { ok: false, reason: 'conflicts', errors: [], conflicts, writes: {} };
  }
  return { ok: true, reason: 'ready', errors: [], conflicts: [], writes };
}

/**
 * Validates archive member paths and symlink targets extracted from a Linux tar.gz
 * release candidate. Rejects absolute paths, path traversal (`..`), NUL bytes,
 * multiple top-level roots, escaping symlinks, and missing required executables.
 *
 * @param {Array<{ name: string, type: string, mode?: number, linkname?: string }>} entries
 * @param {string} expectedRoot Top-level folder name inside the archive
 */
function validateTarEntries(entries, expectedRoot) {
  const errors = [];
  if (!Array.isArray(entries) || entries.length === 0) {
    return { ok: false, errors: ['Archive contains no entries'] };
  }
  const expectedPrefix = `${expectedRoot}/`;
  const byName = new Map();

  for (const entry of entries) {
    const rawName = String(entry?.name ?? '').replace(/^\.\//, '');
    if (!rawName || rawName.includes('\0')) {
      errors.push(`Invalid archive member name: ${JSON.stringify(entry?.name)}`);
      continue;
    }
    if (rawName.startsWith('/') || rawName.includes('\\')) {
      errors.push(`Unsafe absolute or backslash path in archive: ${rawName}`);
      continue;
    }
    const parts = rawName.split('/').filter((p) => p.length > 0);
    if (parts.includes('..')) {
      errors.push(`Path traversal segment in archive: ${rawName}`);
      continue;
    }
    if (rawName !== expectedRoot && !rawName.startsWith(expectedPrefix)) {
      errors.push(`Entry outside expected root "${expectedRoot}": ${rawName}`);
      continue;
    }
    if (entry.type === 'symlink') {
      const target = String(entry.linkname ?? '');
      if (!target || target.startsWith('/') || target.includes('\0')) {
        errors.push(`Unsafe symlink target for ${rawName}: ${target}`);
        continue;
      }
      const resolvedLink = path.posix.normalize(path.posix.join(path.posix.dirname(rawName), target));
      if (resolvedLink !== expectedRoot && !resolvedLink.startsWith(expectedPrefix)) {
        errors.push(`Symlink escapes archive root: ${rawName} -> ${target}`);
        continue;
      }
    }
    const cleanName = rawName.endsWith('/') ? rawName.slice(0, -1) : rawName;
    byName.set(cleanName, entry);
  }

  const requiredExecutables = [
    `${expectedRoot}/mini-drifters`,
    `${expectedRoot}/mini-drifters-bin`,
    `${expectedRoot}/install.sh`,
    `${expectedRoot}/install-desktop-entry.sh`,
    `${expectedRoot}/uninstall.sh`,
  ];
  for (const req of requiredExecutables) {
    const item = byName.get(req);
    if (!item) {
      errors.push(`Missing required executable in archive: ${req}`);
    } else if (typeof item.mode === 'number' && (item.mode & 0o111) === 0) {
      errors.push(`Required file is not executable (mode ${item.mode.toString(8)}): ${req}`);
    }
  }

  if (byName.has(`${expectedRoot}/resources/default_app.asar`)) {
    errors.push('Electron sample resources/default_app.asar must not be shipped');
  }

  const requiredFiles = [
    `${expectedRoot}/LICENSE`,
    `${expectedRoot}/LICENSES.chromium.html`,
    `${expectedRoot}/README-STEAMDECK.txt`,
    `${expectedRoot}/licenses/THIRD-PARTY-LICENSES.md`,
    `${expectedRoot}/licenses/LICENSE-MINI-DRIFTERS.txt`,
    `${expectedRoot}/licenses/LICENSE-AUDIO.md`,
    `${expectedRoot}/licenses/AUDIO-ATTRIBUTION.md`,
    `${expectedRoot}/licenses/RADIO-ATTRIBUTION.md`,
    `${expectedRoot}/artwork/icon-256x256.png`,
    `${expectedRoot}/artwork/cover-portrait-600x900.png`,
    `${expectedRoot}/artwork/cover-landscape-920x430.png`,
    `${expectedRoot}/artwork/hero-3840x1240.png`,
    `${expectedRoot}/artwork/logo-1280x720.png`,
    `${expectedRoot}/artwork/README.txt`,
    `${expectedRoot}/resources/app/package.json`,
    `${expectedRoot}/resources/app/main.cjs`,
    `${expectedRoot}/resources/app/policy.cjs`,
    `${expectedRoot}/resources/app/manifest.json`,
    `${expectedRoot}/resources/app/assets/icon-512.png`,
    `${expectedRoot}/resources/app/assets/icon-256.png`,
    `${expectedRoot}/resources/app/game/index.html`,
  ];
  for (const req of requiredFiles) {
    if (!byName.has(req)) {
      errors.push(`Missing required file in archive: ${req}`);
    }
  }

  return { ok: errors.length === 0, errors, entryCount: byName.size };
}

module.exports = {
  APP_SCHEME,
  APP_HOST,
  APP_ORIGIN,
  APP_ENTRY_URL,
  MANIFEST_SCHEMA_VERSION,
  MIME_TYPES,
  DOCUMENT_CSP,
  SAVE_KEY_ALLOWLIST,
  SCALAR_SAVE_KEYS,
  SAVE_KEY_SET,
  SAVE_BUNDLE_FORMAT,
  MAX_SAVE_BUNDLE_BYTES,
  MAX_SAVE_VALUE_BYTES,
  isAllowedNetworkUrl,
  isAllowedNavigation,
  resolveGameRequest,
  resolveSafeFilePath,
  responseHeaders,
  classifyInputEvent,
  verifyAssetManifest,
  createSaveBundle,
  validateSaveBundle,
  planSaveImport,
  validateTarEntries,
};
