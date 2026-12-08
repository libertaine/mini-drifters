# Mini Drifters v0.12.0 — DECK-R3C Findings Resolution Ledger

**Baseline rejected candidate:** `34627975371bfea0b0418f5670193081e3a99da5cfeb4353bd866bd228b49aea` (DECK-R3A `7db2bc76fb06d24ebe10fd0bd019622ccc3552e1`)  
**Remediation source commit:** `f4bf15f482f0ed9eeeaec202a257472992305e96` (`sourceDirty: false`)  
**Corrected candidate archive SHA-256:** `129ad3803f0d9df28f3c8794357531c495f9f9b795f537a44b1513d29b0c6034`  
**Important Closure Policy:** Every remediation below has been verified by author regression suites and verbatim independent R3B diagnostic scripts against the final committed candidate. **No DECK-R3B finding is declared formally closed solely on author tests; formal closure requires independent requalification**, and `R3B-14` (native Ubuntu desktop verification + DECK-R4 physical Steam Deck acceptance) remains an open release gate.

---

## Summary Matrix (All 16 DECK-R3B Findings)

| ID | Original Severity | Original Blocker | Baseline R3C-1 Reproduction (on `34627975...`) | Remediation Status | Final Candidate Verification (on `129ad380...`) | Independent Closure Required |
| --- | --- | --- | --- | --- | --- | --- |
| **R3B-01** | HIGH | Yes | Reproduced: `lifecycle.py` `config_inside_target` FAIL (saves erased) | Remediated | `lifecycle.py` 27/27 PASS; `test-linux-filesystem-safety.py` overlap & symlink-alias cases PASS | Yes |
| **R3B-02** | HIGH | Yes | Reproduced: `lifecycle.py` `linked_uninstall` & `unowned_user_files` FAIL | Remediated | `lifecycle.py` 27/27 PASS; `test-linux-filesystem-safety.py` symlink & `O_NOFOLLOW`/`dir_fd` cases PASS | Yes |
| **R3B-03** | HIGH | Yes | Reproduced: `lifecycle.py` `invalid_manifest` & `modified_game` FAIL | Remediated | `lifecycle.py` 27/27 PASS; `test-linux-filesystem-safety.py` staging/inventory/SHA-256 tamper cases PASS | Yes |
| **R3B-04** | HIGH | Yes | Confirmed by source inspection of `.github/workflows/standalone-linux.yml` | Remediated | Read-only qualification + separate gated `stage-standalone-release.yml`; `desktop-wrapper.test.mjs` PASS | Yes |
| **R3B-05** | MEDIUM | Yes (with R3B-03) | Reproduced: `lifecycle.py` `interrupted_swap` & `desktop_registration_failure` FAIL | Remediated | `lifecycle.py` 27/27 PASS; 9 fault-injection transition scenarios in `test-linux-filesystem-safety.py` PASS | Yes |
| **R3B-06** | MEDIUM | No independently | Reproduced: `lifecycle.py` `linked_target` & `linked_parent` FAIL | Remediated | `lifecycle.py` 27/27 PASS; `test-linux-filesystem-safety.py` target/parent/XDG symlink cases PASS | Yes |
| **R3B-07** | MEDIUM | Yes (overwrite) | Reproduced: `electron-policy.mjs` semantic ghost/audio case FAIL | Remediated | `electron-policy.mjs` 9/9 PASS; `save-transaction.test.mjs` 23-key canonical validation PASS | Yes |
| **R3B-08** | HIGH | Yes | Reproduced: `electron-policy.mjs` `late quota failure` FAIL (partial overwrite persisted) | Remediated | `electron-policy.mjs` 9/9 PASS; `test-electron-remediation.mjs` real valid-ghost `QuotaExceededError`, crash journal & profile lock PASS | Yes |
| **R3B-09** | MEDIUM | No independently | Confirmed by code review & R3B `same_size_changed: 200` evidence | Remediated | WSL2 ELF `same_size_changed: 403`, `leaf_symlink: 403`; Windows startup SHA-256 + unexpected-file + live tamper `403` PASS | Yes |
| **R3B-10** | LOW | No independently | Reproduced: `electron-policy.mjs` duplicate JSON key FAIL; doc `~/` verified | Remediated | `electron-policy.mjs` 9/9 PASS; `save-transaction.test.mjs` PASS; all docs & `README-STEAMDECK.txt` use `"$HOME/..."` | Yes |
| **R3B-11** | LOW | No independently | Reproduced: `lifecycle.py` `unrelated_uninstall` FAIL (desktop entry removed) | Remediated | `lifecycle.py` 27/27 PASS; `second_install_uninstall_preserves_first_desktop_entry` PASS | Yes |
| **R3B-12** | LOW | No independently | Confirmed by source inspection of `.github/workflows/standalone-linux.yml` | Remediated | Full 40-char SHA pins, `ubuntu-24.04`, `persist-credentials: false`, `runner-provenance.json`; unit tests PASS | Yes |
| **R3B-13** | LOW | No independently | Confirmed by inspection of `desktop/linux/mini-drifters` & `desktop/main.cjs` | Remediated | Launcher scrubs 20 env vars & allowlists CLI flags (`--no-sandbox`/`--remote-debugging-port=9222` -> exit 2 on ELF); `main.cjs` blocks bad switches | Yes |
| **R3B-14** | INFO | Mandatory gate pending | Confirmed: WSL2 ELF exercised; native Ubuntu desktop & Steam Deck hardware pending | **Open Gate** | Refreshed Ubuntu & DECK-R4 instructions in `HANDOFF.md`; stopped cleanly at R3C checkpoint | Open Gate |
| **R3B-15** | HIGH | Yes | Confirmed via R3B Linux NetLog (`redirector.gvt1.com/.../en-us-10-2.bdic`); Windows NetLog baseline had `[]` | Remediated | 6/6 Linux ELF NetLogs (2 offline + 4 connected) and 2/2 Windows NetLogs show `0` external URLs, `0` DNS jobs, `0` TCP connects | Yes |
| **R3B-16** | MEDIUM | Yes (wake) | Reproduced: `power-lifecycle.mjs` FAIL (`controllerResume.paused: true`) | Remediated | Verbatim `power-lifecycle.mjs` PASS (`controllerResume.paused: false`, `audio: "running"`); 2-cycle + disconnect/reconnect PASS | Yes |

