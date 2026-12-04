# Changelog

All notable changes to Mini Drifters are documented here.
Detailed release notes for each version also live in [`docs/`](docs/).

## [v0.11.0] — Four Drift Cars. Zero Good Ideas. *(Release Candidate — Local Qualification)*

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
