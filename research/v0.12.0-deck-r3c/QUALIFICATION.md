# Mini Drifters v0.12.0 — DECK-R3C Qualification Report

**Remediation source commit:** `f4bf15f482f0ed9eeeaec202a257472992305e96` (`sourceDirty: false`, built with `--require-clean-git`)  
**Qualified release candidate archive:** `mini-drifters-v0.12.0-linux-x64.tar.gz`  
**Candidate archive SHA-256:** `129ad3803f0d9df28f3c8794357531c495f9f9b795f537a44b1513d29b0c6034`  
**Raw evidence root:** `D:\Projects\Steeped-in-Trouble\tmp\mini-drifters-v0.12.0-deck-r3c-evidence\` (`r3c1-baseline/` and `final/`)  
**Qualification date:** December 6–7, 2026  

---

## 1. Executive Summary of Qualification Results

Every automated qualification suite ran directly against the exact committed candidate `129ad3803f0d9df28f3c8794357531c495f9f9b795f537a44b1513d29b0c6034` (and its matching clean-git Windows Electron harness built from `f4bf15f482f0ed9eeeaec202a257472992305e96`):

| Suite | Environment | Baseline (Rejected R3A `34627975...`) | Final R3C (`129ad380...`) | Evidence File |
| --- | --- | --- | --- | --- |
| **Complete unit suite (`npm test`)** | Windows Node 24.22.1 | 1,140 pass / 0 fail / 1 TODO | **1,146 pass / 0 fail / 0 skipped / 1 TODO** (`1,147` total, `45.39s`, `61` files) | `final/npm-test.log`, `final/browser-qualify/summary.json` |
| **Full cross-browser qualification (`scripts/ci/qualify.mjs`)** | Windows Playwright 1.64.1 (Chromium + Firefox) | — (verified in R3A/R3B) | **33/33 PASSED** (`6` isolated + `27` concurrent-c4, `1,831.76s`, `0` failed, `0` retries) | `final/browser-qualify/summary.json` |
| **Stock standalone Electron (`test/standalone-electron-qualify.mjs`)** | Windows Electron 45.6.1 | 13/13 PASS | **13/13 PASS** | `final/standalone-electron-qualify.log` |
| **Verbatim R3B Linux lifecycle (`lifecycle.py`)** | WSL2 Ubuntu 24.04.3 (UID 1000) | **17 PASS / 10 FAIL** (`r3c1-baseline/lifecycle-baseline.json`) | **27/27 PASS** (`0` fail) | `final/lifecycle-final.json` |
| **R3C Linux filesystem safety & fault injection (`test-linux-filesystem-safety.py`)** | WSL2 Ubuntu 24.04.3 (UID 1000) | — (new R3C suite) | **22/22 PASS** (`0` fail) | `final/filesystem-safety-final.json` |
| **Package verification (`verify-linux-package.sh --expected-sha256`)** | WSL2 Ubuntu 24.04.3 (UID 1000) | — | **PASS** (`LINUX_PACKAGE_VERIFY_PASS`) | `final/verify-linux-package.log` |
| **Verbatim R3B save & policy (`electron-policy.mjs`)** | Windows Electron 45.6.1 + R2 harness | **6 PASS / 3 FAIL** (`r3c1-baseline/electron-policy-baseline.json`) | **9/9 PASS** (`0` fail) | `final/electron-policy-final.json` |
| **Verbatim R3B controller suspend/resume (`power-lifecycle.mjs`)** | Windows Electron 45.6.1 | **FAIL** (`controllerResume.paused: true`, `r3c1-baseline/power-lifecycle-baseline.json`) | **PASS** (`controllerResume.paused: false`, `audio: "running"`) | `final/power-lifecycle-final.json` |
| **R3C live Electron remediation (`test-electron-remediation.mjs`)** | Windows Electron 45.6.1 + R2 harness | — (new R3C suite) | **9/9 PASS** (`0` fail) | `final/electron-remediation-final.json` |
| **WSL2 sandboxed Linux ELF runtime (`linux-desktop.py` + connected NetLog audit)** | WSL2 Ubuntu 24.04.3 + Xvfb + private libs | `same_size_changed: 200`; `gvt1.com` `.bdic` in NetLog | **PASS** (`NoNewPrivs=1`, `Seccomp=2`, `6/6` modes, `same_size_changed: 403`, **6/6 NetLogs = 0 external URLs / 0 DNS / 0 TCP**) | `final/wsl-runtime/offline/wsl-desktop.json`, `final/wsl-runtime/netlog-audit.json` |
| **Artifact provenance & canonical parity audit** | WSL2 Python audit against official Electron ZIP + repo + v0.11.0 | `sourceDirty` not tracked | **PASS** (`189` entries, `0` non-regular, `71/71` upstream Electron byte-identical, `81/81` game assets verified, `80/81` identical to v0.11.0) | `final/artifact-provenance.json` |

---

## 2. R3C-1 Baseline Reproduction Summary

Before changing any code, the original DECK-R3B diagnostic scripts were executed against the untouched rejected DECK-R3A candidate (`34627975371bfea0b0418f5670193081e3a99da5cfeb4353bd866bd228b49aea`). Original reproduction evidence is preserved under `r3c1-baseline/`:

- `r3c1-baseline/lifecycle-baseline.json`: **17 PASS / 10 FAIL** (`invalid_manifest`, `modified_game`, `linked_target`, `linked_parent`, `interrupted_swap`, `desktop_registration_failure`, `config_inside_target`, `unrelated_uninstall`, `linked_uninstall`, `unowned_user_files`).
- `r3c1-baseline/electron-policy-baseline.json`: **6 PASS / 3 FAIL** (`duplicate JSON save-key names are rejected`, `semantically invalid ghost and audio preferences are rejected before writing`, `late quota failure preserves the pre-import values`).
- `r3c1-baseline/power-lifecycle-baseline.json`: **FAIL** (`controllerResume.paused: true`, requiring synthetic `focus` recovery).
- `r3c1-baseline/r3a-win-netlog-graceful.json`: Windows baseline NetLog contained `[]` external URLs, confirming `R3B-15` (`https://redirector.gvt1.com/edgedl/chrome/dict/en-us-10-2.bdic`) was Linux Chromium Hunspell-specific as observed in R3B's `evidence/wsl-desktop-06/attributed-network-events.json`.

