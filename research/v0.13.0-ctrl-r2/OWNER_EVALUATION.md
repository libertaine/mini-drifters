# Owner Evaluation (prepared, not requested)

**Status: prepared only.** Do not ask the owner to test until independent verification (CTRL-R2-V) finds the candidate ready. Nothing here records or implies owner acceptance of the production candidate. The CTRL-R1 PASS applies to research runtime `79307c4` only ([CTRL_R1_OWNER_ACCEPTANCE.md](CTRL_R1_OWNER_ACCEPTANCE.md)).

The owner does not repeat the CTRL-R1 comparison. The evaluation checks only the twelve production points below.

## Candidate

| Item | Value |
| --- | --- |
| Source commit | `be6f98f25c3ae4d6110fca253ec493ad4e890e50` on `feature/v0.13.0-ctrl-r2` (local only, not pushed) |
| Standalone archive | `mini-drifters-ctrl-r2-candidate-be6f98f-linux-x64.tar.gz` |
| Archive SHA-256 | `5344abdffced215d5b01460c13df5cf2c8856866c016c73a75c13768d4e3688c` |
| Version shown in game | **v0.12.0**. This branch does not bump version metadata (finding R2-05), so the candidate names itself v0.12.0. Identify it by its folder and Steam shortcut name, never by the version badge. |

