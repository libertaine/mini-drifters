# Mini Drifters v0.12.0 — DECK-R3C Focused Remediation Report

**Date:** December 7, 2026  
**Branch:** `feature/v0.12.0-deck-r3c` (branched from DECK-R3A tip `7db2bc76fb06d24ebe10fd0bd019622ccc3552e1`)  
**Remediation source commit:** `f4bf15f482f0ed9eeeaec202a257472992305e96` (`sourceDirty: false`)  
**Rejected baseline candidate:** `34627975371bfea0b0418f5670193081e3a99da5cfeb4353bd866bd228b49aea` (preserved untouched)  
**Corrected candidate archive:** `dist/standalone/mini-drifters-v0.12.0-linux-x64.tar.gz`  
**Corrected candidate SHA-256:** `129ad3803f0d9df28f3c8794357531c495f9f9b795f537a44b1513d29b0c6034`  

---

## Final Verdict

> **VERDICT: PASS WITH DOCUMENTED LIMITATIONS — READY FOR INDEPENDENT REQUALIFICATION**

All 15 actionable technical findings from DECK-R3B (`R3B-01` through `R3B-13`, `R3B-15`, and `R3B-16`) have been reproduced against the rejected candidate, remediated in `f4bf15f482f0ed9eeeaec202a257472992305e96` without touching canonical gameplay (`src/`) or GitHub Pages CI (`.github/workflows/ci.yml`), rebuilt cleanly (`--require-clean-git`, `sourceDirty: false`), and verified across every automated regression suite:

- **Verbatim R3B `lifecycle.py`:** `17/27` -> **`27/27 PASS`**
- **New `test-linux-filesystem-safety.py`:** **`22/22 PASS`** (symlink safety, save overlap, fault injection across all replacement/rollback/cleanup transitions)
- **Verbatim R3B `electron-policy.mjs`:** `6/9` -> **`9/9 PASS`**
- **Verbatim R3B `power-lifecycle.mjs`:** `FAIL` -> **`PASS`** (`controllerResume.paused: false`, `audio: "running"`, zero synthetic recovery needed)
- **New `test-electron-remediation.mjs`:** **`9/9 PASS`** (real valid-ghost `QuotaExceededError` rollback, crash-journal recovery, profile lock, switch blocking, tamper 403, Windows NetLog, 2-cycle wake + disconnect/reconnect, R2 compat)
- **Stock `test/standalone-electron-qualify.mjs`:** **`13/13 PASS`**
- **WSL2 sandboxed Linux ELF runtime + NetLog audit:** **`PASS`** (`NoNewPrivs=1`, `Seccomp=2`, `6/6` modes, `same_size_changed: 403`, **`6/6` offline+connected NetLogs with `0` external URLs, `0` DNS queries, `0` TCP connects**)
- **Complete unit suite (`npm test`):** **`1,146 pass / 0 fail / 0 skipped / 1 TODO`** (Dockyard chicane TODO preserved)
- **Complete cross-browser matrix (`scripts/ci/qualify.mjs`):** **`33/33` suites PASSED** in Chromium + Firefox (`1,831.76s`, `0` retries)

**Mandatory Open Gates Before Release Promotion:**
1. **Independent requalification** is required to formally close `R3B-01`–`R3B-13`, `R3B-15`, and `R3B-16` (author tests alone do not close independent findings).
2. **Native Ubuntu Linux desktop verification** (`R3B-14`) remains required outside WSL2.
3. **DECK-R4 physical Steam Deck hardware acceptance** (`R3B-14`) remains required before public release.
4. No branch push, merge, tag, release creation, or Pages deploy was performed.

---

## Summary of Remediation Workstreams

