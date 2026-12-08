# Mini Drifters v0.12.0 — DECK-R3C Filesystem Safety Analysis

**Remediation source commit:** `f4bf15f482f0ed9eeeaec202a257472992305e96` (`sourceDirty: false`)  
**Qualified release candidate archive:** `mini-drifters-v0.12.0-linux-x64.tar.gz`  
**Candidate archive SHA-256:** `129ad3803f0d9df28f3c8794357531c495f9f9b795f537a44b1513d29b0c6034`  
**Scope:** Remediation of `R3B-01`, `R3B-02`, `R3B-03`, `R3B-05`, `R3B-06`, and `R3B-11` across `desktop/linux/install.sh`, `desktop/linux/install-desktop-entry.sh`, `desktop/linux/uninstall.sh`, `desktop/scripts/build-linux-x64.mjs`, and `desktop/scripts/verify-linux-package.sh`.

---

## 1. Design Principles and Supported Path Policy

The standalone Linux scripts now enforce four invariant safety rules before performing any destructive filesystem operation:

1. **Physical and logical separation of application files and persistent save data.**
   - Application files live in the chosen installation directory (default `$HOME/Applications/MiniDrifters`).
   - Persistent user saves live in `${XDG_CONFIG_HOME:-$HOME/.config}/mini-drifters`.
   - Both `install.sh` and `uninstall.sh` resolve lexical and physical prefixes (including symlink aliases and absent trailing path components via `resolve_physical_for_overlap`) and **refuse** any overlap where the target contains the save/config directory, the save/config directory contains the target, or the target overlaps `XDG_DATA_HOME` or the extracted source directory (`SRC_DIR`).
2. **No symbolic-link traversal on managed paths.**
   - `make_abs_lexical_path` normalizes paths lexically and rejects `..` traversal components and empty inputs.
   - `check_no_symlinks_in_path` walks every component from `/` to the leaf and rejects any symlink component (including dangling symlinks and symlinked parent directories) for the source package, destination directory, parent directories, `XDG_DATA_HOME` desktop/icon paths, and (when `--purge-saves` is passed) the save directory.
   - **Documented user restriction:** Installations whose target path, target ancestor directories, `XDG_DATA_HOME` desktop/icon paths, or `--purge-saves` save path traverse a symbolic link are explicitly refused rather than silently dereferenced or re-targeted. Users who relocate `~/Applications` or `~/.config` via symlinks should pass a real, non-symlinked physical path via `--dir` or `XDG_CONFIG_HOME` / `XDG_DATA_HOME`.
3. **Complete cryptographic and structural validation before replacement.**
   - `build-linux-x64.mjs` embeds `resources/app/install-inventory.sha256` covering all 174 other regular files in the package (every Chromium/Electron runtime file, wrapper script, license, artwork PNG, `manifest.json`, and all 81 canonical gameplay files).
   - `install.sh` runs `verify_package_tree` on **both** the extracted source tree (before staging) and the private staging directory (after copying, before moving the existing installation). It enforces:
     - zero symlinks, FIFOs, sockets, or device nodes anywhere in the tree;
     - all 7 required executables present as regular non-symlink files with `+x` permissions (`mini-drifters`, `mini-drifters-bin`, `install.sh`, `install-desktop-entry.sh`, `uninstall.sh`, `chrome-sandbox`, `chrome_crashpad_handler`);
     - strict `install-inventory.sha256` syntax, relative-path confinement, uniqueness, and required core member presence;
     - exact regular-file set equality against `install-inventory.sha256` + itself (zero missing files, zero unexpected extra files);
     - `sha256sum -c resources/app/install-inventory.sha256` cryptographic verification of every file;
     - `manifest.json` JSON/schema/hash consistency with `resources/app/game/` and `index.html` version metadata.
