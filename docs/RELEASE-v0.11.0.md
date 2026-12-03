# Mini Drifters v0.11.0 — Four Drift Cars. Zero Good Ideas.

Version 0.11.0 expands Mini Drifters from a single muscle car into a four-car garage—**Muscle**, **Roadster**, **Street**, and **Sport**—with eight distinct vehicle and handling combinations playable across all seven circuits, Gymkhana, Getaway, and Circuit Tour, while preserving the v0.10.0 Muscle driving feel, records, ghosts, and championships intact.

## Player-facing highlights

- **Four playable vehicles, eight vehicle × handling combinations:**
  - **Muscle** (`V8 · BASELINE`): Heavy V8 torque, long wheelbase, strong straights, and wide torque-driven slides. Preserves the exact v0.10.0 driving model and recorded Coyote V8 engine sound.
  - **Roadster** (`OPEN-TOP · GRIP`): Featherweight open-top convertible with high mechanical grip, tight turning, smooth recovery, and a high-revving 7,700 RPM naturally aspirated I4 voice.
  - **Street** (`HATCH · DRIFT`): Compact twin-cam JDM liftback tuned for snappy Scandinavian-flick transitions, wide lock, and an 8,400 RPM 16V ITB engine voice.
  - **Sport** (`COUPE · TURBO`): Turbocharged sports coupe with boost surge, deep drift angles, throttle bite, and a 7,400 RPM Turbo I4 voice with boost and blow-off cues.
