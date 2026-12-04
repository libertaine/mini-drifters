// Reproducible R5A mutation verification for F-1 (m10, m11, coordinated tamper) and F-5 (m5, m8, m8b).
// Copies the current candidate tree into isolated temporary directories (never mutating the worktree),
// confirms baseline passes, injects each fault one at a time, confirms the new regression tests FAIL,
// and confirms the pristine candidate PASSES again.
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = process.argv[2] || fileURLToPath(new URL('../../../', import.meta.url));
const TEST_FILES = [
  'test/v010-provenance.test.mjs',
  'test/gameplay-r4.test.mjs',
  'test/persistence-r3.test.mjs',
  'test/tour-persistence.test.mjs',
];

const MUTANTS = [
  {
    id: 'm5_snapshot_ignored',
    finding: 'F-5',
    description: 'Ignore expected snapshot comparison inside change() in src/tour-store.js',
    file: 'src/tour-store.js',
    from: 'if (!sameTour(data.active, expect) || (expected !== undefined && snapshot !== expected)) {',
    to: 'if (!sameTour(data.active, expect)) {',
  },
  {
    id: 'm8_muscle_key_top_stamp_allowed',
    finding: 'F-5',
    description: 'Disable top-level non-Muscle vehicleId rejection in inspectV1() in src/tour-store.js',
    file: 'src/tour-store.js',
    from: '? (parsed.vehicleId !== undefined && parsed.vehicleId !== TOUR_DEFAULT_VEHICLE_ID)',
    to: '? false',
  },
  {
    id: 'm8b_muscle_key_writes_top_stamp',
    finding: 'F-5',
    description: 'Write top-level vehicleId: "muscle" stamp into mini-drifters-tour-v1 envelope',
    file: 'src/tour-store.js',
    from: "? { version: TOUR_STORE_VERSION, active: null, history: [], bests: {} }",
    to: "? { version: TOUR_STORE_VERSION, vehicleId: TOUR_DEFAULT_VEHICLE_ID, active: null, history: [], bests: {} }",
  },
  {
    id: 'm10_portable_v010_accepts_4part',
    finding: 'F-1',
    description: 'Weaken portable v0.10.0 tour-store.js validBest() to accept 4-part keys',
    file: 'test/support/v010/tour-store.js',
    from: 'function validBest(key, best) {',
    to: "function validBest(key, best) { if (key.split('|').length === 4) key = key.split('|').slice(0, 3).join('|');",
  },
  {
    id: 'm11_manifest_hash_wrong',
    finding: 'F-1',
    description: 'Corrupt tour-store.js originalSha256 checksum in test/support/v010/MANIFEST.json',
    file: 'test/support/v010/MANIFEST.json',
    from: '"originalSha256": "b1328fbb',
    to: '"originalSha256": "00000000',
  },
];

function runSuites(cwd) {
  const res = spawnSync(process.execPath, ['--test', '--test-concurrency=1', ...TEST_FILES], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env },
  });
  const out = `${res.stdout ?? ''}\n${res.stderr ?? ''}`;
  const summaryIdx = out.indexOf('ℹ tests ');
  const detailPart = summaryIdx >= 0 ? out.slice(0, summaryIdx) : out;
  const failedTests = [...detailPart.matchAll(/^✖ (.+)$/gm)].map((m) => m[1]);
  return {
    status: res.status,
    passed: res.status === 0,
    failedCount: failedTests.length,
    failedTests,
    output: out,
  };
}

const report = { generatedAt: new Date().toISOString(), testFiles: TEST_FILES, baselineBefore: null, mutants: [], baselineAfter: null };

console.log('=== 1. Pristine candidate (before mutation testing) ===');
report.baselineBefore = runSuites(ROOT);
console.log(`Baseline status=${report.baselineBefore.status} passed=${report.baselineBefore.passed}`);
if (!report.baselineBefore.passed) {
  console.error(report.baselineBefore.output);
  process.exit(1);
}

const work = mkdtempSync(join(tmpdir(), 'md-r5a-mutants-'));
try {
  for (const m of MUTANTS) {
    const dir = join(work, m.id);
    cpSync(join(ROOT, 'src'), join(dir, 'src'), { recursive: true });
    cpSync(join(ROOT, 'test'), join(dir, 'test'), { recursive: true });
    cpSync(join(ROOT, 'package.json'), join(dir, 'package.json'));

    const targetPath = join(dir, m.file);
    const original = readFileSync(targetPath, 'utf8').replace(/\r\n/g, '\n');
    if (!original.includes(m.from)) {
      throw new Error(`${m.id}: pattern not found in ${m.file}`);
    }
    writeFileSync(targetPath, original.replace(m.from, m.to), 'utf8');

    const res = runSuites(dir);
    const killed = !res.passed;
    console.log(`=== Mutant ${m.id} (${m.finding}): ${killed ? 'KILLED' : 'SURVIVED'} (exit=${res.status}, failed=${res.failedCount}) ===`);
    for (const name of res.failedTests) console.log(`  ✖ ${name}`);
    report.mutants.push({
      id: m.id,
      finding: m.finding,
      description: m.description,
      file: m.file,
      killed,
      exitCode: res.status,
      failedCount: res.failedCount,
      failedTests: res.failedTests,
    });
    if (!killed) process.exitCode = 1;
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}

console.log('=== 3. Pristine candidate (after mutation testing) ===');
report.baselineAfter = runSuites(ROOT);
console.log(`Baseline status=${report.baselineAfter.status} passed=${report.baselineAfter.passed}`);
if (!report.baselineAfter.passed) process.exitCode = 1;

const outPath = fileURLToPath(new URL('../results/r5a-mutant-verification.json', import.meta.url));
writeFileSync(outPath, `${JSON.stringify({
  ...report,
  baselineBefore: { status: report.baselineBefore.status, passed: report.baselineBefore.passed },
  baselineAfter: { status: report.baselineAfter.status, passed: report.baselineAfter.passed },
}, null, 2)}\n`);
console.log(`Saved mutant verification summary to ${outPath}`);
