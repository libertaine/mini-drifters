# Mini Drifters v0.11.0 R3A — Root-Cause Analysis

> **Baseline Comparison:** Accepted R2C closure (`c12821f`) vs R3 implementation candidate (`acbb0cd`) vs R3A corrected candidate (`8a5c898`).

---

## 1. Diff Audit: R2C Closure (`c12821f`) -> R3 Candidate (`acbb0cd`)

A line-by-line audit of `git diff c12821f..acbb0cd` across all session-initialization and vehicle-identity files established:

| File | Changed in R3? | Impact on Session Vehicle Identity |
|---|---|---|
| `src/vehicle-preferences.js` | No | Unchanged from R2C (`readVehiclePreference` / `writeVehiclePreference`). |
| `src/garage-ui.js` | Yes (status text only) | Removed temporary R2B/R2C "Muscle records protected" persistence lock note; kept `tourLocked: id !== 'muscle'` badge and `stepVehicle`. |
| `src/session-config.js` | Yes (strict write helpers) | Added `resolveStorageReadVehicleId`, `resolveEventWriteVehicleId`, `matchesEventVehicleId`. `resolveSessionConfig` was **not** weakened or changed for `'normal'`, `'practice'`, or `'gymkhana'`; kept `MUSCLE_ONLY_MODES = ['tutorial', 'tour']`. |
| `src/game.js` | Yes (`ghost` vehicleId) | Attached `vehicleId` to non-Muscle ghost objects and tagged `start`/`lap`/`ghost`/`finish`/`challenge` events with `game.vehicle.identity.id`. `startRun` and `resetRun` vehicle resolution unchanged. |
| `src/main.js` | Yes (records/ghosts/Tour) | Wired vehicle-partitioned records, ghosts, and Tour `tourVehicleId(t)`. Did **not** introduce a Muscle default override in `beginRun()` (`Tracks -> Start`). Inherited pre-existing R2C Garage keyboard bug and `leaveSession()` audio ordering bug. |
| `src/records.js`, `src/ghost-store.js`, `src/reference-ghost.js`, `src/gymkhana-records.js`, `src/getaway-records.js`, `src/getaway-driver-records.js` | Yes (R3 partitioning) | Strictly read/write using `resolveEventWriteVehicleId(event)` and `matchesEventVehicleId(event, sessionVehicleId)`. Never alter `selectedVehicleId` or `game.vehicle`. |
| `src/render.js` | Yes (`drawGhost` vehicle) | Passed `vehicleById(ghost.vehicleId) ?? game.vehicle` to `drawGhost`. Active player car rendering (`drawVehicle` vs `drawCar`) unchanged. |

**Conclusion of R2C -> R3 Diff Audit:** R3 introduced **zero regressions** to `beginRun()` (`Tracks -> Start`). All three defects found during R3A were latent from R2B/R2C and exposed during human acceptance.

---

## 2. Exact Root Causes Established

### 2.1 Defect A — Garage Keyboard Horizontal Arrow Silently Wraps Sport to Muscle

- **File & Lines (`acbb0cd`):** `src/main.js:1472-1476` (now `1484-1489` in `8a5c898`)
- **Pre-Fix Code:**
  ```js
  else if (horizontal && picker === 'garage') {
    if (garageUi.handlingInputs.includes(document.activeElement)) stepHandling(horizontal);
    else garageUi.stepVehicle(horizontal);
  }
  ```
