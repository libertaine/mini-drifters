# Roadmap

Everything beyond Prototype 0.1 is provisional and may change as playtesting continues.

## Prototype 0.1: Driving Feel (complete)

Released as [v0.1.0](https://github.com/libertaine/mini-drifters/releases/tag/v0.1.0):

- Arcade driving physics.
- Handbrake drifting.
- Three-lap circuit.
- Drift scoring and combos.
- Basic timing and results.

Also built during Prototype 0.1:

- A previous-lap ghost.
- Recorded engine audio and tire effects.
- A three-station radio, with provisional music.
- A redesigned title screen and menus.
- An optional interactive driving lesson.

## Prototype 0.2: More Ways to Drift (complete)

Released as [v0.2.0](https://github.com/libertaine/mini-drifters/releases/tag/v0.2.0):

- Switchback, a second handcrafted track, chosen on the title screen: see
  [the Switchback notes](SWITCHBACK.md).
- Analog controller support for standard-mapped controllers: see
  [the controller notes](CONTROLLERS.md). Physical disconnect/reconnect coverage
  was not exhaustive.
- Per-track local personal bests: highest score, fastest valid lap and best combo,
  stored in the browser. See [the records notes](RECORDS.md).
- Scoring fixes: cutting back across the infield no longer earns new ground, and
  points banked on a voided lap don't count towards the score or records.

## Possible track variety work

Candidate work:

- More handcrafted tracks.
- Procedurally generated tracks.
- Reproducible track seeds.
- Different corner combinations.
- Track validation and playability testing.

Procedural generation is still only a possibility.

## Prototype 0.3: Competition and Replayability (complete)

Released as [v0.3.0](https://github.com/libertaine/mini-drifters/releases/tag/v0.3.0):

- Classic handling and Power handling, with the last choice remembered.
- An unscored practice pad for either handling mode.
- A low-speed scoring fade: slow slides keep their combos but pay less.
- Personal bests separated by track, handling and scoring version. Earlier scores
  and combos remain as legacy records, and fastest laps carry forward.
- Handling-specific ghosts, with the driving lesson kept on Classic.

## Prototype 0.4: Gymkhana (complete)

Released as [v0.4.0](https://github.com/libertaine/mini-drifters/releases/tag/v0.4.0):

- Precision 180: a timed gate, turn-zone and return challenge, with cone penalties.
- Linked Drift: six gates scored with the existing drift and combo rules.
- One Drift: the harder single-combo variant on the Linked Drift course.
- Classic and Power handling, with separate challenge records by handling and rules version.
- Title-screen selection, instructions, results, retry, pause and controller navigation.

See [the Gymkhana notes](GYMKHANA.md). Owner acceptance passed on November 14, 2026.
Existing circuit gameplay and records are preserved. Gymkhana records remain local to
the browser/device; there is no online leaderboard or medal system. Medal thresholds
and additional courses remain outside this release.

## Prototype 0.5: Dockyard and Slalom Sprint (complete)

Version 0.5.0 contains:

- Dockyard, a third handcrafted circuit: a right-hander that tightens, a quick chicane and
  one long bend back onto the quay. See [the Dockyard notes](DOCKYARD.md).
- Dockyard's own scenery: a concrete apron, warehouses, containers, barriers and loading
  stripes, with four corner boards. All of it is decorative, with no collision.
- Slalom Sprint, a fourth Gymkhana challenge: seven cones on alternating sides, timed, with
  cone penalties.
- Wheelspin feedback in Power: smoke, rubber marks and an engine flare driven by the
  physics' own wheelspin. See [the wheelspin notes](WHEELSPIN.md).

Owner acceptance passed for Dockyard, Slalom Sprint and the wheelspin feedback on
November 15, 2026, and for the scenery on November 16, 2026. Physics, tuning, handling and
scoring are unchanged from v0.4.0. Records, ghosts and saved settings work as before, and
Dockyard and Slalom Sprint records sit beside the existing ones in the same storage.
Medal thresholds and online leaderboards remain outside this version.

## Prototype 0.6: Functional environments (complete)

Version 0.6.0 adds solid environmental scenery to all three circuits: a club-racing setting for Original, a wooded hillside for Switchback, and paved concrete recovery ground at Dockyard. The existing track layouts and Classic/Power handling remain. Record identities are retained. Dockyard's chicane shortcut remains an explicitly accepted TODO. See [the release notes](RELEASE-v0.6.0.md).

## Prototype 0.7: Medals, reference ghosts and Getaway (complete)

Version 0.7.0 contains:

- Bronze, Silver and Gold medals for all four Gymkhana challenges, separately for each handling mode, worked out from the saved personal bests. See [the Gymkhana notes](GYMKHANA.md#medals).
- A saved reference ghost: the fastest recorded flying lap for each circuit and handling mode, kept between visits. **Options → Ghost** chooses Previous Lap, Saved Reference or Off. See [the ghost notes](GHOST.md#the-saved-reference).
- Getaway: **Get the Footage** in Downtown and Industrial. Film four cameras, escape one pursuing cruiser and score Showmanship, with a saved best and medal for each environment and handling mode. See [the Getaway notes](GETAWAY.md).
- A title menu reorganized into Tracks, Gymkhana and Getaway.

Physics, handling and scoring are unchanged from v0.6.0. Existing circuit and Gymkhana records keep their formats and identities. See [the release notes](RELEASE-v0.7.0.md).

## Prototype 0.8: Getaway Driver and Polish (complete)

Released as [v0.8.0](https://github.com/libertaine/mini-drifters/releases/tag/v0.8.0):

- **Getaway Driver** in Downtown: stealth-and-pursuit safehouse run with ATTENTION, cruising/investigating/pursuing police, losing-them escape mechanic, three outcome classifications (Ghost run, Low profile, Lost them) and local completion counts by handling mode. See [the Getaway Driver notes](GETAWAY-DRIVER.md).
- **Urban city, pursuit and audio polish**: dusk street atmosphere, realistic patrol interceptors, pursuit telemetry/vignette, procedural sirens/impacts/cues, decluttered HUD, tiered results styling, and an offline retro-arcade **"BUSTED!"** announcer voice (Kokoro-82M, Apache License 2.0) with siren ducking.
- **Tracks, Practice Pad and Gymkhana polish**: circuit-themed start/finish gantries with live race-light pods, corner rubber grooves, upgraded trackside scenery and ambient life, Dockyard weathered concrete apron and harbor seawall, `SKIDPAD 01` Practice Pad airfield with painted drill zones and minimap, 3D Gymkhana cones/corridors/apex curbs/weave guidance, SVG circuit previews, balanced 2×2 Gymkhana picker, combo heat and medal stripes, apex curb rumble and milestone/medal audio cues.
- **Privacy-respecting Umami analytics** (`md_` event contract with `?analytics=off` opt-out and local/automation/DNT gating) and a **tutorial stationary-steering reminder**. See [the analytics notes](ANALYTICS.md).
- **Risk-based parallel CI** running unit tests plus 26 Chromium and Firefox browser suites across four balanced groups. See [the CI testing notes](CI-TESTING.md).

Physics, handling, scoring, medal thresholds, ghost compatibility and existing record formats are unchanged from v0.7.0. Dockyard's chicane shortcut remains an accepted TODO. See [the release notes](RELEASE-v0.8.0.md).

## Prototype 0.9: Seven circuits and Circuit Tour (complete)

Released as [v0.9.0](https://github.com/libertaine/mini-drifters/releases/tag/v0.9.0):

- **Four more racing circuits**, for seven in all: **Runway 27** (abandoned airfield), **Redline Mesa** (desert proving ground), **Headland Run** (seaside cliff) and **Nightshift Viaduct** (midnight expressway). Each is a three-lap circuit in Classic and Power, with its own records and saved reference ghosts. See [the v0.9.0 circuit notes](CIRCUITS-v0.9.0.md).
- **A redesigned Tracks sheet**: a grid of seven circuit cards with silhouettes and settings, above a panel for the selected circuit's description, personal bests and the Practice Pad.
- **Circuit Tour**: a championship against five fictional rivals who post their scores first. Sprint (4 circuits) or Grand (7), Club, National or Pro fields, 10-7-5-3-2-1 points, a double-points final, one Joker per Tour, Tour-wide restarts, save and resume, Rematch and New Tour. See [Circuit Tour](CIRCUIT-TOUR.md).
- **Expanded ghost storage**: the reference-ghost store's cap was raised to fit all fourteen circuit and handling slots.
- **Hardened local test servers**: browser and publishing tests start the local server on a free port and check that it really is the game.
- Presentation, documentation and qualification work: the Joker's explanation, the Tour's browser and analytics checks, and the CI classifier registration of both new suites.

Physics, handling, drift scoring, record formats, ghost compatibility and the analytics contract are unchanged from v0.8.0. Dockyard's chicane shortcut remains an accepted TODO. See [the release notes](RELEASE-v0.9.0.md).

## Prototype 0.10: Reliability and cleanup (complete)

Released as [v0.10.0](https://github.com/libertaine/mini-drifters/releases/tag/v0.10.0), after an architectural and reliability review of v0.9.0:

- **Circuit Tour persistence and recovery**: progress kept in the window can be saved again after a failed write, stale tabs can't overwrite or retire a newer Tour, and authorized recovery keeps readable history and bests. See [Circuit Tour](CIRCUIT-TOUR.md).
- **Collision feedback** that survives grouped simulation steps and redraws, including hits just before the result.
- **Outcome audio** that waits briefly, up to one second, while the sound device wakes or sleeps, and never replays after mute or restart.
- **Presentation corrections**: Getaway's guide and minimap hold still while paused and on the result screen, reduced motion is followed live and honoured in the cities, Continue names the Tour's settings, and failed retirements explain why.
- **Qualification and CI**: the supported `npm run test:qualify` command, stricter result verification, and Pages fixtures and test selection that match the deployed files. See [the CI testing notes](CI-TESTING.md).

Physics, handling, drift scoring, record formats, Tour rules, ghost compatibility and the analytics contract are unchanged from v0.9.0. Dockyard's chicane shortcut remains an accepted TODO. Coordinator extraction and the other deferred review findings are not part of v0.10.0. See [the release notes](RELEASE-v0.10.0.md).

## Prototype 0.11: Four Drift Cars (complete)

Prepared as `v0.11.0` (*Four Drift Cars. Zero Good Ideas.*) across accepted development and independent verification phases:

- **R0 — Roadster feasibility (accepted):** Proved distinct lightweight grip-focused vehicle physics alongside Muscle.
- **R1 — Four-vehicle lineup (accepted):** Finalized frozen physics, dimensions, rendering silhouettes, and synthesized engine audio profiles for **Roadster**, **Street**, and **Sport** alongside bit-for-bit preserved **Muscle**.
- **R2A — Sport Power recovery refinement (accepted):** Added S2 **Extended Recovery** spinout policy scoped strictly to Sport + Power.
- **R2B — Production vehicle architecture (accepted):** Integrated the four-vehicle registry (`src/vehicles.js`), vehicle physics (`src/vehicle-physics.js`), S2 policy (`src/spinout-policy.js`), vehicle rendering (`src/vehicle-render.js`), and multi-vehicle audio (`src/vehicle-audio.js`) with `102 / 102` deterministic parity and `5 / 5` unchanged ghost compatibility hashes.
- **R2C — Production Garage integration (accepted):** Added production Garage UI (`src/garage-ui.js`), persistent vehicle selection (`mini-drifters-vehicle`), dynamic title-screen car showcase, and `V` shortcut / clickable vehicle pills across menus.
- **R3 / R3A & R3-V — Vehicle-aware persistence and verification (accepted; R3-V: PASS WITH DOCUMENTED LIMITATIONS):** Partitioned circuit records, reference ghosts (per-vehicle keys and silhouettes), Gymkhana bests, Getaway Showmanship bests, and Getaway Driver counts while keeping all v0.10.0 Muscle keys byte-for-byte compatible.
- **R4 & R4-V — Multi-vehicle gameplay integration and calibration (owner accepted 10/10, Tour entertainment 5/5; R4-V: PASS WITH DOCUMENTED LIMITATIONS):** Unlocked Circuit Tour for all four vehicles with downgrade-safe per-vehicle Tour keys (`mini-drifters-tour-{roadster,street,sport}-v1`), calibrated `VEHICLE_PAR`, Gymkhana `VEHICLE_MEDAL_TARGETS`, and Getaway `VEHICLE_PURSUER_OVERRIDES` / `VEHICLE_URBAN_TARGETS`.
- **R5A — Release preparation and final local qualification:** Resolved R4-V findings **F-1** (cryptographic provenance verification for `test/support/v010/` and commit-pinned live checkout cross-checks) and **F-5** (Tour save-safety regression tests for stale snapshots and Muscle-key envelope shape), corrected calibration documentation (**F-2**), documented accepted limitations (**F-3**, **F-4**), refreshed release notes/README/media, and locally qualified all 33 browser suites and the full unit suite on Windows Chromium and Firefox.

See [the v0.11.0 release notes](RELEASE-v0.11.0.md) and [`research/v0.11.0-r5a-release/REPORT.md`](../research/v0.11.0-r5a-release/REPORT.md).

## Prototype 0.12: Standalone Linux & Steam Deck Edition (complete)

Version 0.12.0 adds the first installable, offline edition: a self-contained Linux x64 package (Electron 45.6.1) that runs on Steam Deck in Desktop Mode and Gaming Mode as a manually added non-Steam game, with native controller support, separate save storage, safe install, upgrade and removal, and supplied Steam library artwork. Gameplay uses the same 81 published files as the browser edition. Steam Deck / SteamOS is the primary supported standalone platform; Ubuntu 24.04 and later may block the sandboxed app through AppArmor, as on the project owner's stock Ubuntu 26.04.1 laptop. See [the release notes](RELEASE-v0.12.0.md) and [STEAM_DECK](STEAM_DECK.md).

## Current known limitations (v0.11.0)

These limitations are present in v0.11.0 and explicitly documented rather than resolved in this release:

- **Shared non-Muscle save keys (from R3 / R3-V):** Roadster, Street, and Sport share `mini-drifters-vehicle-records-v1`, `mini-drifters-vehicle-gymkhana-v1`, `mini-drifters-vehicle-getaway-v1`, and `mini-drifters-vehicle-driver-v1`. Corruption in one shared non-Muscle key affects only those three vehicles for that domain and stays isolated from Muscle; Circuit Tour and reference ghosts use separate per-vehicle keys.
- **Simultaneous same-key write limitations:** Browser `localStorage` has no cross-process atomic compare-and-swap; simultaneous same-millisecond writes targeting the exact same key remain a platform limitation (sequential multi-tab conflicts and stale snapshots are guarded).
- **Worst-case reference ghost storage quota:** Populating all 56 vehicle × circuit × handling reference ghost slots with maximum-length (5-minute) laps (~9.77 MiB) exceeds a typical 5 MiB browser quota; quota failures are handled safely without eviction or corruption.
- **Roadster One Drift Classic scripted weave (R4-V F-3):** Scripted `exploit-weave` scores `486` against the `475` Gold target in Roadster · One Drift · Classic (the sole exception across all 16 Gymkhana drift slots). Accepted for local-only v0.11.0; not resolved.
- **Tour calibration versioning (R4-V F-4):** `TOUR_RULES_ID` stays `'tour-1'` and Tour bests do not record which `VEHICLE_PAR` revision produced them.
- **Dockyard chicane shortcut:** Remains an accepted `TODO` (`test/environment.test.mjs`).
- **Desktop browsers only & local-only storage:** No touch controls, no cloud sync, no in-game Tour history viewer, and Try It lesson remains Muscle + Classic only.

## Deferred engineering backlog

Carried-forward items deliberately deferred out of v0.11.0 (not reopened during release preparation):

1. **Competitive score-sharing / Roadster One Drift Classic review (R4-V F-3):** Re-evaluate Roadster · One Drift · Classic Gold (`475`) and straight-line weave scoring before introducing any competitive online leaderboards or score-sharing features.
2. **Tour calibration versioning review (R4-V F-4):** Before changing any `VEHICLE_PAR` target in a future release, perform a compatibility and record-versioning review to decide how bests from older vs newer calibration tables should be partitioned (leaving Muscle's `tour-1` intact).
3. **Shared non-Muscle save-key corruption isolation (R3-V):** Consider per-vehicle key splitting for non-Muscle records/Gymkhana/Getaway/Driver only if a future persistence revision warrants a schema update.
4. **Simultaneous same-key write coordination & ghost storage budgeting (R3-V):** Evaluate optional storage compression or IndexedDB migration if ghost quotas or multi-tab workloads expand.
5. **Dockyard chicane shortcut (`test/environment.test.mjs` TODO):** Decide whether to add physical curbing/checkpoint enforcement without invalidating v0.6.0–v0.11.0 lap records.
6. **Prior architectural findings (from v0.10.0 review & R4-V nits):** Coordinator extraction out of `src/main.js`, optional `storage` event listener for live cross-tab *Other active Tours* refresh (R4-V N-5), preserving `tourNotice` across vehicle switches (N-4), and `Object.hasOwn` defensive guards in `getaway-urban.js` / `getaway-driver.js` (N-2).

## Future feature proposals (uncommitted)

- **v0.13.0 candidate — Controller Usability and Onboarding (recorded, not started):** context-sensitive controller button prompts, automatic keyboard/controller guidance switching, clearer menu selection highlighting, a controller layout reference screen, temporary driving control reminders, and a standalone Exit Game option with controller-accessible graceful shutdown, saves persisted on exit, and return to the Steam Gaming Mode library.
- **Linux packaging research (separate):** general-purpose Linux packaging and Flatpak research remain future considerations, separate from v0.13.0.
- **Gymkhana progression:** medal-based unlocks and harder challenge variants.
- **Tour history viewer:** surface stored Circuit Tour history entries in the UI.
- **Power-mode driving lesson:** optional throttle-drift tutorial alongside the Classic lesson.
- **Procedural / additional circuits:** candidate track variety work noted above.
