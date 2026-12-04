# Mini Drifters v0.11.0 R3 — Independent Review Handoff Package

> **Important Independence Statement:**  
> Automated tests and authoring-agent self-checks verify functional behavior and regression locks, **not** independent code review or owner acceptance. This document provides a self-contained, reproducible audit package so an independent reviewer can verify every persistence, compatibility, migration-safety, capacity, and multi-tab claim directly against the exact candidate commit.

---

## 1. Exact Commit & Branch References

| Artifact / Baseline | Branch / Worktree | Exact Commit SHA |
|---|---|---|
| Published `v0.10.0` baseline | `main` (`D:\Projects\mini-drifters`) | `9cfffde2cd2ca83d263af9c537c381587aecebaf` |
| Accepted R1 / R2A lab reference | `research/v0.11.0-r2a-sport-recovery` (`D:\Projects\mini-drifters-v0.11-r0-roadster`) | `6ed0d83` |
| Accepted R2B closure | `feature/v0.11.0-r2b-vehicles` | `03031617b253bc76c7c39c13b5e634fba6d9e854` |
| Accepted R2C implementation | `feature/v0.11.0-r2c-garage` | `4417696eb8e6ac57736e3036d96aeafcd3423c0b` |
| R2C documentation baseline | `feature/v0.11.0-r2c-garage` | `0c50a8c061e4898a09e9ccfcfea9fd4d0756319a` |
| **R2C Closure commit (preserved)** | `feature/v0.11.0-r2c-garage` | `c12821fd65171661c5e980e1ff6654efea36b2ba` |
| **R3 Implementation Candidate** | `feature/v0.11.0-r3-persistence` (`D:\Projects\mini-drifters-v0.11-r2b-integration`) | **`acbb0cd7fc68f728041548eed95426a653d1f335`** |

Inspect exact implementation diff from R2C closure:
```bash
git diff c12821f..acbb0cd --stat
```

Verify zero frozen gameplay/physics/audio/balance modules were modified:
```bash
git diff c12821f..acbb0cd -- src/physics.js src/vehicle-physics.js src/vehicles.js src/spinout-policy.js src/scoring.js src/laps.js src/handling.js src/tuning.js src/track.js src/obstacles.js src/engine-audio.js src/coyote-audio.js src/radio.js src/vehicle-render.js src/gymkhana.js src/medals.js src/getaway.js src/getaway-driver.js
```
(Expected output: empty.)

---

## 2. Architecture Decision Summary & Before/After Storage Contract

Full contract details: [`STORAGE_INVENTORY.md`](STORAGE_INVENTORY.md) and [`PERSISTENCE_ARCHITECTURE.md`](PERSISTENCE_ARCHITECTURE.md).

### Why Approach A (Backward-Compatible Extension) Was Selected Over Approach B (Unified Migration)
1. **Zero destructive or eager migration risk:** All 12 `v0.10.0` storage keys remain byte-for-byte unchanged in schema, key name, and semantics. Zero startup writes; zero interrupted-migration failure states.
2. **100% bidirectional `v0.10.0` downgrade safety:** Returning to `v0.10.0` retains full read/write compatibility for every Muscle record, Muscle ghost, Gymkhana/Getaway medal, Getaway Driver count, and Circuit Tour save, while R3 non-Muscle keys sit silently untouched until re-upgrade.
3. **Capacity & multi-tab isolation:** Splitting reference ghosts into 4 per-vehicle keys (`14` slots each) keeps each key under `~0.4 MiB` realistic / `~2.44 MiB` worst-case, avoids rewriting all 4 cars on every PB, eliminates cross-vehicle write contention, and isolates `QuotaExceededError` or JSON corruption to the affected vehicle key.
4. **Strict `v0.10.0` test-contract preservation:** Lazy-loading non-Muscle keys ensures Muscle-only runs never touch new keys and leaves 100% of `v0.10.0` storage contract assertions intact.

### Before vs After Key Map

| Domain | `v0.10.0` Key (Preserved for Muscle) | New R3 Key(s) for `roadster`, `street`, `sport` | Schema / Version |
|---|---|---|---|
| Circuit Records | `mini-drifters-records-v3` (+ read-only `v2`/`v1`) | `mini-drifters-vehicle-records-v1` | Muscle `v3` / Vehicle `v1` |
| Saved Reference Ghosts | `mini-drifters-ghosts-v1` (`ENTRY_FORMAT 1`, `GHOST_COMPATIBILITY 1`) | `mini-drifters-ghosts-{roadster,street,sport}-v1` (`VEHICLE_ENTRY_FORMAT 2`, `VEHICLE_GHOST_COMPATIBILITY 1`) | Store `v1` per key |
| Gymkhana Records | `mini-drifters-gymkhana-v1` | `mini-drifters-vehicle-gymkhana-v1` | Muscle `v1` / Vehicle `v1` |
| Getaway Records | `mini-drifters-getaway-v1` | `mini-drifters-vehicle-getaway-v1` | Muscle `v1` / Vehicle `v1` |
| Getaway Driver Counts | `mini-drifters-getaway-driver-v1` | `mini-drifters-vehicle-getaway-driver-v1` | Muscle `v1` / Vehicle `v1` |
| Circuit Tour | `mini-drifters-tour-v1` (`version: 1`, `rules: 'tour-1'`) | Same key (prepared with `vehicleId` & 4-part `bestsKey`; entry remains Muscle-only until R4) | `v1` (`tour-1`) |
| Preferences | `mini-drifters-handling`, `-ghost-mode`, `-sound`, `-audio`, `-hint` | `mini-drifters-vehicle` (from R2C) | Plain strings / JSON |