---

## Detailed Per-Finding Records

### R3B-01 — Save directory erased during upgrade
- **Original failure mechanism:** `install.sh` computed `SAVE_DIR` only for informational output and never checked whether `TARGET_DIR` overlapped `SAVE_DIR` or `XDG_CONFIG_HOME`, so replacing `TARGET_DIR` erased any custom save directory placed inside it (`config_inside_target` FAIL in `r3c1-baseline/lifecycle-baseline.json`).
- **Correction:** `desktop/linux/install.sh` now resolves both lexical paths and physical prefix paths (handling symlink aliases and non-existent trailing segments via `resolve_physical_for_overlap`) and refuses any bidirectional overlap (`paths_overlap`) between `TARGET` and `SAVE_DIR`, `XDG_CONFIG_HOME`, `XDG_DATA_HOME`, or `SRC_DIR` before mutating anything.
- **Evidence:** `final/lifecycle-final.json` (`config_inside_target`: PASS); `final/filesystem-safety-final.json` (`save_inside_target_direct`, `save_inside_target_via_symlink_alias_and_absent_tail`, `target_inside_save_dir`: PASS).
- **Remaining limitations:** None for supported layouts; intentionally refuses nested save/app configurations.

### R3B-02 — Uninstall follows symlinks and recursively deletes unowned files
- **Original failure mechanism:** `uninstall.sh` resolved `TARGET_DIR` through `cd && pwd -P` and ran `rm -rf` after checking only 3 marker files, following symlinks to external directories (`linked_uninstall` FAIL) and destroying user files added inside the install folder (`unowned_user_files` FAIL).
- **Correction:** `desktop/linux/uninstall.sh` rejects symlinks along target, parents, desktop paths, and save paths (`check_no_symlinks_in_path`); verifies installation metadata (`"name": "mini-drifters"`, `"main": "main.cjs"`, `"edition": "standalone-linux-x64"`) and `resources/app/install-inventory.sha256` bound to `manifest.json`'s SHA-256; and removes **only** inventory-owned files using kernel `O_NOFOLLOW` + `dir_fd` (`unlink`/`rmdir`), preserving unowned user files. `--purge-saves` likewise traverses via `O_NOFOLLOW`/`dir_fd` so internal Chromium symlinks (`SingletonLock`) are unlinked without following external targets.
- **Evidence:** `final/lifecycle-final.json` (`linked_uninstall`, `unowned_user_files`, `default_uninstall`, `purge`: PASS); `final/filesystem-safety-final.json` (scenarios 4–8, 11: PASS).
- **Remaining limitations:** Symlinked install/save roots are refused; see `FILESYSTEM_SAFETY.md` for same-UID TOCTOU boundaries.

