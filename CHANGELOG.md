# Changelog

All notable changes to Mini Drifters are documented here.
Detailed release notes for each version also live in [`docs/`](docs/).

## [v0.13.0] — Controllers, Cameras and Steam Deck

### Player-facing changes

- Navigate with the left stick or D-pad. Prompts follow deliberate input as you switch between controller, keyboard and mouse.
- Standalone Title and Pause menus offer Exit Game with Cancel selected first. After a long interruption, release controls and resume deliberately. Existing Circuit Tour restart rules still apply.

- **Gameplay camera choice (Options › Camera & Display):** Classic (the v0.12.0 camera), Moderate (~15% closer), Close (~30% closer), Dynamic (closer when slow, wider at speed) and Look-Ahead (~22% closer, framing the direction of travel and the next bend). The camera never affects driving, timing, scoring, ghosts or records.
- **Presentation profile:** Automatic, Desktop or Handheld. Desktop defaults to Dynamic, Handheld to Look-Ahead. The standalone app recognises a Steam Deck from its hardware identity; browsers start from Desktop and Handheld is one choice away.
- **Controller presentation (Options › Controls & Interface):** Native Console (default: prompt bar, bold focus, start-line quick-control card), Adaptive Arcade (live prompts and coaching that fade as skills are learned) and Minimalist (compact prompts). Button mappings are unchanged in every style.
- **Controls reference** from Pause and Options, a confirmation before retiring a Circuit Tour (Native Console and Adaptive Arcade), and **Restore presentation defaults**, which resets only these settings.

### Saves and compatibility

- Two new local records: `mini-drifters-presentation-v1` (only written when a choice is made in Options) and `mini-drifters-guidance-v1` (bounded guidance progress). No existing save changes format. v0.12.0 ignores both records, so a downgrade keeps every save, and standalone save bundles stay importable by v0.12.0.

See the [release notes](docs/RELEASE-v0.13.0.md) for installation and upgrades.

## [v0.12.0] — Standalone Linux & Steam Deck Edition

### Player-facing changes

- **Standalone Linux x64 offline edition (`mini-drifters-v0.12.0-linux-x64.tar.gz`):** Self-contained portable Electron (`v45.6.1`) package running the exact canonical Mini Drifters gameplay files completely offline (including Steam Deck Airplane Mode), launching directly in Steam Gaming Mode as a native Linux Non-Steam Game with native built-in controller detection, automatic controller-only Web Audio unlock, suppressed browser shortcuts, and clean save flushing.
- **Dedicated application identity & Steam library artwork package:** Includes user-local desktop icons (`256×256`, `512×512`) and a ready-to-use `artwork/` bundle (`icon-256x256.png`, `cover-portrait-600x900.png`, `cover-landscape-920x430.png`, `hero-3840x1240.png`, `logo-1280x720.png`) matching Steam's official library dimensions with concise Desktop Mode assignment instructions.
- **Polished install, upgrade & save-preserving removal:** `./install.sh` installs or safely upgrades into `~/Applications/MiniDrifters` (or any custom path, including paths with spaces) while preserving `~/.config/mini-drifters` saves, Steam shortcut targets, controller layouts, and Steam artwork. `./uninstall.sh` removes app files, desktop entry, and icons while preserving saves by default (`--purge-saves` for explicit data removal). Directly compatible with DECK-R2 prototype saves, plus `--export-saves` / `--import-saves` CLI tools.
- **Documented Steam Deck compatibility:** Added [`docs/STEAM_DECK.md`](docs/STEAM_DECK.md) covering both the standalone edition and the verified Google Chrome Flatpak browser setup (`flatpak --user override --filesystem=/run/udev:ro com.google.Chrome` + **Gamepad with Joystick Trackpad**), without implying Valve Steam Deck Verified endorsement.
- **Unchanged gameplay & browser compatibility:** Zero gameplay forks; all four vehicles, Classic & Power handling, Sport Power Extended Recovery, all seven circuits, Circuit Tour, Gymkhana, Getaway, audio/radio, ghosts, physics, scoring, keyboard/controller mappings, and browser saves are preserved verbatim from v0.11.0.

### Internal engineering & packaging changes