---

## 3. Canonical Gameplay Parity & Unit Regression

- `git diff 7db2bc7 -- src/ style.css radio/ audio-lab/ index.html .github/workflows/ci.yml` is **completely empty** (zero gameplay edits; zero Pages CI edits).
- Against published `v0.11.0` (`b543e7ad07a76c908c9e25daa9d958cec24b4805`), `80/81` packaged game files are byte-identical; the single differing file is `index.html` (version string `v0.11.0` -> `v0.12.0` and Umami analytics script omitted for standalone offline packaging).
- `npm test` executed **1,147** tests across **61** files in **45.39s**: **1,146 passed, 0 failed, 0 cancelled, 0 skipped, 1 TODO** (preserved Dockyard chicane R1 known limitation in `test/environment.test.mjs:418`). New unit coverage includes `test/save-transaction.test.mjs` (5 suites) and expanded workflow/protocol/switch/archive checks in `test/desktop-wrapper.test.mjs` (11 suites).

---

## 4. Complete 33-Suite Cross-Browser Qualification Matrix (Chromium + Firefox)

Executed via `node scripts/ci/qualify.mjs --concurrency 4` (invocation `ea8fb0b1-2e86-4e80-8e81-1e89cf53fe61`, `2026-12-07T01:16:40.528Z` to `2026-12-07T01:47:12.293Z`, total wall-clock `1,831.76s`, `0` failures, `0` retries, `0` missing/malformed result files):