### R3B-03 — Upgrade replaces healthy install with invalid or modified staged content
- **Original failure mechanism:** `install.sh` checked only presence and `+x` bits for a few files, allowing invalid `manifest.json` (`invalid_manifest` FAIL) and same-length tampered `style.css` (`modified_game` FAIL) to replace a working installation.
- **Correction:** `build-linux-x64.mjs` generates `resources/app/install-inventory.sha256` covering all 174 other packaged regular files. `install.sh` runs `verify_package_tree` on **both** source and staging (zero symlinks/specials, exact file-set equality, `sha256sum -c`, 7 executable modes, `manifest.json` schema/game-hash/version checks) before touching the existing install, and retains the backup through post-promotion verification and desktop registration.
- **Evidence:** `final/lifecycle-final.json` (`invalid_manifest`, `modified_game`: PASS); `final/filesystem-safety-final.json` (`unexpected_file_in_source_and_staging_rejected`, `corrupted_inventory_rejected`, `fault_manifest_sha256_verification`: PASS).
- **Remaining limitations:** Relies on `install-inventory.sha256` integrity inside the verified tarball; users should verify the release `.sha256` checksum before extracting.

### R3B-04 — Release staging lacks branch, approval, and source-SHA binding
- **Original failure mechanism:** `.github/workflows/standalone-linux.yml` combined qualification with a `contents: write` release-staging job lacking environment approval, ref/SHA/tag binding, concurrency serialization, and using `--clobber`.
- **Correction:** Removed all release writes from `.github/workflows/standalone-linux.yml` (`contents: read` only). Added separate `.github/workflows/stage-standalone-release.yml` gated to `workflow_dispatch`, `refs/heads/main` or `refs/tags/<release_tag>`, protected `environment: standalone-release-staging`, per-tag concurrency, exact `expected_source_sha` === `github.sha` === peeled tag commit === passing `qualification_run_id` `head_sha`, exact artifact download + `expected_archive_sha256` + `sourceDirty === false` verification, draft-only check, and immutable upload (no clobber).
- **Evidence:** `test/desktop-wrapper.test.mjs` (workflow isolation and staging-guard unit tests PASS).
- **Remaining limitations:** GitHub repository administrators must configure the `standalone-release-staging` environment with required reviewers before first dispatch.

