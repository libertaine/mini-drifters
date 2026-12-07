# DECK-R3D Findings Resolution Ledger

**Date:** December 7, 2026  
**Authoritative findings baseline:** `D:\Projects\Steeped-in-Trouble\tmp\mini-drifters-v0.12.0-deck-r3c-v\FINDINGS_CLOSURE.md`  
**Clean source commit:** `0e843479db84d787d95c1a588ea26a0da0c2506d` (`sourceDirty: false`)  
**Corrected archive SHA-256:** `ae799ba3c9fb2990782b56a9e872757c95941643e878f9e834590b222c0c423f`

> **Status convention:** `IMPLEMENTED & AUTHOR-VERIFIED (PENDING DECK-R3D-V CLOSURE)` means the remediation is committed, built cleanly, and verified by DECK-R3D tests and verbatim diagnostics, while formal independent closure remains the responsibility of DECK-R3D-V.

---

## Part 1 — Disposition of All DECK-R3C-V Findings (`R3CV-01` – `R3CV-06`)

| ID | Linked R3B IDs | Severity | Status After DECK-R3D | Independent Closure Required? | Remaining Release Blocker? |
| --- | --- | --- | --- | --- | --- |
| **R3CV-01** | `R3B-04`, `R3B-12` | HIGH | **CODE/WORKFLOW IMPLEMENTED & VERIFIED**; **OWNER ENV SETUP PREREQUISITE REMAINS** | Yes (DECK-R3D-V) | **Yes** until owner creates & protects `standalone-release-staging` GitHub Environment and DECK-R3D-V verifies |
| **R3CV-02** | `R3B-08` (reliability) | MEDIUM | **IMPLEMENTED & AUTHOR-VERIFIED** | Yes (DECK-R3D-V) | No after DECK-R3D-V closure |
| **R3CV-03** | `R3B-11` | MEDIUM | **IMPLEMENTED & AUTHOR-VERIFIED** | Yes (DECK-R3D-V) | No after DECK-R3D-V closure |
| **R3CV-04** | `R3B-05` (edge case) | LOW | **IMPLEMENTED & AUTHOR-VERIFIED** | Yes (DECK-R3D-V) | No |
| **R3CV-05** | `R3B-08` (journal/flush) | LOW | **IMPLEMENTED & AUTHOR-VERIFIED** | Yes (DECK-R3D-V) | No |
| **R3CV-06** | `R3B-02`, `R3B-13`, docs | LOW / INFO | **IMPLEMENTED / EXPLICITLY DISPOSITIONED** | Yes (DECK-R3D-V) | No |

---

## Part 2 — Detailed Resolution Account (`R3CV-01` – `R3CV-06`)

### `R3CV-01` (Linked: `R3B-04`, `R3B-12`) — Release Automation, Action SHAs, Artifact Directory Contract, and Environment Setup
- **Baseline reproduction against R3C (`f4bf15f` / `6ad7e57`):**
  - Live `gh api` confirmed `cf430e030ddbb5b0abf93d22962f4752f4646cd9` returns HTTP 422 (`No commit found for SHA`), while `cf430e030ddbb5b0abf93d22962f4752f3646cd9` is the real `actions/upload-artifact@v7.0.2` commit (`baseline-repro/action-sha-audit.json`).
  - **Exact forensic finding:** Direct inspection via `git show f4bf15f:.github/workflows/standalone-linux.yml` and `git show 6ad7e57:.github/workflows/standalone-linux.yml` established that `.github/workflows/standalone-linux.yml:127` **already contained the valid SHA `cf430e030ddbb5b0abf93d22962f4752f3646cd9`**, whereas the 1-character typo (`...f4646cd9`) existed in the historical R3C report `research/v0.12.0-deck-r3c/SECURITY_REMEDIATION.md:92`. All 6 pinned `uses:` references across both committed R3D workflows (`actions/checkout@v7.0.1`, `actions/setup-node@v7.2.0`, `actions/upload-artifact@v7.0.2`, `actions/download-artifact@v8.0.2`) were independently verified live via `gh api` (`final/github-action-sha-verification.json`: `6/6` `commit_exists: true`, `matches_tag: true`).
  - Confirmed upstream `actions/upload-artifact@v7.0.2` (`src/shared/search.ts:getMultiPathLCA`, archived at `baseline-repro/upload-artifact-v7.0.2-search.ts`) roots multi-directory uploads (`dist/standalone/*` + `desktop/THIRD-PARTY-LICENSES.md`) at workspace root, breaking `stage-standalone-release.yml`'s flat `staged-release/` paths.
  - Confirmed live `gh api repos/libertaine/mini-drifters/environments` returns only `github-pages` (`total_count: 1`); `standalone-release-staging` does not exist yet.
