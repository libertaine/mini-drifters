# CTRL-R2A qualification

Host: Windows 11, Node 24.22.1, documented P-02 Playwright (Chromium 156.0.8078.4, Firefox 157.0), Windows Electron 45.6.1. WSL2 Ubuntu 24.04 ran shell installer fixtures only. All evidence is in `D:\Projects\_scratch\mini-drifters\ctrl-r2a\`. Paths below are relative to it.

**Source candidate:** `7b07a65eb3ca1bef0d4e8a2b80b6839d7eea4f23`. **Packaged commit:** `fcd4ce25ba66dfbf7583a44857db6823ccf066c9`. `fcd4ce2..7b07a65` changes only `test/tutorial-browser.mjs` and `test/tracks-browser.mjs`, which are outside the package inputs. The 90-file payload equals the Git blobs at both commits (`payload-vs-git-blobs.txt`).

## Summary

| Area | Result | Evidence |
|---|---|---|
| Unit, 62 files | **1,169 executed: 1,168 pass, 0 fail, 0 skipped, 1 TODO** | `unit-7b07a65/` |
| Browser gate, 34 suites × Chromium and Firefox | **34/34 PASS** in one clean run (0 failed, missing, unexpected, duplicate or malformed; no retry) | `browser-7b07a65/` |
| Standalone Windows Electron harness (packaged `fcd4ce2`) | **14 mandatory checks PASS**, 1 optional SKIP (DECK-R2 prototype harness absent) | `standalone-fcd4ce2-1/` |
| Controller timing, 114 trials | **0 invariant violations** | `controller-timing/aggregate.json` |
| Package isolation shell fixtures (WSL) | **01–17 and S01–S12 PASS**, protected digests unchanged | `isolation-fcd4ce2-1/`, `isolation-fcd4ce2-4-supplemental/` |
| Process locking (Windows Electron) | **PASS** | `process-lock/run-1/` |
| Production profile identity | **Unchanged** (v0.12.0 identity, no evaluation block) | `identity-production-vs-evaluation.txt` |
| R2-10 on a fresh CRLF export | **1/1 pass** | `r2-10-exact-export.log` |
| Linux binary execution | **Not performed.** No approved native Linux host (R2-21) | — |

## Unit

`qualify.mjs --unit-only` on the clean worktree at `7b07a65` (invocation `37d9c548-25c6-45a1-a51b-1a86d2bcf429`, 37.4 s): 62 files, 1,169 tests executed, 1,168 pass, 0 fail, 0 skipped, 0 cancelled. 1 TODO: `test/environment.test.mjs:418`, the accepted Dockyard chicane TODO.

| Run | Executed | Pass | Fail | TODO |
|---|---|---|---|---|
| v0.12.0 baseline `5680bba` (CTRL-R2 and CTRL-R2-V) | 1,150 | 1,148 | 1 (R2-10) | 1 |
| CTRL-R2 `f9bb62b` (CTRL-R2 and CTRL-R2-V) | 1,169 | 1,167 | 1 (R2-10) | 1 |
| CTRL-R2A `7156a7c`, `fcd4ce2`, `7b07a65` | 1,169 | 1,168 | 0 | 1 |

The total stays at 1,169. CTRL-R2A coverage was added as assertions inside existing tests, and `test/ctrl-r2.test.mjs` keeps its 19 declarations. The one difference is that R2-10 now passes: `.gitattributes` pins `.github/scripts/verify-hosted-linux-renderer.py` to `eol=lf`. On a fresh `git archive` export of `7b07a65` (CRLF for `text=auto` files), the verifier is LF, `src/` is CRLF and the desktop-wrapper LF test passes.

## Browser gate

**One clean, complete run: QUALIFICATION PASSED, 34/34 suites.**

| Field | Value |
|---|---|
| Output | `browser-7b07a65/` (`summary.json`, `plan.json`, `owner.json`, `logs/`, `ci-results/`), console `browser-7b07a65.console.log` |
| Invocation | `525ed72f-08db-4c0e-8117-55a729011620`, PID 56628. Started 16:25:12.882Z (11:25 local) and ended 16:54:54.963Z, 1,782.1 s, exit 0 |
| Command | `qualify.mjs --skip-unit --playwright <P-02> --out browser-7b07a65`, run from `exact-7b07a65-browser-source/` |
| Plan | 6 isolated suites at concurrency 1, then 28 concurrent suites at concurrency 2, each in both Chromium and Firefox |
| Counts (`summary.json`) | planned 34, executed 34, passed 34, failed 0, missing 0, unexpected 0, duplicate 0, malformed 0. `problems` is empty, and there is one result per suite, so nothing was retried |
| Process | PID 56628 exited and was confirmed gone. Only brief work ran alongside it: the single-test R2-10 check at 11:30, owner-candidate copying and hashing, file copies and `diff`s for the negative-control trees, and document edits. The title measurement and negative-control browser runs started only after it finished. |

Isolated (s): gameplay-audio 107, radio 83, tutorial 188, wheelspin 89, showmanship 134, r2-polish 31.

Concurrent (s): records 183, controller 55, browser 34, audio 8, coyote 8, ghost 54, reference-ghost 53, menus 31, tracks 215, scoring 6, handling 347, gymkhana 60, medals 27, dockyard-slalom 125, environment 14, categories 42, getaway 82, getaway-records 237, analytics 91, getaway-driver 136, circuits-r1 61, tour 87, vehicles-r2b 28, garage-r2c 19, persistence-r3 28, vehicle-identity-r3a 69, gameplay-r4 133, ctrl-r2 56.

`test:ctrl-r2:browser` now runs 22 checks per engine (CTRL-R2-V counted 19). The three additions are mixed-device Pause (V-02), the Restore storage matrix (V-03) and inherited-choice pinning (V-09). The fit check (V-06) was extended inside an existing check.

All 687 files the run generated in the tree's `artifacts/` are newer than its `plan.json`. They were copied to `browser-7b07a65/artifacts-snapshot/`, and the copy was verified by SHA-256 listing (V-08).

### Earlier full run (failure evidence, not combined)

`browser-fcd4ce2/` (invocation `d179d430…`, PID 20588, started by the interrupted session on the exact `fcd4ce2` export): **QUALIFICATION FAILED, 32/34.** `test:tutorial:browser` and `test:tracks:browser` failed in both browsers on two incorrect assertions added in `7156a7c` (see [REGRESSION_COVERAGE_REMEDIATION.md](REGRESSION_COVERAGE_REMEDIATION.md)). It is retained unchanged and does not contribute to the gate.

Focused reruns of the two corrected suites on the exact `7b07a65` tree (`focused-7b07a65-tutorial.log`, `focused-7b07a65-tracks.log`) passed in both browsers before the gate started. They confirm the fix and are not counted in the gate.

### Source tree

`exact-7b07a65-source.tar` (535 entries, SHA-256 `5cdf2211fe6f0758a6edfa7c94137bfd4021c964a0c3e7aab45905cbffdd2531`) was exported with `git archive` into `exact-7b07a65-browser-source/`. The 21 audio and radio fixtures were checked against Git blobs: 11 binary files exact, 10 text files equal after EOL normalisation (`browser-fixtures-verified-7b07a65.txt`). This avoids the CTRL-R2-V gap, where a scratch export omitted the audio fixtures. Compared with the `fcd4ce2` export, the only differences across the whole tree are the two test files.

## Standalone Windows Electron (packaged `fcd4ce2`)

`standalone-fcd4ce2-1/standalone-electron-qualify.json` used the Windows harness built from `fcd4ce2` with the evaluation profile:

| Check | Result |
|---|---|
| `cli_version_and_90_asset_pages_parity` | PASS: 90/90. `--version` gives "Mini Drifters CTRL-R2 Evaluation v0.13.0-ctrl-r2a … Candidate commit fcd4ce25…" |
| `missing_and_tampered_asset_detection` | PASS |
| `hardened_boot_and_sandbox_isolation` | PASS: origin `app://mini-drifters-ctrl-r2`, title "Mini Drifters CTRL-R2 Evaluation v0.13.0-ctrl-r2a", badge `v0.13.0-ctrl-r2a`, no Node globals, cold start 766 ms |
| `offline_firewall_and_traversal_defense` | PASS |
| `browser_interference_blocked` | PASS |
| `controller_only_gameplay_simultaneous_multi_pad_reconnect_and_audio` | PASS |
| `mixed_pause_and_restore_failure` | PASS (V-02, V-03) |
| `consecutive_pad_activation_trials` | PASS: 9 retained real poll traces (`controller-samples-1…9.json`) |
| `all_4_vehicles_modes_and_sport_recovery` | PASS |
| `presentation_resolutions_and_fullscreen` | PASS |
| `external_navigation_blocked` | PASS |
| `save_persistence_across_exit_and_relaunch` | PASS |
| `save_export_import_conflict_overwrite_and_validation` | PASS |
| `deck_r2_prototype_save_compatibility` | SKIPPED (optional, prototype harness not present) |
| `performance_comparison_captured` | PASS: Windows host only, not Steam Deck |

