// Legacy v0.10.0 fixture provenance verification and negative tamper-detection tests (R5A F-1).
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { cpSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  V010_BASELINE_COMMIT,
  TRUSTED_V010_BASELINE,
  EXPECTED_V010_FILES,
  verifyPortableV010Fixtures,
  resolvePinnedV010Checkout,
} from './support/v010-provenance.mjs';

const REPO_ROOT = fileURLToPath(new URL('../', import.meta.url));
const REAL_V010_DIR = fileURLToPath(new URL('./support/v010/', import.meta.url));

function withTempFixtureCopy(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'md-v010-prov-'));
  try {
    cpSync(REAL_V010_DIR, dir, { recursive: true });
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const noGit = () => {
  const err = new Error('git unavailable in shallow CI simulation');
  err.code = 'ENOENT';
  throw err;
};

test('F-1 positive: bundled test/support/v010/ modules pass cryptographic provenance verification', (t) => {
  const res = verifyPortableV010Fixtures({ v010Dir: REAL_V010_DIR, repoRoot: REPO_ROOT });
  assert.equal(res.ok, true);
  assert.equal(res.baselineCommit, V010_BASELINE_COMMIT);
  assert.equal(res.fileCount, 8);
  assert.deepEqual(Object.keys(res.files).sort(), [...EXPECTED_V010_FILES]);
  t.diagnostic(`v0.10.0 provenance verified (files=${res.fileCount}, gitVerified=${res.gitVerified}${res.gitSkipReason ? `, skip=${res.gitSkipReason}` : ''})`);

  // Also works in a shallow/no-git CI environment without requiring git or D:/Projects/mini-drifters.
  const portableOnly = verifyPortableV010Fixtures({
    v010Dir: REAL_V010_DIR,
    repoRoot: REPO_ROOT,
    gitExec: noGit,
  });
  assert.equal(portableOnly.ok, true);
  assert.equal(portableOnly.gitVerified, false);
  assert.ok(portableOnly.gitSkipReason);
});

test('F-1 negative (mutant m10): modified bundled fixture content fails qualification with and without git', () => {
  withTempFixtureCopy((dir) => {
    const file = join(dir, 'tour-store.js');
    const src = readFileSync(file, 'utf8');
    const mutated = src.replace(
      'function validBest(key, best) {',
      "function validBest(key, best) { if (key.split('|').length === 4) key = key.split('|').slice(0, 3).join('|');",
    );
    assert.notEqual(mutated, src, 'precondition: mutation applied');
    writeFileSync(file, mutated, 'utf8');

    assert.throws(
      () => verifyPortableV010Fixtures({ v010Dir: dir, repoRoot: REPO_ROOT }),
      /Portable fixture SHA-256 mismatch|Reconstructed v0\.10\.0 SHA-256 mismatch/,
      'modified fixture fails with git available',
    );
    assert.throws(
      () => verifyPortableV010Fixtures({ v010Dir: dir, repoRoot: REPO_ROOT, gitExec: noGit }),
      /Portable fixture SHA-256 mismatch|Reconstructed v0\.10\.0 SHA-256 mismatch/,
      'modified fixture fails even without git (shallow CI)',
    );
  });
});

test('F-1 negative (mutant m11): incorrect checksum in MANIFEST.json fails qualification (never swallowed)', () => {
  withTempFixtureCopy((dir) => {
    const manifestPath = join(dir, 'MANIFEST.json');
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    manifest.files['tour-store.js'].originalSha256 = '0'.repeat(64);
    writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

    assert.throws(
      () => verifyPortableV010Fixtures({ v010Dir: dir, repoRoot: REPO_ROOT }),
      /MANIFEST\.json originalSha256 mismatch/,
      'corrupted manifest fails with git available',
    );
    assert.throws(
      () => verifyPortableV010Fixtures({ v010Dir: dir, repoRoot: REPO_ROOT, gitExec: noGit }),
      /MANIFEST\.json originalSha256 mismatch/,
      'corrupted manifest fails even without git',
    );
  });
});

test('F-1 negative: coordinated tamper of BOTH fixture content and MANIFEST.json still fails (mutable manifest is not sole source of truth)', () => {
  withTempFixtureCopy((dir) => {
    const file = join(dir, 'records.js');
    const original = readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
    const lines = original.split('\n');
    const tamperedBody = `${lines.slice(2).join('\n')}\n// tampered\n`;
    const reconstructed = tamperedBody.replace(/from '\.\.\/\.\.\/\.\.\/src\/([\w-]+\.js)'/g, "from './$1'");
    const fakeHash = crypto.createHash('sha256').update(reconstructed, 'utf8').digest('hex');
    lines[1] = `// Original src/records.js SHA-256 (LF): ${fakeHash}`;
    writeFileSync(file, `${lines[0]}\n${lines[1]}\n${tamperedBody}`, 'utf8');

    const manifestPath = join(dir, 'MANIFEST.json');
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    manifest.files['records.js'].originalSha256 = fakeHash;
    manifest.files['records.js'].bytes = Buffer.byteLength(reconstructed, 'utf8');
    writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

    assert.throws(
      () => verifyPortableV010Fixtures({ v010Dir: dir, repoRoot: REPO_ROOT, gitExec: noGit }),
      /MANIFEST\.json originalSha256 mismatch/,
      'coordinated tamper of file + header + manifest rejected against pinned trusted baseline',
    );
  });
});

test('F-1 negative: wrong baselineCommit, missing module, unexpected extra file, extra subdir, or tampered header/import all fail', () => {
  // Wrong baselineCommit
  withTempFixtureCopy((dir) => {
    const manifestPath = join(dir, 'MANIFEST.json');
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    manifest.baselineCommit = 'deadbeef'.repeat(5);
    writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
    assert.throws(
      () => verifyPortableV010Fixtures({ v010Dir: dir, repoRoot: REPO_ROOT, gitExec: noGit }),
      /baselineCommit must match pinned v0\.10\.0 commit/,
    );
  });

  // Missing module
  withTempFixtureCopy((dir) => {
    unlinkSync(join(dir, 'ghost.js'));
    assert.throws(
      () => verifyPortableV010Fixtures({ v010Dir: dir, repoRoot: REPO_ROOT, gitExec: noGit }),
      /file inventory mismatch/,
    );
  });

  // Unexpected extra module
  withTempFixtureCopy((dir) => {
    writeFileSync(join(dir, 'unexpected.js'), 'export const bogus = 1;\n', 'utf8');
    assert.throws(
      () => verifyPortableV010Fixtures({ v010Dir: dir, repoRoot: REPO_ROOT, gitExec: noGit }),
      /file inventory mismatch/,
    );
  });

  // Unexpected subdirectory
  withTempFixtureCopy((dir) => {
    mkdirSync(join(dir, 'extra-dir'));
    assert.throws(
      () => verifyPortableV010Fixtures({ v010Dir: dir, repoRoot: REPO_ROOT, gitExec: noGit }),
      /Unexpected non-file entries/,
    );
  });

  // Tampered header line
  withTempFixtureCopy((dir) => {
    const file = join(dir, 'ghost.js');
    const text = readFileSync(file, 'utf8').replace('v0.10.0', 'v0.10.9');
    writeFileSync(file, text, 'utf8');
    assert.throws(
      () => verifyPortableV010Fixtures({ v010Dir: dir, repoRoot: REPO_ROOT, gitExec: noGit }),
      /unexpected provenance header line 1/,
    );
  });

  // Unexpected import rewrite
  withTempFixtureCopy((dir) => {
    const file = join(dir, 'tour-store.js');
    const text = readFileSync(file, 'utf8').replace("from './tour.js'", "from '../../../src/tour.js'");
    writeFileSync(file, text, 'utf8');
    assert.throws(
      () => verifyPortableV010Fixtures({ v010Dir: dir, repoRoot: REPO_ROOT, gitExec: noGit }),
      /unexpected shared \.\.\/\.\.\/\.\.\/src\/ import rewrite/,
    );
  });
});

test('F-1 negative: git object mismatch is never swallowed when historical git commit is available', () => {
  const poisonedGit = (args) => {
    if (args[0] === 'cat-file') return '';
    if (args[0] === 'show') return '// poisoned git object content\n';
    throw new Error(`unexpected git args: ${args.join(' ')}`);
  };
  assert.throws(
    () => verifyPortableV010Fixtures({ v010Dir: REAL_V010_DIR, repoRoot: REPO_ROOT, gitExec: poisonedGit }),
    /Git object 9cfffde:src\/.*SHA-256 mismatch/,
    'mismatched git object fails hard rather than being swallowed',
  );
});

test('F-1 live checkout resolver pins exact commit 9cfffde and clean working tree', () => {
  const dir = mkdtempSync(join(tmpdir(), 'md-v010-live-'));
  try {
    mkdirSync(join(dir, 'src'), { recursive: true });
    writeFileSync(join(dir, 'src', 'tour-store.js'), '// stub\n', 'utf8');

    const fakeGit = (head, status = '') => (args) => {
      if (args[0] === 'rev-parse') return `${head}\n`;
      if (args[0] === 'status') return status;
      throw new Error(`unexpected git args: ${args.join(' ')}`);
    };

    // Exact clean 9cfffde succeeds
    const ok = resolvePinnedV010Checkout({
      env: {},
      defaultDir: dir,
      gitExec: fakeGit(V010_BASELINE_COMMIT, ''),
    });
    assert.equal(ok.available, true);
    assert.equal(ok.root, dir);
    assert.equal(ok.head, V010_BASELINE_COMMIT);

    // Default checkout moved past 9cfffde -> transparently skipped, never silently reused
    const moved = resolvePinnedV010Checkout({
      env: {},
      defaultDir: dir,
      gitExec: fakeGit('1'.repeat(40), ''),
    });
    assert.equal(moved.available, false);
    assert.match(moved.reason, /not pinned v0\.10\.0/);

    // Default checkout dirty -> transparently skipped
    const dirty = resolvePinnedV010Checkout({
      env: {},
      defaultDir: dir,
      gitExec: fakeGit(V010_BASELINE_COMMIT, ' M src/tour-store.js\n'),
    });
    assert.equal(dirty.available, false);
    assert.match(dirty.reason, /uncommitted changes/);

    // Explicitly configured MINI_DRIFTERS_V010_CHECKOUT fails closed on wrong commit or dirty tree
    assert.throws(
      () => resolvePinnedV010Checkout({
        env: { MINI_DRIFTERS_V010_CHECKOUT: dir },
        gitExec: fakeGit('2'.repeat(40), ''),
      }),
      /MINI_DRIFTERS_V010_CHECKOUT mismatch/,
    );
    assert.throws(
      () => resolvePinnedV010Checkout({
        env: { MINI_DRIFTERS_V010_CHECKOUT: dir },
        gitExec: fakeGit(V010_BASELINE_COMMIT, ' M src/tour.js\n'),
      }),
      /MINI_DRIFTERS_V010_CHECKOUT dirty/,
    );
    assert.equal(Object.keys(TRUSTED_V010_BASELINE).length, 8);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
