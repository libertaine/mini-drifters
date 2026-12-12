# Mini Drifters v0.13.0 — Controllers, Cameras and Steam Deck

Use the left stick or D-pad to move through menus. Press A to select and B to go back. Open Controls from Pause or Options for a reminder. Button assignments stay the same across all three presentations.

- **Native Console** highlights the selected control and shows a quick guide at the start.
- **Adaptive Arcade** reduces coaching as you learn.
- **Minimalist** keeps prompts compact.

Under **Options → Camera & Display**, try **Classic** for the original view, **Moderate** or **Close** for a closer view, **Dynamic** for a view that widens at speed, or **Look-Ahead** to see further into the next bend. Camera changes leave handling, timing, scores and ghosts alone.

**Automatic** selects Handheld on a recognized standalone Steam Deck and Desktop elsewhere, including browsers. Handheld starts with Look-Ahead and Desktop with Dynamic. Both start with Native Console. Choose either profile manually or save individual choices in Options. Explicit choices take precedence until changed or reset. Restore presentation defaults keeps your gameplay records.

## Leaving a session

Standalone players can select **Exit Game** on Title or Pause. Cancel is selected first. Press B or Esc to return. An unfinished run ends when you confirm. Continuing a saved Circuit Tour after leaving a moving round costs a restart, or a DNF if none remain. You resume at the grid. A forced close can lose pending writes.

After suspend, release the controls, then resume deliberately. The standalone game also pauses active play after a frame gap of at least 1.5 seconds. Browser players can still play in desktop Chromium and Firefox and close the tab as usual.

## Steam Deck installation and upgrade

In Desktop Mode, download `mini-drifters-v0.13.0-linux-x64.tar.gz` and its matching `.sha256` file from this release. In Downloads, run `sha256sum -c mini-drifters-v0.13.0-linux-x64.tar.gz.sha256`. Stop unless the archive reports OK. Close the game, extract into a fresh folder and run `./install.sh` inside the extracted directory.

For a first install, add `~/Applications/MiniDrifters/mini-drifters` as a Non-Steam Game, leave Proton off and choose Gamepad with Joystick Trackpad. For a default v0.12.0 upgrade, keep your existing shortcut. Reuse your original destination if you installed elsewhere. Keep personal files outside the installation folder. The installer replaces that folder. Existing saves in `~/.config/mini-drifters` and portable gameplay bundles remain compatible. Presentation and guidance stay local. The installed `uninstall.sh` retains saves by default.

SteamOS 3.x on Steam Deck is the primary standalone target. Some Linux desktops, including stock Ubuntu configurations, restrict the namespaces required for startup. Keep sandbox protections enabled and use the [browser edition](https://libertaine.github.io/mini-drifters/) if startup fails. Use a viewport of at least 1024×600. Release the controller between menu presses so the game can sample neutral.

See the [Deck guide](https://github.com/libertaine/mini-drifters/blob/v0.13.0/docs/STEAM_DECK.md) for setup, save transfer and removal. The archive includes third-party notices and separate audio terms. The Mustang recordings are licensed only for distribution with Mini Drifters.
