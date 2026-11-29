// The last word for the required `test` check: did everything the plan asked for really run
// and pass? A skipped, cancelled or missing job, or a suite with no passing result, fails it.
//
//   node scripts/ci/verify-results.mjs --plan '["test:browser"]' --results-dir results \
//     --job plan=success --job unit=success --job browser=success
import { existsSync, readdirSync, readFileSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Validate a single suite result record.
 * Returns an array of problem descriptions; empty means valid.
 *
 * @param {unknown} record
 * @param {{ requireSeconds?: boolean, label?: string }} [options]
 * @returns {string[]}
 */
export function validateResultRecord(record, { requireSeconds = false, label = 'result record' } = {}) {
  const issues = [];
  if (!record || typeof record !== 'object' || Array.isArray(record)) {
    return [`${label}: expected a result object`];
  }
  if (typeof record.suite !== 'string' || !record.suite.trim()) {
    issues.push(`${label}: missing or invalid suite name`);
  }
  if (typeof record.status !== 'string' || !record.status.trim()) {
    issues.push(`${label}: missing or invalid status`);
  }
  const hasSeconds = Object.hasOwn(record, 'seconds') && record.seconds !== undefined;
  if (requireSeconds && !hasSeconds) {
    issues.push(`${label}: missing numeric seconds`);
  } else if (hasSeconds && (typeof record.seconds !== 'number' || !Number.isFinite(record.seconds) || record.seconds < 0)) {
    issues.push(`${label}: invalid seconds (${JSON.stringify(record.seconds)})`);
  }
  return issues;
}

/**
 * Read and strictly validate all `*.json` result files in a directory.
 * Malformed JSON, non-array payloads, and invalid records are returned in `errors`
 * rather than silently coerced or throwing an unhandled stack trace.
 *
 * @param {string | null | undefined} dir
 * @returns {{ results: { suite: string, status: string, seconds: number }[], errors: string[], files: string[] }}
 */
export function readResultFiles(dir) {
  const results = [];
  const errors = [];
  const files = [];
  if (!dir || !existsSync(dir)) return { results, errors, files };

  let entries;
  try {
    entries = readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
  } catch (error) {
    errors.push(`unable to read results directory "${dir}": ${error.message}`);
    return { results, errors, files };
  }

  for (const file of entries) {
    files.push(file);
    let parsed;
    try {
      parsed = JSON.parse(readFileSync(join(dir, file), 'utf8'));
    } catch (error) {
      errors.push(`${file}: malformed JSON (${error.message})`);
      continue;
    }
    if (!Array.isArray(parsed)) {
      errors.push(`${file}: expected a JSON array of suite results`);
      continue;
    }
    for (let i = 0; i < parsed.length; i += 1) {
      const record = parsed[i];
      const issues = validateResultRecord(record, { requireSeconds: true, label: `${file}[${i}]` });
      if (issues.length > 0) {
        errors.push(...issues);
      } else {
        results.push(record);
      }
    }
  }

  return { results, errors, files };
}

/**
 * @param {{ planned: string[], jobs: Record<string, string>, results: { suite: string, status: string, seconds?: number }[], errors?: string[] }} input
 * @returns {string[]} the problems; empty means the check passes.
 */
export function verify({ planned, jobs, results, errors = [] }) {
  const problems = [];
  if (Array.isArray(errors)) {
    for (const err of errors) {
      if (typeof err === 'string' && err.trim()) problems.push(err);
    }
  }
  if (!Array.isArray(planned)) return [...new Set([...problems, 'the plan is missing, so nothing can be verified'])];
  if (!jobs || typeof jobs !== 'object') return [...new Set([...problems, 'job statuses are missing, so nothing can be verified'])];

  const plannedSet = new Set();
  for (let i = 0; i < planned.length; i += 1) {
    const suite = planned[i];
    if (typeof suite !== 'string' || !suite.trim()) {
      problems.push(`planned[${i}]: invalid suite name`);
    } else if (plannedSet.has(suite)) {
      problems.push(`${suite} appears multiple times in the plan`);
    } else {
      plannedSet.add(suite);
    }
  }

  if (jobs.plan !== 'success') problems.push(`the plan job ended as "${jobs.plan}"`);
  if (jobs.unit !== 'success') problems.push(`the unit job ended as "${jobs.unit}"`);
  // The browser job may be skipped only when the plan selected no browser suite.
  if (planned.length === 0) {
    if (!['skipped', 'success'].includes(jobs.browser)) problems.push(`the browser job ended as "${jobs.browser}" with nothing to run`);
  } else if (jobs.browser !== 'success') {
    problems.push(`the browser job ended as "${jobs.browser}"`);
  }

  if (!Array.isArray(results)) {
    problems.push('results must be an array of suite records');
    return [...new Set(problems)];
  }

  const counts = new Map();
  const passed = new Set();
  for (let i = 0; i < results.length; i += 1) {
    const r = results[i];
    const issues = validateResultRecord(r, { requireSeconds: false, label: `results[${i}]` });
    if (issues.length > 0) {
      problems.push(...issues);
      continue;
    }
    counts.set(r.suite, (counts.get(r.suite) ?? 0) + 1);
    if (!plannedSet.has(r.suite)) problems.push(`${r.suite} ran but was not in the plan`);
    if (r.status !== 'passed') problems.push(`${r.suite}: ${r.status}`);
    else passed.add(r.suite);
  }

  for (const [suite, count] of counts.entries()) {
    if (count > 1) problems.push(`${suite} has ${count} result records (expected exactly 1)`);
  }
  for (const suite of plannedSet) {
    if (!passed.has(suite)) problems.push(`${suite} was planned but has no passing result`);
  }
  return [...new Set(problems)];
}

if (process.argv[1]?.endsWith('verify-results.mjs')) {
  const argv = process.argv.slice(2);
  const jobs = {};
  let planned = null;
  let dir = null;
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--plan') {
      try { planned = JSON.parse(argv[++i]); } catch { planned = null; }
    } else if (argv[i] === '--results-dir') dir = argv[++i];
    else if (argv[i] === '--job') {
      const [name, result] = argv[++i].split('=');
      jobs[name] = result;
    }
  }
  const { results, errors } = readResultFiles(dir);
  const problems = verify({ planned, jobs, results, errors });
  const lines = problems.length
    ? ['## Result: FAILED', '', ...problems.map((p) => `- ${p}`)]
    : ['## Result: passed', '', `Unit suite passed, and all ${planned.length} planned browser suite${planned.length === 1 ? '' : 's'} passed in Chromium and Firefox.`];
  console.log(lines.join('\n'));
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join('\n')}\n`);
  process.exitCode = problems.length ? 1 : 0;
}
