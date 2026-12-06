# Mini Drifters v0.12.0 — Final Physical Steam Deck Acceptance Procedure

Use this concise checklist to verify the **v0.12.0 standalone Linux x64 release candidate** on physical Steam Deck hardware (SteamOS 3.x) after DECK-R3B independent qualification.

No root password, no SteamOS modifications, no Chrome Flatpak overrides, no developer tools, and no internet connection after transfer are required.

---

## 1. Candidate File & Checksum

| Field | Value |
|---|---|
| **Archive** | `mini-drifters-v0.12.0-linux-x64.tar.gz` |
| **Local path** | `D:\Projects\Steeped-in-Trouble\tmp\mini-drifters-v0.12.0-deck-r3a\dist\standalone\mini-drifters-v0.12.0-linux-x64.tar.gz` |
| **Checksum file** | `mini-drifters-v0.12.0-linux-x64.tar.gz.sha256` |
| **SHA-256** | `34627975371bfea0b0418f5670193081e3a99da5cfeb4353bd866bd228b49aea` |
| **Compressed / unpacked size** | `122.25 MiB` (`128,185,189 B`) / `279.82 MiB` (`293,412,203 B`) |
| **Source commit / runtime** | `8de93ef97e27166f8d679a1c2efa46a195b406a6` · Electron `v45.6.1` (`Chromium 156.0.8078.129`) |

---

## 2. Transfer, Verify & Install (Desktop Mode)

1. Copy `mini-drifters-v0.12.0-linux-x64.tar.gz` and `mini-drifters-v0.12.0-linux-x64.tar.gz.sha256` to `~/Downloads` on the Steam Deck.
2. Verify checksum in Konsole:
   ```bash
   cd ~/Downloads && sha256sum -c mini-drifters-v0.12.0-linux-x64.tar.gz.sha256
   ```
   Expect: `mini-drifters-v0.12.0-linux-x64.tar.gz: OK`.
3. Extract and install into `~/Applications/MiniDrifters`:
   - **Dolphin GUI:** Right-click the `.tar.gz` → **Extract** → **Extract archive here, autodetect subfolder**. Open the extracted folder, right-click **`install.sh`** → **Run in Konsole**.
   - **Or Konsole:**
     ```bash
     tar -xzf ~/Downloads/mini-drifters-v0.12.0-linux-x64.tar.gz -C ~/Downloads
     ~/Downloads/mini-drifters-v0.12.0-linux-x64/install.sh
     ```
4. Confirm **Mini Drifters** appears with its icon in the KDE Application Launcher (**Games → Mini Drifters**) and opens cleanly showing **`v0.12.0`** (close with `Alt+F4` or `Ctrl+Q`).

---

## 3. Add to Steam & Assign Artwork (Desktop Mode)

1. Open **Steam** (Desktop Mode) → **Games** → **Add a Non-Steam Game to My Library...** → tick **Mini Drifters** (or Browse to `~/Applications/MiniDrifters/mini-drifters`) → **Add Selected Programs**. Leave **Compatibility / Proton** unchecked.
2. Assign the supplied artwork from **`~/Applications/MiniDrifters/artwork/`**:
   - **Shortcut icon:** Right-click **Mini Drifters** in sidebar → **Properties...** → click the icon box → `icon-256x256.png`.
   - **Portrait library cover:** Right-click the tile in Library grid → **Manage** → **Set custom artwork** → `cover-portrait-600x900.png`.
   - **Hero banner:** Open Mini Drifters' Library page → right-click the top banner → **Set Custom Background** → `hero-3840x1240.png`.
   - **Transparent logo:** Right-click the top banner → **Set Custom Logo** → `logo-1280x720.png`.
   - **Landscape cover:** After launching once (so it sits first in Recent Games on Home), right-click the wide card → **Manage** → **Set custom artwork** → `cover-landscape-920x430.png`.

---

## 4. Gaming Mode Acceptance Pass

1. **Return to Gaming Mode.** Verify the Mini Drifters icon, portrait cover, hero banner, and logo look crisp and legible on the 1280×800 Steam Deck display.
2. Open the shortcut's **Controller** icon → confirm **Gamepad with Joystick Trackpad** (or **Gamepad**).
3. Press **Play** and verify:
   - **Version & presentation:** Opens directly fullscreen showing **`v0.12.0`** with zero browser chrome.
   - **Prototype save continuity (if DECK-R2 was previously tested on this Deck):** Confirm prior scores/settings from `~/.config/mini-drifters` loaded cleanly without migration.
   - **Controller-only audio & driving:** Without touching the screen/trackpad, wait for **Controller ready**, navigate via **D-pad / A / B**, drive **Muscle / Classic** (Left stick, R2, L2 brake→reverse, A handbrake while steering + R2, Y radio, Menu pause/resume), and confirm engine, tire, and radio audio play.
   - **Vehicles & modes:** Open **Garage**, switch to **Sport / Power** (verify Extended Recovery), and spot-check **Circuit Tour**, **Gymkhana**, and **Getaway**.
   - **Suspend & resume:** While driving, press the Deck **Power** button to sleep (~10 s), wake the Deck, and confirm the game is **paused**, controls stay responsive after neutral release, and audio recovers cleanly upon resume.
   - **Clean exit & save persistence:** Exit via **Steam button → Exit Game**, relaunch, and verify changed settings/scores survived.
   - **Airplane Mode:** Exit, enable **Airplane Mode**, relaunch from Gaming Mode, and complete a short run with audio working 100% offline.
4. **Upgrade & Removal check (Desktop Mode):**
   - Re-run `~/Downloads/mini-drifters-v0.12.0-linux-x64/install.sh` (simulating an upgrade) and confirm `~/.config/mini-drifters`, the Steam shortcut, and all Steam artwork remain intact.
   - *(Optional)* Test `~/Applications/MiniDrifters/uninstall.sh` and verify `~/Applications/MiniDrifters` and the `.desktop` entry are removed while `~/.config/mini-drifters` stays preserved; re-run `install.sh` to confirm saves return immediately.

---

## 5. Final Acceptance Checklist

| # | Check | Result | Notes |
|---:|---|---|---|
| 1 | SHA-256 verification and `./install.sh` succeed without root | Pending | |
| 2 | Desktop Mode icon and launch work (`v0.12.0` shown) | Pending | |
| 3 | Steam shortcut icon, portrait/landscape covers, hero & logo look legible | Pending | |
| 4 | Gaming Mode launch, fullscreen, and zero browser chrome | Pending | |
| 5 | Built-in controller works natively (stick, R2, L2, A, B, X, Y, Menu, D-pad, simultaneous inputs) | Pending | |
| 6 | Controller-only audio (engine, tires, radio) works without touching screen | Pending | |
| 7 | All 4 vehicles, Classic/Power, Sport Extended Recovery, Tour, Gymkhana & Getaway work | Pending | |
| 8 | Suspend & resume (Power button sleep/wake) pauses cleanly and recovers audio & input | Pending | |
| 9 | Airplane Mode launch and gameplay work 100% offline | Pending | |
| 10 | Saves survive exit/relaunch (and preserve DECK-R2 prototype saves if present) | Pending | |
| 11 | Re-running `./install.sh` preserves saves, Steam shortcut & Steam artwork | Pending | |
| 12 | `./uninstall.sh` removes app + desktop entry while keeping `~/.config/mini-drifters` saves | Pending | |
