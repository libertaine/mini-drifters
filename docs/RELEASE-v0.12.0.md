# Mini Drifters v0.12.0 — Standalone Linux & Steam Deck Edition

Version 0.12.0 introduces an officially documented, self-contained **Linux x64 standalone edition** designed for **Steam Deck** (SteamOS 3.x), alongside the existing **browser edition**, while keeping one single canonical gameplay codebase with zero gameplay forks or regressions.

> **Compatibility notice:** Steam Deck compatibility is documented and owner-tested by the Mini Drifters project. The standalone edition is a manually installed non-Steam game. Mini Drifters is not listed on the Steam Store, is not part of Valve's Steam Deck Verified program, and implies no Valve certification or endorsement.

## Platform support

- **Steam Deck / SteamOS 3.x:** the primary supported standalone platform, accepted on a physical Steam Deck.
- **Linux x86-64:** the portable package is available; whether it runs depends on the computer's security policy and runtime libraries.
- **Ubuntu 24.04 LTS and later:** documented compatibility limitation. Ubuntu may restrict the namespace access Electron's sandbox needs, and stock Ubuntu startup failed on the project owner's Ubuntu 26.04.1 laptop. See Known limitations.
- **Windows, macOS and unsupported Linux configurations:** the browser edition remains available.

## Player-facing highlights

- **Standalone offline Linux x64 edition (`mini-drifters-v0.12.0-linux-x64.tar.gz`):**
  - 100% offline play (including Steam Deck **Airplane Mode**) with all 81 canonical gameplay, audio, and radio files bundled.
  - Launches directly in Steam **Gaming Mode** as a native Linux Non-Steam Game (no Proton, no root privileges, no SteamOS modifications, and no Chrome Flatpak permission overrides).
  - Native built-in Steam Deck controller support and automatic controller-only Web Audio unlock (no touchscreen tap required).
  - Dedicated fullscreen window with browser shortcut/zoom/navigation interference suppressed and clean save flushing on exit or sleep.
- **Dedicated application identity & Steam library artwork package:**
  - User-local desktop entry and `256×256` / `512×512` application icons for Desktop Mode.
  - Ready-to-use Steam artwork directory (`artwork/`) containing `icon-256x256.png`, `cover-portrait-600x900.png`, `cover-landscape-920x430.png`, `hero-3840x1240.png` (artwork only), and `logo-1280x720.png` (transparent PNG), plus concise Desktop Mode assignment instructions.
- **Polished installation, upgrade & removal:**
  - `./install.sh` installs or safely upgrades Mini Drifters into a stable location (`~/Applications/MiniDrifters` by default, or any custom path including paths with spaces), preserving saved gameplay data (`~/.config/mini-drifters`), Steam shortcut targets, controller layouts, and Steam library artwork across releases.
  - `./uninstall.sh` removes application files, desktop entries, and icons while keeping `~/.config/mini-drifters` saves intact by default (complete save removal is an explicit separate `--purge-saves` operation).
  - Direct save compatibility with the DECK-R2 prototype and built-in `--export-saves` / `--import-saves` CLI tools with non-destructive conflict refusal.
- **Documented Browser Edition on Steam Deck:**
  - Documents the verified Google Chrome Flatpak setup (`flatpak --user override --filesystem=/run/udev:ro com.google.Chrome` + **Gamepad with Joystick Trackpad** layout), explains why Chromium-based Flatpak browsers need it while Firefox 158+ Flatpak does not, and lists applicable browser limitations.
- **Unchanged gameplay & browser compatibility:**
  - Preserves all four vehicles (Muscle, Roadster, Street, Sport), Classic and Power handling, Sport Power Extended Recovery, all seven circuits, Circuit Tour, Gymkhana, Getaway, audio/radio, ghosts, physics, scoring, keyboard/controller mappings, and browser save compatibility identically to v0.11.0.

## Internal engineering & security highlights

- **Single canonical gameplay source:** Both GitHub Pages and the standalone package consume the exact same 81-file `publishedSiteFiles()` inventory, verified by SHA-256 parity.
- **Hardened Electron `v45.6.1` runtime (`Chromium 156.0.8078.129`, `Node 24.23.0`):**
  - `app.enableSandbox()` + `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`, zero preload/IPC bridge, allowlisted `app://mini-drifters/` scheme with intermediate-symlink containment and SHA-256 verification, CSP `default-src 'none'`, default-deny `webRequest` firewall with Chromium background services/spellcheck disabled, `web-contents-created` navigation/popup locks, launcher CLI allowlist & env scrubbing, transactional save import with write-ahead rollback journal, and `powerMonitor` suspend/resume wake handling.
  - Zero third-party npm dependencies added to `package.json` or `desktop/package.json`.
- **Repeatable packaging & controlled CI automation:**
  - `desktop/scripts/build-linux-x64.mjs` pins Electron `v45.6.1` by SHA-256 (`desktop/electron-runtime.json`), builds and validates `.tar.gz`, `.sha256`, and machine-readable `.manifest.json`, and ships complete third-party notices (`LICENSE`, `LICENSES.chromium.html`, `licenses/THIRD-PARTY-LICENSES.md`).
  - `.github/workflows/standalone-linux.yml` runs strictly read-only qualification and artifact verification (pinned Ubuntu 24.04 & full-SHA Actions) without touching `.github/workflows/ci.yml` Pages safeguards; controlled draft-release promotion is isolated in `.github/workflows/stage-standalone-release.yml` behind environment approval, exact commit/digest binding, and immutable asset uploads.

## Documentation

- Steam Deck & Linux installation, artwork, controls, and troubleshooting: [`docs/STEAM_DECK.md`](STEAM_DECK.md)
- Standalone packaging architecture, build process, security & maintenance policy: [`docs/PACKAGING.md`](PACKAGING.md)
- Third-party runtime & audio license inventory: [`desktop/THIRD-PARTY-LICENSES.md`](../desktop/THIRD-PARTY-LICENSES.md)

## Known limitations

- **Linux x64 standalone only:** Windows and macOS standalone distributions are not built or advertised for v0.12.0; Windows and macOS players continue using the browser edition.
- **Manual Steam library artwork assignment:** Steam does not automatically import `.desktop` icons or library covers for Non-Steam games. Ready-to-use artwork and manual Desktop Mode instructions are included rather than fragile binary edits to Steam's `shortcuts.vdf`.
- **Manual updates:** No background automatic updater is included; upgrading uses `./install.sh` from a newly downloaded archive.
- **Ubuntu AppArmor restriction:** Ubuntu 24.04 LTS and later may set `kernel.apparmor_restrict_unprivileged_userns = 1`, which blocks the unprivileged user namespaces the Chromium sandbox needs. Mini Drifters then refuses to start rather than run unsandboxed, as it did on the project owner's stock Ubuntu 26.04.1 laptop. Use the browser edition there and do not pass `--no-sandbox`. Weakening system-wide security settings is not recommended.
- **No in-game Exit option:** Exit with Steam button → Exit Game in Gaming Mode, or Ctrl+Q / Alt+F4 in Desktop Mode. Planned for v0.13.0.
- **Dockyard chicane shortcut:** Remains an accepted TODO, unchanged from earlier releases.
- **Carry-forward browser & gameplay limitations:** All documented v0.11.0 gameplay, storage, and Dockyard chicane limitations remain unchanged (see [`CHANGELOG.md`](../CHANGELOG.md) and [`README.md`](../README.md)).
