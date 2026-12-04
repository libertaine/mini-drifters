// Cryptographic provenance verification for the bundled portable v0.10.0 persistence
// baseline in test/support/v010/ and commit pinning for optional live-checkout cross-checks.
//
// Security/integrity contract (resolves independent R4-V finding F-1):
//   1. Does NOT trust test/support/v010/MANIFEST.json alone: pins the expected baseline
//      commit (9cfffde) and every module's exact original + portable SHA-256 digests and
//      byte lengths in TRUSTED_V010_BASELINE below.
//   2. Enforces exact directory inventory (rejects missing files, extra files, or subdirs).
//   3. Validates MANIFEST.json fields against TRUSTED_V010_BASELINE.
//   4. Validates each bundled module's provenance header, portable SHA-256, exact import
//      rewrites, and reconstructed original v0.10.0 SHA-256 + byte length — with zero git
//      or external checkout dependency (fully usable on shallow CI clones).
//   5. When historical git commit 9cfffde is available in the local git object store,
//      compares each reconstructed bundled module byte-for-byte against
//      `git show 9cfffde2cd2ca83d263af9c537c381587aecebaf:src/<file>` without ever
//      swallowing assertion failures.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const V010_BASELINE_COMMIT = '9cfffde2cd2ca83d263af9c537c381587aecebaf';
export const V010_BASELINE_SHORT = V010_BASELINE_COMMIT.slice(0, 7);

// Pinned trusted baseline evidence extracted from published v0.10.0 commit 9cfffde.
// Both originalSha256 (exact LF-normalized `git show 9cfffde:src/<file>`) and
// portableSha256 (exact LF-normalized bundled `test/support/v010/<file>`) are pinned so
// tampering with either the fixture files, MANIFEST.json, or both in lockstep fails.
export const TRUSTED_V010_BASELINE = Object.freeze({
  'tour.js': Object.freeze({
    originalSha256: 'f228e259fde37760ed546a36e3da35566003f5cf24aea0b3e66eb5a69b543ff1',
    originalBytes: 20709,
    portableSha256: '8e51ef85f8e15abcd38602865a6cc37e5dc3d64882767898feaf2be762bddc88',
    portableBytes: 20918,
    sharedImports: Object.freeze(['track.js']),
    localImports: Object.freeze([]),
  }),
  'tour-store.js': Object.freeze({
    originalSha256: 'b1328fbbee943cbc09a8d5ebedd1a8cf8883886278232e82fa812f8604626194',
    originalBytes: 15846,
    portableSha256: 'd84e76134a281d530cddd7dbf28562e20097867c647357bfc0159d7385189dda',
    portableBytes: 16050,
    sharedImports: Object.freeze([]),
    localImports: Object.freeze(['tour.js']),
  }),
  'records.js': Object.freeze({
    originalSha256: 'a42ff49e7eafdfbafd874cfa1934c7d36db5f2e2b16c0aef6a0164ea16fcefdd',
    originalBytes: 14991,
    portableSha256: 'a4404701907c9938eb7b070e53517ac0dac3f5bdf0bd52391a060770572f08f8',
    portableBytes: 15225,
    sharedImports: Object.freeze(['handling.js', 'scoring.js', 'track.js']),
    localImports: Object.freeze([]),
  }),
  'ghost.js': Object.freeze({
    originalSha256: '5c20ebc84b9a79be8b13d9e56873b4df41d513e52e6dbdef3789de04bdb8f852',
    originalBytes: 6412,
    portableSha256: '36fcdd0d3a87f5d769cca30b60964ee5bd2c122cf89afa12621108902cc89916',
    portableBytes: 6622,
    sharedImports: Object.freeze(['tuning.js']),
    localImports: Object.freeze([]),
  }),
  'ghost-store.js': Object.freeze({
    originalSha256: '3fb84209df607d23a99d7d0b17fa9212dfcf8544daf7db194a5b27b4e46e69fc',
    originalBytes: 15508,
    portableSha256: 'ae2908bc0c11c63b6a05777ddf6c94a782ca62bfe380626fd4cb369dbc19666d',
    portableBytes: 15746,
    sharedImports: Object.freeze(['track.js', 'handling.js', 'tuning.js']),
    localImports: Object.freeze(['ghost.js']),
  }),
  'gymkhana-records.js': Object.freeze({
    originalSha256: 'b5932d58753600d28089257b4c5484a2fb8c9a2911e51ecde303b08f19dd207e',
    originalBytes: 7872,
    portableSha256: 'ef08f3f794c09459709737d6d20d15030a5e84108c14387c863ffe36a48a106d',
    portableBytes: 8115,
    sharedImports: Object.freeze(['handling.js', 'scoring.js', 'gymkhana.js']),
    localImports: Object.freeze([]),
  }),
  'getaway-records.js': Object.freeze({
    originalSha256: '3e50828d0274f5a6f0eaee157d83cfad05523e2622e997a07caf24b8eae1fd82',
    originalBytes: 10181,
    portableSha256: 'a7718432a5937c2c114e965c26fe489cc4c66ccd5aa4e7607cee4aba22eb9096',
    portableBytes: 10423,
    sharedImports: Object.freeze(['handling.js', 'medals.js', 'getaway-missions.js']),
    localImports: Object.freeze(['gymkhana-records.js']),
  }),
  'getaway-driver-records.js': Object.freeze({
    originalSha256: '428bca310ce8801cb54e75956b59c7d242dcd5821670cf9cc2ec4d669e0a2277',
    originalBytes: 7416,
    portableSha256: 'f2f5ddb5734156196e76221b8dc5e20012ba69dd94b3c68fbc6c3c9b8c870a2d',
    portableBytes: 7654,
    sharedImports: Object.freeze(['handling.js', 'getaway-driver.js']),
    localImports: Object.freeze([]),
  }),
});