| # | Suite | File | Group | Phase | Elapsed | Status |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `test:gameplay-audio:browser` | `test/gameplay-audio-browser.mjs` | audio-lessons | isolated | 117.39s | PASSED |
| 2 | `test:radio:browser` | `test/radio-browser.mjs` | audio-lessons | isolated | 95.24s | PASSED |
| 3 | `test:tutorial:browser` | `test/tutorial-browser.mjs` | audio-lessons | isolated | 214.99s | PASSED |
| 4 | `test:wheelspin:browser` | `test/wheelspin-browser.mjs` | audio-lessons | isolated | 112.85s | PASSED |
| 5 | `test:showmanship:browser` | `test/getaway-showmanship-browser.mjs` | gymkhana-getaway | isolated | 238.03s | PASSED |
| 6 | `test:r2-polish:browser` | `test/r2-polish-browser.mjs` | circuits | isolated | 42.43s | PASSED |
| 7 | `test:records:browser` | `test/records-browser.mjs` | circuits | concurrent-c4 | 319.78s | PASSED |
| 8 | `test:controller:browser` | `test/controller-browser.mjs` | menus-input | concurrent-c4 | 123.59s | PASSED |
| 9 | `test:browser` | `test/browser-check.mjs` | menus-input | concurrent-c4 | 37.54s | PASSED |
| 10 | `test:audio:browser` | `test/audio-lab-browser.mjs` | audio-lessons | concurrent-c4 | 12.48s | PASSED |
| 11 | `test:coyote:browser` | `test/coyote-browser.mjs` | audio-lessons | concurrent-c4 | 12.72s | PASSED |
| 12 | `test:ghost:browser` | `test/ghost-browser.mjs` | circuits | concurrent-c4 | 88.30s | PASSED |
| 13 | `test:reference-ghost:browser` | `test/reference-ghost-browser.mjs` | circuits | concurrent-c4 | 84.31s | PASSED |
| 14 | `test:menus:browser` | `test/menus-browser.mjs` | menus-input | concurrent-c4 | 39.84s | PASSED |
| 15 | `test:tracks:browser` | `test/tracks-browser.mjs` | circuits | concurrent-c4 | 222.76s | PASSED |
| 16 | `test:scoring:browser` | `test/scoring-browser.mjs` | circuits | concurrent-c4 | 10.75s | PASSED |
| 17 | `test:handling:browser` | `test/handling-browser.mjs` | menus-input | concurrent-c4 | 599.50s | PASSED |
| 18 | `test:gymkhana:browser` | `test/gymkhana-browser.mjs` | gymkhana-getaway | concurrent-c4 | 103.25s | PASSED |
| 19 | `test:medals:browser` | `test/medals-browser.mjs` | gymkhana-getaway | concurrent-c4 | 46.09s | PASSED |
| 20 | `test:dockyard-slalom:browser` | `test/dockyard-slalom-browser.mjs` | menus-input | concurrent-c4 | 215.52s | PASSED |
| 21 | `test:environment:browser` | `test/environment-browser.mjs` | circuits | concurrent-c4 | 24.06s | PASSED |
| 22 | `test:categories:browser` | `test/categories-browser.mjs` | gymkhana-getaway | concurrent-c4 | 68.48s | PASSED |
| 23 | `test:getaway:browser` | `test/getaway-urban-browser.mjs` | gymkhana-getaway | concurrent-c4 | 136.89s | PASSED |
| 24 | `test:getaway-records:browser` | `test/getaway-records-browser.mjs` | gymkhana-getaway | concurrent-c4 | 406.73s | PASSED |
| 25 | `test:analytics:browser` | `test/analytics-browser.mjs` | menus-input | concurrent-c4 | 150.18s | PASSED |
| 26 | `test:getaway-driver:browser` | `test/getaway-driver-browser.mjs` | audio-lessons | concurrent-c4 | 200.97s | PASSED |
| 27 | `test:circuits-r1:browser` | `test/circuits-r1-browser.mjs` | circuits | concurrent-c4 | 90.81s | PASSED |
| 28 | `test:tour:browser` | `test/tour-browser.mjs` | audio-lessons | concurrent-c4 | 124.12s | PASSED |
| 29 | `test:vehicles-r2b:browser` | `test/vehicles-r2b-browser.mjs` | audio-lessons | concurrent-c4 | 38.19s | PASSED |
| 30 | `test:garage-r2c:browser` | `test/garage-r2c-browser.mjs` | gymkhana-getaway | concurrent-c4 | 27.04s | PASSED |
| 31 | `test:persistence-r3:browser` | `test/persistence-r3-browser.mjs` | audio-lessons | concurrent-c4 | 42.27s | PASSED |
| 32 | `test:vehicle-identity-r3a:browser` | `test/vehicle-identity-r3a-browser.mjs` | circuits | concurrent-c4 | 93.67s | PASSED |
| 33 | `test:gameplay-r4:browser` | `test/gameplay-r4-browser.mjs` | menus-input | concurrent-c4 | 162.42s | PASSED |

---

## 5. Standalone Electron, WSL2 Linux ELF Runtime & Artifact Provenance

