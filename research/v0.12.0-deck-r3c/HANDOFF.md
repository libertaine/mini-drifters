# Mini Drifters v0.12.0 — DECK-R3C Handoff for Independent Requalification & DECK-R4

**Handoff date:** December 7, 2026  
**Stop checkpoint:** End of DECK-R3C focused remediation. Do **not** merge, tag, publish, deploy, or start DECK-R4 physical acceptance until independent DECK-R3C requalification completes and signs off on this exact artifact.

---

## 1. Exact Corrected Candidate Identity

| Field | Value |
| --- | --- |
| **Repository** | `https://github.com/libertaine/mini-drifters` (local only; nothing pushed) |
| **Remediation branch** | `feature/v0.12.0-deck-r3c` (worktree: `D:\Projects\Steeped-in-Trouble\tmp\mini-drifters-v0.12.0-deck-r3c`) |
| **Remediation source commit (`sourceCommit`)** | `f4bf15f482f0ed9eeeaec202a257472992305e96` (`sourceDirty: false`) |
| **Archive path** | `D:\Projects\Steeped-in-Trouble\tmp\mini-drifters-v0.12.0-deck-r3c\dist\standalone\mini-drifters-v0.12.0-linux-x64.tar.gz` |
| **Archive SHA-256** | `129ad3803f0d9df28f3c8794357531c495f9f9b795f537a44b1513d29b0c6034` |
| **Checksum sidecar** | `D:\Projects\Steeped-in-Trouble\tmp\mini-drifters-v0.12.0-deck-r3c\dist\standalone\mini-drifters-v0.12.0-linux-x64.tar.gz.sha256` |
| **Asset manifest** | `D:\Projects\Steeped-in-Trouble\tmp\mini-drifters-v0.12.0-deck-r3c\dist\standalone\mini-drifters-v0.12.0-linux-x64.manifest.json` |
| **Build summary** | `D:\Projects\Steeped-in-Trouble\tmp\mini-drifters-v0.12.0-deck-r3c\dist\standalone\build-summary.json` |
| **Built timestamp** | `2026-12-07T01:12:33.202Z` |
| **Compressed size** | `128,219,664` bytes (`122.28 MiB`) |
| **Unpacked size** | `293,533,919` bytes (`279.94 MiB`) |
| **Archive entries** | `189` (`175` regular files, `14` directories, `0` symlinks/hardlinks/specials) |
| **Package inventory** | `resources/app/install-inventory.sha256` (`174` SHA-256 entries) |
| **Canonical game payload** | `81` files, `4,192,320` bytes (`4.00 MiB`); `80/81` byte-identical to published `v0.11.0`, `81/81` identical to R3A |
| **Pinned Electron runtime** | `v45.6.1` (Chromium `156.0.8078.129`, Node `24.23.0`) |
| **Electron Linux ZIP SHA-256** | `c0970f342bf3d1483195437015f1bb0d319478f6c3d210d538ed21e4222f6a3c` (`71/71` files byte-identical) |
| **Linux ELF binary (`mini-drifters-bin`) SHA-256** | `22c9a270398df8c10980cf5607c41f3f6fccb52d943cd29b3f415c7535681d09` |
| **Windows local test harness** | `D:\Projects\Steeped-in-Trouble\tmp\mini-drifters-v0.12.0-deck-r3c\dist\standalone\win32-test-harness\electron.exe` |
| **Retained raw R3C evidence** | `D:\Projects\Steeped-in-Trouble\tmp\mini-drifters-v0.12.0-deck-r3c-evidence\` (`r3c1-baseline/` and `final/`) |

### Preserved Baselines (Untouched)
- Production `v0.11.0`: `D:\Projects\mini-drifters` (`b543e7ad07a76c908c9e25daa9d958cec24b4805`, clean).
- DECK-R3A checkout & rejected archive: `D:\Projects\Steeped-in-Trouble\tmp\mini-drifters-v0.12.0-deck-r3a` (`7db2bc76fb06d24ebe10fd0bd019622ccc3552e1`, rejected archive SHA-256 `34627975371bfea0b0418f5670193081e3a99da5cfeb4353bd866bd228b49aea`).
- DECK-R3B independent qualification directory: `D:\Projects\Steeped-in-Trouble\tmp\mini-drifters-v0.12.0-deck-r3b`.

---

## 2. Independent Requalification Verification Checklist

Independent reviewers can verify this exact candidate using the following commands without modifying the candidate:

```bash
# 1. Verify exact candidate digest
printf '129ad3803f0d9df28f3c8794357531c495f9f9b795f537a44b1513d29b0c6034  mini-drifters-v0.12.0-linux-x64.tar.gz\n' | sha256sum -c -

# 2. Verify archive structure, inventory, 81 game asset hashes, and install/upgrade/uninstall/purge lifecycle
bash desktop/scripts/verify-linux-package.sh \
  --expected-sha256 129ad3803f0d9df28f3c8794357531c495f9f9b795f537a44b1513d29b0c6034 \
  dist/standalone/mini-drifters-v0.12.0-linux-x64.tar.gz