| Workstream | Findings Covered | Key Changes | Detailed Report |
| --- | --- | --- | --- |
| **R3C-1 Baseline Reproduction** | All 16 | Reproduced R3B failures verbatim against untouched `34627975...`; retained raw evidence under `r3c1-baseline/`. | [FINDINGS_RESOLUTION.md](FINDINGS_RESOLUTION.md) |
| **R3C-2 Install & Upgrade Safety** | `R3B-01`, `R3B-03`, `R3B-05`, `R3B-06` | Lexical + physical save-overlap refusal; full `install-inventory.sha256` & `manifest.json` verification on source & staging; sibling lock; deterministic interrupted-swap recovery; backup retained through desktop registration with rollback. | [FILESYSTEM_SAFETY.md](FILESYSTEM_SAFETY.md) |
| **R3C-3 Symlink-Safe Removal** | `R3B-02`, `R3B-06`, `R3B-11` | Per-component symlink rejection across target/parents/desktop/save paths; Phase 1 complete validation before mutation; `Exec=`-scoped desktop removal; kernel `O_NOFOLLOW`/`dir_fd` inventory-only file removal preserving unowned user files. | [FILESYSTEM_SAFETY.md](FILESYSTEM_SAFETY.md) |
| **R3C-4 Transactional Save Import** | `R3B-07`, `R3B-08`, `R3B-10` | Strict RFC 8259 JSON parser rejecting duplicate/prototype keys; full 23-key canonical semantic validation; GUI+CLI profile locking; write-ahead `save-import-journal.json`; synchronous compensating rollback + startup crash recovery; atomic export; `"$HOME/..."` doc paths. | [SAVE_TRANSACTION.md](SAVE_TRANSACTION.md) |
| **R3C-5 Offline Network Isolation** | `R3B-15` | Disabled Chromium spellcheck (`setSpellCheckerEnabled(false)`, `setSpellCheckerLanguages([])`, `webPreferences.spellcheck: false`, `SpellCheck` feature flag) and background networking/component-update/sync/breakpad/telemetry switches; verified `0` external URLs/DNS/TCP across 6 Linux + 2 Windows NetLogs. | [SECURITY_REMEDIATION.md](SECURITY_REMEDIATION.md) |
| **R3C-6 Controller Suspend & Resume** | `R3B-16` | Added idempotent focus-preserving wake dispatch (`if (!document.hidden && document.hasFocus()) window.dispatchEvent(new Event('focus'))`) in `desktop/main.cjs` on `resume`/`unlock-screen` without modifying `src/`. | [SECURITY_REMEDIATION.md](SECURITY_REMEDIATION.md) |
| **R3C-7 Release-Staging Safeguards** | `R3B-04`, `R3B-12` | Made `standalone-linux.yml` strictly read-only (`contents: read`), pinned `ubuntu-24.04` and 40-char Action SHAs with `persist-credentials: false`, and created separate `stage-standalone-release.yml` with environment approval, ref/tag/SHA/run/digest binding, draft-only check, and immutable uploads. | [SECURITY_REMEDIATION.md](SECURITY_REMEDIATION.md) |
| **R3C-8 & R3C-9 Build & Qualification** | `R3B-09`, `R3B-13`, `R3B-14` | Full protocol containment & startup/per-request SHA-256 (`same_size_changed: 403`); launcher 20-var env scrubbing & strict CLI allowlist; clean-git final candidate build (`sourceDirty: false`) and full multi-suite qualification. | [QUALIFICATION.md](QUALIFICATION.md), [HANDOFF.md](HANDOFF.md) |

---

## Engineering Decisions Made Without Explicit Owner Guidance

1. **Rejected symlinked install/parent/data/save paths instead of dereferencing (`R3B-02`, `R3B-06`):** Following symlinks during install or uninstall introduces path ambiguity and external deletion risks. Rejecting any symlink component along managed paths guarantees safety; users with relocated storage pass the physical path directly via `--dir` or `XDG_*`.
2. **Retained byte-identical upstream Electron ELF binary (`mini-drifters-bin`) rather than flipping Electron fuses (`R3B-13`):** Preserves verifiable `71/71` byte-for-byte SHA-256 parity (`22c9a270...`) against upstream Electron `v45.6.1` `SHASUMS256.txt`. Production invocation boundary is enforced via `mini-drifters` launcher env scrubbing + strict CLI allowlist + `main.cjs` runtime switch rejection.
3. **Allowed ephemeral `--remote-debugging-port=0` on direct raw binary only, while blocking it unconditionally in `desktop/linux/mini-drifters`:** Playwright's `_electron.launch()` harness always injects `--remote-debugging-port=0` when launching the raw binary for qualification. Blocking all `--remote-debugging-port*` in the production Linux `mini-drifters` launcher and blocking all non-zero `--remote-debugging-port` plus `--remote-debugging-address` in `main.cjs` preserves both production hardening and unmodified independent Playwright harnesses.
4. **Fixed R3B-16 inside `desktop/main.cjs` without editing `src/main.js`:** Preserves 100% canonical gameplay parity with published browser gameplay (`git diff` across `src/` is empty) while cleanly re-arming neutral controller gating on focus-preserving OS wake.
5. **Separated read-only qualification (`.github/workflows/standalone-linux.yml`) from manual draft staging (`.github/workflows/stage-standalone-release.yml`):** Eliminates `contents: write` from every qualification run and mechanically binds promoted draft assets to an approved environment, tag commit, passing qualification run, and exact archive SHA-256.
6. **Preserved full historical research chain by branching `feature/v0.12.0-deck-r3c` from DECK-R3A tip `7db2bc7`:** Matches Mini Drifters' `main` history convention of retaining prior `research/v*/` milestones while keeping the rejected R3A checkout, R3B qualification directory, production `v0.11.0`, and Steeped in Trouble completely untouched.

---

## Documented Limitations

- **Directory replacement is recoverable, not single-syscall atomic:** A brief inter-rename window exists between `mv target backup` and `mv staging target`; interruption in that window is deterministically recovered on the next `install.sh` run (`FILESYSTEM_SAFETY.md`).
- **`localStorage` is not kernel-ACID:** Transactional protection is enforced via full pre-write validation, profile locking, atomic `save-import-journal.json` write-ahead journaling, synchronous compensating rollback, and `flushStorageData()` verification, bounded by Chromium's LevelDB engine on sudden OS/disk failure (`SAVE_TRANSACTION.md`).
- **Native Ubuntu desktop and physical Steam Deck hardware remain pending gates (`R3B-14`):** WSL2 ELF execution validates the exact Linux binary under Chromium sandboxing and Xvfb, but does not replace live native Linux desktop or physical Steam Deck acceptance (`HANDOFF.md`).
