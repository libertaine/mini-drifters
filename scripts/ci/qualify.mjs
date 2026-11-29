// Supported local qualification runner for Mini Drifters.
//
// Extends scripts/ci/ (test-plan.config.mjs, select-tests.mjs, verify-results.mjs) using
// package.json and SUITES as the single authoritative inventory. Runs unit tests and browser
// suites (Chromium + Firefox), strictly isolating timing-sensitive suites (`isolated: true`)
// at concurrency 1 while running remaining suites at configurable concurrency (default 2).
//
// Guarantees:
// - Never reports success after executing zero tests (empty plans and zero-test unit runs fail).
// - Never auto-retries failed suites.
// - Acquires exclusive ownership of each output directory atomically via non-recursive mkdir
//   plus exclusive owner/artifact file creation (O_CREAT|O_EXCL), preventing concurrent or
//   subsequent invocations from overwriting completed, failed, incomplete, or active evidence.
// - Validates package.json script mappings, result schemas, child exit codes, and on-disk
//   CI result files via scripts/ci/verify-results.mjs.
import { spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { hostname } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as CONFIG from './test-plan.config.mjs';
import { changedFiles, plan as selectPlan, suitesIn } from './select-tests.mjs';
import { readResultFiles, validateResultRecord, verify } from './verify-results.mjs';

const DEFAULT_ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const DEFAULT_CONCURRENCY = 2;

export const USAGE = `Usage: npm run test:qualify -- [options] [suite ...]

Scope options (default: full unit suite + all registered browser suites):
  --unit-only                Run only the unit test suite (0 browser suites)
  --skip-unit                Skip the unit test suite (requires at least one browser suite)
  --suites <a,b,...>         Run specific browser suites (non-empty comma-separated list)
  --suite <name>             Add a specific browser suite (repeatable)
  --group <name>             Run all suites in one CI group (${CONFIG.GROUPS.join(', ')})
  --isolated-only            Run only timing-sensitive suites (isolated: true)
  --concurrent-only          Run only non-isolated browser suites
  --files <a,b,...>          Run the CI-selected plan for these changed paths
  --event <name>             Run the CI-selected plan for an event (push, workflow_dispatch, pull_request)
  --base <sha> --head <sha>  Commit range when using --event pull_request

Scheduling & environment options:
  --concurrency <N>          Concurrency for non-isolated browser suites (default: ${DEFAULT_CONCURRENCY})
  --isolate                  Run timing-sensitive suites strictly one at a time (default)
  --no-isolate               Allow timing-sensitive suites in the concurrent pool
  --isolate-all              Run every selected browser suite serially (concurrency = 1)
  --playwright <path>        Path to playwright/index.mjs (or set PLAYWRIGHT_PATH)
  --out <dir>                Fresh, non-existent output directory for logs and JSON
  --dry-run                  Print the resolved qualification plan as JSON and exit 0
  --help                     Show this help message
`;

export function safeSuiteName(suite) {
  return suite.replace(/[:/\\]/g, '-');
}

export function isIsolatedSuite(suite, config = CONFIG) {
  return Boolean(Object.hasOwn(config.SUITES, suite) && config.SUITES[suite]?.isolated);
}

export function partitionSuites(suites, config = CONFIG, { isolate = true, isolateAll = false } = {}) {
  if (isolateAll) return { isolated: [...suites], concurrent: [] };
  if (!isolate) return { isolated: [], concurrent: [...suites] };
  const isolated = [];
  const concurrent = [];
  for (const suite of suites) {
    if (isIsolatedSuite(suite, config)) isolated.push(suite);
    else concurrent.push(suite);
  }
  return { isolated, concurrent };
}

function parseNonEmptyCommaList(raw, flag) {
  if (typeof raw !== 'string' || !raw.trim()) {
    throw new Error(`${flag} requires a non-empty comma-separated list`);
  }
  const parts = raw.split(',').map((item) => item.trim());
  if (parts.length === 0 || parts.some((item) => !item)) {
    throw new Error(`${flag} contains an empty item (got "${raw}")`);
  }
  return parts;
}

export function parseArgs(argv, env = process.env) {
  const opts = {
    unit: true,
    unitOnly: false,
    suites: [],
    suitesSpecified: false,
    group: null,
    isolatedOnly: false,
    concurrentOnly: false,
    files: null,
    filesSpecified: false,
    event: null,
    base: null,
    head: null,
    concurrency: DEFAULT_CONCURRENCY,
    isolate: true,
    isolateAll: false,
    playwright: env.PLAYWRIGHT_PATH || null,
    out: null,
    dryRun: false,
    help: false,
  };

  let isolateFlagSeen = false;
  let noIsolateFlagSeen = false;
  const singleFlagsSeen = new Set();

  const markSingle = (flag) => {
    if (singleFlagsSeen.has(flag)) throw new Error(`${flag} may only be specified once`);
    singleFlagsSeen.add(flag);
  };

  const nextValue = (flag, i) => {
    const val = argv[i + 1];
    if (val === undefined || val.startsWith('--')) throw new Error(`${flag} requires a value`);
    return val;
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg === '--unit-only') opts.unitOnly = true;
    else if (arg === '--skip-unit') opts.unit = false;
    else if (arg === '--isolated-only') opts.isolatedOnly = true;
    else if (arg === '--concurrent-only') opts.concurrentOnly = true;
    else if (arg === '--isolate') {
      isolateFlagSeen = true;
      opts.isolate = true;
    } else if (arg === '--no-isolate') {
      noIsolateFlagSeen = true;
      opts.isolate = false;
    } else if (arg === '--isolate-all') opts.isolateAll = true;
    else if (arg === '--dry-run') opts.dryRun = true;
    else if (arg === '--suites') {
      const val = nextValue(arg, i++);
      opts.suitesSpecified = true;
      opts.suites.push(...parseNonEmptyCommaList(val, '--suites'));
    } else if (arg === '--suite') {
      const val = nextValue(arg, i++).trim();
      if (!val) throw new Error('--suite requires a non-empty browser suite name');
      opts.suitesSpecified = true;
      opts.suites.push(val);
    } else if (arg === '--group') {
      markSingle('--group');
      const val = nextValue(arg, i++).trim();
      if (!val) throw new Error('--group requires a non-empty CI group name');
      opts.group = val;
    } else if (arg === '--files') {
      markSingle('--files');
      const val = nextValue(arg, i++);
      opts.filesSpecified = true;
      opts.files = parseNonEmptyCommaList(val, '--files');
    } else if (arg === '--event') {
      markSingle('--event');
      const val = nextValue(arg, i++).trim();
      if (!val) throw new Error('--event requires a non-empty event name');
      opts.event = val;
    } else if (arg === '--base') {
      markSingle('--base');
      const val = nextValue(arg, i++).trim();
      if (!val) throw new Error('--base requires a non-empty commit SHA');
      opts.base = val;
    } else if (arg === '--head') {
      markSingle('--head');
      const val = nextValue(arg, i++).trim();
      if (!val) throw new Error('--head requires a non-empty commit SHA');
      opts.head = val;
    } else if (arg === '--concurrency') {
      markSingle('--concurrency');
      const raw = nextValue(arg, i++);
      const parsed = Number(raw);
      if (!Number.isInteger(parsed) || parsed < 1) {
        throw new Error(`--concurrency must be a positive integer (got "${raw}")`);
      }
      opts.concurrency = parsed;
    } else if (arg === '--playwright') {
      markSingle('--playwright');
      const val = nextValue(arg, i++).trim();
      if (!val) throw new Error('--playwright requires a non-empty path');
      opts.playwright = val;
    } else if (arg === '--out') {
      markSingle('--out');
      const val = nextValue(arg, i++).trim();
      if (!val) throw new Error('--out requires a non-empty directory path');
      opts.out = val;
    } else if (arg.startsWith('--')) {
      throw new Error(`Unknown option: ${arg}`);
    } else {
      const val = arg.trim();
      if (!val) throw new Error('Browser suite name must be non-empty');
      opts.suitesSpecified = true;
      opts.suites.push(val);
    }
  }

  if (opts.unitOnly && !opts.unit) {
    throw new Error('--unit-only and --skip-unit cannot be combined');
  }
  if (opts.isolatedOnly && opts.concurrentOnly) {
    throw new Error('--isolated-only and --concurrent-only cannot be combined');
  }
  if (isolateFlagSeen && noIsolateFlagSeen) {
    throw new Error('--isolate and --no-isolate cannot be combined');
  }
  if (noIsolateFlagSeen && opts.isolateAll) {
    throw new Error('--no-isolate and --isolate-all cannot be combined');
  }
  if (opts.filesSpecified && opts.event) {
    throw new Error('--files and --event cannot be combined');
  }
  if (opts.base !== null || opts.head !== null) {
    if (opts.filesSpecified) {
      throw new Error('--base and --head cannot be combined with --files');
    }
    if (opts.event !== 'pull_request') {
      throw new Error('--base and --head require --event pull_request');
    }
    if (!opts.base || !opts.head) {
      throw new Error('--event pull_request requires both --base and --head');
    }
  }
  return opts;
}

