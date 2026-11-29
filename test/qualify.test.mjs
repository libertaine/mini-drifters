// Unit and multi-process integration tests for the supported local qualification runner
// (scripts/ci/qualify.mjs). Covers:
// - Authoritative suite inventory and timing-sensitive isolation classification
// - Plan integrity: full, unit-only, browser-only, focused, group, CI docs-only, empty plans,
//   conflicting filters, invalid suites/groups/events, and package.json script divergence
// - Execution and result integrity: zero-test unit runs, missing/incomplete/malformed/duplicate
//   result files, nonzero child-process exit status, and requested vs executed counts
// - Output directory ownership integrity: atomic acquisition, nested parent creation, refusal
//   on completed/failed/incomplete/logs-only/empty/file targets, real multi-process OS races
//   (including failing-vs-passing collisions), interrupted runs, and distinct-directory reruns
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as CONFIG from '../scripts/ci/test-plan.config.mjs';
import { suitesIn } from '../scripts/ci/select-tests.mjs';
import {
  acquireOutputDir,
  assertImmutableOutputDir,
  buildQualificationPlan,
  DEFAULT_CONCURRENCY,
  evaluateQualification,
  isIsolatedSuite,
  parseArgs,
  parseNodeTestOutput,
  partitionSuites,
  runPool,
  runQualification,
  validateQualificationPlan,
  validateSuiteCommands,
} from '../scripts/ci/qualify.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const qualifyPath = join(root, 'scripts/ci/qualify.mjs');
const qualifyUrl = pathToFileURL(qualifyPath).href;
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const AVAILABLE = suitesIn(pkg);
const EXPECTED_ISOLATED = [
  'test:gameplay-audio:browser',
  'test:radio:browser',
  'test:tutorial:browser',
  'test:wheelspin:browser',
  'test:showmanship:browser',
  'test:r2-polish:browser',
].sort();

const quietLogger = { log() {}, error() {} };

function makeFixtureRepo(baseDir, {
  scripts = { 'test:browser': 'node test/browser-check.mjs' },
  browserBody = 'console.log("browser ok");',
  unitFiles = { 'one.test.mjs': 'import test from "node:test"; test("fixture unit passes", () => {});\n' },
} = {}) {
  mkdirSync(join(baseDir, 'test'), { recursive: true });
  writeFileSync(join(baseDir, 'package.json'), `${JSON.stringify({ scripts }, null, 2)}\n`);
  if (browserBody !== null) {
    writeFileSync(join(baseDir, 'test/browser-check.mjs'), browserBody);
  }
  for (const [name, content] of Object.entries(unitFiles)) {
    writeFileSync(join(baseDir, 'test', name), content);
  }
}

test('qualification runner derives timing-sensitive suites strictly from CONFIG.SUITES', () => {
  const classified = AVAILABLE.filter((suite) => isIsolatedSuite(suite, CONFIG)).sort();
  assert.deepEqual(classified, EXPECTED_ISOLATED);

  const part = partitionSuites(AVAILABLE, CONFIG);
  assert.deepEqual([...part.isolated].sort(), EXPECTED_ISOLATED);
  assert.equal(part.isolated.length + part.concurrent.length, AVAILABLE.length);
  assert.equal(part.concurrent.length, AVAILABLE.length - EXPECTED_ISOLATED.length);

  const allSerial = partitionSuites(AVAILABLE, CONFIG, { isolateAll: true });
  assert.equal(allSerial.isolated.length, AVAILABLE.length);
  assert.equal(allSerial.concurrent.length, 0);

  const noIsolate = partitionSuites(AVAILABLE, CONFIG, { isolate: false });
  assert.equal(noIsolate.isolated.length, 0);
  assert.equal(noIsolate.concurrent.length, AVAILABLE.length);
});

test('buildQualificationPlan accurately identifies full, unit-only, browser-only, focused, group, isolated, concurrent, and CI plans', () => {
  const full = buildQualificationPlan({ available: AVAILABLE, options: parseArgs([], {}), scripts: pkg.scripts });
  assert.equal(full.mode, 'full');
  assert.equal(full.scope.fullQualification, true);
  assert.equal(full.scope.unitRequested, true);
  assert.equal(full.scope.browserRequested, true);
  assert.equal(full.scope.requestedBrowserCount, AVAILABLE.length);
  assert.equal(full.scope.registeredBrowserCount, AVAILABLE.length);
  assert.equal(full.unit, true);
  assert.equal(full.concurrency, DEFAULT_CONCURRENCY);
  assert.equal(full.planned.length, AVAILABLE.length);
  assert.deepEqual(full.phases.map((p) => [p.name, p.concurrency]), [['isolated', 1], ['concurrent-c2', 2]]);

  // No selector + --skip-unit must be browser-only, NEVER reported as full qualification.
  const browserOnly = buildQualificationPlan({ available: AVAILABLE, options: parseArgs(['--skip-unit'], {}), scripts: pkg.scripts });
  assert.equal(browserOnly.mode, 'browser-only');
  assert.equal(browserOnly.scope.fullQualification, false);
  assert.equal(browserOnly.scope.unitRequested, false);
  assert.equal(browserOnly.scope.browserRequested, true);
  assert.equal(browserOnly.planned.length, AVAILABLE.length);

  const focused = buildQualificationPlan({
    available: AVAILABLE,
    options: parseArgs(['--skip-unit', '--suites', 'test:tutorial:browser,test:browser', '--concurrency', '3'], {}),
    scripts: pkg.scripts,
  });
  assert.equal(focused.mode, 'focused');
  assert.equal(focused.scope.fullQualification, false);
  assert.equal(focused.unit, false);
  assert.deepEqual(focused.isolated, ['test:tutorial:browser']);
  assert.deepEqual(focused.concurrent, ['test:browser']);
  assert.deepEqual(focused.phases.map((p) => [p.name, p.concurrency]), [['isolated', 1], ['concurrent-c3', 3]]);

  const group = buildQualificationPlan({
    available: AVAILABLE,
    options: parseArgs(['--group', 'menus-input'], {}),
    scripts: pkg.scripts,
  });
  assert.equal(group.mode, 'group:menus-input');
  assert.equal(group.scope.fullQualification, false);
  assert.ok(group.planned.includes('test:browser'));
  assert.ok(group.planned.includes('test:dockyard-slalom:browser'));

  const isoOnly = buildQualificationPlan({
    available: AVAILABLE,
    options: parseArgs(['--isolated-only'], {}),
    scripts: pkg.scripts,
  });
  assert.deepEqual([...isoOnly.planned].sort(), EXPECTED_ISOLATED);
  assert.equal(isoOnly.concurrent.length, 0);

  const concOnly = buildQualificationPlan({
    available: AVAILABLE,
    options: parseArgs(['--concurrent-only'], {}),
    scripts: pkg.scripts,
  });
  assert.equal(concOnly.isolated.length, 0);
  assert.equal(concOnly.concurrent.length, AVAILABLE.length - EXPECTED_ISOLATED.length);

  const unitOnly = buildQualificationPlan({
    available: AVAILABLE,
    options: parseArgs(['--unit-only'], {}),
    scripts: pkg.scripts,
  });
  assert.equal(unitOnly.mode, 'unit-only');
  assert.equal(unitOnly.scope.fullQualification, false);
  assert.equal(unitOnly.scope.browserDisposition, 'excluded-by-mode');
  assert.equal(unitOnly.unit, true);
  assert.deepEqual(unitOnly.planned, []);
  assert.deepEqual(unitOnly.phases, []);

  // CI Tier 2 plan
  const ciPlan = buildQualificationPlan({
    available: AVAILABLE,
    options: parseArgs(['--files', 'src/tutorial.js'], {}),
    scripts: pkg.scripts,
  });
  assert.equal(ciPlan.mode, 'ci-plan');
  assert.equal(ciPlan.scope.fullQualification, false);
  assert.equal(ciPlan.ciPlan.tier, 2);
  assert.deepEqual([...ciPlan.planned].sort(), ['test:browser', 'test:tutorial:browser']);
  assert.deepEqual(ciPlan.isolated, ['test:tutorial:browser']);
  assert.deepEqual(ciPlan.concurrent, ['test:browser']);

  // Valid CI Tier 1 documentation-only plan (unit enabled, 0 browser suites required)
  const docsCi = buildQualificationPlan({
    available: AVAILABLE,
    options: parseArgs(['--files', 'README.md'], {}),
    scripts: pkg.scripts,
  });
  assert.equal(docsCi.mode, 'ci-plan');
  assert.equal(docsCi.unit, true);
  assert.deepEqual(docsCi.planned, []);
  assert.equal(docsCi.ciPlan.tier, 1);
  assert.equal(docsCi.scope.fullQualification, false);
  assert.equal(docsCi.scope.browserDisposition, 'no-tests-required');
});