### 5.1 Stock Standalone Electron (`test/standalone-electron-qualify.mjs` — 13/13 PASS)
All 13 checks passed on the final clean-git Windows Electron harness (`final/standalone-electron-qualify.log`): CLI version & 81-asset parity, tamper/missing detection, hardened boot (`coldStartupMs: 987`, zero Node globals, zero Umami), offline firewall & traversal defense, browser shortcut blocking, controller-only gameplay/multi-pad/disconnect/audio (`coyote`, `garage-rock:playing`), all 4 vehicles (`muscle`, `roadster`, `street`, `sport`) + S2 recovery + busted voice, 1280×800 / 1280×720 / 1920×1080 + fullscreen toggle, external navigation blocked, save persistence across exit/relaunch, save export/import/conflict/overwrite/validation, DECK-R2 prototype compatibility, and performance baseline capture.

### 5.2 WSL2 Sandboxed Linux ELF Runtime (`final/wsl-runtime/`)
Executed the exact Linux x64 ELF binary from `129ad3803f0d9df28f3c8794357531c495f9f9b795f537a44b1513d29b0c6034` inside WSL2 Ubuntu 24.04.3 (UID 1000, private unpacked `libnspr4`/`libnss3`/`libasound2t64` via `LD_LIBRARY_PATH`, Xvfb 1280×800):
- **Launcher checks on ELF:** `ELECTRON_RUN_AS_NODE=1 ./mini-drifters --version` -> exit `0` (env scrubbed cleanly); `./mini-drifters --no-sandbox --version` -> exit `2`; `./mini-drifters --remote-debugging-port=9222 --version` -> exit `2`.
- **Offline namespace (`unshare -Un --map-current-user`, `lo` only, verbatim R3B `linux-desktop.py`):**
  - Renderer sandbox active on both first launch and relaunch (`NoNewPrivs=1`, `Seccomp=2`, zero `--no-sandbox`).
  - All 6 gameplay modes driven (`tracks`, `practice`, `tutorial`, `tour`, `gymkhana`, `getaway` — all `state: racing`, speeds `7.96–8.14`, `0` errors).
  - Protocol fixtures: `original: 200`, `leaf_symlink: 403`, `missing: 500`, **`same_size_changed: 403`**.
  - Save persistence across relaunch verified (`mini-drifters-vehicle: "roadster"`, `mini-drifters-audio`, `mini-drifters-tour-v1`).
- **Controlled connected run (full WSL2 network up):** Fresh profile launch, relaunch, `--export-saves`, and `--import-saves`.
- **NetLog audit (`final/wsl-runtime/netlog-audit.json`):** Across all **6/6** Linux NetLogs (2 offline + 4 connected): `external_urls: []`, `host_resolver_jobs: []`, `external_url_or_tcp_events: []`.

### 5.3 Artifact Provenance (`final/artifact-provenance.json`)
- Archive SHA-256: `129ad3803f0d9df28f3c8794357531c495f9f9b795f537a44b1513d29b0c6034`
- Compressed size: `128,219,664` bytes (`122.28 MiB`) | Unpacked size: `293,533,919` bytes (`279.94 MiB`)
- Entry count: `189` (`175` regular files, `14` directories, `0` symlinks/hardlinks/specials)
- `sourceCommit`: `f4bf15f482f0ed9eeeaec202a257472992305e96` (`sourceDirty: false`)
- Electron runtime: `v45.6.1` (Chromium `156.0.8078.129`, Node `24.23.0`), ZIP SHA-256 `c0970f342bf3d1483195437015f1bb0d319478f6c3d210d538ed21e4222f6a3c`, ELF binary `mini-drifters-bin` SHA-256 `22c9a270398df8c10980cf5607c41f3f6fccb52d943cd29b3f415c7535681d09` (`71/71` upstream files byte-identical)
- Inventory: `174` SHA-256 entries in `resources/app/install-inventory.sha256` covering 100% of remaining regular files; `81/81` game assets verified; `7/7` artwork PNGs verified.

---

## 6. Remaining Open Gates Outside R3C Automated Scope

1. **Independent DECK-R3C requalification:** Required to formally close `R3B-01`–`R3B-13`, `R3B-15`, and `R3B-16`.
2. **Supported native Ubuntu Linux desktop verification (`R3B-14`):** Live native Linux desktop (non-WSL2) verification of startup, renderer sandbox, offline/connected isolation, clean shutdown, and save persistence.
3. **DECK-R4 physical Steam Deck acceptance (`R3B-14`):** Physical Steam Deck OLED/LCD Desktop Mode installation, Gaming Mode launch, controller feel, artwork assignment, and physical sleep/wake resume.