/**
 * Shared validation ensuring every planned browser suite's package.json command matches
 * its registered entry file (`node <entry.file>`). Prevents local execution from diverging
 * from the authoritative npm script run by hosted CI.
 */
export function validateSuiteCommands({ planned, scripts, config = CONFIG }) {
  if (!scripts || typeof scripts !== 'object') return;
  for (const suite of planned) {
    if (!Object.hasOwn(config.SUITES, suite)) {
      throw new Error(`Browser suite "${suite}" is not registered in scripts/ci/test-plan.config.mjs`);
    }
    if (!Object.hasOwn(scripts, suite) || typeof scripts[suite] !== 'string') {
      throw new Error(`Browser suite "${suite}" is not defined in package.json scripts`);
    }
    const expected = `node ${config.SUITES[suite].file}`;
    const actual = scripts[suite].trim();
    if (actual !== expected) {
      throw new Error(
        `Browser suite "${suite}" script in package.json ("${actual}") does not match registered entry "${expected}"`,
      );
    }
  }
}

/**
 * Shared qualification plan invariant validator. Enforces:
 * - Explicit scope metadata
 * - Non-empty executable work (unit enabled OR >= 1 browser suite)
 * - Full qualification completeness (unit + complete registered browser inventory)
 * - Unique, registered browser suites
 * - Authoritative package.json command alignment when scripts are provided
 */
export function validateQualificationPlan(plan, { available = null, config = CONFIG, scripts = null } = {}) {
  if (!plan || typeof plan !== 'object') {
    throw new Error('Qualification plan is missing');
  }
  if (typeof plan.mode !== 'string' || !plan.mode.trim()) {
    throw new Error('Qualification plan must explicitly identify its mode');
  }
  if (!Array.isArray(plan.planned)) {
    throw new Error('Qualification plan must include a planned suite array');
  }

  const hasUnit = Boolean(plan.unit);
  const hasBrowsers = plan.planned.length > 0;
  if (!hasUnit && !hasBrowsers) {
    if (plan.mode === 'ci-plan') {
      throw new Error(
        'Refusing empty qualification plan: CI selection requires 0 browser suites and --skip-unit disabled the unit suite (0 executable tests). '
        + 'Remove --skip-unit to execute the required unit regression for this Tier 1 change.',
      );
    }
    throw new Error('Refusing empty qualification plan: resolved plan contains 0 executable tests (unit disabled and 0 browser suites planned)');
  }

  const seen = new Set();
  for (const suite of plan.planned) {
    if (typeof suite !== 'string' || !suite.trim()) {
      throw new Error('Qualification plan contains an invalid browser suite name');
    }
    if (seen.has(suite)) {
      throw new Error(`Qualification plan contains duplicate browser suite "${suite}"`);
    }
    seen.add(suite);
    if (Array.isArray(available) && !available.includes(suite)) {
      throw new Error(`Planned browser suite "${suite}" is not defined in package.json`);
    }
    if (!Object.hasOwn(config.SUITES, suite)) {
      throw new Error(`Browser suite "${suite}" is not registered in scripts/ci/test-plan.config.mjs`);
    }
  }

  if (plan.mode === 'full') {
    if (!hasUnit) {
      throw new Error('Full qualification requires the unit test suite (cannot combine full mode with --skip-unit)');
    }
    if (Array.isArray(available) && plan.planned.length !== available.length) {
      throw new Error(
        `Full qualification requires the complete registered inventory (${available.length} browser suites, got ${plan.planned.length})`,
      );
    }
  }

  if (scripts) {
    validateSuiteCommands({ planned: plan.planned, scripts, config });
  }
}