- **Correction implemented:**
  - `.github/workflows/standalone-linux.yml`: Added explicit `Assemble flat qualification artifact directory` step copying the exact 5 files (`mini-drifters-v${VER}-linux-x64.tar.gz`, `.sha256`, `.manifest.json`, `runner-provenance.json`, `THIRD-PARTY-LICENSES.md`) into clean `dist/standalone-artifact/`, asserting exact 5-file inventory (regular non-symlink files, zero extras, matching SHA-256 + `sha256sum -c`), and passing single directory `path: dist/standalone-artifact` to `actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9 # v7.0.2`.
  - `.github/workflows/stage-standalone-release.yml`: Asserts exact 5-file flat downloaded inventory in `staged-release/`, validates `runner-provenance.json` (`runId`, `sourceCommit`, `archiveSha256`, `archiveName`), verifies `staged-release/THIRD-PARTY-LICENSES.md` equals `desktop/THIRD-PARTY-LICENSES.md`, preserves exact archive identity without rebuilding, and fixes `gh release view` error handling to create a new draft ONLY on genuine `release not found|HTTP 404` while failing loudly on transient API errors.
  - Authored [GITHUB_ENVIRONMENT_SETUP.md](GITHUB_ENVIRONMENT_SETUP.md) based on verified live repo metadata (`public`, solo admin `libertaine`, supported GitHub Free public-repo protection rules, solo-owner `Prevent self-review` guidance, `can_admins_bypass: false`, `main` + `v*` deployment rules, read-only verification commands, and private-Free fallback). No remote repository settings were modified.
- **Verification evidence:**
  - Unit contract test in `test/desktop-wrapper.test.mjs` (`standalone qualification upload and draft-staging download obey exact flat artifact LCA contract` — including negative control proving old R3C multi-path layout had workspace-root LCA): **PASS**.
  - End-to-end simulation on actual built R3D files (`final/artifact-upload-download-contract.json`, `final/staged-release-verify.log`): **`ARTIFACT_CONTRACT_E2E_PASS`**, `5/5` flat files matched and passed `verify-linux-package.sh`.
  - Live Action SHA verification (`final/github-action-sha-verification.json`): **`6/6` PASS**.

### `R3CV-02` (Linked: `R3B-08` reliability) — Save-Transfer Lock Unhandled Rejection & Indefinite Hang
- **Baseline reproduction against R3C (`f4bf15f`):**
  - Reproduced `HUNG_AFTER_5S=true` with `UnhandledPromiseRejectionWarning: Error: Another save transfer is currently in progress for this profile.` at `main.cjs:560` (`baseline-repro/r3c-transfer-lock-hang.txt`) and `ETIMEDOUT` in `adversarial-save-and-power.mjs` (`baseline-repro/r3c-adversarial-save-and-power.json`).
- **Correction implemented (`desktop/main.cjs`):**
  - Moved `lockPath = acquireTransferLock(userDataDir)` inside `try/catch/finally` (with `let lockPath = null` initialized before `try`) in both `runSaveTransfer()` and `recoverPendingSaveJournalIfPresent()`.
  - Attached `.catch()` to `app.whenReady().then(...)` routing to `shutdownGracefully(1)`.
  - Hardened `acquireTransferLock()` to close FDs safely, check `lstatSync` (refusing symlinks and non-regular files such as directories without deleting them), validate strict positive integer PIDs (refusing empty/malformed/zero/negative locks without deleting them), handle `EPERM` as active, and recover only confirmed-dead (`ESRCH`) stale locks atomically.
  - `shutdownGracefully(exitCode)` releases `app.releaseSingleInstanceLock()`, destroys lingering windows, flushes storage, and exits cleanly with exact nonzero status.