- **Mechanism:**
  1. In `#garage-menu`, keyboard vertical stops (`pickerStops()`) are: `[selected vehicle radio, selected handling radio, #garage-drive, #garage-back]`.
  2. `#garage-drive` (`Drive Tracks`) and `#garage-back` (`Back`) are rendered side-by-side in `.actions.garage-actions`.
  3. Controller navigation (`controllerMenu` in `src/main.js:1771-1792`) only stepped radio groups when `document.activeElement instanceof HTMLInputElement`, so D-pad Left/Right on `#garage-drive` moved focus cleanly to `#garage-back`.
  4. Keyboard navigation lacked that guard: whenever `document.activeElement` was `#garage-drive` or `#garage-back`, `garageUi.handlingInputs.includes(...)` was `false`, so `ArrowRight` executed `garageUi.stepVehicle(+1)`.
  5. `VEHICLES` is ordered `['muscle', 'roadster', 'street', 'sport']`. When **Sport** (index `3`) was selected, `stepVehicle(+1)` computed `(3 + 1) % 4 = 0` (**Muscle**), called `selectVehicle('muscle', { remember: true })` (overwriting `localStorage['mini-drifters-vehicle'] = 'muscle'`), and left keyboard focus on `#garage-drive` — so pressing `Enter` immediately opened Tracks / launched a circuit race in **Muscle**!
- **Affected Modes:** Any compatible mode entered after using keyboard horizontal arrows on the Garage button row (Circuit via `Tracks`, Practice Pad, Gymkhana, Getaway).

### 2.2 Defect B — `leaveSession()` Clobbers `audio.vehicleId` Back to Muscle After Restricted Modes

- **File & Lines (`acbb0cd`):** `src/main.js:721-733` (now `721-739` in `8a5c898`) and `src/audio.js:291-298`
- **Pre-Fix Code (`src/main.js:731-732`):**
  ```js
  function leaveSession() {
    ...
    returnToMenu(game);
    ...
    syncScreens();
    audio.setVehicle(selectedVehicleId, game);
    audio.newRun(game);
  }
  ```
- **Mechanism:**
  1. During Circuit Tour or Tutorial, `game.vehicle` is `MUSCLE_VEHICLE` (`game.vehicleId === 'muscle'`).
  2. `returnToMenu(game)` (`src/game.js:131-141`) resets run state to `'menu'` but does **not** alter `game.vehicle` or `game.vehicleId` (so `game.vehicleId` stays `'muscle'`).
  3. `leaveSession()` called `audio.setVehicle(selectedVehicleId, game)` (setting `audio.vehicleId = 'sport'`) and then **immediately** called `audio.newRun(game)`.
  4. `audio.newRun(game)` (`src/audio.js:291-298`) reads `game?.vehicleId ?? game?.vehicle?.identity?.id` (`'muscle'`), sees `'muscle' !== this.vehicleId` (`'sport'`), and immediately calls `this.setVehicle('muscle', game)` — reverting `audio.vehicleId` back to `'muscle'` (Coyote V8) while on the menu!
  5. Note: Starting a subsequent `Tracks` run (`beginRun()`) did re-call `startRun` with `selectedVehicleId = 'sport'` and `audio.newRun(game)` restored `'sport'` on race start, so physics/audio during the next `Tracks` race were unaffected — but every menu state after exiting Tour or Tutorial had mismatched audio identity (`selectedVehicle === 'sport'` vs `audio.vehicleId === 'muscle'`).
- **Affected Modes:** Exiting **Circuit Tour** or **Tutorial** back to menu whenever a non-Muscle vehicle is selected.

### 2.3 Defect C — Restricted Modes Missing Clear Pre-Session Vehicle Communication

- **Files (`acbb0cd`):** `src/main.js:312-317`, `src/main.js:1089-1093`, `src/tour-ui.js:182-206`
- **Mechanism:**
  1. On the title screen, the primary gameplay categories are **Tracks** (ordinary 3-lap circuit races, supports all 4 vehicles) and **Circuit Tour** (4/7-round championship, intentionally Muscle-only until R4). **Circuit Tour** is the *only* button containing the word *"Circuit"*.
  2. On `#tour-menu`, the pill read `'Muscle · Circuit Tour runs Muscle'` (did not reassure the player that their Garage vehicle stays saved for **Tracks**).
  3. Once clicking **Start Tour** or **Continue** (for an active Tour), the final pre-race dialog `#tour-round` (immediately before pressing **Drive**) had **zero mention of `Muscle`** in either `#tour-round-eyebrow` or `#tour-round-note`.
  4. On `#help` (How to Play), `#lesson-handling` read only `'The driving lesson uses Classic handling.'` even when Sport/Roadster/Street was selected, omitting that Tutorial also runs **Muscle**.