export function buildQualificationPlan({
  available,
  config = CONFIG,
  options,
  cwd = DEFAULT_ROOT,
  changedFilesFn = changedFiles,
  scripts = null,
}) {
  if (!Array.isArray(available) || available.length === 0) {
    throw new Error('No browser suites found in package.json');
  }

  let mode = 'full';
  let ciPlan = null;
  let selected = [];

  const suitesRequested = Boolean(options.suitesSpecified || (Array.isArray(options.suites) && options.suites.length > 0));
  const filesRequested = Boolean(options.filesSpecified || (Array.isArray(options.files) && options.files.length > 0));

  const scopeCount = [
    Boolean(options.unitOnly),
    suitesRequested,
    Boolean(options.group),
    Boolean(options.isolatedOnly),
    Boolean(options.concurrentOnly),
    Boolean(filesRequested || options.event),
  ].filter(Boolean).length;

  if (scopeCount > 1) {
    throw new Error('Choose only one scope selector (--unit-only, --suites, --group, --isolated-only, --concurrent-only, or --files/--event)');
  }

  if (options.unitOnly) {
    mode = 'unit-only';
    selected = [];
  } else if (suitesRequested) {
    mode = 'focused';
    if (!Array.isArray(options.suites) || options.suites.length === 0) {
      throw new Error('--suites requires at least one browser suite name');
    }
    const seen = new Set();
    for (const suite of options.suites) {
      if (!available.includes(suite)) {
        throw new Error(`Unknown browser suite "${suite}" (not defined in package.json)`);
      }
      if (!Object.hasOwn(config.SUITES, suite)) {
        throw new Error(`Browser suite "${suite}" is not registered in scripts/ci/test-plan.config.mjs`);
      }
      if (!seen.has(suite)) {
        seen.add(suite);
        selected.push(suite);
      }
    }
  } else if (options.group) {
    if (!config.GROUPS.includes(options.group)) {
      throw new Error(`Unknown CI group "${options.group}" (expected one of: ${config.GROUPS.join(', ')})`);
    }
    mode = `group:${options.group}`;
    selected = available.filter((suite) => Object.hasOwn(config.SUITES, suite) && config.SUITES[suite]?.group === options.group);
    if (selected.length === 0) {
      throw new Error(`CI group "${options.group}" has no registered suites`);
    }
  } else if (options.isolatedOnly) {
    mode = 'isolated-only';
    selected = available.filter((suite) => isIsolatedSuite(suite, config));
    if (selected.length === 0) {
      throw new Error('--isolated-only matched no registered browser suites');
    }
  } else if (options.concurrentOnly) {
    mode = 'concurrent-only';
    selected = available.filter((suite) => !isIsolatedSuite(suite, config));
    if (selected.length === 0) {
      throw new Error('--concurrent-only matched no registered browser suites');
    }
  } else if (filesRequested || options.event) {
    mode = 'ci-plan';
    const event = options.event ?? 'pull_request';
    let changes = [];
    if (filesRequested) {
      if (!Array.isArray(options.files) || options.files.length === 0) {
        throw new Error('--files requires at least one file path');
      }
      changes = options.files.map((path) => ({ status: 'M', path }));
    } else if (event === 'pull_request') {
      ({ changes } = changedFilesFn({ base: options.base, head: options.head, cwd }));
    }
    ciPlan = selectPlan({ event, changes, available, config });
    selected = ciPlan.selected.map((entry) => entry.suite);
  } else {
    mode = options.unit ? 'full' : 'browser-only';
    selected = [...available];
  }

  const { isolated, concurrent } = partitionSuites(selected, config, {
    isolate: options.isolate,
    isolateAll: options.isolateAll,
  });

  const concurrency = options.isolateAll ? 1 : options.concurrency;
  const phases = [];
  if (isolated.length > 0) {
    phases.push({ name: 'isolated', concurrency: 1, suites: isolated });
  }
  if (concurrent.length > 0) {
    phases.push({ name: concurrency === 1 ? 'serial' : `concurrent-c${concurrency}`, concurrency, suites: concurrent });
  }

  const planned = [...isolated, ...concurrent];
  const fullQualification = Boolean(
    options.unit
    && planned.length === available.length
    && (mode === 'full' || (mode === 'ci-plan' && Boolean(ciPlan?.full))),
  );
  const browserDisposition = planned.length > 0
    ? 'required'
    : (ciPlan ? 'no-tests-required' : 'excluded-by-mode');

  const resolvedPlan = {
    mode,
    scope: {
      mode,
      fullQualification,
      unitRequested: Boolean(options.unit),
      browserRequested: planned.length > 0,
      browserDisposition,
      requestedBrowserCount: planned.length,
      registeredBrowserCount: available.length,
    },
    unit: Boolean(options.unit),
    planned,
    isolated,
    concurrent,
    concurrency,
    isolate: options.isolate,
    isolateAll: options.isolateAll,
    phases,
    ciPlan: ciPlan ? { tier: ciPlan.tier, full: ciPlan.full, summary: ciPlan.summary } : null,
  };

  validateQualificationPlan(resolvedPlan, { available, config, scripts });
  return resolvedPlan;
}