### R3B-05 — Two-step upgrade and desktop registration failure leave partial state
- **Original failure mechanism:** `install.sh` used predictable staging/backup paths without locking or recovery; `SIGKILL` between backup and promotion left the target absent and orphaned `.previous` (`interrupted_swap` FAIL), and desktop registration failure left the newly swapped tree active after exiting nonzero (`desktop_registration_failure` FAIL).
- **Correction:** Added sibling `mkdir` lock with stale-PID cleanup, deterministic recovery of interrupted `.txn`/`.previous.*`/`.staging.*` state, unique `mktemp -d` private staging/backup dirs, atomic staging + rollback inside `install-desktop-entry.sh`, and backup retention through post-promotion check AND `install-desktop-entry.sh` with automatic rollback on failure.
- **Evidence:** `final/lifecycle-final.json` (`interrupted_swap`, `desktop_registration_failure`, `staging_failure`, `interrupted_copy`, `replacement_failure`: PASS); `final/filesystem-safety-final.json` (scenarios 12–20: PASS).
- **Remaining limitations:** Non-atomic narrow window between the two `mv` operations is explicitly documented in `FILESYSTEM_SAFETY.md`; deterministic recovery occurs on retry.

### R3B-06 — Install accepts linked destination paths with divergent behavior
- **Original failure mechanism:** `install.sh` replaced a symlinked target with a real directory (`linked_target` FAIL) and dereferenced a symlinked parent (`linked_parent` FAIL).
- **Correction:** `check_no_symlinks_in_path` inspects every component from `/` to leaf across source, target, parents, and `XDG_DATA_HOME`, refusing any symlink component before creating staging or mutating files.
- **Evidence:** `final/lifecycle-final.json` (`linked_target`, `linked_parent`: PASS); `final/filesystem-safety-final.json` (`symlinked_install_target_and_dangling`, `symlinked_parent_install_and_uninstall`, `symlinked_xdg_data_home_rejected`: PASS).
- **Remaining limitations:** Symlinked install/data paths are intentionally unsupported and documented in `docs/STEAM_DECK.md` and `FILESYSTEM_SAFETY.md`.

### R3B-07 — Save import accepts semantically invalid structured data
- **Original failure mechanism:** `validateSaveBundle()` only checked that structured keys parsed as objects (`electron-policy.mjs` semantic ghost/audio case FAIL in `r3c1-baseline/electron-policy-baseline.json`).
- **Correction:** Added full canonical semantic validators in `desktop/policy.cjs` covering all 23 allowlisted keys (audio stations/volumes, ghost checksums/clocks/`SAMPLE_EVERY=4`/bounds, track records v1/v2/v3/vehicle, Gymkhana, Getaway, Getaway Driver, and Tour stores).
- **Evidence:** `final/electron-policy-final.json` (9/9 PASS); `test/save-transaction.test.mjs` (5/5 PASS).
- **Remaining limitations:** Schema validators must stay synchronized if future gameplay releases modify save schemas.

### R3B-08 — Failed save import persists earlier sequential overwrites
- **Original failure mechanism:** Sequential `localStorage.setItem()` calls persisted earlier overwrites when a later key threw `QuotaExceededError`, and headless transfers skipped `requestSingleInstanceLock()` (`late quota failure` FAIL in `r3c1-baseline/electron-policy-baseline.json`).
- **Correction:** Added mutual exclusion (`requestSingleInstanceLock()` + exclusive `.mini-drifters-save-transfer.lock` for both GUI and CLI), minimal internal transfer page (`__save_transfer__.html`), durable write-ahead rollback journal (`save-import-journal.json` written atomically before mutation), synchronous compensating rollback (`applyTransactionalStorageWrites` removing newly added keys before restoring overwritten keys + verification), `flushStorageData()` verification before deleting journal, automatic startup crash recovery (`recoverPendingSaveJournalIfPresent` with `window-all-closed` guard), and atomic `--export-saves`.
- **Evidence:** `final/electron-policy-final.json` (9/9 PASS); `final/electron-remediation-final.json` (real valid `923,408`-byte ghost `QuotaExceededError` rollback, interrupted import journal recovery, profile lock, R2 compat: PASS); `test/save-transaction.test.mjs` (PASS).
- **Remaining limitations:** Chromium LevelDB OS/power-loss boundaries documented honestly in `SAVE_TRANSACTION.md`.

