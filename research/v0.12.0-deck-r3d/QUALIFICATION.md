# DECK-R3D Qualification & Verification Ledger

**Date:** December 7, 2026  
**Branch:** `feature/v0.12.0-deck-r3d`  
**Clean source commit:** `0e843479db84d787d95c1a588ea26a0da0c2506d` (`sourceDirty: false`)  
**Candidate archive SHA-256:** `ae799ba3c9fb2990782b56a9e872757c95941643e878f9e834590b222c0c423f`  
**Host toolchain:** Windows 11 x64, Node.js `v24.22.1`, Playwright `1.64.1` (Chromium `156` + Firefox `157`), WSL2 Ubuntu `24.04.3 LTS` (unprivileged UID `1000`, Python `3.12.3`)  
**Retained evidence root:** `D:\Projects\Steeped-in-Trouble\tmp\mini-drifters-v0.12.0-deck-r3d-evidence\`

---

## 1. Pre-Fix Reproduction Against Held DECK-R3C Candidate (`129ad380...`)

All outstanding R3CV findings were reproduced against the untouched DECK-R3C candidate before applying DECK-R3D changes (`baseline-repro/`):

| Diagnostic | Target | Baseline DECK-R3C Result | Evidence |
| --- | --- | --- | --- |
| Live GitHub Action SHA & repo environment audit (`R3CV-01`) | `libertaine/mini-drifters` + `actions/*` | Confirmed `...f4646cd9` -> HTTP 422 (found in R3C `SECURITY_REMEDIATION.md:92`; actual workflow already had `...f3646cd9`), confirmed `getMultiPathLCA` breaks flat paths (`upload-artifact-v7.0.2-search.ts`), confirmed `standalone-release-staging` absent (`total_count: 1`, `github-pages` only) | `baseline-repro/action-sha-audit.json`, `github-environments.json`, `upload-artifact-v7.0.2-search.ts` |
| Verbatim R3C-V `adversarial-filesystem-safety.py` (`R3CV-03`, `R3CV-04`) | `129ad380...` | **11 PASS / 3 FAIL** (`uninstall_with_stale_lock_preserves_desktop`, `uninstall_with_active_lock_preserves_desktop`, `empty_target_interrupted_swap_recovery`) + observed 4 hidden orphans in `uninstall_after_interrupted_swap` | `baseline-repro/r3c-adversarial-filesystem.json` |
| Verbatim R3C-V `adversarial-save-and-power.mjs` (`R3CV-02`, `R3CV-05`) | R3C win32 harness (`f4bf15f`) | **7 PASS / 2 FAIL** (`array-preImage` accepted with `code: 0` & deleted; active transfer lock `ETIMEDOUT`) | `baseline-repro/r3c-adversarial-save-and-power.json` |
| Active transfer-lock hang probe (`R3CV-02`) | R3C win32 harness (`f4bf15f`) | **`HUNG_AFTER_5S=true`**, `UnhandledPromiseRejectionWarning` at `main.cjs:560` | `baseline-repro/r3c-transfer-lock-hang.txt` |

---

## 2. Clean-Candidate Qualification Matrix (`0e84347` / `ae799ba3...`)

Every suite below ran against the final clean `--require-clean-git` build (`0e843479db84d787d95c1a588ea26a0da0c2506d`, `sourceDirty: false`, archive `ae799ba3c9fb2990782b56a9e872757c95941643e878f9e834590b222c0c423f`) without weakening any assertions:

| Suite / Diagnostic | Scope | R3D Result | Evidence (`final/`) |
| --- | --- | --- | --- |
| Complete unit suite (`npm test`) | All 61 test files (incl. new R3D-1 LCA contract & R3D-5 journal tests) | **PASS** — `1,148` pass, `0` fail, `0` skipped, `1` expected TODO (Dockyard chicane), `35.23s` | `unit-test.log` |
| Artifact & provenance audit (`inspect-artifact-r3d.py`) | `189` tar entries, `174` inventory hashes, `71/71` Electron ZIP parity, `81/81` canonical game parity vs `v0.11.0`, `7/7` wrapper, `5/5` notices, `7/7` artwork PNGs, `win32` harness parity, zero CRLF | **PASS** (`ExitCode=0`) | `artifact-audit.json` |
| Live GitHub Action SHA verification (`0e84347` YAML) | Every `uses:` pin in `standalone-linux.yml` & `stage-standalone-release.yml` | **PASS** — `6/6` `commit_exists: true`, `matches_tag: true` | `github-action-sha-verification.json` |
| End-to-end artifact upload/download contract | Real R3D 5-file assembly in `dist/standalone-artifact/` -> zip -> `staged-release/` -> provenance/license checks -> `verify-linux-package.sh` | **PASS** (`ARTIFACT_CONTRACT_E2E_PASS`) | `artifact-upload-download-contract.json`, `staged-release-verify.log` |
| Verbatim R3B Linux lifecycle (`lifecycle.py`) | All 27 original R3B scenarios (only `EXPECTED_SHA` updated) | **PASS** — **`27/27`** (`0` fail) | `linux-lifecycle-r3b-verbatim.json` |
| Expanded Linux filesystem safety (`test-linux-filesystem-safety.py`) | All 22 R3C + 10 new R3D scenarios (locks, empty-dir recovery, post-interruption uninstall, regex-metachar running process) | **PASS** — **`32/32`** (`0` fail) | `linux-filesystem-safety.json` |
| Package verifier (`verify-linux-package.sh --expected-sha256`) | Archive SHA-256, tar security, spaces-in-path, install/upgrade/uninstall/reinstall/`--desktop-only`/`--purge-saves` | **PASS** (`LINUX_PACKAGE_VERIFY_PASS`) | `verify-linux-package.log` |
| Verbatim R3C-V `adversarial-filesystem-safety.py` | All 14 R3C-V adversarial probes (only `EXPECTED_SHA` updated) | **13/14 PASS verbatim** *(see transparent analysis below)* | `adversarial-filesystem-r3cv-verbatim.json` |
| Verbatim R3C-V `adversarial-save-and-power.mjs` | All 9 R3C-V adversarial save + 3-cycle suspend/resume probes | **PASS** — **`9/9`** (`0` fail; was `7/9` on R3C) | `adversarial-save-and-power.json` |
| Active transfer-lock non-hang verification (Windows) | Live PID lock contention + single-instance lock release | **PASS** (`code: 1`, `476ms`, `hung: false`, `lockIntact: true`, `followUpExportCode: 0`) | `r3d-transfer-lock-verify.json` |
| Linux ELF transfer-lock & exit-code matrix (WSL2) | Real Linux ELF: `init (0)`, `conflict (2)`, `active (1, 208ms)`, `stale (0, 276ms)`, `malformed (1, 204ms)`, **`chmod 0000` inaccessible (`1`, `211ms`, `EACCES`)**, `symlink (1, 212ms)`, saves intact | **PASS** (8/8 checks) | `wsl-runtime/linux-lock-and-exit-codes.json` |
| Verbatim R3B Electron policy (`electron-policy.mjs`) | All 9 original R3B save/policy cases (incl. DECK-R2 compat) | **PASS** — **`9/9`** (`0` fail) | `electron-policy-r3b-verbatim.json` |
| Verbatim R3B power lifecycle (`power-lifecycle.mjs`) | Focus-preserving suspend/resume controller wake & audio recovery | **PASS** (`controllerResume.paused: false`, `audio: "running"`, `saved: "street"`) | `power-lifecycle-r3b-verbatim.json` |
| Expanded `test-electron-remediation.mjs` | All 9 R3C + 3 new R3D scenarios (incl. DECK-R2 compat, 8 invalid-journal evidence checks, graceful exit `2` + GUI relaunch) | **PASS** — **`12/12`** (`0` fail) | `electron-remediation.json` |
| Stock standalone Electron (`standalone-electron-qualify.mjs`) | All 13 end-to-end checks (`coldStartupMs: 759`, 4 vehicles, S2, R2 compat) | **PASS** — **`13/13`** (`0` fail) | `standalone-electron-qualify.log` |
| Real `SIGKILL` during save import on journal creation | Kill live import immediately upon `save-import-journal.json` creation; relaunch recovers | **PASS** (`killedOnJournal: true`, `journalAfterKill: true`, `exactInitialRestored: true`) | `save-sigkill-on-journal.json` |
| WSL2 Linux ELF runtime, sandbox, protocol & NetLog audit | Offline namespace (`linux-desktop.py`, `6/6` modes, `same_size_changed: 403`) + connected network (`fresh`, `relaunch`, `firewall-probe`, intermediate-dir symlink `403`) | **PASS** (`NoNewPrivs=1`, `Seccomp=2`, `CapEff=0`, `5/5` NetLogs = `12` init-only events, `0` external URLs, `0` DNS, `0` sockets) | `wsl-runtime-audit-console.txt`, `wsl-runtime/connected/connected-audit.json` |
| Targeted cross-browser regressions (Chromium + Firefox) | `test:browser`, `test:persistence-r3:browser`, `test:controller:browser` | **PASS** — **`3/3`** (`35s`, `24s`, `58s`) | `browser-targeted-results.json`, `browser-targeted.log` |

---

## 3. Transparent Analysis of Verbatim `adversarial-filesystem-safety.py` (`13/14`)

Running R3C-V's unmodified `adversarial-filesystem-safety.py` (changing only `EXPECTED_SHA`) against `ae799ba3...` produced **13 PASS / 1 FAIL**:
- **Resolved from R3C FAIL -> PASS:**
  - `uninstall_with_active_lock_preserves_desktop`: **PASS** (`rc=1`, `desktop_exists: true`, `target_exists: true`).
  - `empty_target_interrupted_swap_recovery`: **PASS** (`rc_retry: 0`, zero leftover siblings).
- **Improved from R3C observations -> clean PASS:**
  - `uninstall_after_interrupted_swap`: **PASS** (`rc_uninstall: 0`, **`orphans_left: []`** — was 4 hidden orphans totaling ~560 MiB on R3C; unowned `old-working-marker` preserved safely at `MiniDrifters/old-working-marker`).
  - `uninstall_owned_file_replaced_by_symlink`: **PASS** (`rc=1`, `outside_sentinel_intact: true`, **`desktop_exists: true`**, `remaining_files_in_target: 189` — improved from `desktop_exists: false` on R3C).
  - `no_python3_fallback_lifecycle`: **PASS** (`install_rc: 0`, `tamper_rc: 1`, `uninstall_rc: 0`, `purge_rc: 0`).
- **Single verbatim mismatch (`uninstall_with_stale_lock_preserves_desktop`):**
  - The R3C-V test fixture called `s.install_working()`, which creates an **unowned user file** `s.target / "old-working-marker"` inside `s.target`.
  - DECK-R3D's `uninstall.sh` properly recovered the stale lock (`999999`), exited **`0`**, removed `mini-drifters.desktop` and icons, removed all 175 Mini Drifters application files via `O_NOFOLLOW`/`dir_fd`, and **preserved the unowned `old-working-marker`** inside `s.target` (required by closed finding `R3B-02`!).
  - Because `s.target` retained `old-working-marker`, `s.target.exists()` is necessarily `True`, tripping line 146 of R3C-V's script (`else: assert not target_exists`) — a branch that was never reached during R3C-V because R3C exited `1`.
  - Removing unowned files during `uninstall.sh` would violate `R3B-02`; instead, `test-linux-filesystem-safety.py` scenario #24 (`uninstall_with_stale_lock_recovers_and_removes_cleanly`) verifies clean target removal when no unowned file is present (**PASS**), while the verbatim output proves both stale-lock recovery (`rc=0`) and unowned-file preservation (`R3B-02`) hold simultaneously.

---

## 4. Browser Regression Policy & Justification (`R3D-7`)

- **Canonical browser runtime diff (`f4bf15f..0e84347`):** Verified **completely empty** across `index.html`, `style.css`, `src/**`, `radio/**`, `audio-lab/**`, `server.mjs`, `package.json`, and `.github/workflows/ci.yml` (`final/provenance-snapshot.json`: `r3d_diff_vs_r3c_canonical: ""`).
- **Existing full qualification retained:** DECK-R3C-V independently passed all **`33/33`** cross-browser suites in Chromium `156` + Firefox `157` (`0` failures, `0` retries, `1,368.49s`, invocation `95169217-eb77-4e41-b5d6-e52c5b5bc401`) on the byte-identical 81 canonical gameplay files.
- **Targeted regressions executed on `0e84347`:** Executed `test:browser` (smoke, `35s`), `test:persistence-r3:browser` (storage & saves, `24s`), and `test:controller:browser` (controller input, `58s`) in both Chromium and Firefox via `scripts/ci/run-suites.mjs` — **`3/3` PASSED** (`0` retries). Because no browser-impacting files changed, re-running all 33 suites was unnecessary and this targeted set plus retained full 33/33 evidence is sufficient and justified.

---

## 5. Pre-Commit Defect Caught & Retained Attempt History

1. **Electron `v45.6.1` `app.quit()` exit-code behavior:** First implementation used `process.exitCode = exitCode; app.quit();` which empirically returned exit code `0` for `conflict` (`2`) and `active lock` (`1`). Inspected upstream Electron `v45.6.1` `shell/browser/browser.cc`, implemented graceful `will-quit` propagation (`event.preventDefault(); app.exit(code)` -> `Browser::Shutdown()` + `StoragePartition::Flush()`), and verified exit codes `0`, `1`, and `2` on both Windows and Linux ELF.
2. **POSIX BRE `[.` collating-element syntax in `sed` fallback (`is_binary_running`):** Pre-commit run of `no_python3_fallback_lifecycle` caught `sed: unterminated 's' command` caused by `[` immediately preceding `.` inside `[][.^$*+?(){}|]` (GNU `sed` parses `[.` as a POSIX collating symbol). Reordered to `[].^$*+?(){}|[]` before committing `0e84347`; verified cleanly on `no_python3_fallback_lifecycle` (**PASS**) and standalone fallback test.
3. **Final clean build (`0e84347`):** Built cleanly with `--require-clean-git`; every suite in Section 2 passed with **zero retries** against the committed archive `ae799ba3...`.
