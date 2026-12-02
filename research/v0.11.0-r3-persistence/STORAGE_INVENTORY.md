# Mini Drifters v0.11.0 R3 — Complete Storage Inventory (Before & After)

## 1. Pre-R3 (`v0.10.0` / `R2C`) Persistent Storage & In-Memory Cache Inventory

An exhaustive repository audit (`git grep "localStorage|sessionStorage|mini-drifters-" src/ scripts/`) identified **13 persistent `localStorage` keys** (plus 1 strictly-ignored v0.9.0 research key and 1 in-memory ghost cache). Zero `sessionStorage`, `IndexedDB`, cookie, or remote storage paths exist in the game.

| # | Storage Key | Module(s) | Schema | Identity Dimensions (Pre-R3) | Read / Write Paths & Cache | Failure & Cross-Tab Semantics |
|---:|---|---|---|---|---|---|
| 1 | `mini-drifters-records-v3` | `src/records.js` | `v3` | `tracks[trackId][handlingId]` → `{ fastestLap, scoring: { [version]: { score, bestCombo } } }` | Startup read + cached `table`; re-read on every record boundary (`improve()`); zero startup writes | Corrupt -> empty & replaced on next write; `version > 3` -> read-only; unknown tracks/modes/scoring/fields carried over; `setItem` failure keeps prior cache & sets `available = false` |
| 2 | `mini-drifters-records-v2` | `src/records.js` *(read-only)* | `v2` | `tracks[trackId][handlingId]` → `{ score, fastestLap, bestCombo }` (`scoring-1`) | Read-only fold into `fastestLap` and `scoring-1` | Never written; corrupt ignored |
| 3 | `mini-drifters-records` | `src/records.js` *(read-only)* | `v1` | `tracks[trackId]` → `{ score, fastestLap, bestCombo }` (Classic, `scoring-1`) | Read-only fold into Classic `fastestLap` and `scoring-1` | Never written; corrupt ignored |
| 4 | `mini-drifters-ghosts-v1` | `src/ghost-store.js`, `src/reference-ghost.js` | Store `v1`, Entry fmt `1`, Compat `1` | `ghosts[trackId][handlingId]` → quantised delta poses + `track` + `rules` + FNV-1a `checksum` | Fresh read on every `slot()`/`peek()` and before every `offer()` write; zero startup writes | Corrupt/incompatible -> replaced by next flying lap; `version > 1` / `format > 1` / `compatibility > 1` -> protected read-only; caps `MAX_ENTRY_CHARS=160k`, `MAX_STORE_CHARS=2.5M`, `5 min` |
| 5 | `mini-drifters-gymkhana-v1` | `src/gymkhana-records.js` | `v1` | `challenges[challengeId][handlingId][rulesId]` → `{ best }` *(medals derived dynamically, never stored)* | Startup read + cached `table`; re-read before every improvement write; zero startup writes | Corrupt -> empty & replaced; `version > 1` -> read-only; unknown challenges/modes/rules/fields preserved |
| 6 | `mini-drifters-getaway-v1` | `src/getaway-records.js` | `v1` | `missions[missionId][environmentId][handlingId][rulesId]` → `{ best }` *(Showmanship 0..1,000,000; medals derived)* | Startup read + cached `Map`; re-read before every improvement write; zero startup writes | Corrupt -> empty & replaced; `version > 1` -> read-only; unknown nodes preserved |
| 7 | `mini-drifters-getaway-driver-v1` | `src/getaway-driver-records.js` | `v1` | `environments[variant][handlingId][outcomeId]` → `count` (`0..1e9`) | Startup read + cached `store`; re-read before every increment; zero startup writes | Corrupt -> 0 counts & replaced; `version > 1` -> read-only; unknown nodes preserved |
| 8 | `mini-drifters-tour-v1` | `src/tour-store.js`, `src/tour.js` | Store `v1`, Rules `'tour-1'` | `active` (single Tour + `attempt` + `driving`), `history` (last 12), `bests['length\|field\|handling']` | Fresh read on every `load()`, `begin()`, `recover()`, `update()`, `setDriving()`; zero startup writes | Exact-snapshot CAS replacement; attempt+code+round+restarts match (`sameTour`); damaged data never overwritten silently; `version > 1` or foreign rules -> read-only |
| 9 | `mini-drifters-vehicle` | `src/vehicle-preferences.js` | string | Selected Garage vehicle (`muscle` \| `roadster` \| `street` \| `sport`) | Read once on startup; written only on explicit player selection | Invalid/retired/denied -> falls back safely to `'muscle'`; zero startup writes |
| 10 | `mini-drifters-handling` | `src/handling-preferences.js` | string | Selected handling (`classic` \| `revised`) | Read once on startup; written only on explicit choice | Invalid/denied -> `'classic'` |
| 11 | `mini-drifters-ghost-mode` | `src/ghost-preferences.js` | string | Selected ghost display (`previous` \| `reference` \| `off`) | Read once on startup; written only on explicit choice | Invalid/denied -> `'previous'` |
| 12 | `mini-drifters-sound` | `src/audio-preferences.js` | `'on'\|'off'` | Global master mute | Read on startup; written on mute toggle | Denied -> unmuted default |
| 13 | `mini-drifters-audio` | `src/audio-preferences.js` | JSON | `{ station, musicVolume, effectsVolume }` | Read on startup; written on station/volume change | Corrupt/denied -> defaults (`off`, `70`, `100`) |
| *(isolated)* | `mini-drifters-r2-tour` | `src/tour-store.js` *(constant only)* | — | Legacy v0.9.0 R2 research key | Never read, written, or migrated | Untouched |
| *(in-memory)* | `game.ghost` | `src/ghost.js`, `src/game.js` | `GHOST_FORMAT = 1` | Previous-lap pose replay (`track` + `rules` fingerprint) | Rebuilt on every `startRun` / `restartRun` | Never persisted; never read by physics/laps/scoring |