export async function runPool(items, concurrency, worker) {
  const limit = Math.max(1, Math.min(concurrency, items.length || 1));
  const results = new Array(items.length);
  let nextIndex = 0;

  async function lane() {
    while (nextIndex < items.length) {
      const idx = nextIndex++;
      results[idx] = await worker(items[idx], idx);
    }
  }

  await Promise.all(Array.from({ length: limit }, () => lane()));
  return results;
}

/**
 * Atomically acquires exclusive ownership of a new qualification output directory.
 *
 * Parent directories are created separately from the final directory component. The final
 * component is created non-recursively so the operating system kernel guarantees that at
 * most one process succeeds and any existing directory (completed, failed, incomplete,
 * logs-only, empty, or regular file) fails with EEXIST without modifying a single byte.
 */
export function acquireOutputDir(outDir, metadata = {}) {
  if (typeof outDir !== 'string' || !outDir.trim()) {
    throw new Error('Output directory path must be a non-empty string');
  }
  const resolved = resolve(outDir);
  const parent = dirname(resolved);
  if (parent === resolved) {
    throw new Error(`Refusing to use filesystem root "${resolved}" as qualification output directory`);
  }

  mkdirSync(parent, { recursive: true });
  try {
    mkdirSync(resolved);
  } catch (error) {
    if (error?.code === 'EEXIST') {
      throw new Error(
        `Refusing to reuse or overwrite existing qualification output directory "${resolved}". `
        + 'Choose a fresh, non-existent --out directory so completed, failed, incomplete, or active evidence is preserved.',
      );
    }
    throw error;
  }

  const invocationId = metadata.invocationId ?? randomUUID();
  const startedAt = metadata.startedAt ?? new Date().toISOString();
  const owner = {
    schemaVersion: 1,
    invocationId,
    pid: process.pid,
    ppid: process.ppid,
    hostname: hostname(),
    startedAt,
    outDir: resolved,
    mode: metadata.mode ?? null,
    cwd: metadata.cwd ?? null,
  };

  // Exclusive ownership marker and child directories inside the exclusively owned root.
  writeFileSync(join(resolved, 'owner.json'), `${JSON.stringify(owner, null, 2)}\n`, { flag: 'wx' });
  mkdirSync(join(resolved, 'logs'));
  mkdirSync(join(resolved, 'ci-results'));

  return { outDir: resolved, invocationId, startedAt, owner };
}

/**
 * Non-mutating check retained for callers inspecting whether an output directory is already occupied.
 * Execution paths MUST use `acquireOutputDir()` rather than checking before creating.
 */
export function assertImmutableOutputDir(outDir) {
  if (existsSync(outDir)) {
    throw new Error(
      `Refusing to reuse or overwrite existing qualification output directory "${outDir}". `
      + 'Choose a fresh, non-existent --out directory to preserve existing evidence.',
    );
  }
}

/**
 * Parse Node.js built-in test runner summary lines (`ℹ` spec reporter or `#` TAP reporter).
 */
