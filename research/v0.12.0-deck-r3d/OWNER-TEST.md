# DECK-R4 Owner Acceptance Checklist (Steam Deck Hardware)

> **Gate notice:** **HOLD FOR DECK-R3D-V INDEPENDENT REQUALIFICATION.** Do **not** begin physical Steam Deck owner testing until DECK-R3D-V independently verifies this candidate and native Ubuntu desktop verification (`UBUNTU-TEST.md`) is ready to proceed.

**Candidate identity (DECK-R3D):**
- **Branch:** `feature/v0.12.0-deck-r3d`
- **Clean source commit:** `0e843479db84d787d95c1a588ea26a0da0c2506d` (`sourceDirty: false`)
- **Archive filename:** `mini-drifters-v0.12.0-linux-x64.tar.gz`
- **Verified archive SHA-256:** `ae799ba3c9fb2990782b56a9e872757c95941643e878f9e834590b222c0c423f`
- **Runtime:** Electron `v45.6.1`, Chromium `156.0.8078.129`, Node.js `24.23.0`

> **Superseded digests (do not test or release):**
> - Rejected DECK-R3A archive: `34627975371bfea0b0418f5670193081e3a99da5cfeb4353bd866bd228b49aea`
> - Held DECK-R3C archive: `129ad3803f0d9df28f3c8794357531c495f9f9b795f537a44b1513d29b0c6034`
> - DECK-R2 12/12 hardware result applies only to the earlier prototype.

---

## Hardware Acceptance Steps

1. **Identify and verify candidate.** Record SteamOS build, Steam Deck model (LCD/OLED), archive filename, supplied source SHA (`0e843479db84d787d95c1a588ea26a0da0c2506d`), and verified SHA-256 (`ae799ba3c9fb2990782b56a9e872757c95941643e878f9e834590b222c0c423f`). In **Desktop Mode**, verify the transferred archive with `sha256sum -c mini-drifters-v0.12.0-linux-x64.tar.gz.sha256` and extract onto the internal Linux filesystem (`~/Downloads`).
2. **Install, upgrade, and verify launcher hardening.** Run `./install.sh` (installs to `~/Applications/MiniDrifters`; do not store personal files inside that folder). Run `~/Applications/MiniDrifters/mini-drifters --version` (expect `v0.12.0`, Electron `45.6.1`, Chromium `156.0.8078.129`) and confirm `~/Applications/MiniDrifters/mini-drifters --no-sandbox` exits `2`. Launch once in Desktop Mode, confirm `v0.12.0`, set a recognizable Garage vehicle, and exit cleanly. Re-run `./install.sh` to verify in-place upgrade preserves the desktop shortcut and test save.
3. **Steam Gaming Mode (offline).** In Desktop Mode Steam, add `Mini Drifters` as a Non-Steam Game pointing to `~/Applications/MiniDrifters/mini-drifters` with Proton compatibility **unchecked**. Switch to **Gaming Mode**, enable **Airplane Mode / disconnect Wi-Fi**, select **Gamepad with Joystick Trackpad** (or **Gamepad**), and launch. Navigate menus using only D-pad, A, B, and Menu (no trackpad/touchscreen).
4. **Drive and listen.** Verify analog left-stick steering, partial/full R2 throttle, L2 brake/reverse, A handbrake, and simultaneous steering + throttle + handbrake. Test Classic and Power across vehicles (including Sport Power on a tight circuit). Start Driving Lesson, Practice Pad, Circuit Tour, Gymkhana, and Getaway. Confirm first-launch engine sound, tire foley, Busted voice, and radio (Y / N) play without touchscreen or mouse tap.
5. **Focus, overlay, and controllers.** Open and close the Steam Overlay mid-run and confirm safe pause without unintended auto-resume. If a second controller is available, verify active-pad lock, inactive disconnect, and active disconnect/reconnect neutral gating.
6. **Physical sleep and wake (`R3B-16` hardware gate).**
   - While actively driving with **R2 held**, press the Steam Deck power button to sleep, wait 10+ seconds, and press power to wake **with R2 still held**.
   - Confirm: game stays **paused**, **zero** unintended car movement or timer/score jump, and audio stays **silent**.
   - Confirm pressing Menu while R2 is still held does **not** resume.
   - Release all controls to neutral (confirm no automatic resume), then press **Menu** (or **B**) and confirm clean controller-only resume with PipeWire engine/radio audio restored and zero catch-up stutter.
   - Repeat once while in a menu.
7. **Save persistence & transfer.** Change a setting or save a Tour/record, exit via Steam (`Exit Game`), relaunch offline, and confirm persistence. In Desktop Mode Konsole, verify backup/restore using quoted `"$HOME/mini-drifters-saves.json"` (including conflict refusal exit `2` without `--overwrite`, then clean import with `--overwrite`).
8. **Steam library artwork & displays.** Assign all 5 files from `~/Applications/MiniDrifters/artwork/` manually per `artwork/README.txt` (`icon-256x256.png`, `cover-portrait-600x900.png`, `cover-landscape-920x430.png`, `hero-3840x1240.png`, `logo-1280x720.png`). Check legibility, aspect ratio, and clipping on the Deck screen (and external display if docked).
9. **Safe removal and reinstall (disposable test install).** Using a disposable `--dir` and `XDG_CONFIG_HOME` test profile, confirm `uninstall.sh` preserves test saves, any unowned user file in the app folder, and Steam configuration. Confirm reinstall restores access to retained test saves. Never run `--purge-saves` against real player data.

---

## Return Template

```text
SteamOS version & Deck model =
Archive filename, source SHA & verified SHA-256 = mini-drifters-v0.12.0-linux-x64.tar.gz / 0e843479db84d787d95c1a588ea26a0da0c2506d / ae799ba3c9fb2990782b56a9e872757c95941643e878f9e834590b222c0c423f
1. Verify & extract = PASS / FAIL / NOT RUN
2. Install, upgrade & launcher checks = PASS / FAIL / NOT RUN
3. Gaming Mode offline launch & menu nav = PASS / FAIL / NOT RUN
4. Driving, modes & controller-only audio = PASS / FAIL / NOT RUN
5. Overlay, focus & controller reconnect = PASS / FAIL / NOT RUN
6. Physical sleep/wake (held R2, neutral gate, audio wake) = PASS / FAIL / NOT RUN
7. Save persistence & "$HOME/..." export/import = PASS / FAIL / NOT RUN
8. Artwork & display legibility = PASS / FAIL / NOT RUN
9. Disposable uninstall & reinstall = PASS / FAIL / NOT RUN
Notes / failure logs / wake timing =
```