4. **Validation-first, inventory-scoped, `O_NOFOLLOW`/`dir_fd` removal (no blind `rm -rf`).**
   - `uninstall.sh` runs a complete **Phase 1 validation** across all requested paths (target, parents, protected-path denylist, save/config overlap, installation identity metadata `"name": "mini-drifters"`, `"main": "main.cjs"`, `"edition": "standalone-linux-x64"`, `install-inventory.sha256` format and `manifest.json` SHA-256 binding, desktop/icon symlink checks, `--purge-saves` path checks, and running-process check via `pgrep`) **before modifying a single file or desktop entry**.
   - Desktop registration cleanup (Phase 2) checks the `Exec=` line of `mini-drifters.desktop` and removes the entry and icons **only** if they point to the installation being uninstalled (or when `--desktop-only` is explicitly requested).
   - Application removal (Phase 3) never runs `rm -rf` on the target directory. It acquires a sibling lock (`.<name>.lock`), uses kernel `O_NOFOLLOW` + directory file descriptors (`dir_fd`) via `python3` (with a POSIX component-by-component non-symlink fallback) to unlink **only** files listed in the verified `install-inventory.sha256` plus `install-inventory.sha256` itself, and calls `rmdir` bottom-up on empty managed directories. Any user-added unowned files inside the install folder are preserved and reported.
   - Explicit `--purge-saves` (Phase 4) validates `SAVE_DIR` has no symlink ancestors and ends in `mini-drifters`, then traverses `SAVE_DIR` using `O_NOFOLLOW` + `dir_fd`, unlinking internal symlinks (such as Chromium's `SingletonLock`) directly without ever following external symlink targets.

---

## 2. Recoverable Replacement State Machine (`install.sh`)

> **Honesty note on atomicity:** Standard POSIX filesystems cannot atomically replace one non-empty directory with another in a single `rename(2)` system call (without Linux-specific `renameat2(RENAME_EXCHANGE)`). Therefore `install.sh` does **not** claim single-syscall atomicity. Instead, it implements a **serialized, backup-preserving, deterministically recoverable replacement protocol** on the same parent directory.

### State Transitions

| Phase | Filesystem Action | Failure / Interruption Behavior & Recovery |
| --- | --- | --- |
| **0. Preflight & Validation** | Check required core utilities (`mkdir`, `cp`, `mv`, `rm`, `find`, `awk`, `sed`, `sort`, `cmp`, `grep`, `sha256sum`, `mktemp`, `dirname`, `basename`), validate paths, reject symlinks/protected paths/save overlap, `verify_package_tree` on `SRC_DIR`, validate existing target identity (must be absent, empty dir, or genuine Mini Drifters install). | Existing installation, desktop entry, and saves remain completely untouched. |
| **1. Sibling Lock Acquisition** | Atomic `mkdir "$TARGET_PARENT/.${TARGET_BASE}.lock"` with PID record (recovers stale lock only if recorded PID is dead). | Concurrent installer/uninstaller exits cleanly without corrupting state. |
| **2. Interrupted-Upgrade Recovery** | Inspect sibling `.${TARGET_BASE}.txn`, `.${TARGET_BASE}.previous.*`, and `.${TARGET_BASE}.staging.*`. | If `TARGET` is absent and a valid `.previous.*` backup exists (e.g., `SIGKILL` occurred between backup and promotion), `install.sh` deterministically restores `.previous.*` to `TARGET` before proceeding; stale `.staging.*` directories are cleaned using symlink-safe removal; stray valid backups when `TARGET` is already healthy are safely cleaned after verification. |
| **3. Private Staging** | Create unique `mktemp -d "$TARGET_PARENT/.${TARGET_BASE}.staging.XXXXXX"` (same filesystem as `TARGET`), copy payload with `cp -R -P -p`, run full `verify_package_tree` on staging. | Any `mktemp`, `ENOSPC`, copy, or staging verification error removes only the staging directory; existing installation and desktop entry remain live and untouched. |
| **4. Backup & Promotion** | Record `.${TARGET_BASE}.txn`; move existing `TARGET` -> `BACKUP_DIR` (`mktemp -d` sibling `.${TARGET_BASE}.previous.XXXXXX`); move `STAGING_DIR` -> `TARGET`; verify `TARGET` post-promotion. | If backup move fails: abort, clean staging, existing install untouched. If promotion move fails: move `BACKUP_DIR` back to `TARGET`, clean staging. If rollback move itself fails: retain `BACKUP_DIR` intact with explicit recovery notice so the next `install.sh` run recovers automatically. |
| **5. Desktop Registration** | Invoke `install-desktop-entry.sh` (which stages `.desktop` and both icon PNGs via sibling `mktemp` files, backs up prior files, and rolls back on partial failure). | If desktop registration fails after promotion: `install.sh` rolls back by moving failed `TARGET` aside and moving `BACKUP_DIR` back to `TARGET`, preserving the previous working installation and desktop entry. |
| **6. Commit & Cleanup** | Clear `.txn` marker; remove `BACKUP_DIR` via symlink-safe removal; release sibling lock. | If post-commit backup cleanup fails (e.g., transient error), the newly promoted healthy `TARGET` and desktop entry remain valid, a warning is printed, and the next `install.sh` run cleans the stale backup safely. |

### Documented Limitations and TOCTOU Assessment

- **Inter-rename window:** Between `mv "$LEX_TARGET" "$BACKUP_DIR"` and `mv "$STAGING_DIR" "$LEX_TARGET"`, `LEX_TARGET` is briefly absent on disk (typically microseconds on the same filesystem). If the process receives `SIGKILL` or loses power in that window, Steam's shortcut target is absent until the user re-runs `install.sh`, which deterministically detects `.previous.*`, restores or upgrades cleanly, and cleans up orphaned artifacts.
- **Same-UID local attacker TOCTOU:** Shell-level preflight `check_no_symlinks_in_path` cannot prevent an active concurrent process running as the same Linux UID from swapping an ancestor directory with a symlink between check and `mv`. Within `uninstall.sh` (Phase 3 & Phase 4), opening directories via `O_RDONLY | O_DIRECTORY | O_NOFOLLOW` and issuing `unlink(..., dir_fd=...)` / `rmdir(..., dir_fd=...)` eliminates leaf and child-directory TOCTOU races inside the target and save trees. Sibling lock directories serialize legitimate concurrent `install.sh` and `uninstall.sh` runs.
- **No symlinked targets or parents:** Legitimate symlink layouts (e.g., `~/Applications -> /run/media/mmcblk0p1/Applications`) are intentionally rejected rather than traversed; users can install directly to `/run/media/mmcblk0p1/Applications/MiniDrifters` with `--dir`.

---

## 3. Verification and Fault-Injection Evidence

All tests below were executed in WSL2 (Ubuntu 24.04.3 LTS, unprivileged UID 1000) directly against the final committed release candidate `129ad3803f0d9df28f3c8794357531c495f9f9b795f537a44b1513d29b0c6034` using disposable directories and external sentinel files outside the installation directory.

### 3.1 Verbatim Independent R3B Lifecycle Suite (`lifecycle.py` — 27/27 PASS)

Previously **17 PASS / 10 FAIL** against the rejected R3A candidate (`34627975...`). Re-executed verbatim (only updating `EXPECTED_SHA` to `129ad380...`) against the R3C candidate: **27/27 PASS, 0 FAIL** (`final/lifecycle-final.json`).

All 10 previously failing scenarios now pass:
- `invalid_manifest` (R3B-03) — PASS
- `modified_game` (R3B-03) — PASS
- `linked_target` (R3B-06) — PASS
- `linked_parent` (R3B-06) — PASS
- `interrupted_swap` (R3B-05) — PASS
- `desktop_registration_failure` (R3B-05) — PASS
- `config_inside_target` (R3B-01) — PASS
- `unrelated_uninstall` (R3B-11) — PASS
- `linked_uninstall` (R3B-02) — PASS
- `unowned_user_files` (R3B-02) — PASS

### 3.2 Dedicated R3C Fault-Injection & Symlink-Safety Suite (`desktop/scripts/test-linux-filesystem-safety.py` — 22/22 PASS)

Evidence retained at `final/filesystem-safety-final.json`:

| # | Scenario | Fault / Fixture Tested | Verified Invariants | Result |
| --- | --- | --- | --- | --- |
| 1 | `save_inside_target_direct` | `XDG_CONFIG_HOME` directly inside install target | Refused before mutation; saves & sentinels intact | PASS |
| 2 | `save_inside_target_via_symlink_alias_and_absent_tail` | Save dir reaches inside target through a symlink alias with non-existent leaf | Refused via physical-prefix overlap check; saves & sentinels intact | PASS |
| 3 | `target_inside_save_dir` | Install `--dir` nested inside `$XDG_CONFIG_HOME/mini-drifters` | Refused before mutation; saves & sentinels intact | PASS |
| 4 | `symlinked_install_target_and_dangling` | Live symlink target and dangling symlink target | Both refused; real target & sentinels untouched | PASS |
| 5 | `symlinked_parent_install_and_uninstall` | Symlinked parent directory on both `install.sh` and `uninstall.sh` | Both refused; real directory & sentinels untouched | PASS |
| 6 | `symlinked_save_dir_purge_refused` | `uninstall.sh --purge-saves` with symlinked save dir | Refused before removing app or desktop entry; external save target intact | PASS |
| 7 | `internal_symlink_inside_save_dir_purge_does_not_follow` | Chromium-like internal symlink inside save dir pointing to external sentinel dir | `--purge-saves` unlinks symlink and deletes save dir without following target; external sentinel intact | PASS |
| 8 | `symlink_planted_inside_app_dir_uninstall_safe` | Symlink planted inside app dir + unowned symlink pointing outside | `uninstall.sh` removes only owned files via `O_NOFOLLOW`/`dir_fd`; external sentinel untouched | PASS |
| 9 | `symlinked_xdg_data_home_rejected` | `XDG_DATA_HOME` points through symlink | Refused cleanly before mutation | PASS |
| 10 | `unexpected_file_in_source_and_staging_rejected` | Extra unexpected file in source tree and injected into staging | Both rejected; previous working install preserved | PASS |
| 11 | `corrupted_inventory_rejected` | Modified `install-inventory.sha256` in source and target | Refused by both `install.sh` and `uninstall.sh` | PASS |
| 12 | `fault_initial_staging_mktemp` | Forced `mktemp` failure during staging creation | Working install, desktop entry, saves & sentinels intact | PASS |
| 13 | `fault_copy_enospc` | Forced `ENOSPC` during `cp` into staging | Partial staging cleaned; working install & saves intact | PASS |
| 14 | `fault_manifest_sha256_verification` | Same-length file corruption injected into staging before `sha256sum` | Staging rejected and cleaned; working install untouched | PASS |
| 15 | `fault_backup_move` | Forced `mv` failure when moving existing install to `.previous.*` | Working install never moved; staging cleaned; saves intact | PASS |
| 16 | `fault_promotion_move_and_rollback` | Forced `mv` failure promoting staging to target | Backup deterministically moved back to target; retry succeeds | PASS |
| 17 | `fault_post_swap_desktop_registration_rolls_back` | Forced `install-desktop-entry.sh` failure after promotion | Promoted target rolled back to backup; working install restored | PASS |
| 18 | `fault_rollback_failure_preserves_backup_and_retry_recovers` | Forced failure on BOTH promotion and rollback moves | Backup preserved on disk (not deleted); subsequent `install.sh` recovers cleanly | PASS |
| 19 | `fault_sigkill_after_promotion_before_cleanup` | Simulated `SIGKILL` after promotion leaving `.txn` + `.previous.*` | Next `install.sh` detects interrupted transaction and cleans stale backup safely | PASS |
| 20 | `fault_cleanup_failure_non_destructive` | Forced failure during post-commit `.previous.*` cleanup | Promoted install remains usable; retry cleans up cleanly | PASS |
| 21 | `second_install_uninstall_preserves_first_desktop_entry` | Two installs; uninstalling first while desktop points to second | First app removed; second app's `.desktop` entry preserved | PASS |
| 22 | `launcher_rejects_disallowed_flags_and_scrubs_env` | Disallowed flags (`--no-sandbox`, `--remote-debugging-port=9222`, `--inspect`, `--js-flags`, etc.) | Every disallowed flag exits with code 2 | PASS |

### 3.3 Package Verification (`desktop/scripts/verify-linux-package.sh` — PASS)

Executed with `--expected-sha256 129ad3803f0d9df28f3c8794357531c495f9f9b795f537a44b1513d29b0c6034`: verified archive SHA-256, 189 unique regular/directory tar members (zero symlinks/hardlinks/specials), complete 174-file `install-inventory.sha256` and 81/81 canonical game asset hashes, install/upgrade/uninstall/reinstall/space-path/`--desktop-only`/`--purge-saves` lifecycle (`final/verify-linux-package.log`).