---

## 3. Critical Code Areas for Focused Independent Review

1. **Identity & Validation Boundary (`src/session-config.js`):**
   - Review `resolveStorageReadVehicleId` vs `resolveEventWriteVehicleId` vs `matchesEventVehicleId`.
   - Confirm retired/unknown IDs (`'roadster-a'`, `'v1'`, `'__proto__'`, `''`, `null`) can **never** write to Muscle, while legacy omitted `vehicleId` on events matches Muscle sessions only (never non-Muscle).
2. **Record Stores (`src/records.js`, `src/gymkhana-records.js`, `src/getaway-records.js`, `src/getaway-driver-records.js`):**
   - Review lazy loading (`ensureVehiclesLoaded`), per-vehicle availability (`availableFor`, `readOnlyFor`), and the write-failure invariant in `refresh()` (a successful read must never clear a prior write failure; only a successful `setItem` clears it).
   - Review `serializeVehicle*` targeted leaf updates preserving unknown vehicles, tracks, modes, rules, and unknown fields.
3. **Partitioned Ghost Contract (`src/ghost.js`, `src/ghost-store.js`, `src/reference-ghost.js`, `src/render.js`, `test/support/ghost-compatibility.mjs`):**
   - Review `decodeEntry` check order: cross-vehicle `entry.vehicleId !== expectVehicle` check runs *before* `entry.format > expectFormat`, ensuring a misplaced v2 entry in Muscle's v1 slot is classified `'incompatible'` rather than `'newer'`.
   - Review `CHECKED_V2` checksum coverage (`vehicleId`, `spinoutPolicy`, `trackId`, `handlingId`, `track`, `rules`, `tickRate`, `sampleEvery`, `durationTicks`, `lapTime`, `kind`, `n`, `dx`, `dy`, `dh`).
   - Review `src/ghost.js` omitting `vehicleId` on Muscle's `game.ghost` and `recording` to preserve `v0.2.0` JSON hash identity while enforcing `(recording.vehicleId ?? 'muscle') === (ghost.vehicleId ?? 'muscle')`.
   - Review `src/render.js` (`ghostForFrame` + `drawGhost`) resolving `vehicleById(ghost.vehicleId) ?? game.vehicle`.
4. **Circuit Tour Identity & Purity (`src/tour.js`, `src/tour-store.js`, `src/main.js`):**
   - Review `createTour` strict `vehicleId` validation (`RangeError` on invalid ID), `tourVehicleId(t)` defaulting omitted legacy `vehicleId` to `'muscle'`, `sameAttempt` locking immutable `vehicleId`, `validBest` allowing 3-part Muscle or 4-part non-Muscle keys (rejecting duplicate 4-part `'...|muscle'`).
   - Review `src/main.js` (`beginTourRound`, `showTourIntro`) locking active Tour execution & PB display to `tourVehicleId(tour)` regardless of Garage selection.
   - Review module import purity preserved (`src/tour.js` imports only `./track.js`; `src/tour-store.js` imports only `./tour.js`).
5. **UI Presentation & Honest Uncalibrated-Medal Handling (`src/garage-ui.js`, `src/gymkhana-ui.js`, `src/getaway-driver-ui.js`, `src/main.js`):**
   - Confirm Muscle UI copy and medal display remain verbatim `v0.10.0`.
   - Confirm non-Muscle Gymkhana/Getaway UI saves and displays independent personal bests + `NEW BEST` without displaying misleading uncalibrated Muscle medals, and contains zero internal milestone jargon (`R2B`, `R3`, `R4`, `S2`).

---

## 4. Reproducible Verification Commands

All commands run from `D:\Projects\mini-drifters-v0.11-r2b-integration` (with Node.js v24+ on `PATH`):