### R3B-09 — Protocol containment, startup manifest, and installed integrity gaps
- **Original failure mechanism:** WHATWG URL normalization collapsed plain dot-segments before policy inspection; only leaf `lstat` was checked; startup verified sizes/version rather than SHA-256 and unexpected files; live protocol did not verify hashes (`same_size_changed: 200` in R3B).
- **Correction:** Added raw dot-segment rejection (`hasRawDotOrUnsafeSegments`), per-component `lstatSync` + `realpathSync` containment (`resolveContainedFilePath`), strict manifest schema validation, full startup SHA-256 + unexpected-file verification, and per-request SHA-256 checks returning HTTP `403` on tamper.
- **Evidence:** `final/wsl-runtime/offline/wsl-desktop.json` (`original: 200`, `leaf_symlink: 403`, `missing: 500`, `same_size_changed: 403`); `final/electron-remediation-final.json` (startup & live tamper PASS); `test/desktop-wrapper.test.mjs` (PASS).
- **Remaining limitations:** Defends against local file tampering and symlink escapes relative to `manifest.json`; does not substitute for OS-level disk integrity or code signing if a local attacker replaces both `manifest.json` and `main.cjs`.

### R3B-10 — Duplicate JSON keys and misleading `~/` shell path examples
- **Original failure mechanism:** `JSON.parse()` silently kept the last duplicate key (`electron-policy.mjs` duplicate-key case FAIL); docs used `--export-saves=~/mini-drifters-saves.json`.
- **Correction:** Implemented `parseJsonStrict` rejecting duplicate keys and prototype keys at every depth; updated `build-linux-x64.mjs` (`README-STEAMDECK.txt`), `docs/STEAM_DECK.md`, `docs/PACKAGING.md`, and `docs/RELEASE-v0.12.0.md` to use `"$HOME/mini-drifters-saves.json"`.
- **Evidence:** `final/electron-policy-final.json` (`duplicate JSON save-key names are rejected`: PASS); `test/save-transaction.test.mjs` (PASS).
- **Remaining limitations:** None.

### R3B-11 — Refused uninstall removes valid desktop registration
- **Original failure mechanism:** `uninstall.sh` removed desktop entry and icons before validating target identity (`unrelated_uninstall` FAIL in `r3c1-baseline/lifecycle-baseline.json`).
- **Correction:** Moved all validation to Phase 1 before any mutation, and gated Phase 2 desktop entry/icon removal on `Exec=` matching the installation being uninstalled (unless `--desktop-only` is passed).
- **Evidence:** `final/lifecycle-final.json` (`unrelated_uninstall`, `only_desktop`: PASS); `final/filesystem-safety-final.json` (`second_install_uninstall_preserves_first_desktop_entry`: PASS).
- **Remaining limitations:** None.

### R3B-12 — Mutable GitHub Actions tags and floating runner image
- **Original failure mechanism:** `.github/workflows/standalone-linux.yml` used `@v4` tags and `ubuntu-latest` with default checkout credentials.
- **Correction:** Pinned both workflows to `ubuntu-24.04`, full 40-char Action commit SHAs, `persist-credentials: false`, and `runner-provenance.json` output.
- **Evidence:** `test/desktop-wrapper.test.mjs` (workflow pinning assertions PASS).
- **Remaining limitations:** Pinned Action SHAs should be periodically reviewed/updated via normal dependency maintenance.

