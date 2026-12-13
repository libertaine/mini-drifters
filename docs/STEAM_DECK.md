# Playing Mini Drifters on Steam Deck & Linux

Mini Drifters v0.13.0 offers two ways to play on Steam Deck (SteamOS 3.x):

1. **Standalone Linux x64 Edition (Recommended for Steam Deck)** — self-contained offline desktop application that launches directly in Steam Gaming Mode as a Non-Steam Game with native built-in controller detection, automatic controller-only audio, dedicated save storage, and supplied Steam library artwork.
2. **Browser Edition** — runs directly from [https://libertaine.github.io/mini-drifters/](https://libertaine.github.io/mini-drifters/) in a desktop browser with no download required (requires an internet connection; Chromium-based Flatpak browsers on SteamOS require a one-time user permission override for controller discovery).

> **Compatibility notice:** Steam Deck compatibility is documented and owner-tested by the Mini Drifters project. The standalone edition is a manually installed non-Steam game. Mini Drifters is **not** listed on the Steam Store, is **not** part of Valve's Steam Deck Verified program, and does not imply Valve certification or endorsement.

**Where the standalone edition runs:**

- **Steam Deck / SteamOS 3.x:** the primary supported standalone platform, accepted on a physical Steam Deck in Desktop Mode and Gaming Mode.
- **Other Linux x64 desktops:** the same portable package is available, but whether it starts depends on the computer's security policy and installed runtime libraries. It is not qualified on general Linux distributions.
- **Ubuntu 24.04 LTS and later:** known limitation. Ubuntu's AppArmor policy may restrict the unprivileged user namespaces that Electron's Chromium sandbox needs. Where it does, Mini Drifters refuses to start rather than run without its sandbox; startup failed this way on the project owner's stock Ubuntu 26.04.1 laptop. Play the browser edition on those computers. See [Troubleshooting](#10-troubleshooting-standalone).
- **Windows, macOS and other systems:** play the browser edition.

---

## Choosing an edition

| Feature | Standalone Linux x64 Edition | Browser Edition |
|---|---|---|
| **Offline / Airplane Mode play** | Yes — 100% self-contained after extraction | No — requires network access to load |
| **Built-in Steam Deck controller** | Native out of the box (no Flatpak override) | Works after one-time Chrome Flatpak `/run/udev:ro` override (or Firefox 158+ Flatpak) |
| **Controller-only Web Audio** | Unlocked automatically | May require touchscreen tap or `--autoplay-policy` flag |
| **Fullscreen & browser chrome** | Dedicated fullscreen window, no tabs or shortcuts | Browser window or `--kiosk` shortcut |
| **Download size** | ~122 MiB `.tar.gz` (~280 MiB installed) | None (uses installed browser) |
| **Save storage** | `~/.config/mini-drifters` (isolated from browser) | Browser `localStorage` for `https://libertaine.github.io` |
| **Supported platforms** | Steam Deck / SteamOS 3.x, the primary supported platform (other Linux x64 desktops depend on their security policy; see above) | Desktop Chromium & Firefox (Windows, macOS, Linux) |

---

## Part 1 — Standalone Linux x64 Edition (Steam Deck)

No administrator (`sudo`) password, no SteamOS read-only modifications, no Chrome permission changes, no developer tools, and no internet connection after download are required.

### 1. Download and verify checksum

Download both files from the [Mini Drifters v0.13.0 GitHub Release](https://github.com/libertaine/mini-drifters/releases) (or transfer them via USB drive to `~/Downloads` in Steam Deck **Desktop Mode**):

- `mini-drifters-v0.13.0-linux-x64.tar.gz`
- `mini-drifters-v0.13.0-linux-x64.tar.gz.sha256`

To verify the archive integrity in **Konsole**:

```bash
cd ~/Downloads
sha256sum -c mini-drifters-v0.13.0-linux-x64.tar.gz.sha256
```

Expected output:

```text
mini-drifters-v0.13.0-linux-x64.tar.gz: OK
```

### 2. Extract and install

Extract the archive to a Linux folder in your home directory (avoid extracting directly onto a FAT32/exFAT USB stick, which strips Linux executable permissions):

- **GUI (Dolphin):** Right-click `mini-drifters-v0.13.0-linux-x64.tar.gz` → **Extract** → **Extract archive here, autodetect subfolder**. Open the extracted folder, right-click **`install.sh`**, and choose **Run in Konsole**.
- **Or 2-line Konsole:**
  ```bash
  tar -xzf ~/Downloads/mini-drifters-v0.13.0-linux-x64.tar.gz -C ~/Downloads
  ~/Downloads/mini-drifters-v0.13.0-linux-x64/install.sh
  ```

What `install.sh` does:
- Installs Mini Drifters into a stable, predictable location: **`~/Applications/MiniDrifters`** (pass `--dir "/your/custom path"` if you prefer another folder; paths containing spaces are supported).
- Installs a user-local desktop entry (`~/.local/share/applications/mini-drifters.desktop`) and application icons (`256×256` and `512×512` under `~/.local/share/icons/hicolor/`).
- Never requires root, never modifies Steam's configuration files, and never touches Chrome or SteamOS system settings.

*(Alternative in-place mode: if you prefer keeping the extracted folder wherever you unpacked it without copying to `~/Applications/MiniDrifters`, run `./install-desktop-entry.sh` inside that folder instead.)*

You can delete the downloaded `.tar.gz` and temporary extracted folder in `~/Downloads` once `install.sh` finishes.

### 3. Launch in Desktop Mode (optional check)

Open the **Application Launcher** (bottom-left KDE menu) → **Games** → **Mini Drifters**, or run `~/Applications/MiniDrifters/mini-drifters`. In Desktop Mode, **F11** or **Alt+Enter** toggles fullscreen and **Alt+F4** or **Ctrl+Q** exits cleanly.

### 4. Add Mini Drifters to Steam as a Non-Steam Game

1. In **Desktop Mode**, open **Steam**.
2. Choose **Games** → **Add a Non-Steam Game to My Library...**.
3. Tick **Mini Drifters** in the list (populated from the desktop entry created in Step 2), or click **Browse...** and pick `~/Applications/MiniDrifters/mini-drifters`.
4. Click **Add Selected Programs**.
5. Right-click **Mini Drifters** → **Properties...** → **Compatibility** and verify **Force the use of a specific Steam Play compatibility tool** is **unchecked** (Mini Drifters is a native Linux application; do not run it through Proton).

### 5. Assign the supplied Steam library artwork (optional)

Linux `.desktop` icons appear in Desktop Mode's Application Launcher, but Steam does **not** automatically import `.desktop` icons or library covers for Non-Steam games into Gaming Mode. Ready-to-use artwork matching Valve's Steam Library dimensions is included in **`~/Applications/MiniDrifters/artwork/`**:

| File | Dimensions | Steam Library Slot |
|---|---|---|
| `icon-256x256.png` | `256 × 256` | Non-Steam shortcut icon (sidebar & lists) |
| `cover-portrait-600x900.png` | `600 × 900` | Portrait library cover (Library Grid / Non-Steam tab) |
| `cover-landscape-920x430.png` | `920 × 430` | Landscape library cover (Home / Recent Games wide tile) |
| `hero-3840x1240.png` | `3840 × 1240` | Library hero background banner (art only, no text) |
| `logo-1280x720.png` | `1280 × 720` | Transparent game logo floating over the hero banner |

Assign them once in **Steam (Desktop Mode)** → **Library**:

1. **Shortcut icon:** Right-click **Mini Drifters** in the left game list → **Properties...** → click the empty square icon placeholder beside the title → choose `~/Applications/MiniDrifters/artwork/icon-256x256.png`.
2. **Portrait library cover:** In Library grid view, right-click the **Mini Drifters** tile → **Manage** → **Set custom artwork** → choose `cover-portrait-600x900.png`.
3. **Hero banner:** Click **Mini Drifters** to open its details page → right-click the blank header area above the Play button → **Set Custom Background** → choose `hero-3840x1240.png`.
4. **Transparent logo:** Right-click the same header banner → **Set Custom Logo** → choose `logo-1280x720.png`. *(Optional: right-click the banner → **Adjust Logo Position** to fine-tune alignment.)*
5. **Landscape cover (Recent Games):** After launching Mini Drifters once (so it becomes the wide card in Steam's Recent Games shelf), right-click that wide card → **Manage** → **Set custom artwork** → choose `cover-landscape-920x430.png`.

Because `install.sh` keeps the application path (`~/Applications/MiniDrifters/mini-drifters`) constant across releases, future upgrades preserve your Steam shortcut and all five artwork assignments automatically.

### 6. Launch in Gaming Mode & controller configuration

1. Click **Return to Gaming Mode** on the desktop.
2. Open **Library** → **Non-Steam** → **Mini Drifters**.
3. Open the **Controller** icon before launching and select:
   - **Gamepad with Joystick Trackpad** *(recommended & owner-verified)*, or
   - **Gamepad**
4. Press **Play**.
5. Once the title screen appears, press any button and release all controls to neutral until **Controller ready** appears.

### 7. Controls on Steam Deck

| Control | Driving | Menus |
|---|---|---|
| **Left stick** | Proportional steering | Navigate like the D-pad |
| **R2** | Analog acceleration | — |
| **L2** | Analog brake, then reverse | — |
| **A** | Handbrake | Confirm / Select |
| **B** | Return to Environments (Getaway) | Back / Close / Resume from Pause |
| **X** | Toggle ghost (circuits) / Retry (Gymkhana & Getaway) | — |
| **Y** | Next radio station | — |
| **Menu (≡)** | Pause | Resume from Pause |
| **D-pad** | — | Navigate menus, change cars/tracks/handling/Options |
| **Steam button → Exit Game** | Request exit | Request exit |

Choose **Exit Game** from Title or Pause. Cancel starts selected. Press **B** to return or move to Exit Game and press **A** to confirm. Unfinished runs end. Continuing a saved Tour after leaving a moving round costs a restart or a DNF if none remain. Forced termination can lose pending writes.

### 8. Offline operation, save data, upgrades & removal

- **Offline operation:** All 81 gameplay modules, audio loops, tire foley, Busted announcer voice, and radio tracks are bundled inside the application. External network requests are blocked by a default-deny firewall, and Umami web analytics is completely inactive. Mini Drifters launches and plays in **Airplane Mode**.
- **Application files:** `~/Applications/MiniDrifters` (or your custom `--dir` folder).
- **Save data location:** **`~/.config/mini-drifters`** (`$XDG_CONFIG_HOME/mini-drifters`), completely separate from the application folder and from Chrome/Firefox browser profiles. Saves created with the DECK-R2 standalone prototype remain directly compatible with zero migration.
- **Upgrading from v0.12.0:** Download and extract the newer `.tar.gz`, close Mini Drifters if running, and run `./install.sh`. Upgrades replace the application folder (`~/Applications/MiniDrifters`) with the newly verified release — **do not store personal files inside `~/Applications/MiniDrifters`**. Your persistent saves in `~/.config/mini-drifters`, your Steam Non-Steam shortcut, your controller layout, and your Steam library artwork remain intact. *(Mini Drifters does not run a background auto-updater.)*
- **Exporting / importing saves (backup or browser migration):**
  ```bash
  # Export standalone saves to a JSON backup (use "$HOME/..." — bash does not expand ~ after =)
  ~/Applications/MiniDrifters/mini-drifters --export-saves="$HOME/mini-drifters-saves.json"

  # Import saves safely (refuses exit code 2 if any existing key conflicts; transactional rollback on failure)
  ~/Applications/MiniDrifters/mini-drifters --import-saves="$HOME/mini-drifters-saves.json"

  # Explicitly allow replacing conflicting keys
  ~/Applications/MiniDrifters/mini-drifters --import-saves="$HOME/mini-drifters-saves.json" --overwrite
  ```
  Close Mini Drifters before running `--export-saves` or `--import-saves` (the tool holds the profile lock and refuses concurrent modification while the game is running).
  To export saves from the browser edition (`https://libertaine.github.io/mini-drifters/`), open DevTools Console on the live game page and run this read-only snippet (explicitly filtered to the 23 allowlisted Mini Drifters save keys) to copy a compatible `mini-drifters-saves-v1` JSON object:
  ```javascript
  (() => {
    const allow = [
      'mini-drifters-sound', 'mini-drifters-audio', 'mini-drifters-handling',
      'mini-drifters-vehicle', 'mini-drifters-ghost-mode',
      'mini-drifters-records-v3', 'mini-drifters-records-v2', 'mini-drifters-records',
      'mini-drifters-vehicle-records-v1',
      'mini-drifters-ghosts-v1', 'mini-drifters-ghosts-roadster-v1',
      'mini-drifters-ghosts-street-v1', 'mini-drifters-ghosts-sport-v1',
      'mini-drifters-gymkhana-v1', 'mini-drifters-vehicle-gymkhana-v1',
      'mini-drifters-getaway-v1', 'mini-drifters-vehicle-getaway-v1',
      'mini-drifters-getaway-driver-v1', 'mini-drifters-vehicle-getaway-driver-v1',
      'mini-drifters-tour-v1', 'mini-drifters-tour-roadster-v1',
      'mini-drifters-tour-street-v1', 'mini-drifters-tour-sport-v1',
    ];
    copy(JSON.stringify({
      format: 'mini-drifters-saves-v1',
      gameVersion: '0.13.0',
      origin: location.origin,
      exportedAt: new Date().toISOString(),
      keys: Object.fromEntries(allow.map((k) => [k, localStorage.getItem(k)]).filter(([, v]) => v !== null)),
    }, null, 2));
  })();
  ```
  Paste the clipboard into `$HOME/browser-saves.json` and import it with `--import-saves="$HOME/browser-saves.json"`.
- **Supported standalone launcher options:** `~/Applications/MiniDrifters/mini-drifters` enforces a strict CLI allowlist and rejects arbitrary Chromium/Node switches (including `--no-sandbox` and `--remote-debugging-port=*`) with exit code `2`. Supported flags: `--version` / `-v`, `--help` / `-h`, `--verify-assets`, `--windowed`, `--size=WxH`, `--export-saves=PATH`, `--import-saves=PATH`, `--overwrite`, `--user-data-dir=DIR`, `--dev`, and Linux/diagnostic flags `--ozone-platform={x11,wayland}`, `--ozone-platform-hint=auto`, `--log-net-log=PATH`, and `--remote-debugging-pipe`.
- **System dependencies (Linux desktops & minimal installs):**
  - **Shared libraries:** SteamOS 3.x includes all required Chromium/Electron libraries, and most desktop Linux distributions do too. On minimal Linux or WSL2 images, check `ldd ~/Applications/MiniDrifters/mini-drifters-bin`; if NSS or ALSA libraries (`libnspr4.so`, `libnss3.so`, `libnssutil3.so`, `libsmime3.so`, `libasound.so.2`) are reported missing on Ubuntu/Debian, install `libnspr4`, `libnss3`, and `libasound2t64` (or `libasound2` on older releases).
  - **Python 3 (recommended):** `python3` is pre-installed on SteamOS 3.x and desktop Ubuntu and enables strict `manifest.json` schema cross-checks in `install.sh` and kernel `O_NOFOLLOW`/`dir_fd` removal in `uninstall.sh`. Both scripts retain a POSIX fallback when `python3` is absent.
- **Installation path restrictions:** For filesystem safety, `install.sh` and `uninstall.sh` reject symbolic links in the target directory, parent directories, source directory, `XDG_DATA_HOME` desktop/icon paths, and (when `--purge-saves` is passed) the save directory, and refuse any overlap between the application directory and `$XDG_CONFIG_HOME/mini-drifters` (including through symlink aliases). If you store files on another disk or partition, pass the real physical mount path to `--dir` rather than a symlinked path.
- **Removing Mini Drifters (preserves saves and unowned files by default):**
  ```bash
  ~/Applications/MiniDrifters/uninstall.sh
  ```
  This validates installation ownership and removes only Mini Drifters-owned application files, the associated desktop entry, and desktop icons while **keeping `~/.config/mini-drifters` saves and any user-added files intact**. Remove the Non-Steam shortcut inside Steam manually.
- **Complete data removal (explicit separate operation):**
  Pass `--purge-saves` to `uninstall.sh`, or remove `~/.config/mini-drifters` explicitly:
  ```bash
  ~/Applications/MiniDrifters/uninstall.sh --purge-saves
  # or, if the app was already uninstalled:
  rm -rf ~/.config/mini-drifters
  ```

### 9. Suspend & resume behavior

The standalone wrapper hooks Electron's `powerMonitor` (`suspend`, `lock-screen`, `resume`, and `unlock-screen` events) alongside Mini Drifters' `blur`/`visibilitychange`/`focus` handlers:
- Before sleep or screen lock, the game requests a storage flush and the game window is notified to pause any active run and silence Web Audio cleanly.
- On wake or unlock, window focus is restored and an idempotent renderer focus notification re-arms controller polling and neutral gating even on focus-preserving hosts (such as Steam Gaming Mode), while keeping the game **paused** so held buttons cannot cause unintended motion. Standalone play discards frame gaps of at least 1.5 seconds and pauses active runs, and the player explicitly resumes with the controller (Menu or B) after returning controls to neutral.
- *Hardware verification note:* Physical Steam Deck sleep/wake recovery and PipeWire audio wake are verified during physical hardware acceptance (see `OWNER-TEST.md`), because desktop automated checks cannot simulate SteamOS APU sleep cycles.

### 10. Troubleshooting (Standalone)

| Symptom | Cause & Resolution |
|---|---|
| **App fails to start from Gaming Mode** | Switch to Desktop Mode, open Konsole, and run `~/Applications/MiniDrifters/mini-drifters` to read the exact message. Check `--verify-assets` for incomplete extraction. **Do not add `--no-sandbox`**; report any sandbox or shared-library message so it can be diagnosed cleanly. |
| **Exits immediately on Ubuntu 24.04 LTS or later (exit code `133`, a `FATAL` `setuid_sandbox_host` message)** | Ubuntu 24.04 and later may restrict unprivileged user namespaces through AppArmor (`kernel.apparmor_restrict_unprivileged_userns = 1`). That blocks the namespaces the Chromium sandbox needs, and Mini Drifters will not start without its sandbox. This is a known limitation on stock Ubuntu, reproduced on the project owner's Ubuntu 26.04.1 laptop, not a damaged download. Play the [browser edition](https://libertaine.github.io/mini-drifters/) on that computer. **Do not add `--no-sandbox`** (the launcher rejects it). Weakening system-wide security settings, such as turning off the AppArmor restriction, is not recommended. |
| **Permission denied running `install.sh` or `mini-drifters`** | The archive was extracted on a FAT32/exFAT drive (USB/SD) or with a tool that stripped POSIX `+x` bits. Re-extract inside `~/Downloads` on the internal Linux filesystem (`ext4`). |
| **Controller not responding in Gaming Mode** | Open the shortcut's **Controller** settings in Gaming Mode and ensure the layout is **Gamepad with Joystick Trackpad** (or **Gamepad**), not a mouse/keyboard web-browsing layout. Press a button and release all sticks/triggers to neutral until **Controller ready** appears. |
| **Multiple controllers connected (docked)** | Mini Drifters locks onto the first eligible standard-mapped controller and ignores additional controllers while it remains connected. Disconnect unused pads or keep the preferred pad in slot 0. |
| **Blank tile in Steam Gaming Mode** | Non-Steam games do not import `.desktop` icons automatically. Assign the artwork files in `~/Applications/MiniDrifters/artwork/` in Desktop Mode (Section 5). |

---

### 11. Camera and controller presentation

Open Options › Camera & Display and
Options › Controls & Interface. The standalone app recognises a Steam Deck from its
hardware identity (`/sys/class/dmi/id`, Valve Jupiter or Galileo) and then defaults to
the **Look-Ahead** camera and **Native Console** prompts; any choice made in Options
wins, and docking changes nothing. The browser edition cannot identify a Steam Deck, so
it starts from the Desktop defaults (Dynamic camera); choose **Handheld** under
Presentation profile to get the Steam Deck defaults. Automatic uses the detected profile. You can also choose Desktop or Handheld manually.
Explicit style and camera choices persist locally and override profile defaults.
[Release notes](RELEASE-v0.13.0.md) describe all five cameras and three controller presentations.

## Part 2 — Browser Edition on Steam Deck

You can also play the published browser edition at **[https://libertaine.github.io/mini-drifters/](https://libertaine.github.io/mini-drifters/)** with a keyboard or standard-mapped controller.

### Steam Deck browser controller behavior

On SteamOS, **Google Chrome** installed from Discover runs as a Flatpak (`com.google.Chrome`). By default, Flathub's `com.google.Chrome` manifest grants `--device=all` (`/dev/input/*`) but omits read access to `/run/udev`. Because Chromium's Linux Gamepad API backend enumerates devices via `libudev` (`/run/udev`), Chrome Flatpak exposes zero controllers until granted read-only access to `/run/udev`.

*(Not every Steam Deck browser requires the same permission adjustment: the same Flathub manifest omission affects `com.microsoft.Edge`, `com.brave.Browser`, and `org.chromium.Chromium`, whereas Mozilla addressed Steam Deck gamepad discovery in Firefox Flatpak `org.mozilla.firefox` starting in Firefox 158 — Mozilla Bug 1784381.)*

### Verified Google Chrome Flatpak setup (DECK-R0)

1. Install **Google Chrome** from Discover in Desktop Mode.
2. Apply the narrow, user-scoped, read-only permission override (no root required, no SteamOS read-only changes):
   ```bash
   flatpak --user override --filesystem=/run/udev:ro com.google.Chrome
   ```
   *(GUI alternative: in **Flatseal**, select **Google Chrome** → **Filesystem** → **Other files** → add `/run/udev:ro`. Revert anytime with `flatpak --user override --nofilesystem=/run/udev:ro com.google.Chrome`.)*
3. Quit all Chrome windows completely.
4. Add **Google Chrome** in Steam Desktop Mode (**Games → Add a Non-Steam Game**, leaving Compatibility/Proton unchecked). Optionally rename the shortcut to **Mini Drifters** and append these **Google Chrome browser Launch Options** *(these flags are for Google Chrome Flatpak only — do not pass them to the standalone `./mini-drifters` launcher)*:
   ```text
   --kiosk --autoplay-policy=no-user-gesture-required https://libertaine.github.io/mini-drifters/
   ```
5. In Gaming Mode, set the shortcut's Steam Input layout to **Gamepad with Joystick Trackpad** (verified on physical Steam Deck) and launch.

### Browser edition limitations on Steam Deck

- **Internet required:** The GitHub Pages browser edition is online-only and does not work in Airplane Mode.
- **Audio unlock:** Without `--autoplay-policy=no-user-gesture-required`, browsers may keep Web Audio muted until you tap the touchscreen or click once with the trackpad.
- **Saves:** Stored in the browser's `localStorage` for `https://libertaine.github.io`; clearing browser site data deletes them and they do not sync with the standalone edition (use `--import-saves` to migrate manually).
- **SteamOS / browser variability:** Browser updates or Flatpak manifest changes can affect permissions or fullscreen behavior independently of Mini Drifters.