The archive is `dist/standalone/mini-drifters-v0.12.0-linux-x64.tar.gz` from the build, copied under a candidate name to `D:\Projects\_scratch\mini-drifters\ctrl-r2\owner-candidate\` with its own `.sha256`. The bytes are identical. Inside, the folder is still `mini-drifters-v0.12.0-linux-x64/`. Later commits on the branch change only documentation and test files; the packaged game files are the same.

## Keep the installed v0.12.0 safe

The candidate runs from its own folder with its own profile:

- **Do not run `install.sh` or `install-desktop-entry.sh` from the candidate.** `install.sh` replaces `~/Applications/MiniDrifters`, which is the installed v0.12.0.
- Always launch it with `--user-data-dir`. Without the flag it would open the v0.12.0 saves in `~/.config/mini-drifters`.

### Steam Deck setup (Desktop Mode)

1. Copy the archive to `~/Downloads`. Check it in Konsole:
   ```bash
   cd ~/Downloads && sha256sum mini-drifters-ctrl-r2-candidate-be6f98f-linux-x64.tar.gz
   ```
   The printed hash must equal the SHA-256 above.
2. Extract it to its own folder:
   ```bash
   mkdir -p ~/MiniDrifters-CTRL-R2-candidate
   tar -xzf ~/Downloads/mini-drifters-ctrl-r2-candidate-be6f98f-linux-x64.tar.gz -C ~/MiniDrifters-CTRL-R2-candidate
   ```
3. Optional check in Desktop Mode:
   ```bash
   ~/MiniDrifters-CTRL-R2-candidate/mini-drifters-v0.12.0-linux-x64/mini-drifters --user-data-dir="$HOME/.local/share/mini-drifters-ctrl-r2-candidate"
   ```
4. In Steam (Desktop Mode), choose **Games → Add a Non-Steam Game to My Library… → Browse** and pick `~/MiniDrifters-CTRL-R2-candidate/mini-drifters-v0.12.0-linux-x64/mini-drifters`. In the shortcut's **Properties**:
   - **Name:** `Mini Drifters CTRL-R2 candidate`
   - **Launch Options:** `--user-data-dir=/home/deck/.local/share/mini-drifters-ctrl-r2-candidate`
5. Return to Gaming Mode. Under **Controller**, choose **Gamepad with Joystick Trackpad** (the CTRL-R1 setting), then press **Play**.

### Desktop check (item 3)

On a desktop computer, run the candidate in a browser from a local checkout of the candidate commit:

```bash
git switch --detach be6f98f25c3ae4d6110fca253ec493ad4e890e50
npm start            # serves http://127.0.0.1:4190/
```

The page at `127.0.0.1:4190` keeps its own browser storage, separate from the published GitHub Pages game. If the desktop runs Linux, the standalone candidate with `--user-data-dir` also works there, and it must also open on the Desktop defaults.

### Testing with real saves (item 12), without risking them

1. With the installed v0.12.0 closed, export its saves:
   ```bash
   ~/Applications/MiniDrifters/mini-drifters --export-saves="$HOME/md-v0.12.0-saves.json"
   ```
2. Import that copy into the candidate profile:
   ```bash
   ~/MiniDrifters-CTRL-R2-candidate/mini-drifters-v0.12.0-linux-x64/mini-drifters --user-data-dir="$HOME/.local/share/mini-drifters-ctrl-r2-candidate" --import-saves="$HOME/md-v0.12.0-saves.json" --overwrite
   ```
   The command imports and then exits. `--overwrite` can only replace keys in the candidate profile.
3. When the evaluation is finished, launch the installed v0.12.0 normally and check that its records, ghosts and Tours are unchanged.

## The twelve focus points

| # | Point | How to check | Expected |
| --- | --- | --- | --- |
| 1 | Steam Deck default camera is Look-Ahead | Fresh candidate profile, Gaming Mode. Start any circuit. Then open **Options → Camera & Display**. | Gameplay camera **Look-Ahead** is selected ("Handheld default."). Presentation profile **Automatic** reads "Automatic: Steam Deck detected, so Handheld defaults." |
| 2 | Steam Deck default controller presentation is Native Console | Same fresh profile: **Options → Controls & Interface**. | **Native Console** is selected. A full-width prompt bar shows Deck buttons, and the start-line card shows R2 Gas / L2 Brake. |
| 3 | Desktop default camera is Dynamic | Desktop check above, fresh storage. | **Dynamic** is selected. The profile reads "Automatic: no handheld detected, so Desktop defaults." |
| 4 | Camera alternatives are available | **Options → Camera & Display → Gameplay camera**. | Classic, Moderate, Close, Dynamic and Look-Ahead, with no research names (no Z0–Z4). Each applies on the next frame, even mid-run from Pause. |
| 5 | Controller presentation alternatives are available | **Options → Controls & Interface → Controller presentation**. | Minimalist, Native Console and Adaptive Arcade, with no "Baseline", "Legacy" or treatment letters. |
| 6 | Options are fully controller-accessible | Using only the Deck controls: open Options, move with the D-pad, change each choice with Left/Right, open **Controller layout reference**, press B to go back. | Every row is reached with visible focus. B always goes back one level. No scrolling at 1280×800. |
| 7 | Explicit preferences persist after restart | Choose **Close** and **Adaptive Arcade**. Quit from Steam and relaunch. | Both choices are still selected. |
| 8 | Platform detection does not overwrite explicit preferences | With step 7's choices saved, set **Presentation profile** to Desktop, then Handheld, then Automatic. Relaunch. | **Close** and **Adaptive Arcade** stay selected throughout. Only the defaults behind them change. |
| 9 | Restoring presentation defaults behaves correctly | **Options → Controls & Interface → Restore presentation defaults**. | Camera returns to Look-Ahead and presentation to Native Console (Automatic, on Deck). Sound, radio, vehicle, handling, records, ghosts and Tours are untouched. |
| 10 | Existing driving and menu behaviour remain intact | Drive a Circuit, the Practice Pad, a Gymkhana challenge, a Getaway Driver job and one Tour round. Pause, resume and return to the title. | Driving, scoring, laps and menus behave as in v0.12.0. Retire Tour now asks first, with focus on Keep Tour. |
| 11 | No noticeable visual or performance degradation | Play several minutes on Look-Ahead and on Dynamic. Optionally watch the Steam performance overlay. | Steady 60 FPS and legible HUD and prompts at 1280×800. Desktop measurements do not establish this ([PERFORMANCE_COMPARISON.md](PERFORMANCE_COMPARISON.md)). |
| 12 | Existing production saves remain safe | "Testing with real saves" above. | The imported records, ghosts and Tour show in the candidate. The installed v0.12.0 still opens with its own saves, unchanged. |

## Recording results

Record **PASS** or **FAIL** with a comment for each point, plus the SteamOS version and the Steam Input layout used. Report any failure with the screen it happened on and the presentation and camera that were selected.

## Removing the candidate

```bash
rm -rf ~/MiniDrifters-CTRL-R2-candidate ~/.local/share/mini-drifters-ctrl-r2-candidate ~/md-v0.12.0-saves.json
```

Then delete the **Mini Drifters CTRL-R2 candidate** shortcut in Steam. The installed v0.12.0 and its saves in `~/.config/mini-drifters` are not touched by any step on this page.