test('parseArgs and buildQualificationPlan fail closed on empty plans, conflicting selectors, invalid names, and script divergence', () => {
  // Invalid concurrency & unknown flags
  assert.throws(() => parseArgs(['--concurrency', '0'], {}), /positive integer/);
  assert.throws(() => parseArgs(['--concurrency', '1.5'], {}), /positive integer/);
  assert.throws(() => parseArgs(['--concurrency', 'abc'], {}), /positive integer/);
  assert.throws(() => parseArgs(['--unknown-flag'], {}), /Unknown option/);

  // Explicit empty suite / file selections must fail, never fall through to full
  assert.throws(() => parseArgs(['--suites', ''], {}), /non-empty/);
  assert.throws(() => parseArgs(['--suites', ','], {}), /empty item/);
  assert.throws(() => parseArgs(['--suites', 'test:browser,'], {}), /empty item/);
  assert.throws(() => parseArgs(['--suite', '   '], {}), /non-empty/);
  assert.throws(() => parseArgs(['--files', ''], {}), /non-empty/);
  assert.throws(() => parseArgs(['--files', ','], {}), /empty item/);
  assert.throws(() => parseArgs(['--files', 'README.md,'], {}), /empty item/);

  // Conflicting & contradictory flags
  assert.throws(() => parseArgs(['--unit-only', '--skip-unit'], {}), /cannot be combined/);
  assert.throws(() => parseArgs(['--isolated-only', '--concurrent-only'], {}), /cannot be combined/);
  assert.throws(() => parseArgs(['--isolate', '--no-isolate'], {}), /cannot be combined/);
  assert.throws(() => parseArgs(['--no-isolate', '--isolate-all'], {}), /cannot be combined/);
  assert.throws(() => parseArgs(['--files', 'README.md', '--event', 'pull_request'], {}), /cannot be combined/);
  assert.throws(() => parseArgs(['--base', 'abcdef1', '--head', '1234567'], {}), /require --event pull_request/);
  assert.throws(() => parseArgs(['--event', 'push', '--base', 'abcdef1', '--head', '1234567'], {}), /require --event pull_request/);
  assert.throws(() => parseArgs(['--event', 'pull_request', '--base', 'abcdef1'], {}), /requires both --base and --head/);
  assert.throws(() => parseArgs(['--group', 'circuits', '--group', 'menus-input'], {}), /only be specified once/);

  // Unknown suites, unknown groups, prototype event names, multiple scope selectors
  assert.throws(
    () => buildQualificationPlan({ available: AVAILABLE, options: parseArgs(['--suites', 'test:nonexistent:browser'], {}) }),
    /Unknown browser suite/,
  );
  assert.throws(
    () => buildQualificationPlan({ available: AVAILABLE, options: parseArgs(['--group', 'bogus'], {}) }),
    /Unknown CI group/,
  );
  assert.throws(
    () => buildQualificationPlan({ available: AVAILABLE, options: parseArgs(['--unit-only', '--group', 'circuits'], {}) }),
    /Choose only one scope selector/,
  );
  for (const bogusEvent of ['garbage', 'constructor', 'toString', 'valueOf']) {
    assert.throws(
      () => buildQualificationPlan({ available: AVAILABLE, options: parseArgs(['--event', bogusEvent], {}) }),
      /unknown event/,
      `event "${bogusEvent}" must fail closed`,
    );
  }

  // Release blocker R3-01: documentation-only CI selection + --skip-unit produces 0 tests and MUST fail closed
  assert.throws(
    () => buildQualificationPlan({ available: AVAILABLE, options: parseArgs(['--files', 'README.md', '--skip-unit'], {}) }),
    /Refusing empty qualification plan/,
  );

  // Filters matching zero suites against a narrow inventory must fail closed
  assert.throws(
    () => buildQualificationPlan({ available: ['test:browser'], options: parseArgs(['--isolated-only'], {}) }),
    /--isolated-only matched no registered browser suites/,
  );
  assert.throws(
    () => buildQualificationPlan({ available: ['test:tutorial:browser'], options: parseArgs(['--concurrent-only'], {}) }),
    /--concurrent-only matched no registered browser suites/,
  );

  // Shared plan validator rejects manually constructed empty or incomplete full plans
  assert.throws(
    () => validateQualificationPlan({ mode: 'focused', unit: false, planned: [] }),
    /Refusing empty qualification plan/,
  );
  assert.throws(
    () => validateQualificationPlan({ mode: 'full', unit: false, planned: AVAILABLE }, { available: AVAILABLE }),
    /Full qualification requires the unit test suite/,
  );
  assert.throws(
    () => validateQualificationPlan({ mode: 'full', unit: true, planned: ['test:browser'] }, { available: AVAILABLE }),
    /Full qualification requires the complete registered inventory/,
  );

  // Authoritative package.json script divergence (R3-04) must fail closed before execution
  assert.throws(
    () => validateSuiteCommands({
      planned: ['test:browser'],
      scripts: { 'test:browser': 'node test/vendor-authoritative.mjs' },
      config: CONFIG,
    }),
    /does not match registered entry/,
  );
});