export function parseNodeTestOutput(text) {
  // Strip ANSI escape sequences (e.g. FORCE_COLOR=1) before parsing Node test summary counts.
  const source = typeof text === 'string' ? text.replace(/\x1b\[[0-9;]*m/g, '') : '';
  const lastNumber = (label) => {
    const re = new RegExp(`(?:^|\\r?\\n)\\s*(?:ℹ|#)\\s*${label}\\s+(\\d+)\\b`, 'g');
    let match = null;
    let last = null;
    while ((match = re.exec(source)) !== null) {
      last = Number(match[1]);
    }
    return last;
  };
  return {
    testsExecuted: lastNumber('tests'),
    testsPassed: lastNumber('pass'),
    testsFailed: lastNumber('fail'),
    testsCancelled: lastNumber('cancelled'),
    testsSkipped: lastNumber('skipped'),
    testsTodo: lastNumber('todo'),
  };
}

export function discoverUnitTestFiles(cwd) {
  const testDir = join(cwd, 'test');
  const testFiles = readdirSync(testDir)
    .filter((f) => f.endsWith('.test.mjs'))
    .sort()
    .map((f) => join('test', f));
  return { testDir, testFiles };
}

function validateUnitOutcome(plan, unitResult) {
  const problems = [];
  if (!plan.unit) {
    return { status: 'skipped', validPass: false, problems };
  }
  if (!unitResult || typeof unitResult !== 'object') {
    problems.push('unit suite was required by the plan but produced no result');
    return { status: 'failure', validPass: false, problems };
  }

  let failed = unitResult.status !== 'passed';
  if (unitResult.spawnError) {
    failed = true;
    problems.push(`unit suite failed to start: ${unitResult.spawnError}`);
  }
  if (unitResult.signal) {
    failed = true;
    problems.push(`unit suite terminated by signal ${unitResult.signal}`);
  }
  if (Object.hasOwn(unitResult, 'exitCode') && unitResult.exitCode !== 0) {
    failed = true;
    problems.push(`unit suite exited with code ${unitResult.exitCode}`);
  }
  if (Object.hasOwn(unitResult, 'files') && !(typeof unitResult.files === 'number' && unitResult.files > 0)) {
    failed = true;
    problems.push(`unit suite discovered ${unitResult.files} test files (expected at least 1)`);
  }
  if (Object.hasOwn(unitResult, 'testsExecuted') && !(typeof unitResult.testsExecuted === 'number' && unitResult.testsExecuted > 0)) {
    failed = true;
    problems.push(`unit suite executed ${unitResult.testsExecuted} tests (expected at least 1)`);
  }
  if (Object.hasOwn(unitResult, 'testsPassed') && !(typeof unitResult.testsPassed === 'number' && unitResult.testsPassed > 0)) {
    failed = true;
    problems.push(`unit suite reported ${unitResult.testsPassed} passing tests (expected at least 1)`);
  }
  if (Object.hasOwn(unitResult, 'testsFailed') && typeof unitResult.testsFailed === 'number' && unitResult.testsFailed > 0) {
    failed = true;
    problems.push(`unit suite reported ${unitResult.testsFailed} failing tests`);
  }
  if (Object.hasOwn(unitResult, 'testsCancelled') && typeof unitResult.testsCancelled === 'number' && unitResult.testsCancelled > 0) {
    failed = true;
    problems.push(`unit suite reported ${unitResult.testsCancelled} cancelled tests`);
  }
  if (unitResult.error && failed) {
    problems.push(`unit suite error: ${unitResult.error}`);
  }

  return { status: failed ? 'failure' : 'success', validPass: !failed, problems };
}

export function evaluateQualification({
  plan,
  unitResult,
  browserResults,
  ciResultsDir = null,
  verifyFn = verify,
}) {
  const problems = [];
  const planned = Array.isArray(plan?.planned) ? plan.planned : [];
  const hasUnit = Boolean(plan?.unit);

  if (!hasUnit && planned.length === 0) {
    problems.push('qualification plan contains zero executable tests (unit disabled and 0 browser suites planned)');
  }

  const unitEval = validateUnitOutcome(plan ?? { unit: false }, unitResult);
  problems.push(...unitEval.problems);

  const rawBrowser = Array.isArray(browserResults) ? browserResults : null;
  if (!rawBrowser) {
    problems.push('browserResults must be an array');
  }

  const ciResults = [];
  const validRecords = [];
  let malformedCount = 0;
  const seenSuites = new Map();

  for (let i = 0; i < (rawBrowser?.length ?? 0); i += 1) {
    const r = rawBrowser[i];
    const recordIssues = validateResultRecord(r, { requireSeconds: false, label: `browserResults[${i}]` });
    if (recordIssues.length > 0) {
      malformedCount += 1;
      problems.push(...recordIssues);
      continue;
    }

    let effectiveStatus = r.status;
    if (r.spawnError) {
      effectiveStatus = 'failed';
      problems.push(`${r.suite}: failed to start (${r.spawnError})`);
    }
    if (r.signal) {
      effectiveStatus = 'failed';
      problems.push(`${r.suite}: terminated by signal ${r.signal}`);
    }
    if (Object.hasOwn(r, 'exitCode') && r.exitCode !== 0) {
      effectiveStatus = 'failed';
      if (r.status === 'passed') {
        problems.push(`${r.suite}: claimed passed with nonzero exit code ${r.exitCode}`);
      }
    }

    seenSuites.set(r.suite, (seenSuites.get(r.suite) ?? 0) + 1);
    validRecords.push({ ...r, status: effectiveStatus });
    const ciRow = { suite: r.suite, status: effectiveStatus };
    if (Object.hasOwn(r, 'seconds') && r.seconds !== undefined) ciRow.seconds = r.seconds;
    ciResults.push(ciRow);
  }

  const duplicateSuites = [...seenSuites.entries()].filter(([, c]) => c > 1).map(([s]) => s);
  const plannedSet = new Set(planned);
  const unexpectedSuites = validRecords.filter((r) => !plannedSet.has(r.suite)).map((r) => r.suite);
  const passedSuiteSet = new Set(
    validRecords.filter((r) => r.status === 'passed' && plannedSet.has(r.suite) && seenSuites.get(r.suite) === 1).map((r) => r.suite),
  );
  const missingSuites = planned.filter((suite) => !seenSuites.has(suite));
  const failedSuites = validRecords.filter((r) => r.status !== 'passed').length;

  let diskErrors = [];
  let verifyResults = ciResults;
  if (ciResultsDir !== null && ciResultsDir !== undefined) {
    const disk = readResultFiles(ciResultsDir);
    diskErrors = [...disk.errors];
    if (planned.length > 0 && disk.files.length === 0) {
      diskErrors.push(`no CI result files were found in "${ciResultsDir}" for ${planned.length} planned browser suite(s)`);
    }
    if (disk.results.length !== ciResults.length) {
      diskErrors.push(
        `on-disk CI result count (${disk.results.length}) does not match executed browser result count (${ciResults.length})`,
      );
    }
    // Verify the actual persisted CI result files when ciResultsDir is supplied.
    verifyResults = disk.results;
  }

  const allBrowserPassed = planned.length === 0
    ? (rawBrowser?.length === 0 && malformedCount === 0 && diskErrors.length === 0)
    : (
      malformedCount === 0
      && duplicateSuites.length === 0
      && unexpectedSuites.length === 0
      && missingSuites.length === 0
      && failedSuites === 0
      && passedSuiteSet.size === planned.length
      && diskErrors.length === 0
    );

  const browserJobStatus = planned.length === 0
    ? (allBrowserPassed ? 'skipped' : 'failure')
    : (allBrowserPassed ? 'success' : 'failure');

  // When --skip-unit is used for a non-empty browser-bearing run, pass unit='success' ONLY to
  // validate the browser result contract via verify-results while preserving unit='skipped' in
  // summary.jobs. For zero-browser plans, never substitute success for a skipped unit job.
  const verifyJobs = {
    plan: 'success',
    unit: hasUnit ? unitEval.status : (planned.length > 0 ? 'success' : 'skipped'),
    browser: browserJobStatus,
  };
  const verifyProblems = verifyFn({
    planned,
    jobs: verifyJobs,
    results: verifyResults,
    errors: diskErrors,
  });
  problems.push(...verifyProblems);

  // Also ensure in-memory browserResults pass verify when ciResultsDir was used.
  if (ciResultsDir !== null && ciResultsDir !== undefined) {
    const memProblems = verifyFn({
      planned,
      jobs: verifyJobs,
      results: ciResults,
    });
    problems.push(...memProblems);
  }

  const dedupedProblems = [...new Set(problems)];
  const overallStatus = dedupedProblems.length === 0 ? 'passed' : 'failed';

  return {
    overallStatus,
    exitCode: overallStatus === 'passed' ? 0 : 1,
    jobs: { plan: 'success', unit: unitEval.status, browser: browserJobStatus },
    counts: {
      unitRequested: hasUnit ? 1 : 0,
      unitExecuted: hasUnit && unitResult ? 1 : 0,
      unitPassed: hasUnit && unitEval.validPass ? 1 : 0,
      unitFailed: hasUnit && !unitEval.validPass ? 1 : 0,
      unitTestsExecuted: typeof unitResult?.testsExecuted === 'number' ? unitResult.testsExecuted : null,
      unitTestsPassed: typeof unitResult?.testsPassed === 'number' ? unitResult.testsPassed : null,
      planned: planned.length,
      executed: validRecords.length,
      passed: passedSuiteSet.size,
      failed: failedSuites,
      missing: missingSuites.length,
      unexpected: unexpectedSuites.length,
      duplicate: duplicateSuites.length,
      malformed: malformedCount,
    },
    missingSuites,
    unexpectedSuites,
    duplicateSuites,
    ciResults,
    problems: dedupedProblems,
  };
}

function defaultRunDir(rootDir, now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  const stamp = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}-${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}`;
  const suffix = randomBytes(4).toString('hex');
  return join(rootDir, 'artifacts', 'qualification', `${stamp}-${suffix}`);
}

function spawnLogged({
  command,
  args,
  cwd,
  env = undefined,
  logPath,
  headerLines,
  invocationId = null,
  captureStdout = false,
  activeChildren = null,
}) {
  return new Promise((resolveRun) => {
    const ws = createWriteStream(logPath, { encoding: 'utf8', flags: 'wx' });
    const startedAt = new Date().toISOString();
    const t0 = performance.now();
    if (invocationId) ws.write(`# InvocationId: ${invocationId}\n`);
    for (const line of headerLines) ws.write(`${line}\n`);
    ws.write(`# Started: ${startedAt}\n# Command: ${command} ${args.join(' ')}\n\n`);

    const child = spawn(command, args, {
      cwd,
      ...(env ? { env } : {}),
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    if (activeChildren) activeChildren.add(child);

    let stderrBytes = 0;
    let spawnError = null;
    let capturedStdout = '';
    child.stdout.on('data', (chunk) => {
      if (captureStdout) capturedStdout += chunk.toString('utf8');
      ws.write(chunk);
    });
    child.stderr.on('data', (chunk) => {
      stderrBytes += chunk.length;
      ws.write(chunk);
    });
    child.once('error', (error) => {
      spawnError = error.message;
      ws.write(`\n# SpawnError: ${error.message}\n`);
    });

    child.on('close', (code, signal) => {
      if (activeChildren) activeChildren.delete(child);
      const elapsedSec = Number(((performance.now() - t0) / 1000).toFixed(2));
      const endedAt = new Date().toISOString();
      ws.write(`\n# Ended: ${endedAt}\n# ExitCode: ${code} Signal: ${signal ?? 'none'} ElapsedSeconds: ${elapsedSec}\n`);
      ws.end(() => {
        const status = !spawnError && code === 0 && !signal ? 'passed' : 'failed';
        resolveRun({
          startedAt,
          endedAt,
          elapsedSec,
          seconds: Math.round(elapsedSec),
          exitCode: code,
          signal: signal ?? null,
          spawnError,
          stderrBytes,
          status,
          stdout: captureStdout ? capturedStdout : undefined,
        });
      });
    });
  });
}