### R3B-13 — Runtime inherits Electron/Chromium controls from invocation environment
- **Original failure mechanism:** `desktop/linux/mini-drifters` only unset `ELECTRON_RUN_AS_NODE` and forwarded arbitrary CLI arguments (`"$@"`).
- **Correction:** `mini-drifters` now scrubs 20 inherited Electron/Node/proxy/Google-API variables and enforces a strict POSIX CLI allowlist (exiting `2` on disallowed flags); `main.cjs` refuses sandbox/web-security-disabling switches and fixed `remote-debugging-port` values at startup.
- **Evidence:** `final/filesystem-safety-final.json` (`launcher_rejects_disallowed_flags_and_scrubs_env`: PASS); `final/wsl-runtime/` (`ELECTRON_RUN_AS_NODE=1` -> `rc=0`, `--no-sandbox` -> `rc=2`, `--remote-debugging-port=9222` -> `rc=2`); `final/electron-remediation-final.json` (`main.cjs` switch refusal PASS).
- **Remaining limitations:** Upstream `mini-drifters-bin` intentionally keeps byte-identical upstream SHA-256 parity rather than flipping Electron fuses (documented in `SECURITY_REMEDIATION.md`).

### R3B-14 — Supported Ubuntu desktop and DECK-R4 physical acceptance gates pending
- **Status:** **OPEN RELEASE GATE (unchanged by R3C scope).**
- **Action taken:** Preserved R3C stop boundary cleanly without bypassing or claiming native Ubuntu desktop or physical Steam Deck acceptance. Refreshed exact artifact SHA-256, verification commands, and acceptance checklist in `HANDOFF.md` for independent Ubuntu desktop requalification and subsequent DECK-R4 physical Steam Deck testing.

### R3B-15 — Background Chromium spellcheck dictionary request reaches network layer
- **Original failure mechanism:** Linux Hunspell triggered `https://redirector.gvt1.com/edgedl/chrome/dict/en-us-10-2.bdic` from browser process (`not an origin`) outside the renderer `webRequest` guard.
- **Correction:** Disabled Chromium spellcheck at session (`setSpellCheckerEnabled(false)`, `setSpellCheckerLanguages([])`), `webPreferences.spellcheck: false`, and `--disable-features=...,SpellCheck,...`, plus disabled all non-essential Chromium background networking/component-update/telemetry/sync/breakpad switches.
- **Evidence:** `final/wsl-runtime/netlog-audit.json` (6/6 Linux ELF NetLogs — 2 offline + 4 connected: `0` external URLs, `0` `gvt1.com`, `0` `HOST_RESOLVER` DNS jobs, `0` external URL/TCP events); `final/electron-remediation-final.json` (2/2 Windows NetLogs: `0` external URLs, `isSpellCheckerEnabled() === false`).
- **Remaining limitations:** Independent requalification on native Ubuntu desktop should re-verify connected NetLog/network-namespace isolation.

### R3B-16 — Focus-preserving suspend leaves gamepad polling paused on resume
- **Original failure mechanism:** `powerMonitor` `suspend` dispatched synthetic `blur` while OS window retained native focus; `resume` called `focus()` without producing a DOM `focus` event, leaving controller resume stalled (`controllerResume.paused: true` in `r3c1-baseline/power-lifecycle-baseline.json`).
- **Correction:** `desktop/main.cjs` `powerMonitor` wake handler (`resume`/`unlock-screen`) restores/focuses the window and dispatches an idempotent `if (!document.hidden && document.hasFocus()) { window.dispatchEvent(new Event('focus')); }` so `src/main.js` re-arms neutral controller gating while keeping gameplay safely paused until explicit player resume. Zero edits to `src/`.
- **Evidence:** `final/power-lifecycle-final.json` (verbatim R3B `power-lifecycle.mjs` PASS: `suspendPaused: true`, `resumeHeldPaused: true`, `controllerResumePaused: false`, `audio: "running"`, `saved: "street"`); `final/electron-remediation-final.json` (2-cycle suspend/resume + disconnect/reconnect PASS).
- **Remaining limitations:** Physical Steam Deck OLED/LCD real sleep/wake hardware verification remains a mandatory DECK-R4 acceptance check (`R3B-14`).