Earlier runs are retained: `standalone-7156a7c-1` **FAILED** at consecutive trial 2 (Tracks did not open; trace `controller-samples-2.json`, analysed in [CONTROLLER_TIMEOUT_INVESTIGATION.md](CONTROLLER_TIMEOUT_INVESTIGATION.md)). `standalone-7156a7c-2` (with the uncommitted harness neutral wait that became `fcd4ce2`) passed.

The harness is Windows Electron with the Linux evaluation identity. It is **not** Linux binary execution.

## Controller timing

`controller-timing/controller-timing-r2a.mjs` was run on Windows Electron (`fcd4ce2` harness), Chromium and Firefox (exact `7b07a65` tree), 38 trials each. Aggregate (`aggregate.json`, `aggregate.txt`):

| Family | Result |
|---|---|
| F1 realistic Return to Title, then A after a human delay (16, 33, 50, 80, 120 and 200 ms; 12 trials each) | 71/72 started. The one miss is Chromium at 16 ms: press at +23.2 ms, first poll after reset at +27.7 ms. All 60 presses at ≥33 ms started. |
| F2 pad-driven Return to Title, release, then A | 18/18 |
| N1 press already held at the first poll after reset (negative control) | 0/12 opened, as the contract requires. A sampled release and press then recovered 12/12. |
| N2 release never sampled (R2-19 candidate mechanism) | 12/12 Tracks opened, 0/12 runs started |
| Invariants (no action without a sampled neutral, no double activation) | 0 violations |

