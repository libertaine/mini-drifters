'use strict';

// Pure, zero-Electron security, protocol, input, asset-integrity, save-transfer,
// transactional storage, and archive-safety policy for Mini Drifters standalone
// desktop packaging. Kept independent of Electron APIs so every invariant is
// directly unit-testable via `node --test`.

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const APP_SCHEME = 'app';
const EVALUATION_BUILD = null;
const APP_HOST = EVALUATION_BUILD?.id ?? 'mini-drifters';
const APP_ORIGIN = `${APP_SCHEME}://${APP_HOST}`;
const APP_ENTRY_URL = `${APP_ORIGIN}/index.html`;
const MANIFEST_SCHEMA_VERSION = 1;
const MAX_JSON_DEPTH = 64;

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

const VALID_STATIONS = new Set(['garage-rock', 'synth-fm', 'redline-radio', 'off']);
const VALID_VEHICLES = new Set(['muscle', 'roadster', 'street', 'sport']);
const VALID_HANDLINGS = new Set(['classic', 'revised']);
const VALID_TRACKS = new Set([
  'original', 'switchback', 'dockyard',
  'runway-27', 'redline-mesa', 'headland-run', 'nightshift-viaduct',
]);
const VALID_GYMKHANA_TIME_IDS = new Set(['precision-180', 'slalom-sprint']);
const VALID_GYMKHANA_SCORE_IDS = new Set(['linked-drift', 'one-drift']);
const VALID_DRIVER_OUTCOMES = new Set(['ghost', 'low-profile', 'lost-them']);
const TOUR_LENGTH_SPECS = Object.freeze({
  sprint: Object.freeze({ rounds: 4, restarts: 2 }),
  grand: Object.freeze({ rounds: 7, restarts: 3 }),
});
const TOUR_FIELDS = new Set(['club', 'national', 'pro']);
const TOUR_RIVALS = Object.freeze([
  Object.freeze({ id: 'kit', name: 'Kit Calloway' }),
  Object.freeze({ id: 'marisol', name: 'Marisol Vega' }),
  Object.freeze({ id: 'dutch', name: 'Dutch Brennan' }),
  Object.freeze({ id: 'juno', name: 'Juno Sato' }),
  Object.freeze({ id: 'ozzie', name: 'Ozzie Pike' }),
]);
const TOUR_SERIES_POINTS = Object.freeze([10, 7, 5, 3, 2, 1]);
const TOUR_HISTORY_LIMIT = 12;
const TOUR_RULES_ID = 'tour-1';

const GHOST_KEY_VEHICLES = Object.freeze({
  'mini-drifters-ghosts-v1': 'muscle',
  'mini-drifters-ghosts-roadster-v1': 'roadster',
  'mini-drifters-ghosts-street-v1': 'street',
  'mini-drifters-ghosts-sport-v1': 'sport',
});
const TOUR_KEY_VEHICLES = Object.freeze({
  'mini-drifters-tour-v1': 'muscle',
  'mini-drifters-tour-roadster-v1': 'roadster',
  'mini-drifters-tour-street-v1': 'street',
  'mini-drifters-tour-sport-v1': 'sport',
});

const SAVE_KEY_SET = new Set(SAVE_KEY_ALLOWLIST);
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const SAVE_BUNDLE_FORMAT = 'mini-drifters-saves-v1';
const SAVE_JOURNAL_FORMAT = 'mini-drifters-save-journal-v1';
const ALLOWED_JOURNAL_TOP_KEYS = new Set(['format', 'startedAt', 'keys', 'preImage']);
const MAX_SAVE_BUNDLE_BYTES = 16 * 1024 * 1024; // 16 MiB
const MAX_SAVE_VALUE_BYTES = 6 * 1024 * 1024;   // 6 MiB per key
const MAX_GHOST_STORE_CHARS = 2_500_000;
const MAX_GHOST_ENTRY_CHARS = 160_000;
const MAX_SHOWMANSHIP = 1_000_000;
const MAX_DRIVER_COUNT = 1_000_000_000;

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

/**
 * Strict RFC 8259 JSON parser that rejects duplicate object keys at every depth,
 * rejects prototype-pollution property names (__proto__, constructor, prototype),
 * and enforces a bounded nesting depth.
 */
function parseJsonStrict(text) {
  if (typeof text !== 'string') {
    throw new SyntaxError('JSON input must be a string');
  }
  const len = text.length;
  let pos = 0;

  function skipWs() {
    while (pos < len) {
      const ch = text.charCodeAt(pos);
      if (ch === 0x20 || ch === 0x09 || ch === 0x0a || ch === 0x0d) pos += 1;
      else break;
    }
  }

  function parseString() {
    if (text.charCodeAt(pos) !== 0x22) throw new SyntaxError(`Expected string at position ${pos}`);
    const start = pos;
    pos += 1;
    while (pos < len) {
      const ch = text.charCodeAt(pos);
      if (ch === 0x22) {
        pos += 1;
        return JSON.parse(text.slice(start, pos));
      }
      if (ch === 0x5c) {
        pos += 1;
        if (pos >= len) throw new SyntaxError('Unterminated escape in JSON string');
        const esc = text.charCodeAt(pos);
        if (esc === 0x75) {
          if (pos + 4 >= len || !/^[0-9a-fA-F]{4}$/.test(text.slice(pos + 1, pos + 5))) {
            throw new SyntaxError(`Invalid Unicode escape at position ${pos}`);
          }
          pos += 5;
        } else if (
          esc === 0x22 || esc === 0x5c || esc === 0x2f || esc === 0x62
          || esc === 0x66 || esc === 0x6e || esc === 0x72 || esc === 0x74
        ) {
          pos += 1;
        } else {
          throw new SyntaxError(`Invalid escape character at position ${pos}`);
        }
      } else if (ch < 0x20) {
        throw new SyntaxError(`Unescaped control character in JSON string at position ${pos}`);
      } else {
        pos += 1;
      }
    }
    throw new SyntaxError('Unterminated JSON string');
  }

  function parseNumber() {
    const start = pos;
    if (text.charCodeAt(pos) === 0x2d) pos += 1;
    if (pos >= len) throw new SyntaxError(`Invalid number at position ${start}`);
    if (text.charCodeAt(pos) === 0x30) {
      pos += 1;
    } else if (text.charCodeAt(pos) >= 0x31 && text.charCodeAt(pos) <= 0x39) {
      pos += 1;
      while (pos < len && text.charCodeAt(pos) >= 0x30 && text.charCodeAt(pos) <= 0x39) pos += 1;
    } else {
      throw new SyntaxError(`Invalid number at position ${start}`);
    }
    if (pos < len && text.charCodeAt(pos) === 0x2e) {
      pos += 1;
      if (pos >= len || text.charCodeAt(pos) < 0x30 || text.charCodeAt(pos) > 0x39) {
        throw new SyntaxError(`Invalid fractional number at position ${start}`);
      }
      while (pos < len && text.charCodeAt(pos) >= 0x30 && text.charCodeAt(pos) <= 0x39) pos += 1;
    }
    if (pos < len && (text.charCodeAt(pos) === 0x65 || text.charCodeAt(pos) === 0x45)) {
      pos += 1;
      if (pos < len && (text.charCodeAt(pos) === 0x2b || text.charCodeAt(pos) === 0x2d)) pos += 1;
      if (pos >= len || text.charCodeAt(pos) < 0x30 || text.charCodeAt(pos) > 0x39) {
        throw new SyntaxError(`Invalid exponent at position ${start}`);
      }
      while (pos < len && text.charCodeAt(pos) >= 0x30 && text.charCodeAt(pos) <= 0x39) pos += 1;
    }
    const raw = text.slice(start, pos);
    const num = Number(raw);
    if (!Number.isFinite(num)) throw new SyntaxError(`Out-of-range JSON number at position ${start}`);
    return num;
  }

  function parseValue(depth) {
    if (depth > MAX_JSON_DEPTH) {
      throw new SyntaxError(`JSON nesting depth exceeds maximum (${MAX_JSON_DEPTH})`);
    }
    skipWs();
    if (pos >= len) throw new SyntaxError('Unexpected end of JSON input');
    const ch = text.charCodeAt(pos);
    if (ch === 0x7b) return parseObject(depth + 1);
    if (ch === 0x5b) return parseArray(depth + 1);
    if (ch === 0x22) return parseString();
    if (ch === 0x2d || (ch >= 0x30 && ch <= 0x39)) return parseNumber();
    if (text.startsWith('true', pos)) { pos += 4; return true; }
    if (text.startsWith('false', pos)) { pos += 5; return false; }
    if (text.startsWith('null', pos)) { pos += 4; return null; }
    throw new SyntaxError(`Unexpected token in JSON at position ${pos}`);
  }

  function parseObject(depth) {
    pos += 1; // '{'
    skipWs();
    const obj = {};
    if (pos < len && text.charCodeAt(pos) === 0x7d) {
      pos += 1;
      return obj;
    }
    const seen = new Set();
    while (pos < len) {
      skipWs();
      if (pos >= len || text.charCodeAt(pos) !== 0x22) {
        throw new SyntaxError(`Expected property name or '}' in JSON at position ${pos}`);
      }
      const key = parseString();
      if (FORBIDDEN_KEYS.has(key)) {
        throw new SyntaxError(`Disallowed JSON property key: ${key}`);
      }
      if (seen.has(key)) {
        throw new SyntaxError(`Duplicate JSON key: ${key}`);
      }
      seen.add(key);
      skipWs();
      if (pos >= len || text.charCodeAt(pos) !== 0x3a) {
        throw new SyntaxError(`Expected ':' after property name at position ${pos}`);
      }
      pos += 1;
      const val = parseValue(depth);
      Object.defineProperty(obj, key, {
        value: val,
        writable: true,
        enumerable: true,
        configurable: true,
      });
      skipWs();
      if (pos >= len) throw new SyntaxError('Unterminated JSON object');
      const sep = text.charCodeAt(pos);
      if (sep === 0x7d) {
        pos += 1;
        return obj;
      }
      if (sep !== 0x2c) {
        throw new SyntaxError(`Expected ',' or '}' in JSON object at position ${pos}`);
      }
      pos += 1;
    }
    throw new SyntaxError('Unterminated JSON object');
  }

  function parseArray(depth) {
    pos += 1; // '['
    skipWs();
    const arr = [];
    if (pos < len && text.charCodeAt(pos) === 0x5d) {
      pos += 1;
      return arr;
    }
    while (pos < len) {
      arr.push(parseValue(depth));
      skipWs();
      if (pos >= len) throw new SyntaxError('Unterminated JSON array');
      const sep = text.charCodeAt(pos);
      if (sep === 0x5d) {
        pos += 1;
        return arr;
      }
      if (sep !== 0x2c) {
        throw new SyntaxError(`Expected ',' or ']' in JSON array at position ${pos}`);
      }
      pos += 1;
    }
    throw new SyntaxError('Unterminated JSON array');
  }

  const value = parseValue(0);
  skipWs();
  if (pos !== len) {
    throw new SyntaxError(`Unexpected trailing content in JSON at position ${pos}`);
  }
  return value;
}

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

