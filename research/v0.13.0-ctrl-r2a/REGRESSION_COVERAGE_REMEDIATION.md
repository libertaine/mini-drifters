# Regression coverage remediation (V-07)

CTRL-R2-V's audit (`ctrl-r2-v\REGRESSION_TEST_AUDIT.md`) found that several CTRL-R2 test revisions were intentional but widened what could pass. A hidden grid card, a return to the legacy start-line prompt, or an unbounded burst of guidance writes could each satisfy a revised check. It also asked for an actual Pause focus-handoff test and a storage-denied Restore test.

## What `7156a7c` restored

| Audit gap | Test now | Change |
|---|---|---|
| `controller-browser`: a hidden card could still match its text | `assert.ok(#ctrl-grid-reminder isVisible)` before the mapping match | Visibility asserted |
| `handling-browser`: card visibility gap on the practice grid | `isVisible` before "Practice Pad … nothing timed or saved" | Visibility asserted |
| `menus-browser` and `tracks-browser`: readiness waited for "prompt **or** card", so the legacy prompt could pass | `waitForSelector('#ctrl-grid-reminder')` (visible) and `#prompt` hidden | Exact Native Console variant |
| `tutorial-browser`: no equivalent of the v0.12.0 start-line statement | Visible card, hidden prompt, gas/steer/drift mapping, plus a note assertion | Contextual content (corrected in `7b07a65`, below) |
| `getaway-driver-browser`: every guidance write was filtered out before the checks | Guidance writes counted and bounded at ≤15 for the history, then excluded | Bound asserted (as in `r2-polish`) |
| Fit helper checked only the inner sheet | `ctrl-r2-browser` fit check also fails when the outer overlay scrolls, and includes muted Options per style | Outer container covered |
| No Pause focus handoff test | `ctrl-r2-browser` mixed-device Pause check; standalone `mixed_pause_and_restore_failure` | Both directions, held A, reconnect |
| No storage-denied Restore test | `ctrl-r2-browser` Restore storage matrix; standalone denied-removal case | Denied, retry, unavailable, malformed, missing |
| Stale harness check name (`…81_asset…`) | `cli_version_and_90_asset_pages_parity` | Renamed to the actual 90 |

Unit coverage was strengthened inside existing tests in `test/ctrl-r2.test.mjs`: the hint shape matrix, the evaluation origin and the DMI matrix. The declaration count is unchanged (19), so the unit total stays at 1,169.

## Two defects in the restored assertions, corrected in `7b07a65`

The full browser run on the packaged commit (`browser-fcd4ce2`, 32/34 suites, retained as failure evidence) failed deterministically in both browsers on two of the new assertions:

1. **`tutorial-browser.mjs` "Enter on the title".** The assertion expected the note "press Gas to start the clock". A normal Tracks run is scored (`isScoredMode`), so Native Console shows "Hold 25°–50° drift angle · Straighten out for 2s to BANK points safely". The unscored note appears only outside scored modes. `controller-guidance.js` has not changed since CTRL-R2. The test now asserts the scored note and the absence of both unscored notes.
2. **`tracks-browser.mjs` lesson step.** `frameShowsGrid` required the card, but `controller-guidance.evaluate` returns no grid reminder while a lesson runs, and the lesson keeps `#prompt`. The helper now takes `{ lesson: true }`: it requires the lesson prompt and asserts that no card is visible. Normal runs keep the strict card check.

Neither correction loosens anything relative to `7156a7c`. Each replaces a wrong expectation with the correct exact one. Focused reruns on the exact `7b07a65` tree pass in Chromium and Firefox (`focused-7b07a65-*.log`). The full gate is in [QUALIFICATION.md](QUALIFICATION.md).

The v0.12.0 statement about starting the clock is not shown on scored runs under Native Console. That is the accepted CTRL-R0 treatment B, where the card's items name the keys. It is not a regression introduced here.

## Negative controls

Each control is the exact `7b07a65` export with **one** mutation. A whole-tree `diff -rq` against `exact-7b07a65-browser-source` shows exactly one differing file per control. The suites ran unmodified, one at a time, after the gate had finished. Evidence: `negative-controls/` (`run-negative-controls.sh`, `results.txt`, one log per run).

| Control | Mutation | Suite | Expected | Result |
|---|---|---|---|---|
| M1 hidden card | `style.css`: `#ctrl-grid-reminder { display: none !important; }`. The card keeps its correct text | `controller-browser` | FAIL | **FAIL** (exit 1) at `controller-browser.mjs:134`, "controller grid reminder is visible" (Chromium; the suite stops at the first failure) |
| M1 hidden card | same | `menus-browser` | FAIL | **FAIL** (exit 1) in Chromium and Firefox. Waiting for a visible `#ctrl-grid-reminder` timed out; the locator resolved to the hidden card |
| M2 guidance burst | `controller-guidance.js` `persist()`: each real change becomes 20 identical `setItem` writes | `getaway-driver-browser` | FAIL | **FAIL** (exit 1) at `getaway-driver-browser.mjs:118`, "guidance writes stay bounded during this history" |
| M3 scored note | `controller-guidance.js:336`: the scored-run note replaced by "Ready on the line — press Gas to start the clock" | `tutorial-browser` | FAIL | **FAIL** (exit 1) at `tutorial-browser.mjs:154`, the scored-note match ("Enter on the title") |

Under CTRL-R2's revised tests, a hidden card, a substituted prompt or a write burst could pass (CTRL-R2-V `controls2.log`). Each now fails on the assertion written for it. The unmutated tree passes the same suites in the gate.

## Still open

* Guidance **triggers and content** are checked in unit tests ("guidance styles…", "bounded writes over many runs"). The browser suites check bounds and visible content, not every trigger.
* `wheelspin` and `gymkhana` check distinct written keys, not write counts per key. A burst on an allowed key is caught only by the `r2-polish` and `getaway-driver` bounds.
* The unit prompt-inventory loop checks advertised inputs and glyphs, not dispatch of every combination.