The maximum poll gap was 42.7 ms, with no focus loss. Classification and the R2-19 status are in [CONTROLLER_TIMEOUT_INVESTIGATION.md](CONTROLLER_TIMEOUT_INVESTIGATION.md). **R2-19 remains open.**

## Package isolation

See [PACKAGE_ISOLATION_TEST_RESULTS.md](PACKAGE_ISOLATION_TEST_RESULTS.md). The shell installer, uninstaller, launcher and desktop helper ran under WSL with a disposable `HOME` per fixture: 17 base fixtures plus supplemental S01–S12. These cover interrupted install, recovery, uninstall, purge-saves, symlinks, malformed paths, v0.12.0 and CTRL-R0A sentinels, and production coexistence. The protected sentinel digests were unchanged throughout. Supplemental attempts 2 and 3 stopped on wrong fixture assumptions and are retained. Attempt 4 passed.

Process locking was checked on Windows with disposable profiles (`process-lock/run-1/`). A second GUI on the same profile exits. Export is refused while the profile is open, in both editions. The editions run side by side on separate profiles, and the `--app-version` identities are distinct. The two started processes (PIDs 46708 and 51628) were stopped by the check and confirmed gone.

## Linux

R2-21 is **open**. The shell fixtures ran real `bash` installer scripts under WSL, but WSL is not an approved native Linux host (CTRL-R2-V), so they are not packaged-binary runtime evidence. A WSL probe of the packaged binary exited 127 (`libnspr4` missing; `linux-fcd4ce2-1/`). Nothing was installed into WSL and the path was discontinued. Linux GUI, sandbox, renderer, `StartupWMClass` grouping and Steam shortcut behaviour still need an approved Linux x64 host or the owner's Steam Deck after CTRL-R2A-V.

## Reconciliation with CTRL-R2 and CTRL-R2-V

* CTRL-R2-V found no clean single full browser pass: 34 passing suites across 36 attempts, after an export that omitted the audio fixtures. CTRL-R2A now has one clean full pass, 34/34, on a complete verified export. The diagnostic `fcd4ce2` run (32/34) is retained separately and is not combined with it.
* The unit count is identical (1,169). The CTRL-R2 failure (R2-10) is resolved and the Dockyard TODO is preserved.
* The standalone harness keeps the CTRL-R2 check set. One was renamed to the actual 90 assets. `mixed_pause_and_restore_failure` is new. `consecutive_pad_activation_trials` now waits for a sampled neutral before each press and retains real traces.
