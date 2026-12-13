# Owner evaluation procedure for the CTRL-R2A replacement build

> **Not authorized yet.** Do not install this build until (1) independent verification CTRL-R2A-V has cleared it and (2) the owner has recorded an explicit decision to install it. CTRL-R2A prepared this procedure only. The rejected CTRL-R2 archive (`mini-drifters-ctrl-r2-candidate-be6f98f-linux-x64.tar.gz`, SHA-256 `5344abdf…688c`) must never be installed.

## The exact build

| | |
|---|---|
| Archive | `mini-drifters-v0.13.0-ctrl-r2a-fcd4ce25ba66-linux-x64.tar.gz` |
| Location | `D:\Projects\_scratch\mini-drifters\ctrl-r2a\owner-candidate\` |
| SHA-256 | `e57a16db3b5c0e0da34538f6f54d9255e4a4b12f644a4ce209794083131487e5` |
| Packaged commit | `fcd4ce25ba66dfbf7583a44857db6823ccf066c9` (clean). The branch head is later; the commits after it change only tests and documents. |
| Visible identity | Window title `Mini Drifters CTRL-R2 Evaluation v0.13.0-ctrl-r2a`. Version badge on the title screen `v0.13.0-ctrl-r2a`; hovering it shows `Candidate commit fcd4ce25ba66dfbf7583a44857db6823ccf066c9`. |
| Installs to | `~/Applications/MiniDrifters-CTRL-R2` (fixed) |
| Saves and settings | `~/.config/mini-drifters-ctrl-r2`, separate from the published game's `~/.config/mini-drifters` |
| Desktop entry | `Mini Drifters CTRL-R2 Evaluation v0.13.0-ctrl-r2a` |

The published v0.12.0 game and any CTRL-R0A research copy stay installed and untouched. The evaluation edition cannot target their folders, saves, desktop entries or icons, and it never edits Steam shortcuts.

## Steps, once authorized

1. Copy the archive and `PACKAGE_SHA256SUMS.txt` to the Deck's `~/Downloads`. In Desktop Mode, open a terminal there and verify:
   ```
   sha256sum mini-drifters-v0.13.0-ctrl-r2a-fcd4ce25ba66-linux-x64.tar.gz
   ```
   The output must be exactly `e57a16db3b5c0e0da34538f6f54d9255e4a4b12f644a4ce209794083131487e5`. Stop if it differs.
2. Extract and install. Do not pass `--dir`: the installer refuses any other location.
   ```
   tar -xzf mini-drifters-v0.13.0-ctrl-r2a-fcd4ce25ba66-linux-x64.tar.gz
   cd mini-drifters-v0.13.0-ctrl-r2a-fcd4ce25ba66-linux-x64
   ./install.sh
   ```
3. Check the identity before playing:
   ```
   ~/Applications/MiniDrifters-CTRL-R2/mini-drifters-ctrl-r2 --version
   ```
   It must print `Mini Drifters CTRL-R2 Evaluation v0.13.0-ctrl-r2a (…)` and then `Candidate commit fcd4ce25ba66dfbf7583a44857db6823ccf066c9`.
4. In Steam (Desktop Mode): **Games → Add a Non-Steam Game → Mini Drifters CTRL-R2 Evaluation**. This is a second, separate shortcut; leave the existing Mini Drifters shortcut alone. Leave Proton unchecked. Use the controller layout "Gamepad with Joystick Trackpad". Exit through the Steam overlay.
5. Play in Gaming Mode and record observations against the checklist below.

## What to evaluate (physical acceptance, R2-11)

* **Camera.** Automatic should pick Look-Ahead on the Deck screen (Handheld). Compare Classic, Moderate, Close, Dynamic and Look-Ahead in normal driving and drifting. Check that switching the camera never changes the run.
* **Controller styles.** Native Console (default), Minimalist and Adaptive Arcade: grid card, live coaching, mastery toasts, quick-control footer.
* **Pause with mixed input (V-02).** With the D-pad on Options, A opens Options. Resume, Restart and Return to title act on the highlighted button. A held through a screen change does nothing until released.
* **Options.** Restore presentation defaults shows "Presentation defaults restored." Re-selecting the already-selected camera or style keeps it through a profile change (V-09).
* **Circuit Tour.** Start, leave, Continue, and retirement confirmations in each style (R2-13).
* **Layout** at the Deck's 1280×800, docked and handheld (R2-07: Automatic stays Handheld while docked).
* **Docked.** Report anything that feels wrong for the desktop defaults (R2-12).

## Removing it

* Run `~/Applications/MiniDrifters-CTRL-R2/uninstall.sh` to remove the app, desktop entry and icons. Evaluation saves are kept.
* Add `--purge-saves` to also erase `~/.config/mini-drifters-ctrl-r2`. This affects only the evaluation profile.
* Remove the "Mini Drifters CTRL-R2 Evaluation" Non-Steam shortcut inside Steam by hand.

## Optional: trying it with your own progress

The evaluation edition starts with empty saves. Carrying production progress over is an owner choice and is not required for acceptance. If wanted: close the published game, export from it, place the bundle at `~/.config/mini-drifters-ctrl-r2/transfers/<name>.json`, and import with `~/Applications/MiniDrifters-CTRL-R2/mini-drifters-ctrl-r2 --import-saves=$HOME/.config/mini-drifters-ctrl-r2/transfers/<name>.json`. The evaluation edition imports only from that folder.

## Known gaps for the evaluator

The packaged Linux binary has **not** been run on any Linux machine by the remediation (R2-21). The Deck session is therefore also the first native Linux run. If the app does not start, record the terminal output of step 3 and stop; do not work around it.