# 3. Run 22-scenario filesystem safety, symlink defense, fault-injection, and launcher hardening suite
python3 desktop/scripts/test-linux-filesystem-safety.py \
  --expected-sha256 129ad3803f0d9df28f3c8794357531c495f9f9b795f537a44b1513d29b0c6034 \
  dist/standalone/mini-drifters-v0.12.0-linux-x64.tar.gz

# 4. Re-run verbatim DECK-R3B lifecycle.py (with EXPECTED_SHA pointed at 129ad380...),
#    electron-policy.mjs, power-lifecycle.mjs, and test-electron-remediation.mjs
```

---

## 3. Native Ubuntu Desktop Verification Gate (`R3B-14`)

Before proceeding to DECK-R4 or release promotion, run a supported native Ubuntu Desktop (x86_64, non-WSL2) session against `129ad3803f0d9df28f3c8794357531c495f9f9b795f537a44b1513d29b0c6034` using a disposable home or standard user account:

1. Verify `sha256sum -c mini-drifters-v0.12.0-linux-x64.tar.gz.sha256` matches `129ad3803f0d9df28f3c8794357531c495f9f9b795f537a44b1513d29b0c6034`.
2. Extract cleanly and run `./install.sh` (verify desktop entry, icons, and `$HOME/Applications/MiniDrifters`).
3. Confirm launcher hardening:
   - `ELECTRON_RUN_AS_NODE=1 ~/Applications/MiniDrifters/mini-drifters --version` prints `Mini Drifters v0.12.0 (standalone-linux-x64, Electron 45.6.1, Chromium 156.0.8078.129)` (exit `0`).
   - `~/Applications/MiniDrifters/mini-drifters --no-sandbox` exits `2`.
4. Confirm offline & connected network isolation:
   - Launch with `--windowed --log-net-log=/tmp/md-ubuntu-connected.json` while network is enabled, play a lap, change garage vehicle, quit cleanly, relaunch with `--log-net-log=/tmp/md-ubuntu-relaunch.json`.
   - Confirm zero external URLs (`https?://`), zero `gvt1.com` dictionary requests, and zero `HOST_RESOLVER` DNS jobs in both NetLogs.
   - Verify renderer process has `NoNewPrivs: 1` and `Seccomp: 2` under `/proc/<pid>/status`.
   - Confirm persistence across relaunch, and test `--export-saves="$HOME/mini-drifters-saves.json"` and `--import-saves="$HOME/mini-drifters-saves.json" --overwrite`.
5. Test upgrade (`./install.sh` again) and default uninstall (`~/Applications/MiniDrifters/uninstall.sh`) verifying saves in `~/.config/mini-drifters` survive both.

---

## 4. DECK-R4 Physical Steam Deck Acceptance Gate (`R3B-14`)

Only after independent DECK-R3C requalification and Ubuntu desktop sign-off pass:

1. Transfer `mini-drifters-v0.12.0-linux-x64.tar.gz` and `.sha256` to Steam Deck Desktop Mode and verify `129ad3803f0d9df28f3c8794357531c495f9f9b795f537a44b1513d29b0c6034`.
2. Extract into `~/Downloads` and run `./install.sh`; add `Mini Drifters` as a Non-Steam Game (native Linux, Proton **unchecked**) and assign optional artwork from `~/Applications/MiniDrifters/artwork/`.
3. Verify in **Steam Gaming Mode** (both online and Airplane Mode):
   - Controller-only startup, menus, Garage (all 4 vehicles), Tracks, Practice, Tutorial, Tour, Gymkhana, and Getaway.
   - Controller-only Web Audio unlock (engine, tires, radio, Getaway voices).
   - **Physical sleep/wake verification (`R3B-16`):** While driving with RT held, press the Steam Deck power button to sleep, wait 10+ seconds, press power to wake (keeping RT held), verify gameplay stays paused with zero unexpected car motion, release RT, press Menu/A to resume cleanly with audio restored and zero catch-up stutter.
   - Upgrade in place (`./install.sh`) and verify Steam shortcut, artwork, controller layout, and `~/.config/mini-drifters` saves all survive.
   - Save backup/restore using `"$HOME/mini-drifters-saves.json"` (including verifying conflict refusal without `--overwrite`).

---

## 5. Release Promotion Rule

When authorized after independent requalification, native Ubuntu desktop sign-off, and DECK-R4 physical acceptance:
1. Configure protected GitHub environment `standalone-release-staging` with required reviewers.
2. Run `.github/workflows/standalone-linux.yml` on the merged `main` commit and record its passing `qualification_run_id` and artifact SHA-256.
3. Dispatch `.github/workflows/stage-standalone-release.yml` with the exact `release_tag`, `expected_source_sha`, `qualification_run_id`, and `expected_archive_sha256`.
4. **Requalification rule:** Any code edit or rebuild produces a new commit SHA and archive SHA-256 and requires full requalification before release staging.