- **Affected Modes:** **Circuit Tour** (both new and resumed) and **Tutorial**.

---

## 3. Why Previous R2B, R2C, and R3 Automated Suites Missed These Issues

| Existing Suite | Gap That Allowed Defects A, B, and C Through |
|---|---|
| `test/garage-r2c-browser.mjs` | Never launched an actual circuit race from Garage/Tracks; only pressed `ArrowLeft`/`ArrowRight` while focused on vehicle radios (`#garage-vehicles`), never while focused on `#garage-drive` or `#garage-back`; never opened `#tour-round` or `#help` with a non-Muscle car selected. |
| `test/vehicles-r2b-browser.mjs` | Tested only 5 of 8 vehicle/handling combinations on 1 circuit (`original`); used `#garage-drive` shortcut instead of full `Garage -> Title -> Tracks -> Circuit -> Start`; ended its Circuit Tour check *inside* Tour without ever leaving Tour (so `leaveSession()` audio clobber was never observed) and never started an ordinary Sport race after leaving Tour. |
| `test/persistence-r3-browser.mjs` | Drove 3-lap runs and reference ghosts only in `Classic` (never **Sport Power** through the full owner sequence); checked only that an active Muscle Tour stayed Muscle inside Tour, without checking `#tour-round` pre-session notices, post-Tour `leaveSession()` audio state, or starting a subsequent Sport race via Tracks. |
| `test/tour-browser.mjs` & `test/handling-browser.mjs` | Always executed with the default vehicle (`muscle`), where `#tour-vehicle` is intentionally hidden, `#tour-round` has no Garage mismatch, `leaveSession()` sees `muscle === muscle`, and `#lesson-handling` reads the default Muscle copy. |

---

## 4. Corrective Implementation (`8a5c898`)

All fixes are minimal, strictly scoped to UI navigation, audio reset ordering, and restricted-mode pre-session notices, preserving 100% of accepted physics, rendering, audio synthesis, Sport Power S2 recovery, strict storage validation, and Muscle data:

| File | Exact Change | Effect |
|---|---|---|
| `src/main.js:1485-1489` | Added `else if ($('garage-menu').contains(document.activeElement) && document.activeElement instanceof HTMLButtonElement) moveMenuFocus([$('garage-drive'), $('garage-back')], horizontal);` | Fixes **Defect A**: `ArrowLeft`/`ArrowRight` on Garage action buttons moves focus between `Drive Tracks` and `Back` without wrapping Sport -> Muscle or mutating `localStorage`. |
| `src/main.js:737-738` | Swapped `leaveSession()` call order to `audio.newRun(game); audio.setVehicle(selectedVehicleId, game);` | Fixes **Defect B**: leaving Muscle-locked Circuit Tour or Tutorial cleanly resets run audio and restores `audio.vehicleId` / engine voice to `selectedVehicleId`. |
| `src/main.js:316-323` | Updated `#tour-vehicle` to ``Muscle · Circuit Tour runs Muscle (${v.identity.shortName} kept for Tracks)`` and `#lesson-handling` to ``The driving lesson uses Muscle with Classic handling (${v.identity.shortName} stays selected).`` when `v.identity.id !== 'muscle'` (keeping exact `'The driving lesson uses Classic handling.'` on Muscle). | Fixes **Defect C** on `#tour-menu` and `#help` while preserving `test/handling-browser.mjs` and `test/garage-r2c-browser.mjs` invariants. |
| `src/main.js:1098-1105` & `src/tour-ui.js:182-207` | Passed `vehicleName` and `garageVehicleName` into `tourUi.renderIntro`; included `${vehicleName}` in `#tour-round-eyebrow` and prepended ``Circuit Tour runs ${vehicleName} (${garageVehicleName} stays saved for Tracks). `` to `#tour-round-note` whenever the Garage vehicle differs from the Tour vehicle. | Fixes **Defect C** on `#tour-round` (verified zero scroll/clipping at `1024×600` with longest name `Roadster` on both Chromium and Firefox). |