- **Permanent `desktop/` packaging tree:** Promoted and hardened the accepted DECK-R2 Electron prototype into `desktop/` with zero npm runtime dependencies, pinned runtime metadata (`desktop/electron-runtime.json`), `web-contents-created` navigation/popup locks, `powerMonitor` suspend/resume hooks, `before-quit` storage flushing, archive extraction validation, and complete third-party notices (`desktop/THIRD-PARTY-LICENSES.md`).
- **Repeatable build & controlled CI workflow:** Added `desktop/scripts/build-linux-x64.mjs` (native Linux + Windows/WSL2), `desktop/scripts/verify-linux-package.sh`, `test/desktop-wrapper.test.mjs`, `test/standalone-electron-qualify.mjs`, `.github/workflows/standalone-linux.yml` (read-only qualification on pull requests and pushes) and `.github/workflows/stage-standalone-release.yml` (manual draft-release staging behind the protected `standalone-release-staging` environment), leaving `.github/workflows/ci.yml` Pages protections untouched.
- **Packaging documentation:** Added [`docs/PACKAGING.md`](docs/PACKAGING.md) documenting build commands, Electron security & EOL maintenance policy, and component reuse guidance.

### Known limitations (v0.12.0)

- **Linux x64 standalone only:** Windows and macOS standalone binaries are not developed or advertised; Windows and macOS users play via the browser edition.
- **Steam Deck / SteamOS is the primary supported standalone platform:** Other Linux x64 desktops depend on their security policy. Ubuntu 24.04 and later may restrict unprivileged user namespaces through AppArmor; where they do, the sandboxed app refuses to start, as it did on the project owner's stock Ubuntu 26.04.1 laptop. The sandbox is never disabled to work around it, weakening system-wide security settings is not recommended, and the browser edition remains available.
- **No in-game Exit option:** Use Steam button → Exit Game (Gaming Mode) or Ctrl+Q / Alt+F4 (Desktop Mode). Planned for v0.13.0.
- **Manual Steam library artwork assignment & manual updates:** Steam does not automatically load `.desktop` icons or library covers for Non-Steam games; manual Desktop Mode assignment is documented rather than fragile `shortcuts.vdf` manipulation. No background auto-updater is included.
- **Carry-forward limits:** All v0.11.0 browser storage, calibration, and Dockyard chicane limitations remain unchanged.

See [`docs/RELEASE-v0.12.0.md`](docs/RELEASE-v0.12.0.md) for complete release notes.

---

## [v0.11.0] — Four Drift Cars. Zero Good Ideas.

### Player-facing changes