- **Verification evidence:**
  - Windows active-lock non-hang verification (`final/r3d-transfer-lock-verify.json`): `code: 1`, `elapsedMs: 476`, `hung: false`, `lockIntact: true`, `followUpExportCode: 0`.
  - Linux ELF transfer-lock matrix (`final/wsl-runtime/linux-lock-and-exit-codes.json`): active (`rc=1`, `208ms`, intact), stale (`rc=0`, `276ms`, recovered), malformed (`rc=1`, `204ms`, intact), **`chmod 000` inaccessible (`rc=1`, `211ms`, `EACCES`, intact)**, symlink (`rc=1`, `212ms`, intact), follow-up export (`rc=0`, saves intact).
  - Verbatim R3C-V `adversarial-save-and-power.mjs` #6: **PASS**.
  - Expanded `test-electron-remediation.mjs` #10: **PASS**.

### `R3CV-03` (Linked: `R3B-11`) — Uninstaller Operation Ordering and Lock Recovery
- **Baseline reproduction against R3C (`129ad380...`):**
  - Reproduced `adversarial-filesystem-safety.py` failures on both `uninstall_with_stale_lock_preserves_desktop` and `uninstall_with_active_lock_preserves_desktop` (`baseline-repro/r3c-adversarial-filesystem.json`), where Phase 2 deleted `.desktop` and icons before Phase 3 failed on `.MiniDrifters.lock`.
- **Correction implemented (`desktop/linux/uninstall.sh`):**
  - Restructured into Phase 1A (path/symlink/overlap/save-purge validation) -> Phase 1B (sibling lock acquisition with stale-PID recovery matching `install.sh`, `/proc/$pid` + `kill -0` liveness check, symlink/non-dir/malformed/readonly-parent refusal) -> Phase 1C (under-lock target identity, inventory, manifest hash, owned-file symlink pre-check, interrupted-swap validation, running process check) -> Phase 2 (`Exec=`-scoped desktop/icon removal) -> Phase 3 (`O_NOFOLLOW`/`dir_fd` inventory removal) -> Phase 4 (optional `--purge-saves`).
