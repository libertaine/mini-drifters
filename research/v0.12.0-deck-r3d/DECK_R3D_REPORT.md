# Mini Drifters v0.12.0 — DECK-R3D Surgical Remediation Report

**Date:** December 7, 2026  
**Branch:** `feature/v0.12.0-deck-r3d` (branched from DECK-R3C report tip `6ad7e57acc86f5c8d5fc77cb2daee5d44e5d57b0`)  
**Worktree:** `D:\Projects\Steeped-in-Trouble\tmp\mini-drifters-v0.12.0-deck-r3d`  
**Clean remediation source commit (`sourceCommit`):** `0e843479db84d787d95c1a588ea26a0da0c2506d` (`sourceDirty: false`)  
**Candidate archive:** `D:\Projects\Steeped-in-Trouble\tmp\mini-drifters-v0.12.0-deck-r3d\dist\standalone\mini-drifters-v0.12.0-linux-x64.tar.gz`  
**Candidate archive SHA-256:** `ae799ba3c9fb2990782b56a9e872757c95941643e878f9e834590b222c0c423f`  
**Held DECK-R3C baseline (preserved untouched):** `f4bf15f482f0ed9eeeaec202a257472992305e96` / `129ad3803f0d9df28f3c8794357531c495f9f9b795f537a44b1513d29b0c6034`  
**Evidence directory:** `D:\Projects\Steeped-in-Trouble\tmp\mini-drifters-v0.12.0-deck-r3d-evidence\`

---

## Final Verdict

> **PASS WITH DOCUMENTED LIMITATIONS — READY FOR TARGETED INDEPENDENT REQUALIFICATION**

All six findings identified during DECK-R3C-V independent requalification (`R3CV-01` through `R3CV-06`, together with remaining items on `R3B-04`, `R3B-11`, and `R3B-12`) have been reproduced against the held DECK-R3C candidate (`129ad380...`), surgically remediated in clean source commit `0e843479db84d787d95c1a588ea26a0da0c2506d` (`13` files changed, zero edits to canonical gameplay files or `.github/workflows/ci.yml`), rebuilt with `--require-clean-git` (`sourceDirty: false`), and verified across every automated regression, adversarial diagnostic, and Linux ELF runtime check.

All 12 previously closed DECK-R3B findings (`R3B-01`, `R3B-02`, `R3B-03`, `R3B-05`, `R3B-06`, `R3B-07`, `R3B-08` core data safety, `R3B-09`, `R3B-10`, `R3B-13`, `R3B-15`, `R3B-16`) remain preserved and re-verified.

> **Closure boundary:** Author verification in DECK-R3D confirms **implemented and verified corrections**, not formal independent closure. Formal closure of `R3CV-01`–`R3CV-06`, `R3B-04`, `R3B-11`, and `R3B-12` requires **DECK-R3D-V targeted independent requalification**.

---

## Candidate Identity, Runtime, and Package Inventory (`R3D-8`)

| Field | Verified Value |
| --- | --- |
| Branch & worktree | `feature/v0.12.0-deck-r3d` (`D:\Projects\Steeped-in-Trouble\tmp\mini-drifters-v0.12.0-deck-r3d`) |
| Clean source commit | `0e843479db84d787d95c1a588ea26a0da0c2506d` (`sourceDirty: false`) |
| Build timestamp (`manifest.json`) | `2026-12-07T03:38:28.072Z` (`repeatableBuild: true`, `byteForByteReproducible: false`) |
| Runtime versions | Electron `v45.6.1`, Chromium `156.0.8078.129`, Node.js `24.23.0` |
| Official Electron Linux x64 ZIP SHA-256 | `c0970f342bf3d1483195437015f1bb0d319478f6c3d210d538ed21e4222f6a3c` (matched upstream `SHASUMS256.txt`) |
| Official Electron Win32 x64 ZIP SHA-256 | `e7677a96d51a3c6f4eb6b3d9fc68600f50720e31b9d9ce2f5afab1bbe091348d` (matched upstream `SHASUMS256.txt`) |
| Runtime binary inventory | `71/71` upstream Electron Linux files byte-identical; `mini-drifters-bin` ELF SHA-256 `22c9a270398df8c10980cf5607c41f3f6fccb52d943cd29b3f415c7535681d09`; `resources/default_app.asar` absent |
| Canonical gameplay inventory | `81/81` files from `publishedSiteFiles()` (`4,192,320` bytes); `0` bytes changed vs DECK-R3C (`f4bf15f`); `80/81` byte-identical to published `v0.11.0` (`index.html` differs only in two `v0.12.0` version strings) |
| Archive path | `dist/standalone/mini-drifters-v0.12.0-linux-x64.tar.gz` |
| Archive SHA-256 | `ae799ba3c9fb2990782b56a9e872757c95941643e878f9e834590b222c0c423f` |
| Sidecar checksum & manifest | `dist/standalone/mini-drifters-v0.12.0-linux-x64.tar.gz.sha256`, `dist/standalone/mini-drifters-v0.12.0-linux-x64.manifest.json` |
| Package sizes & members | `128,219,897` bytes (`122.28 MiB`) compressed; `293,557,813` bytes (`279.96 MiB`) unpacked; `189` tar entries (`175` regular files, `14` directories, `174` entries in `install-inventory.sha256`, `0` symlinks/hardlinks/specials, `0` CRLF files, `7` `0755` executables) |
| Preserved baselines | `v0.11.0` (`b543e7ad...`), R3A (`34627975...`), R3C (`6ad7e57a...` / `129ad380...`), Steeped in Trouble (`12ba28e5...`) all verified untouched |

### Changed-File Inventory (`6ad7e57..0e84347` — 13 files)

| File | Workstream | Purpose |
| --- | --- | --- |
| `.github/workflows/standalone-linux.yml` | `R3D-1` | Assemble explicit flat `dist/standalone-artifact/` directory (5 verified files) before `actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9 # v7.0.2` |
| `.github/workflows/stage-standalone-release.yml` | `R3D-1` | Verify exact 5-file flat downloaded inventory (`tar.gz`, `.sha256`, `.manifest.json`, `runner-provenance.json`, `THIRD-PARTY-LICENSES.md`), cross-check provenance & license bytes, distinguish `gh release view` HTTP 404 from transient API errors |
| `desktop/policy.cjs` | `R3D-5` | Add strict `validateSaveImportJournal()` (plain-object `preImage`, allowlisted keys, semantic entry validation) and harden `restoreStorageFromPreImage()` |
| `desktop/main.cjs` | `R3D-2`, `R3D-5` | Acquire transfer lock inside `try/catch`, refuse malformed/symlinked/non-regular/inaccessible/active locks without removing them, attach `.catch()` on `app.whenReady()`, validate recovery journal preserving invalid evidence, align `flushStorageData()` void semantics, and exit through graceful `before-quit`/`will-quit` shutdown preserving exact exit codes (`0`, `1`, `2`) and releasing single-instance lock |
| `desktop/linux/install.sh` | `R3D-4`, `R3D-6` | Record `version=1` + `previous_kind` in `.txn` before staging copy, recover verified empty-directory backups while refusing untracked/unrelated ones, validate `.staging.*` safety before cleanup, emit warning on backup cleanup failure, use literal fixed-string `is_binary_running()` (with POSIX-safe `sed` fallback) |
| `desktop/linux/uninstall.sh` | `R3D-3`, `R3D-4`, `R3D-6` | Acquire sibling lock (with stale-PID recovery and malformed/symlink/active refusal) and validate target + owned-file symlinks + interrupted-swap state BEFORE deleting desktop entries/icons; safely clean verified interrupted-swap backups/staging/txn without removing unrelated files; use literal `is_binary_running()` |
| `desktop/scripts/build-linux-x64.mjs` | `R3D-6` | Clarify in packaged `README-STEAMDECK.txt` that `./install.sh` upgrades replace `~/Applications/MiniDrifters` while `./uninstall.sh` preserves unowned files and `~/.config/mini-drifters` saves |
| `docs/STEAM_DECK.md` | `R3D-6` | Document upgrade replacement of target vs uninstall preservation, `python3` recommendation, desktop Linux shared libraries (`libnspr4`, `libnss3`, `libasound2t64`), standalone launcher CLI allowlist, Chrome-only `--kiosk` scoping, and narrow browser save-export console snippet to the 23 allowlisted keys |
| `docs/PACKAGING.md` | `R3D-6` | Fix `ubuntu-latest` -> `ubuntu-24.04`, document flat 5-file artifact contract, `python3`/`.so` runtime notes, lock/journal/graceful-shutdown hardening |
| `test/desktop-wrapper.test.mjs` | `R3D-1`, `R3D-2`, `R3D-5` | Add executable flat-artifact upload/download LCA contract test (with negative control for old R3C multi-path bug), `gh release view` 404 check, and `main.cjs` lock/journal/shutdown assertions |
| `test/save-transaction.test.mjs` | `R3D-5` | Add 16 invalid-journal and hardened `restoreStorageFromPreImage` unit cases |
| `desktop/scripts/test-linux-filesystem-safety.py` | `R3D-3`, `R3D-4`, `R3D-6` | Expand from 22 to 32 scenarios covering uninstall lock ordering, stale/malformed/symlink/readonly-parent locks, `--desktop-only`/repeated uninstall, empty-target swap recovery, untracked/unrelated backup refusal, post-interruption uninstall cleanup, ambiguous state refusal, and regex-metachar running-process blocking |
| `desktop/scripts/test-electron-remediation.mjs` | `R3D-2`, `R3D-5` | Expand from 9 to 12 scenarios covering active/stale/malformed/directory transfer locks, 8 invalid-journal evidence-preservation cases, and graceful exit codes (`0`, `1`, `2`) + live relaunch persistence |