- **Four playable vehicles:** Drive **Muscle** (heavy V8 torque baseline), **Roadster** (featherweight open-top grip and momentum), **Street** (nimble twin-cam hatch built for snappy flicks), and **Sport** (turbocharged coupe with boost surge and deep drift angles) — **eight distinct vehicle and handling combinations** across Classic and Power.
- **Production Garage:** Press **V** (or click **Garage** / any vehicle pill) from the title screen, Tracks, Circuit Tour, Gymkhana, or Getaway to inspect silhouettes, ratings, and specs, switch cars, and toggle Classic/Power handling. Your vehicle choice is saved in your browser, and the title screen showcases your active car live.
- **Distinct vehicle driving feel and engine audio:** Each car has its own physics, dimensions, weight transfer, and custom silhouette. Muscle keeps its recorded Coyote V8 audio; Roadster, Street, and Sport each feature a distinct synthesized engine profile (7,700 RPM NA I4, 8,400 RPM 16V ITB, and 7,400 RPM Turbo I4 with boost/blow-off cues).
- **Extended Recovery for Sport Power:** Sport in Power handling includes tuned tight-corner spinout recovery, helping catch deep countersteered slides while genuine spins and handbrake holds remain penalized.
- **Multi-vehicle Circuit Tour:** All four vehicles are unlocked for Sprint and Grand championships with vehicle-calibrated rival scores, independent saved championships per car, and an *Other active Tours* summary when multiple cars have Tours in progress.
- **Vehicle-calibrated Gymkhana medals and Getaway pursuits:** All four Gymkhana challenges and Getaway *Get the Footage* Showmanship targets scale to each car's driving envelope. Getaway cruiser pursuit caps adjust cleanly for Roadster and Street with constant mechanical limits (no rubber-banding), while Muscle and Sport keep the original pursuit tuning.
- **Independent vehicle records and reference ghosts:** Every car keeps its own circuit personal bests, saved reference ghosts (rendered in each car's silhouette), Gymkhana bests, Getaway Showmanship bests, Getaway Driver completion counts, and Circuit Tour saves. Existing Muscle records, ghosts, and championships from v0.10.0 and earlier are preserved untouched.

### Internal engineering & testing changes

- **Frozen Muscle baseline and deterministic parity:** Preserved v0.10.0 Muscle physics, tuning, scoring, medals, Tour PAR, Getaway pursuit, and save schemas bit-for-bit (`102 / 102` deterministic parity checks and `5 / 5` ghost compatibility hashes unchanged).
- **Downgrade-safe persistence architecture:** Muscle continues using its original v0.10.0 storage keys (`mini-drifters-tour-v1`, `mini-drifters-records-v3`, `mini-drifters-ghosts-v1`, `mini-drifters-gymkhana-v1`, `mini-drifters-getaway-v1`, `mini-drifters-getaway-driver-v1`). Non-Muscle vehicles use separate per-vehicle keys for reference ghosts and Circuit Tour plus dedicated non-Muscle storage keys for records, Gymkhana, Getaway, and Driver counts.
- **Hardened qualification and regression coverage:** Added five v0.11.0 cross-browser suites (`33` total browser suites in Chromium and Firefox), cryptographic provenance enforcement for bundled portable v0.10.0 downgrade fixtures (resolving R4-V F-1), and Tour save-safety regression tests covering stale snapshot rejection and Muscle-key envelope integrity (resolving R4-V F-5).

### Known limitations (v0.11.0)

- **Browser storage boundaries:** Records, ghosts, and Tours stay local to this browser with no cloud sync. `localStorage` lacks cross-process atomic compare-and-swap for simultaneous same-millisecond writes to the same key; guard checks protect sequential multi-tab conflicts and stale snapshots but cannot eliminate every possible storage failure or same-instant race.
- **Shared non-Muscle record keys:** Roadster, Street, and Sport share storage keys for circuit records, Gymkhana, Getaway Showmanship, and Getaway Driver counts (isolated from Muscle; Circuit Tour and reference ghosts use separate per-vehicle keys).
- **Ghost storage quota:** Populating all 56 reference ghost slots with maximum-length (5-minute) laps can exceed a typical 5 MiB browser quota; quota exhaustion fails safely without evicting or corrupting other records.
- **Roadster One Drift Classic scripted weave (R4-V F-3):** A scripted straight-line weave driver scores `486` against the `475` Gold threshold in Roadster · One Drift · Classic (all 15 other drift slots remain Silver or below). Accepted for local-only v0.11.0 and deferred for review before any competitive leaderboards.
- **Tour calibration versioning (R4-V F-4):** Tour bests (`tour-1`) do not tag `VEHICLE_PAR` revisions; any future calibration retune requires a versioning review first.
- **Unchanged carry-forward limits:** Desktop browsers only (keyboard or standard-mapped controller, no touch controls); Try It lesson runs Muscle + Classic only; Tour history is stored but not yet displayed in-game; Dockyard's concrete chicane shortcut remains an accepted TODO.

See [`docs/RELEASE-v0.11.0.md`](docs/RELEASE-v0.11.0.md) for complete release notes and compatibility details.

---

## Earlier Releases

- **[v0.10.0](docs/RELEASE-v0.10.0.md)** — Reliability and cleanup: dependable Circuit Tour saves, impact and result feedback timing, paused and reduced-motion presentation, clearer Tour menus, and `npm run test:qualify`.
- **[v0.9.0](docs/RELEASE-v0.9.0.md)** — Four new circuits (Runway 27, Redline Mesa, Headland Run, Nightshift Viaduct), redesigned Tracks sheet, and Circuit Tour with five rivals, Joker, and double-points final.
- **[v0.8.0](docs/RELEASE-v0.8.0.md)** — Getaway Driver stealth-and-pursuit mission, dusk city/pursuit and track polish, offline BUSTED announcer voice, cookie-free Umami analytics, and risk-based parallel CI.
- **[v0.7.0](docs/RELEASE-v0.7.0.md)** — Gymkhana medals, saved reference ghosts, Getaway: Get the Footage, and reorganized title menus.
- **[v0.6.0](docs/RELEASE-v0.6.0.md)** — Functional solid scenery environments on Original, Switchback, and Dockyard.
- **[v0.5.0](docs/ROADMAP.md#prototype-05-dockyard-and-slalom-sprint-complete)** — Dockyard circuit, Slalom Sprint, and Power wheelspin smoke/rubber/audio feedback.
- **[v0.4.0](docs/ROADMAP.md#prototype-04-gymkhana-complete)** — Gymkhana mode (Precision 180, Linked Drift, One Drift).
- **[v0.3.0](docs/ROADMAP.md#prototype-03-competition-and-replayability-complete)** — Classic and Power handling modes, practice pad, and low-speed scoring fade.
- **[v0.2.0](docs/ROADMAP.md#prototype-02-more-ways-to-drift-complete)** — Switchback circuit, standard-mapped controller support, and local personal bests.
- **[v0.1.0](docs/ROADMAP.md#prototype-01-driving-feel-complete)** — First release: handbrake drifting, combos, Original circuit, previous-lap ghost, audio, radio, and driving lesson.