function isTrustedExitSender({ sender, senderFrame }, gameplayContents) {
  return Boolean(senderFrame && sender === gameplayContents
    && senderFrame === gameplayContents.mainFrame && senderFrame.url === APP_ENTRY_URL);
}

function isAllowedNavigation(rawUrl) {
  if (!isAllowedNetworkUrl(rawUrl)) return false;
  const parsed = new URL(rawUrl);
  return parsed.pathname === '/' || parsed.pathname === '/index.html';
}

function hasRawDotOrUnsafeSegments(rawUrl) {
  const prefix = `${APP_ORIGIN}`;
  if (!rawUrl.startsWith(prefix)) return false;
  const afterOrigin = rawUrl.slice(prefix.length);
  const pathPart = afterOrigin.split(/[?#]/, 1)[0];
  if (pathPart === '' || pathPart === '/') return false;
  if (!pathPart.startsWith('/')) return true;
  if (pathPart.includes('//')) return true;
  const segments = pathPart.slice(1).split('/');
  return segments.some((seg) => seg === '.' || seg === '..' || seg === '');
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
  // Reject encoded traversal, backslashes, null bytes, or raw dot-segments BEFORE
  // WHATWG URL normalization collapses `/foo/../index.html` into `/index.html`.
  if (
    /(?:%2e|%2f|%5c|%00|\\)/i.test(rawUrl)
    || /(?:%2e|%2f|%5c|%00|\\)/i.test(parsed.pathname)
    || hasRawDotOrUnsafeSegments(rawUrl)
  ) {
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
  if (typeof relativePath !== 'string' || !relativePath || relativePath.startsWith('/') || relativePath.includes('\\') || relativePath.includes('\0')) {
    return null;
  }
  const segments = relativePath.split('/');
  if (segments.some((seg) => seg === '' || seg === '.' || seg === '..')) {
    return null;
  }
  const resolvedRoot = path.resolve(gameRoot);
  const rootPrefix = resolvedRoot.endsWith(path.sep) ? resolvedRoot : resolvedRoot + path.sep;
  const target = path.resolve(resolvedRoot, relativePath);
  if (!target.startsWith(rootPrefix)) {
    return null;
  }
  return target;
}

/**
 * Resolves `relativePath` strictly inside `gameRoot` while verifying via `lstatSync`
 * that NEITHER any intermediate directory component NOR the final file is a symbolic
 * link, and that `realpathSync` remains strictly contained inside `realpathSync(gameRoot)`.
 */
function resolveContainedFilePath(gameRoot, relativePath) {
  const lexicalTarget = resolveSafeFilePath(gameRoot, relativePath);
  if (!lexicalTarget) {
    return { ok: false, reason: 'unsafe-path', path: null };
  }
  let rootStat;
  let realRoot;
  try {
    rootStat = fs.lstatSync(gameRoot);
    if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) {
      return { ok: false, reason: 'invalid-root', path: null };
    }
    realRoot = fs.realpathSync(gameRoot);
  } catch {
    return { ok: false, reason: 'missing-root', path: null };
  }

  const segments = relativePath.split('/');
  let current = realRoot;
  for (let i = 0; i < segments.length; i += 1) {
    current = path.join(current, segments[i]);
    let st;
    try {
      st = fs.lstatSync(current);
    } catch {
      return { ok: false, reason: 'missing', path: null };
    }
    if (st.isSymbolicLink()) {
      return { ok: false, reason: i < segments.length - 1 ? 'symlink-parent' : 'symlink-leaf', path: null };
    }
    if (i < segments.length - 1) {
      if (!st.isDirectory()) {
        return { ok: false, reason: 'non-directory-parent', path: null };
      }
    } else if (!st.isFile()) {
      return { ok: false, reason: 'non-regular-file', path: null };
    }
  }

  let realTarget;
  try {
    realTarget = fs.realpathSync(current);
  } catch {
    return { ok: false, reason: 'missing', path: null };
  }
  const realRootPrefix = realRoot.endsWith(path.sep) ? realRoot : realRoot + path.sep;
  if (!realTarget.startsWith(realRootPrefix)) {
    return { ok: false, reason: 'escaped-root', path: null };
  }
  return { ok: true, reason: 'ok', path: realTarget, stat: fs.lstatSync(realTarget) };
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

function classifyInputEvent(input, { devMode = false } = {}) {
  if (!input || input.type !== 'keyDown') return 'allow';
  const key = String(input.key || '');
  const lower = key.toLowerCase();
  const ctrlOrMeta = Boolean(input.control || input.meta);
  const alt = Boolean(input.alt);
  const shift = Boolean(input.shift);

  if ((alt && !ctrlOrMeta && key === 'F4') || (ctrlOrMeta && !alt && !shift && lower === 'q')) {
    return 'quit';
  }
  if ((!ctrlOrMeta && !alt && !shift && key === 'F11') || (alt && !ctrlOrMeta && !shift && key === 'Enter')) {
    return 'toggle-fullscreen';
  }
  if (BLOCKED_BROWSER_KEYS.has(key)) return 'block';
  if (alt && !ctrlOrMeta && (key === 'ArrowLeft' || key === 'ArrowRight')) return 'block';
  if (key === 'F12') return devMode ? 'allow' : 'block';
  if (ctrlOrMeta && shift && DEVTOOLS_CTRL_SHIFT_KEYS.has(lower)) return devMode ? 'allow' : 'block';
  if (ctrlOrMeta && BLOCKED_CTRL_KEYS.has(lower)) return 'block';
  return 'allow';
}

const DISALLOWED_CHROMIUM_SWITCHES = Object.freeze([
  'no-' + 'sandbox',
  'disable-gpu-' + 'sandbox',
  'disable-setuid-' + 'sandbox',
  'disable-seccomp-filter-' + 'sandbox',
  'no-zygote',
  'disable-web-security',
  'allow-running-insecure-content',
  'ignore-certificate-errors',
  'remote-debugging-address',
]);

function findDisallowedChromiumSwitches(hasSwitchFn, getSwitchValueFn = null) {
  const found = [];
  for (const sw of DISALLOWED_CHROMIUM_SWITCHES) {
    if (hasSwitchFn(sw)) found.push(sw);
  }
  if (hasSwitchFn('remote-debugging-port')) {
    const val = typeof getSwitchValueFn === 'function' ? String(getSwitchValueFn('remote-debugging-port') ?? '') : '';
    // Allow only ephemeral port 0 when directly invoked by automated Playwright Electron harnesses;
    // the production Linux launcher (`mini-drifters`) rejects --remote-debugging-port unconditionally.
    if (val !== '0') {
      found.push('remote-debugging-port');
    }
  }
  return found;
}

function validateManifestSchema(manifest, { requireFullMetadata = false } = {}) {
  const errors = [];
  if (!isPlainObject(manifest)) {
    return { ok: false, errors: ['Manifest must be a JSON object'] };
  }
  if (requireFullMetadata && manifest.manifestSchemaVersion !== MANIFEST_SCHEMA_VERSION) {
    errors.push(`Missing or unsupported manifestSchemaVersion: ${String(manifest.manifestSchemaVersion)}`);
  } else if (manifest.manifestSchemaVersion !== undefined && manifest.manifestSchemaVersion !== MANIFEST_SCHEMA_VERSION) {
    errors.push(`Unsupported manifestSchemaVersion: ${String(manifest.manifestSchemaVersion)}`);
  }
  if (typeof manifest.gameVersion !== 'string' || !/^\d+\.\d+\.\d+$/.test(manifest.gameVersion)) {
    errors.push(`Invalid manifest gameVersion: ${String(manifest.gameVersion)}`);
  }
  if (requireFullMetadata && manifest.edition !== 'standalone-linux-x64') {
    errors.push(`Missing or unexpected manifest edition: ${String(manifest.edition)}`);
  } else if (manifest.edition !== undefined && manifest.edition !== 'standalone-linux-x64') {
    errors.push(`Unexpected manifest edition: ${String(manifest.edition)}`);
  }
  if (!Array.isArray(manifest.files) || manifest.files.length === 0) {
    errors.push('Manifest must contain a non-empty files array');
    return { ok: false, errors };
  }
  if (requireFullMetadata && manifest.fileCount !== manifest.files.length) {
    errors.push(`Manifest fileCount (${String(manifest.fileCount)}) does not match files.length (${manifest.files.length})`);
  } else if (manifest.fileCount !== undefined && manifest.fileCount !== manifest.files.length) {
    errors.push(`Manifest fileCount (${manifest.fileCount}) does not match files.length (${manifest.files.length})`);
  }

  const seen = new Set();
  let sumBytes = 0;
  for (const entry of manifest.files) {
    if (!isPlainObject(entry)) {
      errors.push('Manifest file entry must be an object');
      continue;
    }
    const rel = entry.path;
    if (typeof rel !== 'string' || !rel || rel.startsWith('/') || rel.includes('\\') || rel.includes('\0')
      || rel.split('/').some((seg) => seg === '' || seg === '.' || seg === '..')) {
      errors.push(`Unsafe manifest file path: ${String(rel)}`);
      continue;
    }
    if (seen.has(rel)) {
      errors.push(`Duplicate manifest file entry: ${rel}`);
      continue;
    }
    seen.add(rel);
    if (!Number.isSafeInteger(entry.bytes) || entry.bytes < 0) {
      errors.push(`Invalid byte length in manifest for ${rel}`);
    } else {
      sumBytes += entry.bytes;
    }
    if (typeof entry.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(entry.sha256)) {
      errors.push(`Invalid SHA-256 in manifest for ${rel}`);
    }
  }
  if (requireFullMetadata && manifest.totalBytes !== sumBytes) {
    errors.push(`Manifest totalBytes (${String(manifest.totalBytes)}) does not match summed bytes (${sumBytes})`);
  } else if (manifest.totalBytes !== undefined && manifest.totalBytes !== sumBytes) {
    errors.push(`Manifest totalBytes (${manifest.totalBytes}) does not match summed bytes (${sumBytes})`);
  }
  return { ok: errors.length === 0, errors };
}

function walkGameTreeFiles(rootDir) {
  const files = [];
  const symlinks = [];
  function visit(dir, prefix) {
    const entries = fs.readdirSync(dir);
    for (const name of entries) {
      const full = path.join(dir, name);
      const rel = prefix ? `${prefix}/${name}` : name;
      const st = fs.lstatSync(full);
      if (st.isSymbolicLink()) {
        symlinks.push(rel);
      } else if (st.isDirectory()) {
        visit(full, rel);
      } else if (st.isFile()) {
        files.push(rel);
      } else {
        symlinks.push(rel);
      }
    }
  }
  visit(rootDir, '');
  return { files, symlinks };
}

function verifyAssetManifest(gameRoot, manifest, { checkHashes = true, checkUnexpected = false, requireFullMetadata = false } = {}) {
  const schema = validateManifestSchema(manifest, { requireFullMetadata });
  const result = {
    ok: false,
    checked: 0,
    expectedCount: Array.isArray(manifest?.files) ? manifest.files.length : 0,
    schemaErrors: schema.errors,
    missing: [],
    escaped: [],
    sizeMismatches: [],
    hashMismatches: [],
    unexpectedFiles: [],
    versionMatch: false,
  };
  if (!schema.ok) {
    return result;
  }

  const resolvedRoot = path.resolve(gameRoot);
  const expectedSet = new Set();

  for (const entry of manifest.files) {
    result.checked += 1;
    const rel = entry.path;
    expectedSet.add(rel);
    const contained = resolveContainedFilePath(resolvedRoot, rel);
    if (!contained.ok) {
      if (contained.reason === 'missing') result.missing.push(rel);
      else result.escaped.push(rel);
      continue;
    }
    const { path: full, stat } = contained;
    if (stat.size !== entry.bytes) {
      result.sizeMismatches.push({ path: rel, expected: entry.bytes, actual: stat.size });
    }
    if (checkHashes) {
      const actual = crypto.createHash('sha256').update(fs.readFileSync(full)).digest('hex');
      if (actual !== entry.sha256) {
        result.hashMismatches.push({ path: rel, expected: entry.sha256, actual });
      }
    }
  }

  if (checkUnexpected) {
    try {
      const rootStat = fs.lstatSync(resolvedRoot);
      if (rootStat.isDirectory() && !rootStat.isSymbolicLink()) {
        const walked = walkGameTreeFiles(resolvedRoot);
        for (const sym of walked.symlinks) {
          if (!result.escaped.includes(sym)) result.escaped.push(sym);
        }
        for (const rel of walked.files) {
          if (!expectedSet.has(rel)) result.unexpectedFiles.push(rel);
        }
      }
    } catch {
      // Missing root already reported via missing/escaped entries.
    }
  }

  try {
    const indexCheck = resolveContainedFilePath(resolvedRoot, 'index.html');
    if (indexCheck.ok) {
      const html = fs.readFileSync(indexCheck.path, 'utf8');
      const ver = manifest.gameVersion;
      result.versionMatch = html.includes(`<title>Mini Drifters v${ver}</title>`)
        && html.includes(`<span class="release-version">v${ver}</span>`);
    }
  } catch {
    result.versionMatch = false;
  }

  result.ok = result.schemaErrors.length === 0
    && result.missing.length === 0
    && result.escaped.length === 0
    && result.sizeMismatches.length === 0
    && result.hashMismatches.length === 0
    && result.unexpectedFiles.length === 0
    && result.versionMatch;
  return result;
}

// --- Semantic save validators (aligned with canonical src/ storage modules) ---

function validPoints(v) {
  return v === null || (Number.isSafeInteger(v) && v >= 0);
}

function validLapTime(v) {
  return v === null || (typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= Number.MAX_SAFE_INTEGER);
}

function fnv1a(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

const GHOST_CHECKED_V1 = [
  'format', 'compatibility', 'trackId', 'handlingId', 'track', 'rules',
  'tickRate', 'sampleEvery', 'durationTicks', 'lapTime', 'kind', 'n',
];
const GHOST_CHECKED_V2 = [
  'format', 'compatibility', 'vehicleId', 'spinoutPolicy', 'trackId', 'handlingId', 'track', 'rules',
  'tickRate', 'sampleEvery', 'durationTicks', 'lapTime', 'kind', 'n',
];

function ghostEntryChecksum(entry) {
  const checked = entry.format === 2 ? GHOST_CHECKED_V2 : GHOST_CHECKED_V1;
  return fnv1a(`${checked.map((k) => String(entry[k])).join('|')}|${entry.dx.join(',')}|${entry.dy.join(',')}|${entry.dh.join(',')}`);
}

function validateAudioSave(parsed, errors) {
  const keys = Object.keys(parsed);
  if (keys.length === 0) {
    errors.push('mini-drifters-audio must contain at least one audio preference field');
    return;
  }
  const allowed = new Set(['station', 'musicVolume', 'effectsVolume']);
  for (const field of keys) {
    if (!allowed.has(field)) {
      errors.push(`mini-drifters-audio contains unknown field: ${field}`);
    }
  }
  if (Object.prototype.hasOwnProperty.call(parsed, 'station')) {
    if (typeof parsed.station !== 'string' || !VALID_STATIONS.has(parsed.station)) {
      errors.push(`mini-drifters-audio has invalid station: ${JSON.stringify(parsed.station)}`);
    }
  }
  for (const volField of ['musicVolume', 'effectsVolume']) {
    if (Object.prototype.hasOwnProperty.call(parsed, volField)) {
      const val = parsed[volField];
      if (typeof val !== 'number' || !Number.isFinite(val) || val < 0 || val > 100) {
        errors.push(`mini-drifters-audio has invalid ${volField}: ${JSON.stringify(val)}`);
      }
    }
  }
}

function validateGhostEntry(entry, trackId, handlingId, expectedVehicle, keyName, errors) {
  if (entry === null) return;
  if (!isPlainObject(entry)) {
    errors.push(`${keyName}[${trackId}][${handlingId}] must be a ghost entry object`);
    return;
  }
  const expectedFormat = expectedVehicle === 'muscle' ? 1 : 2;
  if (entry.vehicleId !== undefined) {
    if (typeof entry.vehicleId !== 'string' || entry.vehicleId !== expectedVehicle) {
      errors.push(`${keyName}[${trackId}][${handlingId}] has mismatched vehicleId`);
      return;
    }
  }
  if (entry.format !== expectedFormat || entry.compatibility !== 1) {
    errors.push(`${keyName}[${trackId}][${handlingId}] has invalid format or compatibility`);
    return;
  }
  if (expectedFormat === 2) {
    if (entry.vehicleId !== expectedVehicle || typeof entry.spinoutPolicy !== 'string' || !entry.spinoutPolicy) {
      errors.push(`${keyName}[${trackId}][${handlingId}] missing valid vehicleId or spinoutPolicy`);
      return;
    }
  }
  if (entry.trackId !== trackId || entry.handlingId !== handlingId) {
    errors.push(`${keyName}[${trackId}][${handlingId}] trackId/handlingId mismatch`);
    return;
  }
  if (typeof entry.track !== 'string' || !entry.track || typeof entry.rules !== 'string' || !entry.rules) {
    errors.push(`${keyName}[${trackId}][${handlingId}] missing track or rules fingerprint`);
    return;
  }
  if (!Number.isSafeInteger(entry.tickRate) || entry.tickRate !== 120 || !Number.isSafeInteger(entry.sampleEvery) || entry.sampleEvery !== 4) {
    errors.push(`${keyName}[${trackId}][${handlingId}] has invalid clock metadata`);
    return;
  }
  if (entry.kind !== 'best' && entry.kind !== 'reference') {
    errors.push(`${keyName}[${trackId}][${handlingId}] has invalid kind`);
    return;
  }
  const maxSavedTicks = 5 * 60 * 120;
  const maxSamples = Math.floor((maxSavedTicks - 1) / 4) + 2;
  const { durationTicks: duration, n, sampleEvery } = entry;
  if (!Number.isSafeInteger(duration) || duration < 1 || duration > maxSavedTicks) {
    errors.push(`${keyName}[${trackId}][${handlingId}] has invalid durationTicks`);
    return;
  }
  if (!Number.isSafeInteger(n) || n < 2 || n > maxSamples || n !== Math.floor((duration - 1) / sampleEvery) + 2) {
    errors.push(`${keyName}[${trackId}][${handlingId}] has invalid sample count`);
    return;
  }
  if (typeof entry.lapTime !== 'number' || !Number.isFinite(entry.lapTime)
    || Math.abs(entry.lapTime - duration / entry.tickRate) > 1e-6) {
    errors.push(`${keyName}[${trackId}][${handlingId}] has invalid lapTime`);
    return;
  }
  for (const col of ['dx', 'dy', 'dh']) {
    const arr = entry[col];
    if (!Array.isArray(arr) || arr.length !== n) {
      errors.push(`${keyName}[${trackId}][${handlingId}] has invalid ${col} array`);
      return;
    }
    for (let i = 0; i < n; i += 1) {
      if (!Number.isSafeInteger(arr[i])) {
        errors.push(`${keyName}[${trackId}][${handlingId}] has non-integer ${col} delta`);
        return;
      }
    }
  }
  if (typeof entry.checksum !== 'string' || entry.checksum !== ghostEntryChecksum(entry)) {
    errors.push(`${keyName}[${trackId}][${handlingId}] failed ghost checksum validation`);
    return;
  }
  if (JSON.stringify(entry).length > MAX_GHOST_ENTRY_CHARS) {
    errors.push(`${keyName}[${trackId}][${handlingId}] exceeds maximum ghost entry size`);
    return;
  }
  let x = 0;
  let y = 0;
  let h = 0;
  let prevX = 0;
  let prevY = 0;
  let prevTick = 0;
  for (let i = 0; i < n; i += 1) {
    x += entry.dx[i] / 100;
    y += entry.dy[i] / 100;
    h += entry.dh[i] / 1000;
    const tick = i === n - 1 ? duration : i * sampleEvery;
    if (Math.abs(x) > 5000 || Math.abs(y) > 5000 || Math.abs(h) > 10000) {
      errors.push(`${keyName}[${trackId}][${handlingId}] ghost sample out of world bounds`);
      return;
    }
    if (i > 0) {
      const dt = (tick - prevTick) / entry.tickRate;
      if (Math.hypot(x - prevX, y - prevY) / dt > 120) {
        errors.push(`${keyName}[${trackId}][${handlingId}] ghost sample exceeds maximum speed`);
        return;
      }
    }
    prevX = x;
    prevY = y;
    prevTick = tick;
  }
}

function validateGhostStoreSave(keyName, rawString, parsed, errors) {
  if (rawString.length > MAX_GHOST_STORE_CHARS) {
    errors.push(`${keyName} exceeds maximum ghost store size (${MAX_GHOST_STORE_CHARS} chars)`);
    return;
  }
  if (parsed.version !== 1 || !isPlainObject(parsed.ghosts)) {
    errors.push(`${keyName} must have version 1 and a "ghosts" object`);
    return;
  }
  const expectedVehicle = GHOST_KEY_VEHICLES[keyName];
  for (const [trackId, modes] of Object.entries(parsed.ghosts)) {
    if (!isPlainObject(modes)) {
      errors.push(`${keyName}.ghosts[${trackId}] must be an object`);
      continue;
    }
    for (const [handlingId, entry] of Object.entries(modes)) {
      validateGhostEntry(entry, trackId, handlingId, expectedVehicle, keyName, errors);
    }
  }
}

function validateV3TracksNode(tracks, keyLabel, errors) {
  if (!isPlainObject(tracks)) {
    errors.push(`${keyLabel}.tracks must be an object`);
    return;
  }
  for (const [trackId, modes] of Object.entries(tracks)) {
    if (!isPlainObject(modes)) {
      errors.push(`${keyLabel}.tracks[${trackId}] must be an object`);
      continue;
    }
    for (const [handlingId, entry] of Object.entries(modes)) {
      if (!isPlainObject(entry)) {
        errors.push(`${keyLabel}.tracks[${trackId}][${handlingId}] must be an object`);
        continue;
      }
      if (entry.fastestLap !== undefined && !validLapTime(entry.fastestLap)) {
        errors.push(`${keyLabel}.tracks[${trackId}][${handlingId}].fastestLap is invalid`);
      }
      if (entry.score !== undefined && !validPoints(entry.score)) {
        errors.push(`${keyLabel}.tracks[${trackId}][${handlingId}].score is invalid`);
      }
      if (entry.bestCombo !== undefined && !validPoints(entry.bestCombo)) {
        errors.push(`${keyLabel}.tracks[${trackId}][${handlingId}].bestCombo is invalid`);
      }
      if (entry.scoring !== undefined) {
        if (!isPlainObject(entry.scoring)) {
          errors.push(`${keyLabel}.tracks[${trackId}][${handlingId}].scoring must be an object`);
        } else {
          for (const [sv, scored] of Object.entries(entry.scoring)) {
            if (!isPlainObject(scored)) {
              errors.push(`${keyLabel}.tracks[${trackId}][${handlingId}].scoring[${sv}] must be an object`);
              continue;
            }
            if (scored.score !== undefined && !validPoints(scored.score)) {
              errors.push(`${keyLabel}.tracks[${trackId}][${handlingId}].scoring[${sv}].score is invalid`);
            }
            if (scored.bestCombo !== undefined && !validPoints(scored.bestCombo)) {
              errors.push(`${keyLabel}.tracks[${trackId}][${handlingId}].scoring[${sv}].bestCombo is invalid`);
            }
          }
        }
      }
    }
  }
}

function validateRecordsSave(keyName, parsed, errors) {
  if (keyName === 'mini-drifters-records') {
    if (parsed.version !== 1 || !isPlainObject(parsed.tracks)) {
      errors.push(`${keyName} must have version 1 and a "tracks" object`);
      return;
    }
    for (const [trackId, entry] of Object.entries(parsed.tracks)) {
      if (!isPlainObject(entry)) {
        errors.push(`${keyName}.tracks[${trackId}] must be an object`);
        continue;
      }
      if (entry.score !== undefined && !validPoints(entry.score)) errors.push(`${keyName}.tracks[${trackId}].score is invalid`);
      if (entry.bestCombo !== undefined && !validPoints(entry.bestCombo)) errors.push(`${keyName}.tracks[${trackId}].bestCombo is invalid`);
      if (entry.fastestLap !== undefined && !validLapTime(entry.fastestLap)) errors.push(`${keyName}.tracks[${trackId}].fastestLap is invalid`);
    }
    return;
  }
  if (keyName === 'mini-drifters-records-v2') {
    if (parsed.version !== 2 || !isPlainObject(parsed.tracks)) {
      errors.push(`${keyName} must have version 2 and a "tracks" object`);
      return;
    }
    for (const [trackId, modes] of Object.entries(parsed.tracks)) {
      if (!isPlainObject(modes)) {
        errors.push(`${keyName}.tracks[${trackId}] must be an object`);
        continue;
      }
      for (const [handlingId, entry] of Object.entries(modes)) {
        if (!isPlainObject(entry)) {
          errors.push(`${keyName}.tracks[${trackId}][${handlingId}] must be an object`);
          continue;
        }
        if (entry.score !== undefined && !validPoints(entry.score)) errors.push(`${keyName}.tracks[${trackId}][${handlingId}].score is invalid`);
        if (entry.bestCombo !== undefined && !validPoints(entry.bestCombo)) errors.push(`${keyName}.tracks[${trackId}][${handlingId}].bestCombo is invalid`);
        if (entry.fastestLap !== undefined && !validLapTime(entry.fastestLap)) errors.push(`${keyName}.tracks[${trackId}][${handlingId}].fastestLap is invalid`);
      }
    }
    return;
  }
  if (keyName === 'mini-drifters-records-v3') {
    if (parsed.version !== 3 || !isPlainObject(parsed.tracks)) {
      errors.push(`${keyName} must have version 3 and a "tracks" object`);
      return;
    }
    validateV3TracksNode(parsed.tracks, keyName, errors);
    return;
  }
  if (keyName === 'mini-drifters-vehicle-records-v1') {
    if (parsed.version !== 1 || !isPlainObject(parsed.vehicles)) {
      errors.push(`${keyName} must have version 1 and a "vehicles" object`);
      return;
    }
    for (const [vid, bucket] of Object.entries(parsed.vehicles)) {
      if (!isPlainObject(bucket) || !isPlainObject(bucket.tracks)) {
        errors.push(`${keyName}.vehicles[${vid}] must contain a "tracks" object`);
        continue;
      }
      validateV3TracksNode(bucket.tracks, `${keyName}.vehicles[${vid}]`, errors);
    }
  }
}

function validateGymkhanaChallengesNode(challenges, label, errors) {
  if (!isPlainObject(challenges)) {
    errors.push(`${label}.challenges must be an object`);
    return;
  }
  for (const [cid, modes] of Object.entries(challenges)) {
    if (!isPlainObject(modes)) {
      errors.push(`${label}.challenges[${cid}] must be an object`);
      continue;
    }
    for (const [hid, rulesMap] of Object.entries(modes)) {
      if (!isPlainObject(rulesMap)) {
        errors.push(`${label}.challenges[${cid}][${hid}] must be an object`);
        continue;
      }
      for (const [rid, entry] of Object.entries(rulesMap)) {
        if (!isPlainObject(entry)) {
          errors.push(`${label}.challenges[${cid}][${hid}][${rid}] must be an object`);
          continue;
        }
        if (entry.best !== undefined && entry.best !== null) {
          const ok = VALID_GYMKHANA_TIME_IDS.has(cid)
            ? validLapTime(entry.best)
            : VALID_GYMKHANA_SCORE_IDS.has(cid)
              ? validPoints(entry.best)
              : (typeof entry.best === 'number' && Number.isFinite(entry.best) && entry.best >= 0);
          if (!ok) errors.push(`${label}.challenges[${cid}][${hid}][${rid}].best is invalid`);
        }
      }
    }
  }
}

function validateGymkhanaSave(keyName, parsed, errors) {
  if (keyName === 'mini-drifters-gymkhana-v1') {
    if (parsed.version !== 1 || !isPlainObject(parsed.challenges)) {
      errors.push(`${keyName} must have version 1 and a "challenges" object`);
      return;
    }
    validateGymkhanaChallengesNode(parsed.challenges, keyName, errors);
    return;
  }
  if (parsed.version !== 1 || !isPlainObject(parsed.vehicles)) {
    errors.push(`${keyName} must have version 1 and a "vehicles" object`);
    return;
  }
  for (const [vid, bucket] of Object.entries(parsed.vehicles)) {
    if (!isPlainObject(bucket) || !isPlainObject(bucket.challenges)) {
      errors.push(`${keyName}.vehicles[${vid}] must contain a "challenges" object`);
      continue;
    }
    validateGymkhanaChallengesNode(bucket.challenges, `${keyName}.vehicles[${vid}]`, errors);
  }
}

function validateGetawayMissionsNode(missions, label, errors) {
  if (!isPlainObject(missions)) {
    errors.push(`${label}.missions must be an object`);
    return;
  }
  for (const [mid, envs] of Object.entries(missions)) {
    if (!isPlainObject(envs)) {
      errors.push(`${label}.missions[${mid}] must be an object`);
      continue;
    }
    for (const [eid, modes] of Object.entries(envs)) {
      if (!isPlainObject(modes)) {
        errors.push(`${label}.missions[${mid}][${eid}] must be an object`);
        continue;
      }
      for (const [hid, rulesMap] of Object.entries(modes)) {
        if (!isPlainObject(rulesMap)) {
          errors.push(`${label}.missions[${mid}][${eid}][${hid}] must be an object`);
          continue;
        }
        for (const [rid, entry] of Object.entries(rulesMap)) {
          if (!isPlainObject(entry)) {
            errors.push(`${label}.missions[${mid}][${eid}][${hid}][${rid}] must be an object`);
            continue;
          }
          if (entry.best !== undefined && entry.best !== null) {
            if (!Number.isSafeInteger(entry.best) || entry.best < 0 || entry.best > MAX_SHOWMANSHIP) {
              errors.push(`${label}.missions[${mid}][${eid}][${hid}][${rid}].best is invalid`);
            }
          }
        }
      }
    }
  }
}

function validateGetawaySave(keyName, parsed, errors) {
  if (keyName === 'mini-drifters-getaway-v1') {
    if (parsed.version !== 1 || !isPlainObject(parsed.missions)) {
      errors.push(`${keyName} must have version 1 and a "missions" object`);
      return;
    }
    validateGetawayMissionsNode(parsed.missions, keyName, errors);
    return;
  }
  if (parsed.version !== 1 || !isPlainObject(parsed.vehicles)) {
    errors.push(`${keyName} must have version 1 and a "vehicles" object`);
    return;
  }
  for (const [vid, bucket] of Object.entries(parsed.vehicles)) {
    if (!isPlainObject(bucket) || !isPlainObject(bucket.missions)) {
      errors.push(`${keyName}.vehicles[${vid}] must contain a "missions" object`);
      continue;
    }
    validateGetawayMissionsNode(bucket.missions, `${keyName}.vehicles[${vid}]`, errors);
  }
}

function validateDriverEnvsNode(envs, label, errors) {
  if (!isPlainObject(envs)) {
    errors.push(`${label}.environments must be an object`);
    return;
  }
  for (const [eid, modes] of Object.entries(envs)) {
    if (!isPlainObject(modes)) {
      errors.push(`${label}.environments[${eid}] must be an object`);
      continue;
    }
    for (const [hid, counts] of Object.entries(modes)) {
      if (!isPlainObject(counts)) {
        errors.push(`${label}.environments[${eid}][${hid}] must be an object`);
        continue;
      }
      for (const [oid, val] of Object.entries(counts)) {
        if (VALID_DRIVER_OUTCOMES.has(oid) || typeof val === 'number') {
          if (!Number.isSafeInteger(val) || val < 0 || val > MAX_DRIVER_COUNT) {
            errors.push(`${label}.environments[${eid}][${hid}][${oid}] count is invalid`);
          }
        }
      }
    }
  }
}

function validateGetawayDriverSave(keyName, parsed, errors) {
  if (keyName === 'mini-drifters-getaway-driver-v1') {
    if (parsed.version !== 1 || !isPlainObject(parsed.environments)) {
      errors.push(`${keyName} must have version 1 and an "environments" object`);
      return;
    }
    validateDriverEnvsNode(parsed.environments, keyName, errors);
    return;
  }
  if (parsed.version !== 1 || !isPlainObject(parsed.vehicles)) {
    errors.push(`${keyName} must have version 1 and a "vehicles" object`);
    return;
  }
  for (const [vid, bucket] of Object.entries(parsed.vehicles)) {
    if (!isPlainObject(bucket) || !isPlainObject(bucket.environments)) {
      errors.push(`${keyName}.vehicles[${vid}] must contain an "environments" object`);
      continue;
    }
    validateDriverEnvsNode(bucket.environments, `${keyName}.vehicles[${vid}]`, errors);
  }
}

function tourCodeForSeed(seed) {
  return (seed >>> 0).toString(36).toUpperCase().padStart(7, '0');
}

function tourTrophyForPlace(n) {
  return ['gold', 'silver', 'bronze'][n - 1] ?? null;
}

function validTourCount(n) {
  return Number.isSafeInteger(n) && n >= 0;
}

function validTourPlace(n) {
  return validTourCount(n) && n >= 1 && n <= TOUR_SERIES_POINTS.length;
}

function validTourIdentity(t, expectedVehicle) {
  const vOk = expectedVehicle === 'muscle'
    ? (t.vehicleId === undefined || t.vehicleId === 'muscle')
    : t.vehicleId === expectedVehicle;
  return vOk
    && t.rules === TOUR_RULES_ID
    && validTourCount(t.seed) && t.seed <= 0xffffffff
    && t.code === tourCodeForSeed(t.seed)
    && Object.prototype.hasOwnProperty.call(TOUR_LENGTH_SPECS, t.length)
    && TOUR_FIELDS.has(t.field)
    && VALID_HANDLINGS.has(t.handling);
}

function validTourRound(r) {
  return isPlainObject(r)
    && VALID_TRACKS.has(r.trackId)
    && validTourCount(r.score)
    && validTourPlace(r.position)
    && validTourCount(r.points)
    && typeof r.joker === 'boolean'
    && typeof r.dnf === 'boolean'
    && (!r.dnf || (r.score === 0 && r.position === TOUR_SERIES_POINTS.length && r.points === 0 && !r.joker));
}

function validTourRun(r) {
  const nonneg = (n) => typeof n === 'number' && Number.isFinite(n) && n >= 0;
  return r === null || (
    isPlainObject(r)
    && (r.bestLap === null || nonneg(r.bestLap))
    && nonneg(r.bestCombo)
    && validTourCount(r.spinouts)
    && validTourCount(r.voidedLaps)
    && validTourCount(r.forfeited)
  );
}

function validTourMarks(marks) {
  if (!Array.isArray(marks) || marks.length !== TOUR_RIVALS.length) return false;
  const ids = new Set();
  for (let i = 0; i < marks.length; i += 1) {
    const m = marks[i];
    if (!isPlainObject(m) || !validTourCount(m.score)) return false;
    if (!TOUR_RIVALS.some((rv) => rv.id === m.id && rv.name === m.name)) return false;
    ids.add(m.id);
    if (i > 0 && marks[i - 1].score < m.score) return false;
  }
  return ids.size === TOUR_RIVALS.length;
}

function validTourActive(t, expectedVehicle) {
  if (!isPlainObject(t) || !validTourIdentity(t, expectedVehicle) || t.status !== 'active') return false;
  const spec = TOUR_LENGTH_SPECS[t.length];
  if (!Array.isArray(t.lineup) || t.lineup.length !== spec.rounds) return false;
  if (!t.lineup.every((id) => VALID_TRACKS.has(id)) || new Set(t.lineup).size !== t.lineup.length) return false;
  if (!Array.isArray(t.marks) || t.marks.length !== t.lineup.length || !t.marks.every(validTourMarks)) return false;
  if (!validTourCount(t.round) || t.round >= t.lineup.length) return false;
  if (!Array.isArray(t.results) || t.results.length !== t.round) return false;
  if (!validTourCount(t.restartsLeft) || t.restartsLeft > spec.restarts) return false;
  if (typeof t.finalDouble !== 'boolean') return false;
  if (t.attempt !== undefined && (typeof t.attempt !== 'string' || !t.attempt.length)) return false;
  if (t.driving !== undefined && t.driving !== null && t.driving !== t.round) return false;
  if (t.jokerRound !== null && (!validTourCount(t.jokerRound) || t.jokerRound >= t.round || !t.results[t.jokerRound]?.joker)) return false;

  for (let i = 0; i < t.results.length; i += 1) {
    const r = t.results[i];
    if (!validTourRound(r) || r.trackId !== t.lineup[i] || !validTourRun(r.run) || (r.dnf && r.run !== null)) return false;
    const roundMult = t.finalDouble && i === t.lineup.length - 1 ? 2 : 1;
    if (r.joker !== (t.jokerRound === i) || (r.joker && roundMult !== 1)) return false;
    const above = t.marks[i].filter((m) => m.score >= r.score).length;
    const expectedPos = r.dnf ? TOUR_RIVALS.length + 1 : above + 1;
    const expectedBase = r.dnf ? 0 : TOUR_SERIES_POINTS[expectedPos - 1];
    const expectedPts = expectedBase * (r.joker ? 2 : 1) * roundMult;
    if (r.position !== expectedPos || r.basePoints !== expectedBase || r.points !== expectedPts) return false;
  }
  return true;
}

function validTourHistory(entry, expectedVehicle) {
  if (!isPlainObject(entry) || !validTourIdentity(entry, expectedVehicle) || !Array.isArray(entry.rounds)) return false;
  const expectedLen = TOUR_LENGTH_SPECS[entry.length].rounds;
  const complete = entry.status === 'complete';
  if (complete ? entry.rounds.length !== expectedLen : entry.status !== 'retired' || entry.rounds.length >= expectedLen) {
    return false;
  }
  if (new Set(entry.rounds.map((r) => r.trackId)).size !== entry.rounds.length) return false;
  if (entry.rounds.filter((r) => r.joker).length > 1) return false;
  for (let i = 0; i < entry.rounds.length; i += 1) {
    const r = entry.rounds[i];
    if (!validTourRound(r)) return false;
    const expected = (r.dnf ? 0 : TOUR_SERIES_POINTS[r.position - 1]) * (r.joker ? 2 : 1);
    if (r.points !== expected && !(i === expectedLen - 1 && !r.joker && r.points === expected * 2)) return false;
  }
  if (!complete) return entry.outcome === null;
  const o = entry.outcome;
  return isPlainObject(o)
    && validTourPlace(o.place)
    && o.trophy === tourTrophyForPlace(o.place)
    && o.champion === (o.place === 1)
    && o.sweep === entry.rounds.every((r) => r.position === 1)
    && o.points === entry.rounds.reduce((sum, r) => sum + r.points, 0);
}

function validTourBest(key, best, expectedVehicle) {
  const parts = key.split('|');
  const expectedParts = expectedVehicle === 'muscle' ? 3 : 4;
  if (parts.length !== expectedParts) return false;
  const [length, field, handling, vehicleId] = parts;
  const vehicleOk = expectedVehicle === 'muscle' ? vehicleId === undefined : vehicleId === expectedVehicle;
  if (!vehicleOk || !Object.prototype.hasOwnProperty.call(TOUR_LENGTH_SPECS, length) || !TOUR_FIELDS.has(field) || !VALID_HANDLINGS.has(handling)) {
    return false;
  }
  return isPlainObject(best)
    && validTourCount(best.finished) && best.finished > 0
    && validTourCount(best.champion) && validTourCount(best.podium) && validTourCount(best.sweeps)
    && best.sweeps <= best.champion && best.champion <= best.podium && best.podium <= best.finished
    && validTourPlace(best.bestPlace) && best.bestTrophy === tourTrophyForPlace(best.bestPlace)
    && (best.champion > 0) === (best.bestPlace === 1)
    && (best.podium > 0) === (best.bestTrophy !== null)
    && validTourCount(best.bestPoints)
    && best.bestPoints <= TOUR_SERIES_POINTS[0] * (TOUR_LENGTH_SPECS[length].rounds + 2);
}

function validateTourStoreSave(keyName, parsed, errors) {
  const expectedVehicle = TOUR_KEY_VEHICLES[keyName];
  if (parsed.version !== 1) {
    errors.push(`${keyName} must have version 1`);
    return;
  }
  const topVehicleBad = expectedVehicle === 'muscle'
    ? (parsed.vehicleId !== undefined && parsed.vehicleId !== 'muscle')
    : parsed.vehicleId !== expectedVehicle;
  if (topVehicleBad) {
    errors.push(`${keyName} has invalid top-level vehicleId`);
  }
  if (parsed.active !== null && !validTourActive(parsed.active, expectedVehicle)) {
    errors.push(`${keyName}.active is invalid`);
  }
  if (!Array.isArray(parsed.history) || parsed.history.length > TOUR_HISTORY_LIMIT) {
    errors.push(`${keyName}.history must be an array of at most ${TOUR_HISTORY_LIMIT} entries`);
  } else {
    for (let i = 0; i < parsed.history.length; i += 1) {
      if (!validTourHistory(parsed.history[i], expectedVehicle)) {
        errors.push(`${keyName}.history[${i}] is invalid`);
      }
    }
  }
  if (!isPlainObject(parsed.bests)) {
    errors.push(`${keyName}.bests must be an object`);
  } else {
    for (const [bk, bv] of Object.entries(parsed.bests)) {
      if (!validTourBest(bk, bv, expectedVehicle)) {
        errors.push(`${keyName}.bests[${bk}] is invalid`);
      }
    }
    if (Array.isArray(parsed.history)) {
      const complete = parsed.history.filter((e) => isPlainObject(e) && e.status === 'complete' && isPlainObject(e.outcome));
      const keyOf = (e) => (expectedVehicle === 'muscle'
        ? `${e.length}|${e.field}|${e.handling}`
        : `${e.length}|${e.field}|${e.handling}|${expectedVehicle}`);
      for (const bk of new Set(complete.map(keyOf))) {
        const group = complete.filter((e) => keyOf(e) === bk);
        const best = parsed.bests[bk];
        const covers = isPlainObject(best)
          && best.finished >= group.length
          && best.champion >= group.filter((e) => e.outcome.champion).length
          && best.podium >= group.filter((e) => e.outcome.trophy).length
          && best.sweeps >= group.filter((e) => e.outcome.sweep).length
          && group.every(({ outcome }) => best.bestPlace <= outcome.place && best.bestPoints >= outcome.points);
        if (!covers) {
          errors.push(`${keyName}.bests[${bk}] is inconsistent with completed history`);
        }
      }
    }
  }
}

function validateStructuredSaveValue(keyName, rawString, errors) {
  let parsed;
  try {
    parsed = parseJsonStrict(rawString);
  } catch (err) {
    errors.push(`Structured save key ${keyName} contains invalid JSON (${err.message})`);
    return;
  }
  if (!isPlainObject(parsed)) {
    errors.push(`Structured save key ${keyName} must contain a JSON object`);
    return;
  }
  if (keyName === 'mini-drifters-audio') {
    validateAudioSave(parsed, errors);
  } else if (Object.prototype.hasOwnProperty.call(GHOST_KEY_VEHICLES, keyName)) {
    validateGhostStoreSave(keyName, rawString, parsed, errors);
  } else if (
    keyName === 'mini-drifters-records'
    || keyName === 'mini-drifters-records-v2'
    || keyName === 'mini-drifters-records-v3'
    || keyName === 'mini-drifters-vehicle-records-v1'
  ) {
    validateRecordsSave(keyName, parsed, errors);
  } else if (keyName === 'mini-drifters-gymkhana-v1' || keyName === 'mini-drifters-vehicle-gymkhana-v1') {
    validateGymkhanaSave(keyName, parsed, errors);
  } else if (keyName === 'mini-drifters-getaway-v1' || keyName === 'mini-drifters-vehicle-getaway-v1') {
    validateGetawaySave(keyName, parsed, errors);
  } else if (keyName === 'mini-drifters-getaway-driver-v1' || keyName === 'mini-drifters-vehicle-getaway-driver-v1') {
    validateGetawayDriverSave(keyName, parsed, errors);
  } else if (Object.prototype.hasOwnProperty.call(TOUR_KEY_VEHICLES, keyName)) {
    validateTourStoreSave(keyName, parsed, errors);
  }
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

function parseSaveBundleJson(rawText) {
  return parseJsonStrict(rawText);
}

function validateSaveBundle(bundle) {
  const errors = [];
  if (!isPlainObject(bundle)) {
    return { ok: false, errors: ['Save bundle must be a JSON object'] };
  }
  if (bundle.format !== SAVE_BUNDLE_FORMAT) {
    errors.push(`Unsupported save bundle format: ${String(bundle.format)} (expected ${SAVE_BUNDLE_FORMAT})`);
  }
  if (!isPlainObject(bundle.keys)) {
    errors.push('Save bundle must contain a "keys" object');
    return { ok: false, errors };
  }

  let totalValueBytes = 0;
  for (const k of Object.keys(bundle.keys)) {
    if (FORBIDDEN_KEYS.has(k)) {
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
      validateStructuredSaveValue(k, v, errors);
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
 * Applies validated save writes to a Web Storage interface with synchronous
 * compensating rollback on any write failure (such as QuotaExceededError).
 * Reclaims space from newly inserted keys before restoring overwritten keys,
 * and verifies that either every write succeeded or the pre-import snapshot
 * was restored byte-for-byte.
 */
function applyTransactionalStorageWrites(storage, writes) {
  const entries = Object.entries(writes);
  const preImage = {};
  for (const [k] of entries) {
    preImage[k] = storage.getItem(k);
  }
  const applied = [];
  try {
    for (const [k, v] of entries) {
      storage.setItem(k, v);
      applied.push(k);
    }
    for (const [k, v] of entries) {
      if (storage.getItem(k) !== v) {
        throw new Error(`Post-write verification mismatch for key ${k}`);
      }
    }
    return { ok: true, written: entries.length, rolledBack: false, verified: true };
  } catch (err) {
    const rollbackErrors = [];
    // Phase 1: remove newly created keys first to free maximum storage quota headroom.
    for (let i = applied.length - 1; i >= 0; i -= 1) {
      const k = applied[i];
      if (preImage[k] === null) {
        try {
          storage.removeItem(k);
        } catch (rbErr) {
          rollbackErrors.push(`${k}: ${rbErr?.message || String(rbErr)}`);
        }
      }
    }
    // Phase 2: restore previously existing keys to their exact pre-import values.
    for (let i = applied.length - 1; i >= 0; i -= 1) {
      const k = applied[i];
      if (preImage[k] !== null) {
        try {
          storage.setItem(k, preImage[k]);
        } catch (rbErr) {
          rollbackErrors.push(`${k}: ${rbErr?.message || String(rbErr)}`);
        }
      }
    }
    let verified = rollbackErrors.length === 0;
    if (verified) {
      for (const [k] of entries) {
        if (storage.getItem(k) !== preImage[k]) {
          verified = false;
          rollbackErrors.push(`${k}: post-rollback verification mismatch`);
        }
      }
    }
    return {
      ok: false,
      written: 0,
      errorName: err?.name || 'Error',
      errorMessage: err?.message || String(err),
      failedKey: entries[applied.length]?.[0] || null,
      rolledBack: true,
      verified,
      rollbackErrors,
    };
  }
}

function validateSaveImportJournal(journal) {
  const errors = [];
  if (!isPlainObject(journal)) {
    return { ok: false, errors: ['Save import recovery journal must be a plain JSON object'] };
  }
  for (const topKey of Object.keys(journal)) {
    if (!ALLOWED_JOURNAL_TOP_KEYS.has(topKey)) {
      errors.push(`Unexpected save journal property: ${topKey}`);
    }
  }
  if (journal.format !== SAVE_JOURNAL_FORMAT) {
    errors.push(`Unsupported save journal format: ${String(journal.format)} (expected ${SAVE_JOURNAL_FORMAT})`);
  }
  if (Object.prototype.hasOwnProperty.call(journal, 'startedAt')) {
    if (typeof journal.startedAt !== 'string' || journal.startedAt.trim().length === 0) {
      errors.push('Save journal "startedAt" must be a non-empty string');
    }
  }
  if (!isPlainObject(journal.preImage)) {
    errors.push('Save journal "preImage" must be a plain object');
    return { ok: false, errors };
  }

  const preKeys = Object.keys(journal.preImage);
  if (preKeys.length === 0) {
    errors.push('Save journal "preImage" must contain at least one key');
    return { ok: false, errors };
  }

  if (Object.prototype.hasOwnProperty.call(journal, 'keys')) {
    if (!Array.isArray(journal.keys) || journal.keys.length === 0) {
      errors.push('Save journal "keys" must be a non-empty array when present');
    } else {
      const seenKeys = new Set();
      for (const k of journal.keys) {
        if (typeof k !== 'string' || FORBIDDEN_KEYS.has(k) || !SAVE_KEY_SET.has(k)) {
          errors.push(`Invalid save journal key entry: ${String(k)}`);
        } else if (seenKeys.has(k)) {
          errors.push(`Duplicate save journal key entry: ${k}`);
        } else {
          seenKeys.add(k);
        }
      }
      if (seenKeys.size !== preKeys.length || preKeys.some((k) => !seenKeys.has(k))) {
        errors.push('Save journal "keys" must exactly match the keys in "preImage"');
      }
    }
  }

  let totalValueBytes = 0;
  for (const k of preKeys) {
    if (FORBIDDEN_KEYS.has(k) || !SAVE_KEY_SET.has(k)) {
      errors.push(`Disallowed save journal key: ${k}`);
      continue;
    }
    const v = journal.preImage[k];
    if (v === null) continue;
    if (typeof v !== 'string') {
      errors.push(`Save journal preImage value for ${k} must be a string or null`);
      continue;
    }
    const valueBytes = Buffer.byteLength(v, 'utf8');
    totalValueBytes += valueBytes;
    if (valueBytes > MAX_SAVE_VALUE_BYTES) {
      errors.push(`Save journal value for ${k} exceeds maximum size (${MAX_SAVE_VALUE_BYTES} bytes)`);
      continue;
    }
    if (Object.prototype.hasOwnProperty.call(SCALAR_SAVE_KEYS, k)) {
      if (!SCALAR_SAVE_KEYS[k].includes(v)) {
        errors.push(`Invalid save journal value for ${k}: ${JSON.stringify(v)}`);
      }
    } else {
      validateStructuredSaveValue(k, v, errors);
    }
  }
  if (totalValueBytes > MAX_SAVE_BUNDLE_BYTES) {
    errors.push(`Total save journal payload exceeds maximum size (${MAX_SAVE_BUNDLE_BYTES} bytes)`);
  }
  return { ok: errors.length === 0, errors };
}

function restoreStorageFromPreImage(storage, preImage) {
  if (!preImage || typeof preImage !== 'object' || Array.isArray(preImage)) {
    return { ok: false, errors: ['preImage must be a plain object'] };
  }
  const entries = Object.entries(preImage);
  if (entries.length === 0) {
    return { ok: false, errors: ['preImage must not be empty'] };
  }
  const errors = [];
  for (const [k, v] of entries) {
    if (v !== null && typeof v !== 'string') {
      errors.push(`${k}: invalid preImage value type (${typeof v})`);
    }
  }
  if (errors.length > 0) {
    return { ok: false, errors };
  }
  for (const [k, v] of entries) {
    if (v === null) {
      try {
        storage.removeItem(k);
      } catch (err) {
        errors.push(`${k}: ${err?.message || String(err)}`);
      }
    }
  }
  for (const [k, v] of entries) {
    if (typeof v === 'string') {
      try {
        storage.setItem(k, v);
      } catch (err) {
        errors.push(`${k}: ${err?.message || String(err)}`);
      }
    }
  }
  for (const [k, v] of entries) {
    if (storage.getItem(k) !== v) {
      errors.push(`${k}: verification mismatch after journal restore`);
    }
  }
  return { ok: errors.length === 0, errors };
}

/**
 * Validates archive member paths, types, uniqueness, symlink containment, and
 * required executables/files extracted from a Linux tar.gz release candidate.
 */
function validateTarEntries(entries, expectedRoot, launcher = APP_HOST) {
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
    const cleanName = rawName.endsWith('/') ? rawName.slice(0, -1) : rawName;
    const parts = cleanName.split('/');
    if (parts.some((p) => p === '' || p === '.' || p === '..')) {
      errors.push(`Path traversal or empty segment in archive: ${rawName}`);
      continue;
    }
    if (cleanName !== expectedRoot && !cleanName.startsWith(expectedPrefix)) {
      errors.push(`Entry outside expected root "${expectedRoot}": ${rawName}`);
      continue;
    }
    if (byName.has(cleanName)) {
      errors.push(`Duplicate archive member: ${cleanName}`);
      continue;
    }
    const kind = entry.type;
    if (kind === 'hardlink') {
      errors.push(`Hard link is not allowed in archive: ${cleanName}`);
      continue;
    }
    if (kind !== 'file' && kind !== 'dir' && kind !== 'symlink') {
      errors.push(`Unsupported special archive member type (${String(kind)}): ${cleanName}`);
      continue;
    }
    if (kind === 'symlink') {
      const target = String(entry.linkname ?? '');
      if (!target || target.startsWith('/') || target.includes('\0')) {
        errors.push(`Unsafe symlink target for ${rawName}: ${target}`);
        continue;
      }
      const resolvedLink = path.posix.normalize(path.posix.join(path.posix.dirname(cleanName), target));
      if (resolvedLink !== expectedRoot && !resolvedLink.startsWith(expectedPrefix)) {
        errors.push(`Symlink escapes archive root: ${rawName} -> ${target}`);
        continue;
      }
    }
    byName.set(cleanName, entry);
  }

  const requiredExecutables = [
    `${expectedRoot}/${launcher}`,
    `${expectedRoot}/${launcher}-bin`,
    `${expectedRoot}/install.sh`,
    `${expectedRoot}/install-desktop-entry.sh`,
    `${expectedRoot}/uninstall.sh`,
    `${expectedRoot}/chrome-sandbox`,
    `${expectedRoot}/chrome_crashpad_handler`,
  ];
  for (const req of requiredExecutables) {
    const item = byName.get(req);
    if (!item) {
      errors.push(`Missing required executable in archive: ${req}`);
    } else if (item.type !== 'file') {
      errors.push(`Required executable is not a regular file: ${req}`);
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
    `${expectedRoot}/resources/app/preload.cjs`,
    `${expectedRoot}/resources/app/manifest.json`,
    `${expectedRoot}/resources/app/install-inventory.sha256`,
    `${expectedRoot}/resources/app/assets/icon-512.png`,
    `${expectedRoot}/resources/app/assets/icon-256.png`,
    `${expectedRoot}/resources/app/game/index.html`,
  ];
  for (const req of requiredFiles) {
    const item = byName.get(req);
    if (!item || item.type !== 'file') {
      errors.push(`Missing required file in archive: ${req}`);
    }
  }

  return { ok: errors.length === 0, errors, entryCount: byName.size };
}

// --- v0.13.0 CTRL-R2: presentation platform hint -------------------------------------
// The standalone build tells the game whether it is running on a Steam Deck, so "Automatic"
// presentation defaults can start from Handheld there (src/presentation-profile.js). The only
// signal is the Linux DMI identity that every user can read without privileges:
// /sys/class/dmi/id/{sys_vendor,product_name,board_vendor,board_name}. Valve's Steam Deck reports
// vendor "Valve" and product/board "Jupiter" (LCD) or "Galileo" (OLED). Anything else, or files
// that cannot be read, is "unknown" and the game uses its Desktop fallback. Screen size, a
// connected controller, fullscreen and the like are never used. Docking a Steam Deck does not
// change its DMI identity, so docking never changes a profile or a saved choice.
const DMI_IDENTITY_DIR = '/sys/class/dmi/id';
const DMI_IDENTITY_FIELDS = Object.freeze(['sys_vendor', 'product_name', 'board_vendor', 'board_name']);
const STEAM_DECK_BOARDS = Object.freeze(['jupiter', 'galileo']);
const MAX_DMI_FIELD_CHARS = 64;

function normaliseDmiField(value) {
  if (value === undefined) return '';
  if (typeof value !== 'string' || value.length > MAX_DMI_FIELD_CHARS || /[^\x09-\x0d\x20-\x7e]/.test(value)) return null;
  return value.trim().toLowerCase();
}

// Pure classification of already-read DMI strings. Returns only one of two fixed results.
function classifyDmiIdentity(identity = {}) {
  const [vendor, product, boardVendor, board] = DMI_IDENTITY_FIELDS.map((field) => normaliseDmiField(identity?.[field]));
  const systemMatch = vendor === 'valve' && STEAM_DECK_BOARDS.includes(product) && (!board || board === product);
  const boardMatch = boardVendor === 'valve' && STEAM_DECK_BOARDS.includes(board) && (!product || product === board);
  const valid = [vendor, product, boardVendor, board].every((field) => field !== null);
  const consistentVendors = (!vendor || vendor === 'valve') && (!boardVendor || boardVendor === 'valve');
  if (valid && consistentVendors && (systemMatch || boardMatch)) return Object.freeze({ formFactor: 'handheld', device: 'steam-deck' });
  return Object.freeze({ formFactor: 'unknown', device: null });
}

// Reads the four world-readable DMI identity files (Linux only). Missing or unreadable files
// read as empty strings; nothing else under /sys is touched. `readFile` is injectable for tests.
function readDmiIdentity({ platform = process.platform, readFile = (file) => fs.readFileSync(file, 'utf8') } = {}) {
  const identity = {};
  for (const field of DMI_IDENTITY_FIELDS) {
    let value = '';
    if (platform === 'linux') {
      try { value = readFile(path.posix.join(DMI_IDENTITY_DIR, field)); } catch { value = ''; }
      if (value === undefined) value = null;
    }
    identity[field] = value;
  }
  return identity;
}

// The exact script the main process runs in the game page once it has loaded. One of two
// constant strings: no DMI text, path or other data is ever interpolated into it.
const PLATFORM_HINT_SCRIPTS = Object.freeze({
  handheld: "window.__miniDriftersPlatform = Object.freeze({ v: 1, basis: 'dmi', formFactor: 'handheld', device: 'steam-deck' }); window.dispatchEvent(new Event('mini-drifters:platform'));",
  unknown: "window.__miniDriftersPlatform = Object.freeze({ v: 1, basis: 'dmi', formFactor: 'unknown', device: null }); window.dispatchEvent(new Event('mini-drifters:platform'));",
});

function platformHintScript(classification) {
  return classification?.formFactor === 'handheld' && classification.device === 'steam-deck'
    ? PLATFORM_HINT_SCRIPTS.handheld
    : PLATFORM_HINT_SCRIPTS.unknown;
}

module.exports = {
  EVALUATION_BUILD,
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
  SAVE_JOURNAL_FORMAT,
  MAX_SAVE_BUNDLE_BYTES,
  MAX_SAVE_VALUE_BYTES,
  DISALLOWED_CHROMIUM_SWITCHES,
  findDisallowedChromiumSwitches,
  parseJsonStrict,
  parseSaveBundleJson,
  isAllowedNetworkUrl,
  isAllowedNavigation,
  isTrustedExitSender,
  resolveGameRequest,
  resolveSafeFilePath,
  resolveContainedFilePath,
  responseHeaders,
  classifyInputEvent,
  validateManifestSchema,
  verifyAssetManifest,
  createSaveBundle,
  validateSaveBundle,
  validateSaveImportJournal,
  planSaveImport,
  applyTransactionalStorageWrites,
  restoreStorageFromPreImage,
  validateTarEntries,
  DMI_IDENTITY_DIR,
  DMI_IDENTITY_FIELDS,
  classifyDmiIdentity,
  readDmiIdentity,
  PLATFORM_HINT_SCRIPTS,
  platformHintScript,
};