---

## Executive Summary of Qualification Results

- **Complete unit suite (`npm test`):** **`1,148` pass / `0` fail / `0` skipped / `1` expected TODO** (`1,149` total, `35.23s`).
- **Live GitHub Action SHA verification (`0e84347` YAML files):** **`6/6` references verified** (`commit_exists: true`, `matches_tag: true`). *(Independent inspection also revealed that `f4bf15f`'s `.github/workflows/standalone-linux.yml:127` already contained the valid SHA `...f3646cd9`; the 1-char typo `...f4646cd9` was actually in `research/v0.12.0-deck-r3c/SECURITY_REMEDIATION.md:92`. See `FINDINGS_RESOLUTION.md`.)*
- **End-to-end artifact upload/download contract (`dist/standalone-artifact` -> `staged-release`):** **`PASS`** (`5/5` flat files verified + `verify-linux-package.sh` PASS).
- **Verbatim R3B Linux lifecycle (`lifecycle.py`):** **`27/27` PASS**.
- **Expanded Linux filesystem safety (`test-linux-filesystem-safety.py`):** **`32/32` PASS** (all 22 R3C + 10 new R3D scenarios).
- **Package verifier (`verify-linux-package.sh --expected-sha256`):** **`LINUX_PACKAGE_VERIFY_PASS`**.
- **Verbatim R3C-V `adversarial-filesystem-safety.py` (14 cases):** **`13/14` PASS** verbatim; all 3 R3C failures resolved cleanly (`uninstall_with_active_lock_preserves_desktop` PASS, `empty_target_interrupted_swap_recovery` PASS, `uninstall_after_interrupted_swap` PASS with `orphans_left: []`, `no_python3_fallback_lifecycle` PASS, `uninstall_owned_file_replaced_by_symlink` PASS with `desktop_exists: true`). The 1 verbatim assertion mismatch in `uninstall_with_stale_lock_preserves_desktop` occurs because `uninstall.sh` properly recovered the stale lock (`rc=0`), deleted desktop/icons and all 175 Mini Drifters files, and **preserved the unowned `old-working-marker` file** that `s.install_working()` planted inside `s.target` (per `R3B-02`), whereas R3C-V's never-previously-executed `else:` branch asserted `not target_exists`. See `QUALIFICATION.md` for full evidence.
- **Verbatim R3C-V `adversarial-save-and-power.mjs` (9 cases):** **`9/9` PASS** (was `7/9` on R3C).
- **Active transfer-lock non-hang verification:** **`PASS`** (Windows: `exit 1` in `476ms`, active lock intact, follow-up export `exit 0`; Linux ELF: `exit 1` in `208ms`, plus `chmod 000` inaccessible lock `exit 1` in `211ms` and symlink lock `exit 1` in `212ms`).
- **Verbatim R3B `electron-policy.mjs` (9 cases w/ R2) & `power-lifecycle.mjs`:** **`9/9` PASS** and **`PASS`**.
- **Expanded `test-electron-remediation.mjs` (12 cases w/ R2) & stock `standalone-electron-qualify.mjs` (13 checks):** **`12/12` PASS** and **`13/13` PASS**.
- **Real `SIGKILL` on save-import journal creation + recovery:** **`PASS`** (`exactInitialRestored: true`).
- **WSL2 Linux ELF runtime, sandbox, protocol & NetLog audit:** **`PASS`** (`NoNewPrivs=1`, `Seccomp=2`, `6/6` modes, `same_size_changed: 403`, intermediate-dir symlink `403`, `5/5` offline + connected NetLogs with `0` external URLs, `0` DNS, `0` sockets).
- **Targeted cross-browser regressions (Chromium + Firefox):** **`3/3` PASS** (`test:browser`, `test:persistence-r3:browser`, `test:controller:browser`), retaining R3C-V's independently verified `33/33` full matrix because zero canonical browser files changed.

---

## Remaining Release Blockers & Documented Limitations

### Mandatory Release Blockers / Pending External Gates
1. **DECK-R3D-V targeted independent requalification:** Must independently verify `0e843479db84d787d95c1a588ea26a0da0c2506d` / `ae799ba3c9fb2990782b56a9e872757c95941643e878f9e834590b222c0c423f` to formally close `R3CV-01`–`R3CV-06`, `R3B-04`, `R3B-11`, and `R3B-12`.
2. **GitHub Environment setup (`R3CV-01` prerequisite):** Owner must manually create and protect the `standalone-release-staging` GitHub Environment on `libertaine/mini-drifters` per [GITHUB_ENVIRONMENT_SETUP.md](GITHUB_ENVIRONMENT_SETUP.md) **before** merging or dispatching `stage-standalone-release.yml`.
3. **Native Ubuntu desktop verification & DECK-R4 physical Steam Deck acceptance (`R3B-14`):** Execute [UBUNTU-TEST.md](UBUNTU-TEST.md) and [OWNER-TEST.md](OWNER-TEST.md) against `ae799ba3...` **only after** DECK-R3D-V independent requalification passes.

### Documented Acceptable Limitations
- POSIX directory replacement remains deterministically recoverable rather than single-syscall atomic across the microsecond inter-rename window.
- `./install.sh` upgrades replace `TARGET` cleanly (players should not store personal files inside `~/Applications/MiniDrifters`); `./uninstall.sh` preserves unowned user files and `~/.config/mini-drifters` saves.
- Chromium `localStorage` persistence is bounded by Chromium's LevelDB engine on sudden OS/hardware power loss; graceful shutdown now runs `Browser::Shutdown()` + `StoragePartition::Flush()` on all normal and nonzero CLI exit paths.
- Upstream Electron ELF (`mini-drifters-bin`) remains unflipped (`71/71` byte-identical to upstream `v45.6.1`).

---

## Decisions Made Without Explicit Owner Guidance

1. **Assembled flat `dist/standalone-artifact/` upload directory (`R3D-1`):** Preferred over rewriting `stage-standalone-release.yml` to nested `dist/standalone/...` + `desktop/...` paths, keeping both upload and download inventories flat, explicit, and strictly 5-file verified.
2. **Solo-owner `Prevent self-review` guidance (`R3D-1`):** Verified live that `libertaine` is the sole collaborator on public repo `libertaine/mini-drifters`; documented leaving `Prevent self-review` unchecked (while unchecking `Allow administrators to bypass` and requiring reviewer `libertaine`) so solo `workflow_dispatch` runs require explicit approval without deadlocking.
3. **Refusal of malformed/empty/symlinked `.mini-drifters-save-transfer.lock` without deletion (`R3D-2`):** Prevents stealing a lock file from a legitimate concurrent process between `O_EXCL` creation and PID write, and avoids silently overriding corrupted/unexpected lock files.
4. **Electron `v45.6.1` nonzero exit-code propagation via `will-quit` (`R3D-5`):** Empirically verified on Electron `v45.6.1` (and confirmed directly in upstream `shell/browser/browser.cc` + `electron_browser_main_parts.cc`) that `app.quit()` ignores Node's `process.exitCode` and always returns `0`, whereas calling `app.exit(code)` inside `will-quit` runs after `before-quit` and window teardown while still executing `Browser::Shutdown()` + `StoragePartition::Flush()` + clean `PostMainMessageLoopRun()`.
5. **Transaction-bound empty-dir backup recovery (`R3D-4`):** Retained `mv "$LEX_TARGET" "$BACKUP_DIR"` for pre-existing empty targets and added `previous_kind=empty` binding in `.txn` rather than `rmdir`ing before swap, preserving pre-existing directory permissions on rollback, remaining compatible with R3C-V's `mv` fault injection, and strictly rejecting untracked or non-empty `.previous.*` directories.
6. **Restore-then-inventory-remove on post-interruption `uninstall.sh` (`R3D-4`):** Restores verified `.previous.*` installations to `$LEX_TARGET` before `O_NOFOLLOW`/`dir_fd` inventory-scoped removal so ~560 MiB of hidden `.previous.*`/`.staging.*` orphans are eliminated while any unowned user files from the interrupted installation remain preserved at `$LEX_TARGET`.
7. **Preservation of historical DECK-R3C reports (`R3D-6`):** Did not alter `research/v0.12.0-deck-r3c/`; recorded all earlier wording discrepancies transparently in `FINDINGS_RESOLUTION.md` while fixing active docs (`docs/STEAM_DECK.md`, `docs/PACKAGING.md`, `README-STEAMDECK.txt`).
8. **Targeted cross-browser regression + retained full 33/33 matrix (`R3D-7`):** Verified zero byte diff across all 81 published files and `ci.yml`, ran 3 representative Chromium+Firefox suites (`test:browser`, `test:persistence-r3:browser`, `test:controller:browser`), and retained R3C-V's verified 33/33 full matrix evidence.
