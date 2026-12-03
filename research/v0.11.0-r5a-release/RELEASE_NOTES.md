# Mini Drifters v0.11.0 — Release Notes Summary

**Suggested Release Title:** `Mini Drifters v0.11.0 — Four Drift Cars. Zero Good Ideas.`  
**Authoritative Repository Documents:**
- [`docs/RELEASE-v0.11.0.md`](../../docs/RELEASE-v0.11.0.md)
- [`CHANGELOG.md`](../../CHANGELOG.md)

---

## Player-Facing Release Notes (Ready for GitHub Release Body on R5B Authorization)

### Four Drift Cars. Zero Good Ideas.

Mini Drifters v0.11.0 expands the game from a single muscle car into a four-car garage—**Muscle**, **Roadster**, **Street**, and **Sport**—delivering eight distinct vehicle and handling combinations across all seven circuits, Gymkhana, Getaway, and Circuit Tour, while preserving your existing Muscle saves and classic driving feel intact.

#### What's New

- **Four playable vehicles (8 vehicle × handling combinations):**
  - **Muscle** (`V8 · BASELINE`): Heavy V8 torque, long wheelbase, strong straights, and wide torque-driven slides. Unchanged v0.10.0 baseline with recorded Coyote V8 audio.
  - **Roadster** (`OPEN-TOP · GRIP`): Featherweight open-top convertible with high mechanical grip, tight turning, smooth recovery, and a 7,700 RPM NA I4 voice.
  - **Street** (`HATCH · DRIFT`): Compact twin-cam liftback built for snappy flicks, wide lock, linked transitions, and an 8,400 RPM 16V ITB voice.
  - **Sport** (`COUPE · TURBO`): Turbocharged sports coupe with boost surge, deep drift angles, throttle bite, and a 7,400 RPM Turbo I4 voice with boost/blow-off cues.
- **Production Garage (`V`):** Browse live vehicle silhouettes, specs, ratings, and handling notes from the title screen or any mode sheet (`V` or clickable vehicle pill). Your vehicle selection persists locally and updates the live title-screen car.
- **Extended Recovery for Sport Power:** Sport in Power handling features tuned tight-corner spinout recovery to catch deep countersteered slides while genuine spins and handbrake holds remain penalized.
- **Multi-vehicle Circuit Tour:** All four vehicles are unlocked across Sprint and Grand Tours with vehicle-calibrated rival scores, independent saved championships per car, and an *Other active Tours* indicator.
- **Vehicle-calibrated Gymkhana medals & Getaway pursuits:** Precision 180, Linked Drift, One Drift, Slalom Sprint, and Getaway Showmanship targets scale cleanly to each vehicle. Getaway cruiser caps adjust mechanically for Roadster and Street (constant limits, no rubber-banding).
- **Independent vehicle records & reference ghosts:** Separate records and vehicle-silhouette reference ghosts per car and handling mode, while preserving all v0.10.0 and earlier Muscle records, ghosts, and championships without migration.

#### Engineering & Compatibility Highlights

- Bit-for-bit preserved v0.10.0 Muscle physics, tuning, scoring, medals, Tour PAR, Getaway pursuit, and save schemas (`102 / 102` deterministic parity; `5 / 5` ghost compatibility hashes unchanged).
- Downgrade-safe per-vehicle Circuit Tour (`mini-drifters-tour-{roadster,street,sport}-v1`) and reference ghost (`mini-drifters-ghosts-{roadster,street,sport}-v1`) namespaces leaving Muscle's v0.10.0 keys untouched.
- Expanded qualification suite (`33` cross-browser Chromium & Firefox suites + `1,130` passing unit tests), cryptographic v0.10.0 fixture provenance verification, and Tour save-safety regression tests.

#### Known Limitations

- Desktop browsers only (Chromium / Firefox, keyboard or standard-mapped controller; no touch controls).
- Saves live locally in `localStorage` with no cloud sync; `localStorage` lacks cross-process atomic CAS for simultaneous same-millisecond writes to the same key (sequential multi-tab conflicts and stale snapshots are guarded).
- Roadster, Street, and Sport share non-Muscle storage keys for circuit records, Gymkhana, Getaway Showmanship, and Getaway Driver counts (isolated from Muscle; Circuit Tour and reference ghosts use separate per-vehicle keys).
- Filling all 56 reference ghost slots with 5-minute laps can exceed a typical 5 MiB browser quota (handled safely without evicting or corrupting other saves).
- Roadster · One Drift · Classic allows a scripted straight-line weave (`486`) above Gold (`475`); accepted for local-only v0.11.0 and tracked for review before any competitive leaderboards.
- Tour bests (`tour-1`) do not tag calibration versions yet; any future calibration retune requires a versioning review first.
- Try It lesson drives Muscle + Classic only; Tour history is stored but not yet shown; Dockyard's concrete chicane shortcut remains an accepted TODO.