```powershell
# 1. Targeted R3 persistence, ghost compatibility, multi-tab, failure-injection, and live v0.10.0 downgrade suite
node --test test/persistence-r3.test.mjs

# 2. Full unit regression suite (57 test files, 1,112 pass, 0 fail, 1 preserved Dockyard TODO)
npm test

# 3. Hash-pinned legacy Muscle & partitioned Vehicle ghost compatibility hashes
node test/support/ghost-compatibility.mjs

# 4. Empirical 56-slot realistic + 5-min worst-case ghost storage capacity & tight-quota isolation
node research/v0.11.0-r3-persistence/harness/measure-ghost-capacity.mjs

# 5. Regenerate golden v0.10.0 fixture from untouched published v0.10.0 checkout (9cfffde)
node research/v0.11.0-r3-persistence/harness/generate-v010-fixture.mjs

# 6. Full R2B deterministic parity harness (99 simulation runs + 3 audio profiles)
node research/v0.11.0-r2b-vehicles/harness/verify-parity.mjs
git checkout -- research/v0.11.0-r2b-vehicles/parity-results.json

# 7. Dedicated R3 browser suite (Chromium + Firefox)
node test/persistence-r3-browser.mjs D:\Projects\Steeped-in-Trouble\node_modules\playwright\index.mjs

# 8. Full qualification (unit + all 31 browser suites in Chromium & Firefox)
npm run test:qualify -- --concurrency 2 --playwright D:\Projects\Steeped-in-Trouble\node_modules\playwright\index.mjs --out tmp/review-verify
```

---

## 5. Known Limitations & Unresolved R4 Risks Explicitly Disclosed

1. **Circuit Tour `v0.10.0` Downgrade Boundary for R4:** In R3, Tour entry remains Muscle-only so `mini-drifters-tour-v1` only ever holds 3-part `bestsKey` entries and remains 100% downgrade-safe to `v0.10.0`. When R4 unlocks non-Muscle Tours, R4 **must** isolate non-Muscle Tours/bests into a sibling key (`mini-drifters-vehicle-tour-v1`) or bump `TOUR_STORE_VERSION`/`TOUR_RULES_ID`, because `v0.10.0`'s `validBest()` rejects 4-part keys in `mini-drifters-tour-v1` as `corrupt`. See [`R4_RECOMMENDATION.md`](R4_RECOMMENDATION.md).
2. **Non-Atomic `localStorage` Concurrent Micro-Window:** Browser `localStorage` has no cross-process atomic CAS. R3 mitigates this via per-vehicle ghost keys, Muscle/non-Muscle key separation, read-before-write targeted leaf merges, and Tour snapshot+attempt+revision checks, but simultaneous millisecond writes to the *exact same key* from two tabs still share the browser platform limitation. See [`MULTITAB_SAFETY.md`](MULTITAB_SAFETY.md).
3. **Worst-Case 5-Minute Ghosts Across All 56 Slots (`9.77 MiB`):** Realistic full 56-slot occupancy is `1.45 MiB` (`29%` of a `5 MiB` quota), well within budget. Pathological 5-minute laps in all 56 slots simultaneously would exceed a `5 MiB` browser origin quota (`9.77 MiB`); R3 handles quota exhaustion safely without evicting or corrupting existing records or ghosts. See [`STORAGE_CAPACITY.md`](STORAGE_CAPACITY.md).
4. **Deferred R4 Gameplay Calibration:** Non-Muscle Gymkhana/Getaway medal thresholds, Circuit Tour PAR/rivals, and Getaway police pursuit tuning are intentionally unchanged in R3 and reserved for R4.
5. **Pre-Existing Dockyard TODO:** The single `todo: 1` test (`test/environment.test.mjs:419` — Dockyard chicane known limitation) was preserved untouched from `v0.10.0`.
6. **Pre-Existing Test Updates Made in R3:** Exactly 7 pre-existing test files (plus `test/support/ghost-compatibility.mjs`, which adds `VEHICLE_SIMULATION_SOURCES`, `vehicleDriveHash`, and `vehicleSourcesHash` alongside untouched Muscle hashes) were updated for documented R3 scope changes (detailed with exact line-by-line rationale in [`TEST_RESULTS.md`](TEST_RESULTS.md)):
   - `test/ghost-store.test.mjs` (added declarative `./vehicles.js` to import allowlist + strengthened forbidden simulation regex).
   - `test/reference-ghost.test.mjs` (added `./session-config.js`, `./vehicles.js` to import allowlist + strengthened simulation isolation check).
   - `test/scoring-version-records.test.mjs` (added read-only `availableFor`, `readOnlyFor`, `refresh` to key inventory).
   - `test/vehicles-r2b.test.mjs`, `test/vehicles-r2b-browser.mjs`, `test/garage-r2c.test.mjs`, `test/garage-r2c-browser.mjs` (updated temporary pre-R3 "non-Muscle persistence disabled" assertions to assert enabled R3 persistence while keeping Muscle protection & Tour/Tutorial locks strictly verified).
