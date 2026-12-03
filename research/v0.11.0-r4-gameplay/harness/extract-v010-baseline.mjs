// Reproducible extractor for the portable v0.10.0 (9cfffde) persistence baseline snapshot.
// Extracts verbatim persistence modules from git object 9cfffde into test/support/v010/
// with relative imports to frozen shared modules redirected to ../../../src/, and records
// exact SHA-256 digests in test/support/v010/MANIFEST.json.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';

const BASELINE = '9cfffde2cd2ca83d263af9c537c381587aecebaf';
const FILES = [
  'tour.js',
  'tour-store.js',
  'records.js',
  'ghost.js',
  'ghost-store.js',
  'gymkhana-records.js',
  'getaway-records.js',
  'getaway-driver-records.js',
];
const LOCAL = new Set(FILES);

mkdirSync('test/support/v010', { recursive: true });
const manifest = {
  baselineCommit: BASELINE,
  note: 'Verbatim v0.10.0 persistence modules extracted from git commit 9cfffde for portable downgrade qualification without requiring D:/Projects/mini-drifters or network access.',
  files: {},
};

for (const file of FILES) {
  const raw = execFileSync('git', ['show', `${BASELINE}:src/${file}`], { encoding: 'utf8' });
  const normalized = raw.replace(/\r\n/g, '\n');
  const originalSha256 = createHash('sha256').update(normalized).digest('hex');
  const rewritten = normalized.replace(
    /from '\.\/([\w-]+\.js)'/g,
    (match, dep) => (LOCAL.has(dep) ? match : `from '../../../src/${dep}'`),
  );
  const header = [
    `// Frozen verbatim v0.10.0 (${BASELINE.slice(0, 7)}) persistence baseline for portable downgrade verification.`,
    `// Original src/${file} SHA-256 (LF): ${originalSha256}`,
    '',
  ].join('\n');
  writeFileSync(`test/support/v010/${file}`, header + rewritten);
  manifest.files[file] = { originalSha256, bytes: Buffer.byteLength(normalized, 'utf8') };
}

writeFileSync('test/support/v010/MANIFEST.json', `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`Extracted ${FILES.length} v0.10.0 baseline modules into test/support/v010/`);
