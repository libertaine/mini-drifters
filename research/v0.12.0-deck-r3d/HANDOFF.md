# DECK-R3D Handoff — Ready for DECK-R3D-V Independent Requalification

**Date:** December 7, 2026  
**Verdict:** **`PASS WITH DOCUMENTED LIMITATIONS — READY FOR TARGETED INDEPENDENT REQUALIFICATION`**  
**Stopping point:** DECK-R3D-V independent requalification. No push, merge, tag, repository settings mutation, release staging, publication, deployment, or DECK-R4 owner testing has been performed.

---

## 1. Corrected Candidate & Preserved Provenance Inventory

| Artifact / Checkout | Verified Identity |
| --- | --- |
| **Corrected DECK-R3D branch & worktree** | `feature/v0.12.0-deck-r3d` · `D:\Projects\Steeped-in-Trouble\tmp\mini-drifters-v0.12.0-deck-r3d` |
| **Clean DECK-R3D source commit (`sourceCommit`)** | `0e843479db84d787d95c1a588ea26a0da0c2506d` (`sourceDirty: false`) |
| **Corrected standalone archive** | `D:\Projects\Steeped-in-Trouble\tmp\mini-drifters-v0.12.0-deck-r3d\dist\standalone\mini-drifters-v0.12.0-linux-x64.tar.gz` |
| **Corrected archive SHA-256** | `ae799ba3c9fb2990782b56a9e872757c95941643e878f9e834590b222c0c423f` |
| **Checksum sidecar** | `D:\Projects\Steeped-in-Trouble\tmp\mini-drifters-v0.12.0-deck-r3d\dist\standalone\mini-drifters-v0.12.0-linux-x64.tar.gz.sha256` |
| **Build manifest sidecar** | `D:\Projects\Steeped-in-Trouble\tmp\mini-drifters-v0.12.0-deck-r3d\dist\standalone\mini-drifters-v0.12.0-linux-x64.manifest.json` |
| **Windows local qualification harness** | `D:\Projects\Steeped-in-Trouble\tmp\mini-drifters-v0.12.0-deck-r3d\dist\standalone\win32-test-harness\electron.exe` |
| **Retained DECK-R3D evidence** | `D:\Projects\Steeped-in-Trouble\tmp\mini-drifters-v0.12.0-deck-r3d-evidence\` (`baseline-repro/`, `final/`) |
| **Preserved held DECK-R3C candidate (untouched)** | `feature/v0.12.0-deck-r3c` (`f4bf15f...` / `6ad7e57...`), archive `129ad3803f0d9df28f3c8794357531c495f9f9b795f537a44b1513d29b0c6034` |
| **Preserved rejected DECK-R3A candidate (untouched)** | `feature/v0.12.0-deck-r3a` (`7db2bc7...`), archive `34627975371bfea0b0418f5670193081e3a99da5cfeb4353bd866bd228b49aea` |
| **Preserved production `v0.11.0` (untouched)** | `D:\Projects\mini-drifters` (`b543e7ad07a76c908c9e25daa9d958cec24b4805`, clean) |
| **Preserved Steeped in Trouble (untouched)** | `D:\Projects\Steeped-in-Trouble` (`12ba28e598cafcc0fa817a05172ca9d6cd80b22a`, status unchanged) |

---

## 2. Recommended DECK-R3D-V Targeted Independent Requalification Scope

An independent reviewer should verify against an isolated checkout at `0e843479db84d787d95c1a588ea26a0da0c2506d` and read-only consumption of archive `ae799ba3c9fb2990782b56a9e872757c95941643e878f9e834590b222c0c423f`:

1. **Provenance & gameplay immutability:** Confirm `git diff f4bf15f..0e84347` touches zero canonical gameplay files (`index.html`, `style.css`, `src/**`, `radio/**`, `audio-lab/**`, `server.mjs`, `.github/workflows/ci.yml`), `sourceDirty === false`, `189` tar entries, `71/71` upstream Electron parity, `81/81` game parity.
2. **Release automation (`R3CV-01`, `R3B-04`, `R3B-12`):** Verify all 6 pinned Action SHAs live via `gh api`, test the flat `dist/standalone-artifact/` -> `staged-release/` 5-file upload/download contract, audit `gh release view` 404 distinction, and verify [GITHUB_ENVIRONMENT_SETUP.md](GITHUB_ENVIRONMENT_SETUP.md) accuracy.
3. **Save-transfer lock & recovery journal (`R3CV-02`, `R3CV-05`):** Re-run `adversarial-save-and-power.mjs` (`9/9`), test active/stale/malformed/inaccessible (`chmod 0000`)/symlink locks on both Windows and Linux ELF, verify invalid journal preservation and exit codes (`0`, `1`, `2`), and re-run `electron-policy.mjs`, `power-lifecycle.mjs`, `test-electron-remediation.mjs`, and real `SIGKILL` recovery.
4. **Uninstall lock ordering & interrupted swap recovery (`R3CV-03`, `R3CV-04`, `R3B-11`):** Re-run `lifecycle.py` (`27/27`), `test-linux-filesystem-safety.py` (`32/32`), `verify-linux-package.sh`, and `adversarial-filesystem-safety.py` (noting the unowned `old-working-marker` nuance in `uninstall_with_stale_lock_preserves_desktop`), plus confirm `uninstall_after_interrupted_swap` leaves zero `.MiniDrifters.*` orphans and `regex_metachar_path_running_process_blocked` catches live processes.
5. **Linux ELF runtime & unit/browser regressions:** Confirm `npm test` (`1,148` pass, `1` expected TODO), `standalone-electron-qualify.mjs` (`13/13`), WSL2 Linux ELF offline+connected NetLog (`0` external URLs/DNS/sockets) + kernel sandbox (`NoNewPrivs=1`, `Seccomp=2`), and targeted browser regressions (`3/3`).

---

## 3. Ordered Gates After DECK-R3D-V Passes

Do **not** request physical owner testing or perform any remote action until DECK-R3D-V completes:

1. **DECK-R3D-V independent requalification:** Formally close `R3CV-01`–`R3CV-06`, `R3B-04` (workflow portion), `R3B-11`, and `R3B-12`.
2. **Native Ubuntu Linux desktop verification (`R3B-14`):** Run [UBUNTU-TEST.md](UBUNTU-TEST.md) against verified archive `ae799ba3c9fb2990782b56a9e872757c95941643e878f9e834590b222c0c423f`.
3. **DECK-R4 physical Steam Deck acceptance (`R3B-14`):** Run [OWNER-TEST.md](OWNER-TEST.md) against verified archive `ae799ba3c9fb2990782b56a9e872757c95941643e878f9e834590b222c0c423f`.
4. **Owner GitHub Environment setup (`R3CV-01`):** Create and protect `standalone-release-staging` per [GITHUB_ENVIRONMENT_SETUP.md](GITHUB_ENVIRONMENT_SETUP.md) **before** merging `stage-standalone-release.yml` or staging a draft release.
