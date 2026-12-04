# Mini Drifters v0.11.0 R3A — Persistence Impact Analysis

> **Verdict:** **ZERO CROSS-VEHICLE PERSISTENCE CONTAMINATION OCCURRED OR IS POSSIBLE.**  
> Strict storage identity validation was **not weakened** during R3A, and legacy `v0.10.0` storage preservation remains 100% intact byte-for-byte.

---

## 1. Could Records or Ghosts Have Been Written Under an Incorrect Vehicle Identity?

**No — cross-vehicle record or ghost pollution is structurally impossible in both `acbb0cd` and `8a5c898`.**

### Why Cross-Vehicle Contamination Cannot Happen

1. **Event-Tagged Immutable Simulation Identity (`src/game.js`):**
   - When any session begins (`startRun` -> `resetRun`), `game.vehicle` is resolved once via `resolveSessionConfig` and stored on `game`.
   - Every persistence event emitted by `src/game.js` (`start`, `lap`, `ghost`, `finish`, `challenge`) tags `vehicleId: game.vehicle.identity.id` directly from the active simulation — never from mutable Garage UI state (`selectedVehicleId`) or `localStorage['mini-drifters-vehicle']`.
2. **Strict Write Identity Enforcement (`src/session-config.js` & All 6 Storage Modules):**
   - `src/records.js:393`, `src/reference-ghost.js:56`, `src/gymkhana-records.js`, `src/getaway-records.js`, and `src/getaway-driver-records.js` all capture `sessionVehicleId = resolveEventWriteVehicleId(event)` on `start` and enforce `matchesEventVehicleId(event, sessionVehicleId)` on every `lap`, `ghost`, `finish`, and `challenge` write.
   - Missing, unknown, uppercase, or retired vehicle IDs (`''`, `'unknown'`, `'MUSCLE'`, `'roadster-a'`, `'__proto__'`, `null`) are rejected outright — they **never** fall back to `'muscle'`.
3. **Ghost Compatibility & Checksum Binding (`src/ghost-store.js`, `src/ghost.js`):**
   - Muscle ghosts (`format: 1`, key `mini-drifters-ghosts-v1`) reject any non-Muscle entry (`format: 2` or foreign `vehicleId`).
   - Non-Muscle ghosts (`format: 2`, dedicated keys `mini-drifters-ghosts-{roadster,street,sport}-v1`) include `vehicleId` and `spinoutPolicy` (`'s2-context'` for Sport Power, `'standard'` otherwise) inside the stored checksum, and `ghostIsCompatible` + `decodeEntry` reject any cross-vehicle match.

---

## 2. Exact Persistence Consequences of Each R3A Finding

| Finding | Could a Sport Run Write into Muscle Keys? | Could a Muscle Run Write into Sport Keys? | Actual Storage Effect on Untouched `acbb0cd` | Status on `8a5c898` |
|---|---|---|---|---|
| **Ordinary `Tracks -> Start` Circuit Race** | **No** | **No** | Sport runs drive Sport physics and write strictly to `mini-drifters-vehicle-records-v1` (`vehicles.sport`) and `mini-drifters-ghosts-sport-v1`. Muscle keys remain byte-for-byte untouched. | Unchanged — verified across all 8 combos in Chromium & Firefox. |
| **Defect A (Garage keyboard `ArrowRight` on `#garage-drive`)** | **No** | **No** | Pressing `ArrowRight` on `#garage-drive` wrapped `selectedVehicleId` from `'sport'` to `'muscle'` **before** starting the race and overwrote `localStorage['mini-drifters-vehicle'] = 'muscle'`. Any race started afterward genuinely simulated **Muscle** physics and wrote strictly to Muscle keys (`mini-drifters-records-v3` / `mini-drifters-ghosts-v1`). No Sport-physics lap or score ever entered Muscle storage. | **Fixed** — `ArrowRight` on `#garage-drive` moves focus to `#garage-back` and preserves `localStorage['mini-drifters-vehicle'] = 'sport'`. |
| **Defect B (`leaveSession()` audio clobber after Tour/Tutorial)** | **No** | **No** | In-memory audio state only (`audio.vehicleId`). Zero effect on `localStorage`, records, ghosts, or `mini-drifters-vehicle`. | **Fixed** — `leaveSession()` restores `audio.vehicleId` to `selectedVehicleId`. |
| **Defect C (Entering Circuit Tour / Tutorial while Sport selected)** | **No** | **No** | Tour and Tutorial intentionally run **Muscle** physics. Tour rounds write strictly to `mini-drifters-tour-v1` and Muscle `records-v3` / `ghosts-v1` (matching the actual Muscle physics driven). Tutorial writes zero records or ghosts. **`localStorage['mini-drifters-vehicle']` remains `'sport'` untouched.** | **Clarified** — pre-session notices on `#tour-menu`, `#tour-round`, and `#help` now explicitly communicate Muscle mode and confirm Sport stays saved for Tracks. |

---

## 3. Verification of Zero Regression to Legacy `v0.10.0` Storage Preservation

Verified directly on qualified candidate **`8a5c89875247eade414a762e1c102e42e2366b8a`**:

1. **`test/persistence-r3.test.mjs` (`11 / 11` PASS):**
   - Authentic 12-key `v0.10.0` golden fixture (`test/fixtures/v0.10.0-legacy-storage.json`) loads with **zero startup writes**.
   - Non-Muscle writes across all 6 domains leave every Muscle key (`mini-drifters-records-v3`, `mini-drifters-records-v2`, `mini-drifters-records`, `mini-drifters-ghosts-v1`, `mini-drifters-gymkhana-v1`, `mini-drifters-getaway-v1`, `mini-drifters-getaway-driver-v1`, `mini-drifters-tour-v1`) **byte-for-byte identical**.
   - Live cross-checkout downgrade against untouched `D:\Projects\mini-drifters` (`v0.10.0`, `9cfffde`) and re-upgrade to `v0.11.0` passed cleanly.
2. **`test/persistence-r3-browser.mjs` (Chromium & Firefox PASS):**
   - Golden 12-key `v0.10.0` browser preservation, 4-vehicle reference ghost silhouettes, 2-tab concurrency, and `QuotaExceededError` non-eviction isolation all passed cleanly.
3. **`test/vehicle-identity-r3a-browser.mjs` (Chromium & Firefox PASS):**
   - Across all 6 non-Muscle vehicle/handling combinations (`roadster`, `street`, `sport` × `classic`, `revised`), verified after every 3-lap run that `mini-drifters-records-v3` and `mini-drifters-ghosts-v1` remained **byte-for-byte identical** to the Muscle snapshot while each vehicle wrote exclusively to its own `vehicles.<id>` record bucket and `mini-drifters-ghosts-<id>-v1` ghost key.
   - Verified with seeded golden `v0.10.0` storage that resuming an active Muscle Circuit Tour while Sport Power is selected leaves `mini-drifters-vehicle === 'sport'` untouched and allows an immediate subsequent Sport Power race on Dockyard via **Tracks**.