test('runPool strictly enforces the configured concurrency bound', async () => {
  for (const limit of [1, 2, 3]) {
    let inFlight = 0;
    let peak = 0;
    const items = [1, 2, 3, 4, 5, 6];
    const results = await runPool(items, limit, async (item) => {
      inFlight += 1;
      peak = Math.max(peak, inFlight);
      await new Promise((r) => setTimeout(r, 15));
      inFlight -= 1;
      return item * 10;
    });
    assert.deepEqual(results, [10, 20, 30, 40, 50, 60]);
    assert.ok(peak <= limit, `concurrency ${limit}: peak was ${peak}`);
    if (limit > 1) assert.equal(peak, limit, `concurrency ${limit} should utilize available lanes`);
  }
});

test('parseNodeTestOutput parses both Node spec and TAP summary counts accurately', () => {
  const specSample = '✔ a (1ms)\nℹ tests 1053\nℹ suites 0\nℹ pass 1052\nℹ fail 0\nℹ cancelled 0\nℹ skipped 0\nℹ todo 1\n';
  assert.deepEqual(parseNodeTestOutput(specSample), {
    testsExecuted: 1053,
    testsPassed: 1052,
    testsFailed: 0,
    testsCancelled: 0,
    testsSkipped: 0,
    testsTodo: 1,
  });

  const tapSample = 'TAP version 13\n# tests 0\n# pass 0\n# fail 0\n# cancelled 0\n# skipped 0\n# todo 0\n';
  assert.deepEqual(parseNodeTestOutput(tapSample), {
    testsExecuted: 0,
    testsPassed: 0,
    testsFailed: 0,
    testsCancelled: 0,
    testsSkipped: 0,
    testsTodo: 0,
  });
});