async function defaultUnitRunner({ cwd, logDir, invocationId = null, activeChildren = null }) {
  const { testDir, testFiles } = discoverUnitTestFiles(cwd);
  const logFile = 'logs/unit.log';
  const logPath = join(logDir, 'unit.log');

  if (testFiles.length === 0) {
    const now = new Date().toISOString();
    const error = `No unit test files (*.test.mjs) found in "${testDir}"`;
    const content = [
      ...(invocationId ? [`# InvocationId: ${invocationId}`] : []),
      '# Phase: unit (0 test files)',
      `# Started: ${now}`,
      `# Error: ${error}`,
      `# Ended: ${now}`,
      '# ExitCode: 1 Signal: none ElapsedSeconds: 0',
      '',
    ].join('\n');
    writeFileSync(logPath, content, { flag: 'wx' });
    return {
      startedAt: now,
      endedAt: now,
      elapsedSec: 0,
      seconds: 0,
      exitCode: 1,
      signal: null,
      spawnError: null,
      stderrBytes: 0,
      status: 'failed',
      error,
      logFile,
      files: 0,
      testsExecuted: 0,
      testsPassed: 0,
      testsFailed: 0,
      testsCancelled: 0,
      testsSkipped: 0,
      testsTodo: 0,
    };
  }

  // Clear NODE_TEST_CONTEXT so nested invocations (e.g. from unit tests) emit full test counts.
  const childEnv = { ...process.env };
  delete childEnv.NODE_TEST_CONTEXT;

  const res = await spawnLogged({
    command: process.execPath,
    args: ['--test', ...testFiles],
    cwd,
    env: childEnv,
    logPath,
    invocationId,
    captureStdout: true,
    activeChildren,
    headerLines: [`# Phase: unit (${testFiles.length} test files)`],
  });

  const parsed = parseNodeTestOutput(res.stdout ?? '');
  let status = res.status;
  let error = null;
  if (status === 'passed') {
    if (parsed.testsExecuted === null || parsed.testsPassed === null) {
      status = 'failed';
      error = 'Unit test runner output did not report executed/passing test counts';
    } else if (parsed.testsExecuted < 1) {
      status = 'failed';
      error = 'Unit test runner executed zero tests';
    } else if (parsed.testsPassed < 1) {
      status = 'failed';
      error = 'Unit test runner reported zero passing tests';
    } else if ((parsed.testsFailed ?? 0) > 0 || (parsed.testsCancelled ?? 0) > 0) {
      status = 'failed';
      error = `Unit test runner reported ${parsed.testsFailed ?? 0} failed and ${parsed.testsCancelled ?? 0} cancelled tests`;
    }
  }

  const { stdout: _discardStdout, ...rest } = res;
  return {
    ...rest,
    status,
    ...(error ? { error } : {}),
    logFile,
    files: testFiles.length,
    ...parsed,
  };
}

