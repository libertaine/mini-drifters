# Mini Drifters v0.11.0 R2B — Persistence Safety & R3 Inventory

## 1. R2B Persistence Safety Policy

Record migration, ghost partitioning, and per-vehicle personal bests are explicitly reserved for **R3**.
For **R2B**, the safety requirement is strict non-contamination:

1. **Zero schema migration or storage reinterpretation:** Every v0.10.0 `localStorage` key and schema version remains untouched.
2. **Ordinary Muscle sessions unchanged:** All v0.10.0-compatible Muscle sessions (including legacy unit tests that emit run events without `vehicleId`) continue reading, updating, and displaying records, reference ghosts, Gymkhana records, Getaway records, Getaway Driver outcome counts, and Circuit Tour saves identically to v0.10.0.
3. **Non-Muscle sessions strictly write-isolated:** Runs driven with `roadster`, `street`, or `sport` never write to, overwrite, invalidate, or trigger `NEW BEST` against any Muscle persistence store.

---

## 2. Two-Layer R2B Protection Implementation

### Layer 1 — Store-Level Event Guards (Authoritative Safety Boundary)

Every persistent record/ghost listener checks `event.vehicleId` on `event.type === 'start'`:

```js
const muscleOnly = !event.vehicleId || event.vehicleId === 'muscle';
```

When `muscleOnly` is `false`, the store sets `session = null`, clears transient `newBest` / `counted` flags (and sets reference ghost `slot` to `{ status: 'none' }`), and ignores all subsequent `lap`, `ghost`, `finish`, and `challenge` events for that run:

| Storage Key | Module | R2B Guard Behavior on Non-Muscle Runs |
|---|---|---|
| `mini-drifters-records-v3` *(plus read-only legacy `v2` / `v1`)* | `src/records.js` | Ignores run (`session = null`, `newBests` all `false`, zero writes) |
| `mini-drifters-ghosts-v1` | `src/reference-ghost.js` *(backing `src/ghost-store.js`)* | Ignores run (`session = null`, `recording = null`, zero offers/writes); Previous-Lap in-memory ghost still works cleanly with vehicle-unique `rules` fingerprint |
| `mini-drifters-gymkhana-v1` | `src/gymkhana-records.js` | Ignores run (`session = null`, `newBest = false`, zero writes) |
| `mini-drifters-getaway-v1` | `src/getaway-records.js` | Ignores run (`session = null`, `newBest = false`, zero writes) |
| `mini-drifters-getaway-driver-v1` | `src/getaway-driver-records.js` | Ignores run (`session = null`, `counted = null`, zero writes) |
| `mini-drifters-tour-v1` | `src/tour-store.js` (protected via `src/main.js` + `src/session-config.js`) | Circuit Tour rounds temporarily lock to `MUSCLE_VEHICLE` in R2B, keeping Tour saves, history, and PAR-calibrated bests 100% pure Muscle until R3/R4 |

### Layer 2 — Clear User Visibility (`src/session-config.js`, `src/main.js`, `dev/r2b-vehicle-bar.js`)

- When a non-Muscle vehicle is selected in the R2B dev preview:
  - The isolated dev bar displays an amber **`Records Protected`** indicator explaining that Muscle records, reference ghosts, and Tour saves are protected until R3.
  - Track personal-bests note, circuit results note, and Options saved-reference ghost note display `persistenceRestrictionNotice(vehicle)` (`"R2B preview: <Vehicle> runs do not save records or reference ghosts until R3. Existing Muscle data is protected."`).
  - When `muscle` is selected (100% of ordinary production sessions), zero preview notices appear and all UI copy matches v0.10.0 verbatim.

### Verification Evidence

- Unit suite (`test/vehicles-r2b.test.mjs`): Seeds `records`, `gymkhana-records`, `getaway-records`, and `getaway-driver-records` with Muscle runs, then executes strictly faster laps, higher drift scores, flying ghost offers, and completed challenges for `roadster`, `street`, and `sport`. Verifies **`0` storage writes**, **`0` `NEW BEST` flags**, and byte-for-byte identical snapshots across all keys.
- Browser suite (`test/vehicles-r2b-browser.mjs` in Chromium & Firefox): Seeds `mini-drifters-records-v3` and `mini-drifters-tour-v1` in live `localStorage`, drives all 3 non-Muscle vehicles, verifies Tour locks to Muscle, and confirms `mini-drifters-records-v3` remains byte-for-byte unchanged.

---

## 3. Complete Persistence Integration Inventory for R3

Every persistence point below will require explicit `vehicleId` partitioning/identity in **R3** (with non-destructive migration preserving existing v0.10.0 records under `vehicleId: 'muscle'`):

| # | Storage Key / Feature | Module(s) | Current Partition Key (v0.10.0) | Required R3 Partition Key / Change |
|---:|---|---|---|---|
| 1 | Circuit personal bests (`mini-drifters-records-v3`) | `src/records.js` | `tracks[trackId][handlingId]` (`fastestLap`, `scoring[version]`) | Add `vehicleId` dimension (migrate v3 records into `muscle`, bump schema version with read-only future-version protection) |
| 2 | Saved reference ghosts (`mini-drifters-ghosts-v1`) | `src/ghost-store.js`, `src/reference-ghost.js` | `slots[trackId][handlingId]` + `rules` hash | Add `vehicleId` dimension (migrate v1 slots into `muscle`); note `createGhost(track, tuning)` already produces distinct `rules` hashes per vehicle × handling, preventing cross-vehicle ghost playback |
| 3 | Previous-lap ghost (in-memory) | `src/game.js`, `src/ghost.js`, `src/render.js` | Per-run `game.ghost` (`rules` hash) | Already vehicle-safe in R2B (`game.ghost` resets on vehicle change and renders the active vehicle's ghost sprite); ensure R3 UI copy names active vehicle |
| 4 | Gymkhana personal bests (`mini-drifters-gymkhana-v1`) | `src/gymkhana-records.js` | `challenges[challengeId][handlingId][rules]` | Add `vehicleId` dimension (migrate existing entries to `muscle`); coordinate with R4 vehicle-specific medal thresholds |
| 5 | Getaway Drift Showmanship records (`mini-drifters-getaway-v1`) | `src/getaway-records.js` | `missions[missionId][envId][handlingId][rules]` | Add `vehicleId` dimension (migrate existing entries to `muscle`); coordinate with R4 Showmanship/pursuit calibration |
| 6 | Getaway Driver outcome counts (`mini-drifters-getaway-driver-v1`) | `src/getaway-driver-records.js` | `missions[missionId][envId][handlingId]` | Add `vehicleId` dimension (migrate existing counts to `muscle`) |
| 7 | Circuit Tour saves, history & bests (`mini-drifters-tour-v1`) | `src/tour.js`, `src/tour-store.js` | `active` (single Tour), `bests['length\|field\|handling']` | Add `vehicleId` to Tour state, `bestsKey()`, and multi-tab reconciliation; coordinate with R4 per-vehicle PAR & rival calibration |
| 8 | Selected vehicle preference *(new in R2C/R3)* | New `src/vehicle-preferences.js` | None (R2B does not persist dev selection) | Introduce dedicated preference key (parallel to `handling-preferences.js` / `ghost-preferences.js`) when R2C ships production vehicle selection UI |
| 9 | Existing preferences (`mini-drifters-handling-v1`, `mini-drifters-ghost-v1`, `mini-drifters-sound*`, `mini-drifters-radio*`) | `src/*-preferences.js` | Global user preference | Remain vehicle-independent (no migration required) |