test('evaluateQualification fails closed on empty plans, zero-test unit runs, missing/malformed/duplicate/nonzero-exit results, and bad CI result files', () => {
  const plan = buildQualificationPlan({
    available: AVAILABLE,
    options: parseArgs(['--suites', 'test:browser,test:scoring:browser'], {}),
  });
  const okUnit = { status: 'passed', exitCode: 0, elapsedSec: 1, files: 1, testsExecuted: 10, testsPassed: 10, testsFailed: 0 };

  const passing = evaluateQualification({
    plan,
    unitResult: okUnit,
    browserResults: [
      { suite: 'test:browser', status: 'passed', exitCode: 0, seconds: 2 },
      { suite: 'test:scoring:browser', status: 'passed', exitCode: 0, seconds: 1 },
    ],
  });
  assert.equal(passing.overallStatus, 'passed');
  assert.equal(passing.exitCode, 0);
  assert.deepEqual(passing.problems, []);
  assert.equal(passing.counts.unitRequested, 1);
  assert.equal(passing.counts.unitExecuted, 1);
  assert.equal(passing.counts.unitPassed, 1);
  assert.equal(passing.counts.unitTestsExecuted, 10);
  assert.equal(passing.counts.planned, 2);
  assert.equal(passing.counts.executed, 2);
  assert.equal(passing.counts.passed, 2);

  // Empty plan passed directly to evaluateQualification must still fail closed
  const emptyEval = evaluateQualification({
    plan: { mode: 'ci-plan', unit: false, planned: [] },
    unitResult: null,
    browserResults: [],
  });
  assert.equal(emptyEval.overallStatus, 'failed');
  assert.equal(emptyEval.exitCode, 1);
  assert.match(emptyEval.problems.join('\n'), /zero executable tests/);

  // Zero-file or zero-test unit execution must fail closed
  const zeroUnitFiles = evaluateQualification({
    plan: buildQualificationPlan({ available: AVAILABLE, options: parseArgs(['--unit-only'], {}) }),
    unitResult: { status: 'passed', exitCode: 0, files: 0, testsExecuted: 0, testsPassed: 0 },
    browserResults: [],
  });
  assert.equal(zeroUnitFiles.overallStatus, 'failed');
  assert.equal(zeroUnitFiles.exitCode, 1);
  assert.match(zeroUnitFiles.problems.join('\n'), /discovered 0 test files/);

  // Missing required unit result
  const missingUnit = evaluateQualification({
    plan: buildQualificationPlan({ available: AVAILABLE, options: parseArgs(['--unit-only'], {}) }),
    unitResult: null,
    browserResults: [],
  });
  assert.equal(missingUnit.overallStatus, 'failed');
  assert.equal(missingUnit.exitCode, 1);

  // Missing planned browser suite
  const missing = evaluateQualification({
    plan,
    unitResult: okUnit,
    browserResults: [{ suite: 'test:browser', status: 'passed', exitCode: 0, seconds: 2 }],
  });
  assert.equal(missing.overallStatus, 'failed');
  assert.equal(missing.exitCode, 1);
  assert.deepEqual(missing.missingSuites, ['test:scoring:browser']);
  assert.equal(missing.counts.missing, 1);
  assert.match(missing.problems.join('\n'), /test:scoring:browser was planned but has no passing result/);

  // Failed suite
  const failedSuite = evaluateQualification({
    plan,
    unitResult: okUnit,
    browserResults: [
      { suite: 'test:browser', status: 'passed', exitCode: 0, seconds: 2 },
      { suite: 'test:scoring:browser', status: 'failed', exitCode: 1, seconds: 1 },
    ],
  });
  assert.equal(failedSuite.overallStatus, 'failed');
  assert.equal(failedSuite.exitCode, 1);
  assert.match(failedSuite.problems.join('\n'), /test:scoring:browser: failed/);

  // Contradictory record claiming status='passed' with nonzero exitCode
  const nonzeroClaimingPassed = evaluateQualification({
    plan,
    unitResult: okUnit,
    browserResults: [
      { suite: 'test:browser', status: 'passed', exitCode: 0, seconds: 2 },
      { suite: 'test:scoring:browser', status: 'passed', exitCode: 42, seconds: 1 },
    ],
  });
  assert.equal(nonzeroClaimingPassed.overallStatus, 'failed');
  assert.equal(nonzeroClaimingPassed.exitCode, 1);
  assert.match(nonzeroClaimingPassed.problems.join('\n'), /nonzero exit code 42/);

  // Duplicate passing suite results
  const duplicate = evaluateQualification({
    plan,
    unitResult: okUnit,
    browserResults: [
      { suite: 'test:browser', status: 'passed', exitCode: 0, seconds: 2 },
      { suite: 'test:browser', status: 'passed', exitCode: 0, seconds: 2 },
      { suite: 'test:scoring:browser', status: 'passed', exitCode: 0, seconds: 1 },
    ],
  });
  assert.equal(duplicate.overallStatus, 'failed');
  assert.equal(duplicate.counts.duplicate, 1);
  assert.match(duplicate.problems.join('\n'), /2 result records/);

  // Malformed browser result record
  const malformedRecord = evaluateQualification({
    plan,
    unitResult: okUnit,
    browserResults: [
      { suite: 'test:browser', status: 'passed', seconds: 'not-a-number' },
      { suite: 'test:scoring:browser', status: 'passed', seconds: 1 },
    ],
  });
  assert.equal(malformedRecord.overallStatus, 'failed');
  assert.equal(malformedRecord.counts.malformed, 1);

  // Failed unit
  const failedUnit = evaluateQualification({
    plan,
    unitResult: { status: 'failed', exitCode: 1, elapsedSec: 1 },
    browserResults: [
      { suite: 'test:browser', status: 'passed', seconds: 2 },
      { suite: 'test:scoring:browser', status: 'passed', seconds: 1 },
    ],
  });
  assert.equal(failedUnit.overallStatus, 'failed');
  assert.equal(failedUnit.exitCode, 1);
  assert.match(failedUnit.problems.join('\n'), /unit job ended as "failure"/);

  // Unexpected suite
  const unexpected = evaluateQualification({
    plan,
    unitResult: okUnit,
    browserResults: [
      { suite: 'test:browser', status: 'passed', seconds: 2 },
      { suite: 'test:scoring:browser', status: 'passed', seconds: 1 },
      { suite: 'test:menus:browser', status: 'passed', seconds: 1 },
    ],
  });
  assert.equal(unexpected.overallStatus, 'failed');
  assert.equal(unexpected.counts.unexpected, 1);
  assert.match(unexpected.problems.join('\n'), /test:menus:browser ran but was not in the plan/);

  // Missing and malformed on-disk CI result files
  const tmp = mkdtempSync(join(tmpdir(), 'md-qualify-ci-files-'));
  try {
    const emptyCiDir = join(tmp, 'empty');
    mkdirSync(emptyCiDir);
    const missingFiles = evaluateQualification({
      plan,
      unitResult: okUnit,
      browserResults: [
        { suite: 'test:browser', status: 'passed', seconds: 2 },
        { suite: 'test:scoring:browser', status: 'passed', seconds: 1 },
      ],
      ciResultsDir: emptyCiDir,
    });
    assert.equal(missingFiles.overallStatus, 'failed');
    assert.match(missingFiles.problems.join('\n'), /no CI result files were found/);

    const badJsonDir = join(tmp, 'bad-json');
    mkdirSync(badJsonDir);
    writeFileSync(join(badJsonDir, 'results-concurrent.json'), '{not-valid-json');
    const badJsonEval = evaluateQualification({
      plan,
      unitResult: okUnit,
      browserResults: [
        { suite: 'test:browser', status: 'passed', seconds: 2 },
        { suite: 'test:scoring:browser', status: 'passed', seconds: 1 },
      ],
      ciResultsDir: badJsonDir,
    });
    assert.equal(badJsonEval.overallStatus, 'failed');
    assert.match(badJsonEval.problems.join('\n'), /malformed JSON/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('real fixture executions enforce unit test presence/execution, docs-only CI behavior, nonzero exits, and script validation', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'md-qualify-exec-'));
  try {
    // 1. Valid unit-only qualification & valid docs-only CI plan (with unit enabled)
    const okRepo = join(dir, 'ok-repo');
    makeFixtureRepo(okRepo);

    const unitOnly = await runQualification({
      cwd: okRepo,
      argv: ['--unit-only', '--out', join(dir, 'out-unit-only')],
      logger: quietLogger,
    });
    assert.equal(unitOnly.exitCode, 0);
    assert.equal(unitOnly.overallStatus, 'passed');
    assert.equal(unitOnly.completed, true);
    assert.equal(unitOnly.mode, 'unit-only');
    assert.equal(unitOnly.scope.fullQualification, false);
    assert.equal(unitOnly.counts.unitTestsExecuted, 1);
    assert.equal(unitOnly.counts.unitTestsPassed, 1);

    const docsCi = await runQualification({
      cwd: okRepo,
      argv: ['--files', 'README.md', '--out', join(dir, 'out-docs-ci')],
      logger: quietLogger,
    });
    assert.equal(docsCi.exitCode, 0);
    assert.equal(docsCi.overallStatus, 'passed');
    assert.equal(docsCi.mode, 'ci-plan');
    assert.equal(docsCi.scope.fullQualification, false);
    assert.equal(docsCi.scope.browserDisposition, 'no-tests-required');
    assert.equal(docsCi.jobs.unit, 'success');
    assert.equal(docsCi.jobs.browser, 'skipped');
    assert.equal(docsCi.counts.planned, 0);
    assert.equal(docsCi.counts.unitTestsExecuted, 1);

    // 2. Docs-only CI + --skip-unit MUST fail closed before creating the output directory
    const docsSkipOut = join(dir, 'out-docs-skip');
    await assert.rejects(
      () => runQualification({
        cwd: okRepo,
        argv: ['--files', 'README.md', '--skip-unit', '--out', docsSkipOut],
        logger: quietLogger,
      }),
      /Refusing empty qualification plan/,
    );
    assert.equal(existsSync(docsSkipOut), false, 'rejected empty plan must not create output directory');

    // 3. Empty test/ directory (0 *.test.mjs files) MUST fail closed
    const emptyUnitRepo = join(dir, 'empty-unit-repo');
    makeFixtureRepo(emptyUnitRepo, { unitFiles: {} });
    const emptyUnitRes = await runQualification({
      cwd: emptyUnitRepo,
      argv: ['--unit-only', '--out', join(dir, 'out-empty-unit')],
      logger: quietLogger,
    });
    assert.equal(emptyUnitRes.exitCode, 1);
    assert.equal(emptyUnitRes.overallStatus, 'failed');
    assert.equal(emptyUnitRes.unit.files, 0);

    // 4. Test file where all tests are skipped (node --test exits 0 with pass 0) MUST fail closed
    const allSkippedRepo = join(dir, 'all-skipped-repo');
    makeFixtureRepo(allSkippedRepo, {
      unitFiles: { 'skipped.test.mjs': 'import test from "node:test"; test("skipped only", { skip: true }, () => {});\n' },
    });
    const allSkippedRes = await runQualification({
      cwd: allSkippedRepo,
      argv: ['--unit-only', '--out', join(dir, 'out-all-skipped')],
      logger: quietLogger,
    });
    assert.equal(allSkippedRes.exitCode, 1);
    assert.equal(allSkippedRes.overallStatus, 'failed');
    assert.equal(allSkippedRes.unit.testsExecuted, 1);
    assert.equal(allSkippedRes.unit.testsPassed, 0);
    assert.equal(allSkippedRes.unit.testsSkipped, 1);
    assert.match(allSkippedRes.problems.join('\n'), /reported 0 passing tests/);

    // 5. Real nonzero browser child exit status (42) fails closed
    const failBrowserRepo = join(dir, 'fail-browser-repo');
    makeFixtureRepo(failBrowserRepo, {
      browserBody: 'console.error("intentional exit 42"); process.exitCode = 42;\n',
    });
    const failBrowserRes = await runQualification({
      cwd: failBrowserRepo,
      argv: ['--skip-unit', '--suites', 'test:browser', '--out', join(dir, 'out-fail-42')],
      logger: quietLogger,
    });
    assert.equal(failBrowserRes.exitCode, 1);
    assert.equal(failBrowserRes.overallStatus, 'failed');
    assert.equal(failBrowserRes.results[0].exitCode, 42);
    assert.equal(failBrowserRes.results[0].status, 'failed');

    // 6. Divergent package.json script (R3-04) fails closed before running anything
    const divergentRepo = join(dir, 'divergent-repo');
    makeFixtureRepo(divergentRepo, {
      scripts: { 'test:browser': 'node test/different-script.mjs' },
    });
    await assert.rejects(
      () => runQualification({
        cwd: divergentRepo,
        argv: ['--skip-unit', '--suites', 'test:browser', '--out', join(dir, 'out-divergent')],
        logger: quietLogger,
      }),
      /does not match registered entry/,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('runQualification executes isolated before concurrent, reports intentional failures without retry, and preserves prior evidence', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'md-qualify-'));
  const outDir = join(dir, 'attempt-1');
  const order = [];
  const attempts = new Map();
  let inFlightIsolated = 0;
  let peakIsolated = 0;
  let inFlightConcurrent = 0;
  let peakConcurrent = 0;

  try {
    const summary = await runQualification({
      argv: ['--suites', 'test:tutorial:browser,test:browser,test:scoring:browser,test:menus:browser', '--concurrency', '2', '--out', outDir],
      cwd: root,
      logger: quietLogger,
      unitRunner: async () => ({ status: 'passed', exitCode: 0, elapsedSec: 0.2, seconds: 0, files: 1, testsExecuted: 5, testsPassed: 5, logFile: 'logs/unit.log' }),
      suiteRunner: async ({ suite, phase }) => {
        order.push([phase, suite]);
        attempts.set(suite, (attempts.get(suite) ?? 0) + 1);
        if (phase === 'isolated') {
          inFlightIsolated += 1;
          peakIsolated = Math.max(peakIsolated, inFlightIsolated);
          await new Promise((r) => setTimeout(r, 15));
          inFlightIsolated -= 1;
        } else {
          inFlightConcurrent += 1;
          peakConcurrent = Math.max(peakConcurrent, inFlightConcurrent);
          await new Promise((r) => setTimeout(r, 20));
          inFlightConcurrent -= 1;
        }
        const fail = suite === 'test:scoring:browser';
        return {
          suite,
          file: CONFIG.SUITES[suite].file,
          group: CONFIG.SUITES[suite].group,
          isolated: Boolean(CONFIG.SUITES[suite].isolated),
          phase,
          status: fail ? 'failed' : 'passed',
          exitCode: fail ? 1 : 0,
          elapsedSec: 0.02,
          seconds: 0,
          logFile: `logs/${suite}.log`,
        };
      },
    });

    assert.equal(summary.overallStatus, 'failed');
    assert.equal(summary.exitCode, 1);
    assert.equal(summary.counts.passed, 3);
    assert.equal(summary.counts.failed, 1);
    assert.equal(peakIsolated, 1, 'isolated phase strictly runs concurrency 1');
    assert.equal(peakConcurrent, 2, 'concurrent phase respects configured concurrency 2');
    assert.equal(order[0][0], 'isolated', 'isolated suites execute before concurrent pool');
    for (const [suite, count] of attempts.entries()) {
      assert.equal(count, 1, `${suite} must never be auto-retried`);
    }

    // Emitted CI results are readable by scripts/ci/verify-results.mjs and reproduce the failure.
    const verifyRun = spawnSync(
      process.execPath,
      [
        'scripts/ci/verify-results.mjs',
        '--plan', JSON.stringify(summary.planned),
        '--results-dir', join(outDir, 'ci-results'),
        '--job', 'plan=success',
        '--job', 'unit=success',
        '--job', `browser=${summary.jobs.browser}`,
      ],
      { cwd: root, encoding: 'utf8', env: { ...process.env, GITHUB_STEP_SUMMARY: '' } },
    );
    assert.equal(verifyRun.status, 1);
    assert.match(verifyRun.stdout, /Result: FAILED/);
    assert.match(verifyRun.stdout, /test:scoring:browser: failed/);

    // Re-running into the same --out directory MUST be refused so failed results cannot be concealed.
    const originalSummaryBytes = readFileSync(join(outDir, 'summary.json'));
    const originalOwnerBytes = readFileSync(join(outDir, 'owner.json'));
    assert.throws(() => assertImmutableOutputDir(outDir), /Refusing to reuse or overwrite existing qualification output directory/);
    assert.throws(() => acquireOutputDir(outDir), /Refusing to reuse or overwrite existing qualification output directory/);
    await assert.rejects(
      () => runQualification({
        argv: ['--suites', 'test:scoring:browser', '--out', outDir],
        cwd: root,
        logger: quietLogger,
        unitRunner: async () => ({ status: 'passed', exitCode: 0, elapsedSec: 0.1, seconds: 0 }),
        suiteRunner: async ({ suite }) => ({ suite, status: 'passed', exitCode: 0, elapsedSec: 0.1, seconds: 0 }),
      }),
      /Refusing to reuse or overwrite existing qualification output directory/,
    );
    assert.deepEqual(readFileSync(join(outDir, 'summary.json')), originalSummaryBytes);
    assert.deepEqual(readFileSync(join(outDir, 'owner.json')), originalOwnerBytes);

    // Subsequent rerun using a distinct --out directory succeeds without disturbing attempt-1.
    const rerunDir = join(dir, 'attempt-2-rerun');
    const rerun = await runQualification({
      argv: ['--skip-unit', '--suites', 'test:scoring:browser', '--out', rerunDir],
      cwd: root,
      logger: quietLogger,
      suiteRunner: async ({ suite, phase }) => ({
        suite,
        file: CONFIG.SUITES[suite].file,
        group: CONFIG.SUITES[suite].group,
        isolated: false,
        phase,
        status: 'passed',
        exitCode: 0,
        elapsedSec: 0.01,
        seconds: 0,
        logFile: `logs/${suite}.log`,
      }),
    });
    assert.equal(rerun.exitCode, 0);
    assert.equal(rerun.overallStatus, 'passed');
    assert.equal(rerun.mode, 'focused');
    assert.equal(rerun.scope.fullQualification, false);
    assert.notEqual(rerun.invocationId, summary.invocationId);
    assert.deepEqual(readFileSync(join(outDir, 'summary.json')), originalSummaryBytes);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('output directory ownership protects completed, failed, incomplete, logs-only, empty, file, and nested paths', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'md-qualify-dir-'));
  try {
    const repo = join(dir, 'repo');
    makeFixtureRepo(repo);

    // 1. Nested output path creates missing parent directories cleanly and acquires final component atomically
    const nestedOut = join(dir, 'nested', 'deep', 'level', 'run-1');
    const nestedRes = await runQualification({
      cwd: repo,
      argv: ['--skip-unit', '--suites', 'test:browser', '--out', nestedOut],
      logger: quietLogger,
    });
    assert.equal(nestedRes.exitCode, 0);
    assert.equal(existsSync(join(nestedOut, 'owner.json')), true);
    const owner = JSON.parse(readFileSync(join(nestedOut, 'owner.json'), 'utf8'));
    assert.equal(owner.invocationId, nestedRes.invocationId);

    // Refuses reuse of completed nested directory without touching files
    const completedBytes = readFileSync(join(nestedOut, 'summary.json'));
    await assert.rejects(
      () => runQualification({ cwd: repo, argv: ['--skip-unit', '--suites', 'test:browser', '--out', nestedOut], logger: quietLogger }),
      /Refusing to reuse or overwrite/,
    );
    assert.deepEqual(readFileSync(join(nestedOut, 'summary.json')), completedBytes);

    // Sibling under the same nested parent succeeds
    const nestedSibling = join(dir, 'nested', 'deep', 'level', 'run-2');
    const siblingRes = await runQualification({
      cwd: repo,
      argv: ['--skip-unit', '--suites', 'test:browser', '--out', nestedSibling],
      logger: quietLogger,
    });
    assert.equal(siblingRes.exitCode, 0);
    assert.notEqual(siblingRes.invocationId, nestedRes.invocationId);

    // 2. Existing logs-only directory is refused and original sentinel log is untouched
    const logsOnlyDir = join(dir, 'logs-only');
    mkdirSync(join(logsOnlyDir, 'logs'), { recursive: true });
    const sentinelPath = join(logsOnlyDir, 'logs', 'suite-test-browser.log');
    writeFileSync(sentinelPath, 'ORIGINAL_LOGS_ONLY_SENTINEL\n');
    await assert.rejects(
      () => runQualification({ cwd: repo, argv: ['--skip-unit', '--suites', 'test:browser', '--out', logsOnlyDir], logger: quietLogger }),
      /Refusing to reuse or overwrite/,
    );
    assert.equal(readFileSync(sentinelPath, 'utf8'), 'ORIGINAL_LOGS_ONLY_SENTINEL\n');
    assert.equal(existsSync(join(logsOnlyDir, 'summary.json')), false);

    // 3. Existing incomplete directory (owner.json + plan.json, no summary.json) is refused and untouched
    const incompleteDir = join(dir, 'incomplete');
    mkdirSync(incompleteDir);
    writeFileSync(join(incompleteDir, 'owner.json'), '{"invocationId":"prior-incomplete"}\n');
    writeFileSync(join(incompleteDir, 'plan.json'), '{"mode":"focused"}\n');
    await assert.rejects(
      () => runQualification({ cwd: repo, argv: ['--skip-unit', '--suites', 'test:browser', '--out', incompleteDir], logger: quietLogger }),
      /Refusing to reuse or overwrite/,
    );
    assert.equal(readFileSync(join(incompleteDir, 'owner.json'), 'utf8'), '{"invocationId":"prior-incomplete"}\n');
    assert.equal(existsSync(join(incompleteDir, 'summary.json')), false);

    // 4. Existing empty directory is refused
    const emptyDir = join(dir, 'empty-existing');
    mkdirSync(emptyDir);
    await assert.rejects(
      () => runQualification({ cwd: repo, argv: ['--skip-unit', '--suites', 'test:browser', '--out', emptyDir], logger: quietLogger }),
      /Refusing to reuse or overwrite/,
    );
    assert.equal(existsSync(join(emptyDir, 'owner.json')), false);

    // 5. Existing regular file at --out is refused and untouched
    const fileTarget = join(dir, 'existing-file');
    writeFileSync(fileTarget, 'DO_NOT_TOUCH');
    await assert.rejects(
      () => runQualification({ cwd: repo, argv: ['--skip-unit', '--suites', 'test:browser', '--out', fileTarget], logger: quietLogger }),
      /Refusing to reuse or overwrite/,
    );
    assert.equal(readFileSync(fileTarget, 'utf8'), 'DO_NOT_TOUCH');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('two independent OS processes racing for the same output directory enforce atomic single ownership across repeated trials', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'md-qualify-race-'));
  try {
    const repo = join(dir, 'repo');
    makeFixtureRepo(repo, {
      browserBody: [
        'const role = process.env.R3C_ROLE;',
        'const trial = process.env.R3C_TRIAL;',
        'console.log(`MARKER:${role}:TRIAL:${trial}`);',
        'await new Promise((r) => setTimeout(r, role === "failing" ? 80 : 180));',
        'process.exitCode = role === "failing" ? 42 : 0;',
        '',
      ].join('\n'),
    });

    // Synchronize two real independent Node processes right before runQualification() invokes
    // acquireOutputDir() (using the real, unmodified filesystem mkdirSync primitive).
    const workerScript = join(dir, 'race-worker.mjs');
    writeFileSync(workerScript, [
      "import { existsSync, writeFileSync } from 'node:fs';",
      "import { join } from 'node:path';",
      "const [qualifyHref, cwd, outDir, barrierDir] = process.argv.slice(2);",
      "const role = process.env.R3C_ROLE;",
      "const peer = role === 'failing' ? 'passing' : 'failing';",
      "const { runQualification } = await import(qualifyHref);",
      "writeFileSync(join(barrierDir, `${role}.ready`), String(process.pid));",
      "const deadline = Date.now() + 8000;",
      "while (!existsSync(join(barrierDir, `${peer}.ready`))) {",
      "  if (Date.now() > deadline) throw new Error('race barrier timeout');",
      "  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2);",
      "}",
      "// Optional tiny stagger to verify both failing-wins and passing-wins outcomes.",
      "const delayMs = Number(process.env.R3C_STAGGER_MS || '0');",
      "if (delayMs > 0) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, delayMs);",
      "try {",
      "  const summary = await runQualification({ cwd, argv: ['--skip-unit', '--suites', 'test:browser', '--out', outDir] });",
      "  process.stdout.write(JSON.stringify({ role, won: true, exitCode: summary.exitCode, invocationId: summary.invocationId }) + '\\n');",
      "  process.exitCode = summary.exitCode;",
      "} catch (error) {",
      "  process.stderr.write(error.message + '\\n');",
      "  process.stdout.write(JSON.stringify({ role, won: false, error: error.message }) + '\\n');",
      "  process.exitCode = 1;",
      "}",
      '',
    ].join('\n'));

    const spawnWorker = ({ role, trial, outDir, barrierDir, staggerMs = 0 }) => new Promise((resolveRun, rejectRun) => {
      const child = spawn(
        process.execPath,
        [workerScript, qualifyUrl, repo, outDir, barrierDir],
        {
          env: {
            ...process.env,
            R3C_ROLE: role,
            R3C_TRIAL: String(trial),
            R3C_STAGGER_MS: String(staggerMs),
          },
          stdio: ['ignore', 'pipe', 'pipe'],
        },
      );
      let stdout = '';
      let stderr = '';
      child.stdout.on('data', (chunk) => { stdout += chunk; });
      child.stderr.on('data', (chunk) => { stderr += chunk; });
      child.on('error', rejectRun);
      child.on('close', (code) => {
        const jsonLine = stdout.trim().split(/\r?\n/).reverse().find((l) => l.startsWith('{'));
        resolveRun({ role, code, stdout, stderr, meta: jsonLine ? JSON.parse(jsonLine) : null });
      });
    });

    // Run 8 repeated collision trials:
    // - Trials 0..4: simultaneous 0ms stagger (pure kernel race), including nested uncreated parent on trial 0
    // - Trials 5..6: failing invocation favored so passing invocation explicitly races a failing owner
    // - Trial 7: passing invocation favored so failing invocation explicitly races a passing owner
    let failingWinsCount = 0;
    let passingWinsCount = 0;
    for (let trial = 0; trial < 8; trial += 1) {
      const barrierDir = join(dir, `barrier-${trial}`);
      mkdirSync(barrierDir, { recursive: true });
      const sharedOut = trial === 0
        ? join(dir, 'nested-race-parent', 'deep', `shared-${trial}`)
        : join(dir, `shared-${trial}`);
      const failStagger = trial === 7 ? 25 : 0;
      const passStagger = (trial === 5 || trial === 6) ? 25 : 0;

      const [failProc, passProc] = await Promise.all([
        spawnWorker({ role: 'failing', trial, outDir: sharedOut, barrierDir, staggerMs: failStagger }),
        spawnWorker({ role: 'passing', trial, outDir: sharedOut, barrierDir, staggerMs: passStagger }),
      ]);

      const winners = [failProc, passProc].filter((p) => p.meta?.won === true);
      const losers = [failProc, passProc].filter((p) => p.meta?.won === false);
      assert.equal(winners.length, 1, `trial ${trial}: exactly one process must win directory ownership`);
      assert.equal(losers.length, 1, `trial ${trial}: exactly one process must lose directory ownership`);
      assert.equal(losers[0].code, 1, `trial ${trial}: losing process must exit 1`);
      assert.match(losers[0].stderr, /Refusing to reuse or overwrite existing qualification output directory/);

      const winner = winners[0];
      const loser = losers[0];
      const owner = JSON.parse(readFileSync(join(sharedOut, 'owner.json'), 'utf8'));
      const planJson = JSON.parse(readFileSync(join(sharedOut, 'plan.json'), 'utf8'));
      const summary = JSON.parse(readFileSync(join(sharedOut, 'summary.json'), 'utf8'));
      const suiteLog = readFileSync(join(sharedOut, 'logs', 'suite-test-browser.log'), 'utf8');

      // Single-invocation attribution across owner.json, plan.json, summary.json, and suite log
      assert.equal(owner.invocationId, winner.meta.invocationId);
      assert.equal(planJson.invocationId, winner.meta.invocationId);
      assert.equal(summary.invocationId, winner.meta.invocationId);
      assert.ok(suiteLog.includes(`# InvocationId: ${winner.meta.invocationId}`), 'suite log carries winner invocationId');

      // No mixed suite logs: only winner's stdout marker appears, never loser's
      assert.ok(suiteLog.includes(`MARKER:${winner.role}:TRIAL:${trial}`), 'winner marker present');
      assert.ok(!suiteLog.includes(`MARKER:${loser.role}:TRIAL:${trial}`), 'loser marker must never appear');

      if (winner.role === 'failing') {
        failingWinsCount += 1;
        assert.equal(winner.code, 1);
        assert.equal(summary.overallStatus, 'failed');
        assert.equal(summary.exitCode, 1);
        assert.equal(summary.results[0].exitCode, 42);
        assert.ok(suiteLog.includes('# ExitCode: 42'), 'original failure exit footer preserved');
        assert.ok(!suiteLog.includes('# ExitCode: 0'), 'passing footer must not overwrite failure log');
      } else {
        passingWinsCount += 1;
        assert.equal(winner.code, 0);
        assert.equal(summary.overallStatus, 'passed');
        assert.equal(summary.exitCode, 0);
        assert.equal(summary.results[0].exitCode, 0);
        assert.ok(suiteLog.includes('# ExitCode: 0'));
      }
    }

    assert.ok(failingWinsCount >= 2, `expected >= 2 failing-owner trials (got ${failingWinsCount})`);
    assert.ok(passingWinsCount >= 1, `expected >= 1 passing-owner trials (got ${passingWinsCount})`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('interrupted owning process preserves partial evidence, cannot be mistaken for pass, and blocks reuse', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'md-qualify-interrupt-'));
  const childPidFile = join(dir, 'child.pid');
  try {
    const repo = join(dir, 'repo');
    makeFixtureRepo(repo, {
      browserBody: [
        "import { writeFileSync } from 'node:fs';",
        `writeFileSync(${JSON.stringify(childPidFile)}, String(process.pid));`,
        'console.log("PARTIAL_RUN_STARTED");',
        'setTimeout(() => {}, 20_000);',
        '',
      ].join('\n'),
    });

    const runnerWrapper = join(dir, 'run-interrupt-target.mjs');
    writeFileSync(
      runnerWrapper,
      `import { runQualification } from ${JSON.stringify(qualifyUrl)};\n`
      + 'const s = await runQualification({ cwd: process.argv[2], argv: process.argv.slice(3), exitOnSignal: true });\n'
      + 'process.exitCode = s.exitCode ?? 0;\n',
    );
    const outDir = join(dir, 'interrupted-run');
    const runner = spawn(
      process.execPath,
      [runnerWrapper, repo, '--skip-unit', '--suites', 'test:browser', '--out', outDir],
      { cwd: repo, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    const runnerClosed = new Promise((resolveRun) => runner.once('close', (code, signal) => resolveRun({ code, signal })));

    for (let i = 0; i < 120 && !existsSync(childPidFile); i += 1) {
      await delay(25);
    }
    assert.equal(existsSync(childPidFile), true, 'owned suite child should have started');
    runner.kill('SIGTERM');
    const rc = await runnerClosed;
    assert.notEqual(rc.code, 0, 'interrupted runner must not exit 0');

    // Partial evidence (owner.json, plan.json, partial suite log) is preserved on disk
    assert.equal(existsSync(join(outDir, 'owner.json')), true);
    assert.equal(existsSync(join(outDir, 'plan.json')), true);
    assert.equal(existsSync(join(outDir, 'logs', 'suite-test-browser.log')), true);
    if (existsSync(join(outDir, 'summary.json'))) {
      const summary = JSON.parse(readFileSync(join(outDir, 'summary.json'), 'utf8'));
      assert.equal(summary.completed, false);
      assert.notEqual(summary.overallStatus, 'passed');
      assert.notEqual(summary.exitCode, 0);
    }

    // Official CI verifier rejects the incomplete run's ci-results directory
    const ver = spawnSync(
      process.execPath,
      [
        'scripts/ci/verify-results.mjs',
        '--plan', JSON.stringify(['test:browser']),
        '--results-dir', join(outDir, 'ci-results'),
        '--job', 'plan=success',
        '--job', 'unit=success',
        '--job', 'browser=success',
      ],
      { cwd: root, encoding: 'utf8', env: { ...process.env, GITHUB_STEP_SUMMARY: '' } },
    );
    assert.equal(ver.status, 1);
    assert.match(ver.stdout, /test:browser was planned but has no passing result/);

    // Subsequent invocation targeting the interrupted directory MUST fail without modifying it
    const ownerBefore = readFileSync(join(outDir, 'owner.json'));
    const planBefore = readFileSync(join(outDir, 'plan.json'));
    await assert.rejects(
      () => runQualification({ cwd: repo, argv: ['--skip-unit', '--suites', 'test:browser', '--out', outDir], logger: quietLogger }),
      /Refusing to reuse or overwrite/,
    );
    assert.deepEqual(readFileSync(join(outDir, 'owner.json')), ownerBefore);
    assert.deepEqual(readFileSync(join(outDir, 'plan.json')), planBefore);
  } finally {
    if (existsSync(childPidFile)) {
      try { process.kill(Number(readFileSync(childPidFile, 'utf8')), 'SIGTERM'); } catch {}
    }
    rmSync(dir, { recursive: true, force: true });
  }
});

test('qualify CLI supports --dry-run and exits non-zero on empty plan, unknown suite, or existing output dir', () => {
  const dry = spawnSync(process.execPath, ['scripts/ci/qualify.mjs', '--dry-run', '--files', 'src/controller.js'], {
    cwd: root,
    encoding: 'utf8',
  });
  assert.equal(dry.status, 0, dry.stderr);
  const parsed = JSON.parse(dry.stdout);
  assert.equal(parsed.mode, 'ci-plan');
  assert.equal(parsed.ciPlan.tier, 2);
  assert.ok(parsed.planned.includes('test:tour:browser'), 'controller plan includes Tour suite');

  // Independent R3-01 CLI reproduction must exit 1 and never create the output directory
  const dir = mkdtempSync(join(tmpdir(), 'md-qualify-cli-'));
  try {
    const emptyOut = join(dir, 'should-not-exist');
    const zeroCli = spawnSync(
      process.execPath,
      ['scripts/ci/qualify.mjs', '--files', 'README.md', '--skip-unit', '--out', emptyOut],
      { cwd: root, encoding: 'utf8' },
    );
    assert.equal(zeroCli.status, 1);
    assert.match(zeroCli.stderr, /Refusing empty qualification plan/);
    assert.equal(existsSync(emptyOut), false);

    const bad = spawnSync(process.execPath, ['scripts/ci/qualify.mjs', '--suites', 'test:does-not-exist:browser'], {
      cwd: root,
      encoding: 'utf8',
    });
    assert.equal(bad.status, 1);
    assert.match(bad.stderr, /Unknown browser suite/);

    const existingDir = join(dir, 'existing');
    mkdirSync(existingDir);
    writeFileSync(join(existingDir, 'summary.json'), '{"overallStatus":"failed"}\n');
    const overwrite = spawnSync(process.execPath, ['scripts/ci/qualify.mjs', '--unit-only', '--out', existingDir], {
      cwd: root,
      encoding: 'utf8',
    });
    assert.equal(overwrite.status, 1);
    assert.match(overwrite.stderr, /Refusing to reuse or overwrite existing qualification output directory/);
    assert.equal(readFileSync(join(existingDir, 'summary.json'), 'utf8'), '{"overallStatus":"failed"}\n');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