- **Verification evidence:**
  - Verbatim R3C-V `adversarial-filesystem-safety.py`:
    - `uninstall_with_active_lock_preserves_desktop`: **PASS** (`rc=1`, `desktop_exists: true`, `target_exists: true`).
    - `uninstall_owned_file_replaced_by_symlink`: **PASS** (`rc=1`, `outside_sentinel_intact: true`, **`desktop_exists: true`**, `remaining_files_in_target: 189` — improved over R3C where desktop was already deleted!).
    - `uninstall_with_stale_lock_preserves_desktop`: `uninstall.sh` recovered the stale lock (`rc=0`), deleted desktop/icons and all 175 Mini Drifters files, and preserved `old-working-marker` (unowned file planted by `install_working()`, per `R3B-02`); R3C-V's `else: assert not target_exists` tripped solely on the preserved unowned file (documented in `QUALIFICATION.md`).
  - Expanded `test-linux-filesystem-safety.py` (#23–#27): active lock, stale lock, malformed/file/symlink lock, read-only parent, `--desktop-only`, repeated uninstall, explicit `--purge-saves`, and unowned-file preservation all **PASS** (`32/32`).
  - Verbatim R3B `lifecycle.py`: **`27/27` PASS**.

### `R3CV-04` (Linked: `R3B-05` edge case) — Interrupted Empty-Target Recovery & Post-Interruption Uninstall
- **Baseline reproduction against R3C (`129ad380...`):**
  - Reproduced `empty_target_interrupted_swap_recovery` **FAIL** (permanently bricked retry) and `uninstall_after_interrupted_swap` leaving 4 hidden orphans (`.lock`, `.previous.*`, `.staging.*`, `.txn`, ~560 MiB) while exiting `0` (`baseline-repro/r3c-adversarial-filesystem.json`).
- **Correction implemented (`desktop/linux/install.sh`, `desktop/linux/uninstall.sh`):**
  - `install.sh` writes `version=1`, `target=...`, `staging=...`, `backup=...`, `previous_kind=none|empty|install` into `.txn` before staging copy and swap.
  - Both `install.sh` and `uninstall.sh` define `is_recoverable_empty_backup()` requiring BOTH `is_empty_dir` AND exact `.txn` binding (`target=$LEX_TARGET`, `backup=$_dir`, `previous_kind=empty`), strictly distinguishing verified empty backups from untracked empty directories or non-empty unrelated directories (which are refused with exit `1`).
  - Both validate `.staging.*` directories (non-symlink, zero internal symlinks/specials, referenced by `.txn` or empty or valid Mini Drifters install) before removal so unrelated files are never removed.
  - `uninstall.sh` under lock detects interrupted-swap states: restores verified `.previous.*` installations to `$LEX_TARGET` for `O_NOFOLLOW`/`dir_fd` inventory-scoped removal (eliminating ~560 MiB hidden orphans while preserving any unowned user files at `$LEX_TARGET`), `rmdir`s verified empty backups, removes verified `.staging.*` via `O_NOFOLLOW`/`dir_fd`, clears `.txn`, and refuses ambiguous/unsafe states (multiple backups, corrupted `.txn`, unrelated backup/staging) with exit `1` before touching desktop entries.
- **Verification evidence:**
  - Verbatim R3C-V `adversarial-filesystem-safety.py`: `empty_target_interrupted_swap_recovery` **PASS** (`rc_retry: 0`); `uninstall_after_interrupted_swap` **PASS** (`rc_uninstall: 0`, **`orphans_left: []`**, `old-working-marker` preserved, all ~560 MiB Mini Drifters files/staging cleaned).
  - Expanded `test-linux-filesystem-safety.py` (#28–#31): empty-target interrupted swap recovery, untracked empty & forged-`.txn` non-empty unrelated backup refusal, post-interruption uninstall for both working install and empty target, and ambiguous multi-backup / foreign-staging refusal all **PASS**.

### `R3CV-05` (Linked: `R3B-08` journal & flush hygiene) — Recovery Journal Validation & Graceful Shutdown
- **Baseline reproduction against R3C (`f4bf15f`):**
  - Reproduced `adversarial-save-and-power.mjs` #4 **FAIL** where `"preImage": []` returned `code: 0`, printed recovery notice, and deleted the invalid journal (`baseline-repro/r3c-adversarial-save-and-power.json`), and confirmed `session.defaultSession.flushStorageData()` returns `undefined`.
- **Correction implemented (`desktop/policy.cjs`, `desktop/main.cjs`):**
  - Added `validateSaveImportJournal(journal)` requiring plain object root, allowed top-level keys only, exact `format`, valid `startedAt`/`keys` when present, non-empty plain-object `preImage`, allowlisted keys only, values `null` or semantically valid save strings within size bounds; hardened `restoreStorageFromPreImage()` directly as well.
  - `recoverPendingSaveJournalIfPresent()` verifies `journalPath` is a regular non-symlink file within size limit, runs `validateSaveImportJournal()`, and **never deletes `journalPath`** on invalid journal or failed recovery (preserving evidence on disk and exiting `1`).
  - Audited actual Electron `v45.6.1` C++ source (`shell/browser/browser.cc` and `electron_browser_main_parts.cc`): confirmed `Session::FlushStorageData` returns `void` and `Browser::Quit()` always exits `0` (ignoring Node's `process.exitCode`), whereas `Browser::ExitWithCode(code)` after ready executes `Browser::Shutdown()` + `StoragePartition::Flush()` + clean `PostMainMessageLoopRun()`. Implemented `shutdownGracefully(exitCode)` invoking `flushSessionStorage()`, `app.releaseSingleInstanceLock()`, graceful `app.quit()` (`before-quit` flush tick -> window teardown -> `will-quit`), and propagating nonzero `pendingExitCode` inside `will-quit`.
- **Verification evidence:**
  - Unit tests (`test/save-transaction.test.mjs`): 16 invalid journal + 4 invalid `restoreStorageFromPreImage` cases **PASS**.
  - Verbatim R3C-V `adversarial-save-and-power.mjs` #2, #4, #5: **PASS** (`9/9` total).
  - Expanded `test-electron-remediation.mjs` #11 & #12: 8 invalid journal shapes rejected with exit `1` and evidence preserved byte-for-byte; valid recovery + exit `2` conflict + live GUI relaunch persistence **PASS**.
  - Real `SIGKILL` on journal creation (`final/save-sigkill-on-journal.json`): **PASS** (`exactInitialRestored: true`).
  - Linux ELF exit codes (`final/wsl-runtime/linux-lock-and-exit-codes.json`): `init_rc: 0`, `conflict_rc: 2`, lock errors `rc: 1` all **PASS**.

### `R3CV-06` — Documentation and Minor Corrections (Complete Item-by-Item Disposition)

| Sub-item | Disposition | Exact Action / Verification |
| --- | --- | --- |
| **1. Unowned files inside `TARGET` on upgrade vs uninstall** | **Documented clearly (no behavioral expansion)** | Updated `docs/STEAM_DECK.md`, `docs/PACKAGING.md`, and packaged `README-STEAMDECK.txt` (`build-linux-x64.mjs`) to state explicitly that `./install.sh` upgrades replace `~/Applications/MiniDrifters` (do not store personal files inside it), whereas `./uninstall.sh` preserves unowned files and `~/.config/mini-drifters` saves. |
| **2. Python 3 requirements** | **Documented clearly + fallback verified** | Documented in `docs/STEAM_DECK.md` and `docs/PACKAGING.md` that `python3` is recommended (pre-installed on SteamOS 3.x & Ubuntu) for strict `manifest.json` verification and `O_NOFOLLOW`/`dir_fd` removal, with verified POSIX fallback when absent (`no_python3_fallback_lifecycle` **PASS**). |
| **3. Linux shared-library requirements** | **Documented clearly** | Documented in `docs/STEAM_DECK.md` and `docs/PACKAGING.md` that minimal Linux/WSL2 hosts may need `libnspr4`, `libnss3`, and `libasound2t64` (check via `ldd`, never pass `--no-sandbox`). |
| **4. Process matching with regex metacharacters** | **Fixed in code & tested** | Replaced raw `pgrep -f "$LEX_TARGET/mini-drifters-bin"` in both `install.sh` and `uninstall.sh` with `is_binary_running()` using literal `ps` + `awk` `index($0, ENVIRON["MD_PROC_NEEDLE"])` and a verified POSIX BRE-safe `sed 's/\\/\\\\/g; s/[].^$*+?(){}|[]/\\&/g'` `pgrep -f` fallback. Verified in `test-linux-filesystem-safety.py` #32 (`Mini.Drifters+[v0.12.0]`) and `no_python3_fallback_lifecycle`! |
| **5. Browser launch instructions & supported command allowlist** | **Fixed in docs** | Narrowed `docs/STEAM_DECK.md` browser-export console snippet from `startsWith('mini-drifters-')` to the exact 23 allowlisted keys; explicitly scoped Chrome Flatpak's `--kiosk --autoplay-policy=...` flags to Google Chrome only (not `./mini-drifters`); documented the exact standalone `./mini-drifters` supported CLI allowlist in `docs/STEAM_DECK.md`. |
| **6. Inconsistent wording in earlier reports** | **Fixed active docs + transparently cataloged R3C historical errata** | Updated `docs/PACKAGING.md:55` (`ubuntu-latest` -> `ubuntu-24.04`) and `docs/STEAM_DECK.md:20` (`~281` -> `~280 MiB`). Preserved historical `research/v0.12.0-deck-r3c/` untouched and formally cataloged its 4 wording errata below. |

#### Catalog of Historical DECK-R3C Report Errata (Preserved Untouched in `research/v0.12.0-deck-r3c/`)
1. `SECURITY_REMEDIATION.md:92` transcribed `actions/upload-artifact` commit SHA with a 1-character typo (`...f4646cd9`); the actual committed workflow `.github/workflows/standalone-linux.yml:127` in `f4bf15f` already contained the valid `v7.0.2` SHA (`...f3646cd9`).
2. `SECURITY_REMEDIATION.md:73` listed 22 env vars naming 5 variables not present in `desktop/linux/mini-drifters:103–123`; the actual launcher scrubs exactly **20** variables (`ELECTRON_RUN_AS_NODE`, `ELECTRON_NO_ASAR`, `ELECTRON_NO_ATTACH_CONSOLE`, `ELECTRON_ENABLE_LOGGING`, `ELECTRON_LOG_FILE`, `ELECTRON_EXTRA_LAUNCH_ARGS`, `ELECTRON_FORCE_IS_PACKAGED`, `NODE_OPTIONS`, `NODE_EXTRA_CA_CERTS`, `NODE_PATH`, `NODE_REDIRECT_WARNINGS`, `GOOGLE_API_KEY`, `GOOGLE_DEFAULT_CLIENT_ID`, `GOOGLE_DEFAULT_CLIENT_SECRET`, `HTTP_PROXY`, `HTTPS_PROXY`, `ALL_PROXY`, `http_proxy`, `https_proxy`, `all_proxy`).
3. `SECURITY_REMEDIATION.md:33` wrote "Umami analytics script omitted from standalone `index.html`"; accurately, standalone `index.html` is byte-identical to canonical `index.html` (containing only static `<p id="analytics-note">` prose and zero `<script src="https://cloud.umami.is/...">` tag), while `src/analytics-tracker.js` dynamically gates Umami to `https://libertaine.github.io/mini-drifters/` and the standalone CSP + default-deny `webRequest` firewall independently block external scripts.
4. `FILESYSTEM_SAFETY.md:50,53` wrote `cp -R -P -p` (actual `install.sh` uses `cp -a`) and stated a warning was printed on post-commit backup cleanup failure (now actually printed in DECK-R3D `install.sh` before nonzero exit).

---

## Part 3 — Preservation of All 12 Independently Closed Original DECK-R3B Findings & Open Gate `R3B-14`

| Original ID | R3C-V Closure | DECK-R3D Status & Verification |
| --- | --- | --- |
| **R3B-01** | CLOSED | **Preserved & re-verified** (`lifecycle.py` `27/27`, `test-linux-filesystem-safety.py` `32/32`) |
| **R3B-02** | CLOSED | **Preserved & strengthened** (owned-file symlink now caught before desktop removal; `lifecycle.py`, `32/32` safety, `no_python3_fallback_lifecycle`) |
| **R3B-03** | CLOSED | **Preserved & re-verified** (`lifecycle.py`, `32/32` safety, `verify-linux-package.sh`) |
| **R3B-04** | OPEN (`R3CV-01`) | **Workflow fixed & E2E verified**; owner environment setup prerequisite remains (`GITHUB_ENVIRONMENT_SETUP.md`) |
| **R3B-05** | CLOSED (w/ `R3CV-04`) | **Preserved & edge case resolved** (`R3CV-04` empty-target recovery + post-interruption uninstall) |
| **R3B-06** | CLOSED | **Preserved & re-verified** (`lifecycle.py`, `32/32` safety) |
| **R3B-07** | CLOSED | **Preserved & re-verified** (`electron-policy.mjs` `9/9`, `adversarial-save-and-power.mjs` 23/23 keys, `save-transaction.test.mjs`) |
| **R3B-08** | CLOSED data safety (`R3CV-02`/`05`) | **Preserved & `R3CV-02`/`R3CV-05` resolved** (`9/9` adversarial save+power, `12/12` Electron remediation, real `SIGKILL` recovery PASS) |
| **R3B-09** | CLOSED | **Preserved & re-verified** (Linux ELF live `same_size_changed: 403`, intermediate-dir symlink `403`, startup tamper checks PASS) |
| **R3B-10** | CLOSED | **Preserved & re-verified** (`electron-policy.mjs`, `save-transaction.test.mjs`, `README-STEAMDECK.txt` `"$HOME/..."`) |
| **R3B-11** | OPEN (`R3CV-03`) | **Resolved (`R3CV-03`) — pending DECK-R3D-V closure** (lock acquisition & full validation precede desktop deletion) |
| **R3B-12** | OPEN (`R3CV-01`) | **Verified `6/6` valid 40-char Action SHAs on `ubuntu-24.04` — pending DECK-R3D-V closure** |
| **R3B-13** | CLOSED | **Preserved & re-verified** (launcher hardening intact, doc env-var discrepancy cataloged) |
| **R3B-14** | OPEN GATE | **REMAINS OPEN MANDATORY GATE** — native Ubuntu desktop (`UBUNTU-TEST.md`) & DECK-R4 physical Steam Deck (`OWNER-TEST.md`) pending after DECK-R3D-V |
| **R3B-15** | CLOSED | **Preserved & re-verified** (`5/5` Linux ELF offline+connected NetLogs = `0` external URLs, `0` DNS, `0` sockets; Windows NetLogs `0` URLs) |
| **R3B-16** | CLOSED (simulated) | **Preserved & re-verified** (`power-lifecycle.mjs` PASS, 3-cycle adversarial wake PASS; physical Deck sleep/wake remains DECK-R4) |