export const EXPECTED_V010_FILES = Object.freeze(Object.keys(TRUSTED_V010_BASELINE).sort());

const DEFAULT_REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));
const DEFAULT_V010_DIR = fileURLToPath(new URL('./v010/', import.meta.url));
const DEFAULT_LIVE_CHECKOUT = 'D:/Projects/mini-drifters';

const sha256 = (text) => crypto.createHash('sha256').update(text, 'utf8').digest('hex');
const normalizeLf = (text) => text.replace(/\r\n/g, '\n');

function defaultGitExec(args, cwd) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function toPath(p) {
  return p instanceof URL ? fileURLToPath(p) : String(p);
}

/**
 * Reconstructs the original v0.10.0 `src/<fileName>` source from a bundled portable file
 * after asserting its exact provenance header and expected import rewrites.
 */
export function reconstructV010Module(fileName, portableText, trusted) {
  const normalized = normalizeLf(portableText);
  const expectedLine1 = `// Frozen verbatim v0.10.0 (${V010_BASELINE_SHORT}) persistence baseline for portable downgrade verification.`;
  const expectedLine2 = `// Original src/${fileName} SHA-256 (LF): ${trusted.originalSha256}`;
  const lines = normalized.split('\n');
  assert.ok(lines.length >= 3, `${fileName}: portable fixture truncated`);
  assert.equal(lines[0], expectedLine1, `${fileName}: unexpected provenance header line 1`);
  assert.equal(lines[1], expectedLine2, `${fileName}: provenance header SHA-256 line mismatch`);

  const body = lines.slice(2).join('\n');
  const actualShared = [...body.matchAll(/from '\.\.\/\.\.\/\.\.\/src\/([\w-]+\.js)'/g)].map((m) => m[1]);
  const actualLocal = [...body.matchAll(/from '\.\/([\w-]+\.js)'/g)].map((m) => m[1]);
  assert.deepEqual(actualShared, [...trusted.sharedImports], `${fileName}: unexpected shared ../../../src/ import rewrite`);
  assert.deepEqual(actualLocal, [...trusted.localImports], `${fileName}: unexpected local ./ import`);
  assert.doesNotMatch(body, /from ['"](?!\.\/|\.\.\/\.\.\/\.\.\/src\/)/, `${fileName}: unexpected non-local import specifier`);

  const reconstructed = body.replace(/from '\.\.\/\.\.\/\.\.\/src\/([\w-]+\.js)'/g, "from './$1'");
  return {
    portableNormalized: normalized,
    portableSha256: sha256(normalized),
    portableBytes: Buffer.byteLength(normalized, 'utf8'),
    reconstructed,
    reconstructedSha256: sha256(reconstructed),
    reconstructedBytes: Buffer.byteLength(reconstructed, 'utf8'),
  };
}

/**
 * Verifies the complete provenance of `test/support/v010/` against:
 *   1. Pinned trusted baseline evidence (`TRUSTED_V010_BASELINE`),
 *   2. `MANIFEST.json` inventory and hashes,
 *   3. On-disk portable module headers, hashes, imports, and reconstructed sources, and
 *   4. Historical git commit `9cfffde` whenever git objects are available locally.
 */
export function verifyPortableV010Fixtures({
  v010Dir = DEFAULT_V010_DIR,
  repoRoot = DEFAULT_REPO_ROOT,
  gitExec = defaultGitExec,
  requireGit = false,
} = {}) {
  const dir = toPath(v010Dir);
  const root = toPath(repoRoot);
  assert.ok(existsSync(dir), `Portable v0.10.0 directory missing: ${dir}`);

  // 1. Strict directory inventory: reject missing files, unexpected extra files, or subdirs.
  const entries = readdirSync(dir, { withFileTypes: true });
  const subdirs = entries.filter((e) => !e.isFile()).map((e) => e.name).sort();
  assert.deepEqual(subdirs, [], `Unexpected non-file entries in v0.10.0 fixture dir: ${subdirs.join(', ')}`);
  const actualFiles = entries.map((e) => e.name).sort();
  const expectedDirFiles = ['MANIFEST.json', ...EXPECTED_V010_FILES].sort();
  assert.deepEqual(actualFiles, expectedDirFiles, 'test/support/v010/ file inventory mismatch (missing or unexpected file)');

  // 2. Validate MANIFEST.json against pinned trusted baseline commitment.
  const manifestPath = join(dir, 'MANIFEST.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  assert.equal(manifest.baselineCommit, V010_BASELINE_COMMIT, 'MANIFEST.json baselineCommit must match pinned v0.10.0 commit');
  assert.ok(manifest.files && typeof manifest.files === 'object' && !Array.isArray(manifest.files), 'MANIFEST.json files map missing');
  assert.deepEqual(Object.keys(manifest.files).sort(), [...EXPECTED_V010_FILES], 'MANIFEST.json module inventory mismatch');

  // 3. Probe whether historical git commit 9cfffde exists locally.
  //    ONLY availability probing is caught here — hash/content assertions are NEVER caught.
  let gitAvailable = false;
  let gitSkipReason = null;
  try {
    gitExec(['cat-file', '-e', `${V010_BASELINE_COMMIT}^{commit}`], root);
    gitAvailable = true;
  } catch (err) {
    gitSkipReason = `git commit ${V010_BASELINE_SHORT} unavailable in local clone (${err?.code ?? err?.status ?? 'unavailable'})`;
  }
  if (requireGit && !gitAvailable) {
    assert.fail(`Required historical git commit ${V010_BASELINE_COMMIT} unavailable: ${gitSkipReason}`);
  }

  // 4. Verify every bundled module against trusted baseline, manifest, and (when available) git object.
  const verifiedFiles = {};
  for (const fileName of EXPECTED_V010_FILES) {
    const trusted = TRUSTED_V010_BASELINE[fileName];
    const meta = manifest.files[fileName];
    assert.equal(meta.originalSha256, trusted.originalSha256, `MANIFEST.json originalSha256 mismatch for ${fileName}`);
    assert.equal(meta.bytes, trusted.originalBytes, `MANIFEST.json bytes mismatch for ${fileName}`);

    const portableText = readFileSync(join(dir, fileName), 'utf8');
    const info = reconstructV010Module(fileName, portableText, trusted);

    assert.equal(info.portableSha256, trusted.portableSha256, `Portable fixture SHA-256 mismatch for ${fileName}`);
    assert.equal(info.portableBytes, trusted.portableBytes, `Portable fixture byte length mismatch for ${fileName}`);
    assert.equal(info.reconstructedSha256, trusted.originalSha256, `Reconstructed v0.10.0 SHA-256 mismatch for ${fileName}`);
    assert.equal(info.reconstructedSha256, meta.originalSha256, `Reconstructed SHA-256 does not match MANIFEST.json for ${fileName}`);
    assert.equal(info.reconstructedBytes, trusted.originalBytes, `Reconstructed byte length mismatch for ${fileName}`);

    if (gitAvailable) {
      // Runs OUTSIDE any assertion-swallowing try/catch: any git-show mismatch fails the gate.
      const gitRaw = normalizeLf(gitExec(['show', `${V010_BASELINE_COMMIT}:src/${fileName}`], root));
      const gitHash = sha256(gitRaw);
      const gitBytes = Buffer.byteLength(gitRaw, 'utf8');
      assert.equal(gitHash, trusted.originalSha256, `Git object ${V010_BASELINE_SHORT}:src/${fileName} SHA-256 mismatch`);
      assert.equal(gitHash, meta.originalSha256, `MANIFEST.json hash does not match git object ${V010_BASELINE_SHORT}:src/${fileName}`);
      assert.equal(gitBytes, trusted.originalBytes, `Git object ${V010_BASELINE_SHORT}:src/${fileName} byte length mismatch`);
      assert.equal(info.reconstructed, gitRaw, `Bundled ${fileName} differs from git object ${V010_BASELINE_SHORT}:src/${fileName}`);
    }

    verifiedFiles[fileName] = {
      originalSha256: info.reconstructedSha256,
      portableSha256: info.portableSha256,
      originalBytes: info.reconstructedBytes,
      gitVerified: gitAvailable,
    };
  }

  return {
    ok: true,
    baselineCommit: V010_BASELINE_COMMIT,
    fileCount: EXPECTED_V010_FILES.length,
    gitVerified: gitAvailable,
    gitSkipReason,
    files: verifiedFiles,
  };
}

/**
 * Resolves an optional live published v0.10.0 checkout ONLY when pinned to clean commit 9cfffde.
 * - If `MINI_DRIFTERS_V010_CHECKOUT` is explicitly set in `env`, fails closed if missing,
 *   dirty, or at any commit other than `9cfffde`.
 * - Otherwise checks `defaultDir` (`D:/Projects/mini-drifters`): uses it only if present,
 *   clean, and at exact commit `9cfffde`; if absent or advanced past v0.10.0, returns
 *   `{ available: false, reason }` so tests report the skip transparently instead of comparing
 *   against a post-v0.10.0 checkout.
 */
export function resolvePinnedV010Checkout({
  env = process.env,
  defaultDir = DEFAULT_LIVE_CHECKOUT,
  gitExec = defaultGitExec,
} = {}) {
  const explicit = typeof env?.MINI_DRIFTERS_V010_CHECKOUT === 'string' && env.MINI_DRIFTERS_V010_CHECKOUT.trim()
    ? env.MINI_DRIFTERS_V010_CHECKOUT.trim()
    : null;
  const candidate = explicit ?? defaultDir;

  if (!candidate || !existsSync(join(candidate, 'src', 'tour-store.js'))) {
    if (explicit) {
      assert.fail(`MINI_DRIFTERS_V010_CHECKOUT does not contain src/tour-store.js: ${explicit}`);
    }
    return { available: false, root: null, head: null, reason: `optional live checkout not present at ${candidate}` };
  }

  let head = null;
  let dirty = '';
  try {
    head = gitExec(['rev-parse', 'HEAD'], candidate).trim();
    dirty = gitExec(['status', '--porcelain'], candidate).trim();
  } catch (err) {
    if (explicit) {
      assert.fail(`MINI_DRIFTERS_V010_CHECKOUT is not a readable git checkout (${candidate}): ${err.message}`);
    }
    return { available: false, root: null, head: null, reason: `git metadata unavailable at ${candidate}` };
  }

  if (head !== V010_BASELINE_COMMIT) {
    const msg = `checkout at ${candidate} is at ${head}, not pinned v0.10.0 ${V010_BASELINE_COMMIT}`;
    if (explicit) assert.fail(`MINI_DRIFTERS_V010_CHECKOUT mismatch: ${msg}`);
    return { available: false, root: null, head, reason: msg };
  }

  if (dirty.length > 0) {
    const msg = `checkout at ${candidate} has uncommitted changes`;
    if (explicit) assert.fail(`MINI_DRIFTERS_V010_CHECKOUT dirty: ${msg}`);
    return { available: false, root: null, head, reason: msg };
  }

  return {
    available: true,
    root: candidate,
    head,
    reason: explicit ? 'explicit MINI_DRIFTERS_V010_CHECKOUT verified at clean 9cfffde' : 'local default checkout verified at clean 9cfffde',
  };
}