function defaultSuiteRunner({ suite, entry, phase, cwd, logDir, playwright, invocationId = null, activeChildren = null }) {
  const fileName = `suite-${safeSuiteName(suite)}.log`;
  const args = [entry.file, ...(playwright ? [playwright] : [])];
  return spawnLogged({
    command: process.execPath,
    args,
    cwd,
    logPath: join(logDir, fileName),
    invocationId,
    activeChildren,
    headerLines: [
      `# Suite: ${suite} (${entry.file})`,
      `# Group: ${entry.group}`,
      `# Phase: ${phase}`,
      `# Isolated: ${Boolean(entry.isolated)}`,
    ],
  }).then((res) => {
    const { stdout: _discardStdout, ...rest } = res;
    return {
      suite,
      file: entry.file,
      group: entry.group,
      isolated: Boolean(entry.isolated),
      phase,
      logFile: `logs/${fileName}`,
      ...rest,
    };
  });
}

function acquireDefaultOutputDir(cwd, metadata) {
  let lastError = null;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      return acquireOutputDir(defaultRunDir(cwd), metadata);
    } catch (error) {
      lastError = error;
      if (!/Refusing to reuse or overwrite/.test(error.message)) throw error;
    }
  }
  throw lastError;
}

export async function runQualification({
  argv = process.argv.slice(2),
  env = process.env,
  cwd = DEFAULT_ROOT,
  config = CONFIG,
  unitRunner = defaultUnitRunner,
  suiteRunner = defaultSuiteRunner,
  changedFilesFn = changedFiles,
  logger = console,
  exitOnSignal = false,
} = {}) {
  const options = parseArgs(argv, env);
  if (options.help) {
    logger.log(USAGE);
    return { exitCode: 0, help: true };
  }

  const pkg = JSON.parse(readFileSync(join(cwd, 'package.json'), 'utf8'));
  const available = suitesIn(pkg);
  const resolvedPlan = buildQualificationPlan({
    available,
    config,
    options,
    cwd,
    changedFilesFn,
    scripts: pkg.scripts,
  });

  if (options.dryRun) {
    const previewOutDir = options.out ? resolve(cwd, options.out) : defaultRunDir(cwd);
    const payload = { ...resolvedPlan, outDir: previewOutDir, playwright: options.playwright ?? null };
    logger.log(JSON.stringify(payload, null, 2));
    return { exitCode: 0, dryRun: true, plan: payload };
  }

  const startedAt = new Date().toISOString();
  const totalStart = performance.now();
  const ownerMeta = { startedAt, mode: resolvedPlan.mode, cwd: resolve(cwd) };
  const ownership = options.out
    ? acquireOutputDir(resolve(cwd, options.out), ownerMeta)
    : acquireDefaultOutputDir(cwd, ownerMeta);

  const { outDir, invocationId } = ownership;
  const logDir = join(outDir, 'logs');
  const ciDir = join(outDir, 'ci-results');

  writeFileSync(
    join(outDir, 'plan.json'),
    `${JSON.stringify({
      schemaVersion: 2,
      invocationId,
      startedAt,
      outDir,
      playwright: options.playwright ?? null,
      ...resolvedPlan,
    }, null, 2)}\n`,
    { flag: 'wx' },
  );

  const activeChildren = new Set();
  let unitResult = null;
  const browserResults = [];
  let interruptedSignal = null;

  const writeInterruptedSummary = (signal) => {
    const totalElapsedSec = Number(((performance.now() - totalStart) / 1000).toFixed(2));
    const partial = {
      schemaVersion: 2,
      invocationId,
      completed: false,
      interruptedBy: signal,
      startedAt,
      endedAt: new Date().toISOString(),
      totalElapsedSec,
      outDir,
      mode: resolvedPlan.mode,
      scope: resolvedPlan.scope,
      concurrency: resolvedPlan.concurrency,
      isolate: resolvedPlan.isolate,
      isolateAll: resolvedPlan.isolateAll,
      playwright: options.playwright ?? null,
      ciPlan: resolvedPlan.ciPlan,
      overallStatus: 'interrupted',
      exitCode: 1,
      jobs: {
        plan: 'success',
        unit: !resolvedPlan.unit ? 'skipped' : (unitResult?.status === 'passed' ? 'success' : 'cancelled'),
        browser: resolvedPlan.planned.length === 0 ? 'skipped' : 'cancelled',
      },
      counts: {
        unitRequested: resolvedPlan.unit ? 1 : 0,
        unitExecuted: resolvedPlan.unit && unitResult ? 1 : 0,
        unitPassed: resolvedPlan.unit && unitResult?.status === 'passed' ? 1 : 0,
        unitFailed: resolvedPlan.unit && unitResult && unitResult.status !== 'passed' ? 1 : 0,
        planned: resolvedPlan.planned.length,
        executed: browserResults.length,
        passed: browserResults.filter((r) => r.status === 'passed').length,
        failed: browserResults.filter((r) => r.status !== 'passed').length,
        missing: resolvedPlan.planned.filter((s) => !browserResults.some((r) => r.suite === s)).length,
      },
      unit: resolvedPlan.unit ? (unitResult ?? { status: 'interrupted' }) : { status: 'skipped' },
      planned: resolvedPlan.planned,
      results: browserResults,
      problems: [`Qualification interrupted by ${signal} before completion; partial evidence preserved`],
    };
    try {
      writeFileSync(join(outDir, 'summary.json'), `${JSON.stringify(partial, null, 2)}\n`, { flag: 'wx' });
    } catch {
      // Preserve any existing summary without overwriting.
    }
    return partial;
  };

  const handleSignal = (signal) => {
    if (interruptedSignal) return;
    interruptedSignal = signal;
    for (const child of activeChildren) {
      try { child.kill('SIGTERM'); } catch {}
    }
    writeInterruptedSummary(signal);
    logger.error(`\n=== QUALIFICATION INTERRUPTED (${signal}) — partial evidence preserved in ${outDir} ===`);
    if (exitOnSignal) {
      process.exit(signal === 'SIGINT' ? 130 : 143);
    }
  };

  process.on('SIGINT', handleSignal);
  process.on('SIGTERM', handleSignal);

  try {
    if (resolvedPlan.unit) {
      logger.log('=== UNIT REGRESSION ===');
      unitResult = await unitRunner({ cwd, logDir, outDir, invocationId, activeChildren });
      logger.log(`[unit] ${unitResult.status.toUpperCase()} in ${unitResult.elapsedSec}s (exit=${unitResult.exitCode})`);
    }

    for (const phase of resolvedPlan.phases) {
      if (interruptedSignal) break;
      logger.log(`=== BROWSER PHASE: ${phase.name} (${phase.suites.length} suite${phase.suites.length === 1 ? '' : 's'}, concurrency=${phase.concurrency}) ===`);
      const phaseResults = await runPool(phase.suites, phase.concurrency, async (suite) => {
        if (interruptedSignal) {
          return {
            suite,
            file: config.SUITES[suite].file,
            group: config.SUITES[suite].group,
            isolated: Boolean(config.SUITES[suite].isolated),
            phase: phase.name,
            status: 'cancelled',
            exitCode: null,
            signal: interruptedSignal,
            elapsedSec: 0,
            seconds: 0,
          };
        }
        const entry = config.SUITES[suite];
        const res = await suiteRunner({
          suite,
          entry,
          phase: phase.name,
          cwd,
          logDir,
          outDir,
          playwright: options.playwright,
          invocationId,
          activeChildren,
        });
        logger.log(`[${phase.name}] ${suite}: ${res.status.toUpperCase()} in ${res.elapsedSec}s (exit=${res.exitCode})`);
        return res;
      });
      browserResults.push(...phaseResults);
      if (!interruptedSignal) {
        const phaseCi = phaseResults.map((r) => ({
          suite: r.suite,
          status: r.status,
          seconds: typeof r.seconds === 'number' && Number.isFinite(r.seconds) ? r.seconds : 0,
        }));
        writeFileSync(join(ciDir, `results-${phase.name}.json`), `${JSON.stringify(phaseCi, null, 2)}\n`, { flag: 'wx' });
      }
    }

    if (interruptedSignal) {
      return writeInterruptedSummary(interruptedSignal);
    }

    const evaluation = evaluateQualification({
      plan: resolvedPlan,
      unitResult,
      browserResults,
      ciResultsDir: ciDir,
    });
    const totalElapsedSec = Number(((performance.now() - totalStart) / 1000).toFixed(2));
    const summary = {
      schemaVersion: 2,
      invocationId,
      completed: true,
      startedAt,
      endedAt: new Date().toISOString(),
      totalElapsedSec,
      outDir,
      mode: resolvedPlan.mode,
      scope: resolvedPlan.scope,
      concurrency: resolvedPlan.concurrency,
      isolate: resolvedPlan.isolate,
      isolateAll: resolvedPlan.isolateAll,
      playwright: options.playwright ?? null,
      ciPlan: resolvedPlan.ciPlan,
      overallStatus: evaluation.overallStatus,
      exitCode: evaluation.exitCode,
      jobs: evaluation.jobs,
      counts: evaluation.counts,
      unit: resolvedPlan.unit ? unitResult : { status: 'skipped' },
      planned: resolvedPlan.planned,
      results: browserResults,
      problems: evaluation.problems,
    };

    writeFileSync(join(outDir, 'summary.json'), `${JSON.stringify(summary, null, 2)}\n`, { flag: 'wx' });

    const browserLabel = resolvedPlan.scope.browserDisposition === 'no-tests-required'
      ? '0/0 browser suites, no browser tests required by CI plan'
      : `${evaluation.counts.passed}/${evaluation.counts.planned} browser suites passed`;
    logger.log('');
    logger.log(`=== QUALIFICATION ${evaluation.overallStatus.toUpperCase()} [mode=${resolvedPlan.mode}] (${browserLabel}, unit=${evaluation.jobs.unit}, ${totalElapsedSec}s) ===`);
    logger.log(`Artifacts: ${outDir}`);
    if (evaluation.problems.length > 0) {
      for (const problem of evaluation.problems) logger.error(`  - ${problem}`);
    }
    return summary;
  } finally {
    process.off('SIGINT', handleSignal);
    process.off('SIGTERM', handleSignal);
    for (const child of activeChildren) {
      try { child.kill('SIGTERM'); } catch {}
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result = await runQualification({ exitOnSignal: true });
    process.exitCode = result.exitCode ?? 0;
  } catch (error) {
    console.error(`Qualification failed: ${error.message}`);
    process.exitCode = 1;
  }
}