- **Production Garage (`V`):** Open **Garage** from the title screen or press **V** (or click any vehicle pill) from Tracks, Circuit Tour, Gymkhana, or Getaway to browse live vehicle silhouettes, ratings, specs, and handling notes. Your active car is saved in your browser and appears live on the title screen.
- **Extended Recovery on Sport Power:** Sport in Power handling uses tuned tight-corner spinout recovery, allowing deep countersteered slides to be caught cleanly while genuine spinouts and handbrake holds still lose the combo.
- **Multi-vehicle Circuit Tour:** All four vehicles are playable in Sprint and Grand championships across Club, National, and Pro fields. Each car has its own calibrated rival targets, keeps its own independent championship save and bests, and displays *Other active Tours* when additional vehicles have Tours in progress.
- **Vehicle-specific Gymkhana medals:** Precision 180, Linked Drift, One Drift, and Slalom Sprint derive Bronze, Silver, and Gold medals against vehicle-calibrated targets while keeping Muscle's accepted v0.7.0–v0.10.0 targets unchanged.
- **Calibrated Getaway pursuits and Showmanship:** *Get the Footage* (Downtown and Industrial) adjusts cruiser pursuit caps mechanically for Roadster and Street (constant limits, no rubber-banding) and uses vehicle-calibrated Showmanship targets whose Silver thresholds always exceed the maximum smash-only bonus. *Getaway Driver* tracks stealth outcomes per vehicle and handling mode.
- **Independent records and reference ghosts:** Each vehicle keeps its own circuit records, saved reference ghosts (drawn in that vehicle's own silhouette), Gymkhana bests, Getaway Showmanship bests, Getaway Driver completion counts, and Circuit Tour progress. Existing Muscle records, ghosts, and Tours carry forward unchanged.
- **Driving lesson boundary:** **How to Play → Try It** continues to teach drifting on Original in Muscle + Classic without changing your selected Garage car.

## Internal engineering & qualification changes

- **Frozen Muscle baseline:** All v0.10.0 Muscle physics, tuning, scoring, medals, Tour PAR, Getaway pursuit, and storage formats are preserved without migration (`102 / 102` deterministic parity checks and `5 / 5` ghost compatibility hashes unchanged).
- **Downgrade-safe persistence layout:** Muscle keeps its exact v0.10.0 keys (`mini-drifters-tour-v1`, `mini-drifters-records-v3`, `mini-drifters-ghosts-v1`, `mini-drifters-gymkhana-v1`, `mini-drifters-getaway-v1`, `mini-drifters-getaway-driver-v1`). Non-Muscle cars store reference ghosts and Circuit Tours in per-vehicle keys (`mini-drifters-ghosts-{roadster,street,sport}-v1`, `mini-drifters-tour-{roadster,street,sport}-v1`), circuit/Gymkhana/Getaway/Driver records in dedicated non-Muscle keys (`mini-drifters-vehicle-*-v1`), and Garage preference in `mini-drifters-vehicle`.
- **Portable legacy fixture provenance (R4-V F-1):** Bundled v0.10.0 downgrade test modules in `test/support/v010/` are now verified cryptographically against pinned baseline hashes for commit `9cfffde`, exact directory inventory, `MANIFEST.json`, and historical Git objects whenever available, with negative tamper-detection tests and commit-pinned optional live-checkout cross-checks.
- **Save-safety regression coverage (R4-V F-5):** Permanent unit tests cover stale snapshot rejection inside `tour-store.js` (even when `sameTour` remains true) and reject smuggled non-Muscle top-level `vehicleId` stamps on the Muscle Tour key while verifying exact v0.10.0 write shape.
- **Expanded qualification suite:** Five new v0.11.0 cross-browser suites (`test:vehicles-r2b:browser`, `test:garage-r2c:browser`, `test:persistence-r3:browser`, `test:vehicle-identity-r3a:browser`, `test:gameplay-r4:browser`) bring the registered matrix to **33 browser suites** across Chromium and Firefox.

## Compatibility

- **Zero-migration Muscle continuity:** All v0.10.0 (and earlier) Muscle circuit records, legacy `scoring-1` records, reference ghosts (`GHOST_COMPATIBILITY = 1`), Gymkhana bests, Getaway bests, Getaway Driver counts, and active/completed Muscle Circuit Tours load directly with zero writes on load.
- **Downgrade safety to v0.10.0:** Non-Muscle Circuit Tours, records, and ghosts never write into Muscle's v0.10.0 keys. Independently verified with the complete published v0.10.0 application sharing browser `localStorage` in Chromium and Firefox (R4-V S1): v0.10.0 continues, completes, and rematches Muscle Tours cleanly while leaving non-Muscle saves byte-identical for v0.11.0 on re-upgrade.
- **Analytics contract:** Unchanged (`md_` privacy-respecting Umami events on the published host only, `?analytics=off` opt-out, zero scores/saves/identifiers sent).
- **Audio assets:** No new external audio downloads; Muscle keeps the authorized Coyote V8 loops, tire foley, and BUSTED voice; Roadster, Street, and Sport synthesize their engine voices locally via Web Audio.

## Known limitations

- **Local browser storage & concurrency:** Saves live only in this browser's `localStorage` with no sync or in-game reset. Because `localStorage` provides no cross-process atomic compare-and-swap, simultaneous same-millisecond writes targeting the exact same key remain a browser platform limitation; sequential multi-tab conflicts and stale snapshots are guarded and refused, not every possible storage failure or concurrency race is eliminated.
- **Shared non-Muscle record keys:** Roadster, Street, and Sport share `mini-drifters-vehicle-records-v1`, `mini-drifters-vehicle-gymkhana-v1`, `mini-drifters-vehicle-getaway-v1`, and `mini-drifters-vehicle-driver-v1` (corruption in one non-Muscle key stays isolated from Muscle keys, and Circuit Tour / reference ghosts are isolated per vehicle).
- **Worst-case reference ghost quota:** Populating all 56 vehicle × circuit × handling reference ghost slots with maximum-length (5-minute) laps can exceed a typical 5 MiB browser quota; quota failures are handled safely (`write failed`) without evicting or corrupting other records.
- **Roadster One Drift Classic scripted weave (R4-V F-3):** A scripted straight-line weave driver scores `486` against the `475` Gold threshold in Roadster · One Drift · Classic (all 15 other Gymkhana drift slots keep every scripted exploit at Silver or below). Accepted for local-only v0.11.0 rather than raising the Gold target solely to block a scripted weave; tracked for reconsideration before any competitive online leaderboards or score-sharing features.
- **Tour calibration versioning (R4-V F-4):** `TOUR_RULES_ID` remains `'tour-1'`; Tour bests do not record which `VEHICLE_PAR` revision produced them. No retuning is included in v0.11.0, and any future championship target change requires a compatibility/versioning review first.
- **Calibration methodology disclosure (R4-V F-2):** Muscle `PAR` uses the original plain v0.9.0 scripted tiers (`14 / 14` reproduced). Non-Muscle `VEHICLE_PAR` uses vehicle-adapted cornering/tap parameters (lifting Roadster medians by ~24.8% vs plain tiers); automated driver win rates cannot substitute for human feel, so Roadster Club Sprint is included in targeted R5A owner review.
- **Carry-forward limits:** Desktop browsers only (keyboard or standard-mapped controller, no touch controls); Tour history is retained in storage but not yet displayed in the UI; the Try It lesson always drives Muscle + Classic; Dockyard's concrete chicane shortcut remains an accepted `TODO`.

## Qualification

The R5A release candidate on `release/v0.11.0` is locally qualified on Windows in both Chromium and Firefox (`npm run test:qualify` covering the full unit suite and all 33 browser suites, plus deterministic parity, ghost compatibility, F-1/F-5 mutation verification, and GitHub Pages publishing verification). Hosted Ubuntu CI qualification (`ubuntu-latest`) and live GitHub Pages verification occur during R5B publication upon explicit owner authorization. See [`research/v0.11.0-r5a-release/REPORT.md`](../research/v0.11.0-r5a-release/REPORT.md) for the complete local qualification ledger.