---

## 2. Post-R3 Persistent Storage Inventory (Approach A — Backward-Compatible Extension)

All **13 pre-existing keys retain their exact key names, schemas, and Muscle semantics**. R3 adds **7 strictly isolated non-Muscle storage keys** (4 record namespaces + 3 per-vehicle ghost stores) and adds optional backward-compatible `vehicleId` identity to `mini-drifters-tour-v1`:

| Domain | Legacy Muscle Key (Unchanged from v0.10.0) | New R3 Non-Muscle Key(s) | New Schema | Lazy Read? |
|---|---|---|---|---|
| **Circuit Records** | `mini-drifters-records-v3` *(+ read-only `v2`, legacy)* | `mini-drifters-vehicle-records-v1` | `v1`: `{ version: 1, vehicles: { [vid]: { tracks: { [tid]: { [hid]: { fastestLap, scoring } } } } } }` | Yes (lazy on non-Muscle query/write) |
| **Reference Ghosts** | `mini-drifters-ghosts-v1` *(Entry fmt `1`, Compat `1`)* | `mini-drifters-ghosts-roadster-v1`<br>`mini-drifters-ghosts-street-v1`<br>`mini-drifters-ghosts-sport-v1` | Store `v1`, Entry fmt `2`, Vehicle Compat `1`: `{ version: 1, ghosts: { [tid]: { [hid]: <v2 entry w/ vehicleId & spinoutPolicy> } } }` | Yes (read per vehicle on `slot()`/`offer()`) |
| **Gymkhana Records** | `mini-drifters-gymkhana-v1` | `mini-drifters-vehicle-gymkhana-v1` | `v1`: `{ version: 1, vehicles: { [vid]: { challenges: { [cid]: { [hid]: { [rules]: { best } } } } } } }` | Yes |
| **Getaway (`Get the Footage`)** | `mini-drifters-getaway-v1` | `mini-drifters-vehicle-getaway-v1` | `v1`: `{ version: 1, vehicles: { [vid]: { missions: { [mid]: { [env]: { [hid]: { [rules]: { best } } } } } } } }` | Yes |
| **Getaway Driver Counts** | `mini-drifters-getaway-driver-v1` | `mini-drifters-vehicle-getaway-driver-v1` | `v1`: `{ version: 1, vehicles: { [vid]: { environments: { [var]: { [hid]: { [outcome]: count } } } } } }` | Yes |
| **Circuit Tour** | `mini-drifters-tour-v1` *(3-part Muscle `bestsKey`; legacy saves w/o `vehicleId` = Muscle)* | Same v1 store *(adds `vehicleId` on new Tours, immutable via `sameTour`/`update`; 4-part `bestsKey` prepared for R4; Tour entry stays Muscle-locked in R3)* | `v1` (backward-compatible) | Fresh read on every op |
| **Preferences (5 keys)** | `mini-drifters-vehicle`, `mini-drifters-handling`, `mini-drifters-ghost-mode`, `mini-drifters-sound`, `mini-drifters-audio` | None (unchanged) | Unchanged | Unchanged |

---

## 3. Additional Persistence Modules & Caches Verified

- **`src/session-config.js`**: Added pure strict-validation helpers (`resolveStorageReadVehicleId`, `resolveEventWriteVehicleId`, `matchesEventVehicleId`), updated `isPersistenceEnabledForVehicle` to enable all four accepted vehicles while rejecting unknown/retired IDs, and separated R4-deferred boundaries (`isTourUnlockedForVehicle`, `isMedalCalibratedForVehicle`).
- **In-memory caches (`records.js`, `gymkhana-records.js`, `getaway-records.js`, `getaway-driver-records.js`)**: Each store now exposes `refresh(vehicleId)` (read-only re-read invoked when opening Tracks/Gymkhana/Getaway menus or switching vehicles/handling) AND continues re-reading storage immediately before every write boundary. Critically, a successful `refresh()` read NEVER clears a prior `available = false` write-failure flag (only a subsequent successful `setItem` restores write availability).
- **Deferred v0.10.0 persistence findings reviewed**:
  - `MD-007` / `MD-016` / `MD-017` / `MD-018` (Circuit Tour save recovery, failed-read protection, attempt identity across same-seed Rematch, exact-snapshot replacement): 100% preserved and extended with immutable `vehicleId` checks in `sameAttempt` / `sameTour`.
  - Known browser `localStorage` limit (no atomic cross-tab CAS lock): documented in `MULTITAB_SAFETY.md`; per-vehicle ghost keys further eliminate cross-vehicle write contention.
