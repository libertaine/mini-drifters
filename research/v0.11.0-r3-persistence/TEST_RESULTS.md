# Mini Drifters v0.11.0 R3 — Test & Qualification Results

> **Final Clean Qualification Verdict on Candidate `acbb0cd7fc68f728041548eed95426a653d1f335`:**  
> **PASSED (`exit=0`, unbroken full run `tmp/r3-qualify-clean`, `1,693.43 s`)**  
> - **Unit Regression:** `57` files — **`1,112` passed, `0` failed, `0` skipped, `0` cancelled, `1` pre-existing TODO** (`test/environment.test.mjs:419`, Dockyard chicane known limitation)  
> - **Browser Qualification (Chromium + Firefox):** **`31 / 31` suites passed (`0` failed, `0` missing, `0` retries)**  
> - **Deterministic Parity (`verify-parity.mjs`):** **`99 / 99` simulation runs + `3 / 3` FM I4 audio profiles — 100% BIT-FOR-BIT EXACT**  
> - **Ghost Capacity Harness (`measure-ghost-capacity.mjs`):** **`56 / 56` real driven slots + 5-min worst-case + 50x replacement + tight-quota isolation — ALL VERIFIED**

---

## 1. Chronological Accounting: Initial Failures, Fixes, Retries, and Final Clean Run

Per Mini Drifters qualification discipline, initial development failures, corrected test assertions, transient retries, and the final unbroken clean qualification run are reported separately below.

### 1.1 Development-Phase Unit & Fixture Failures (Resolved Before Commit)

| Stage | Initial Outcome | Exact Cause | Fix Applied | Rerun Outcome |
|---|---|---|---|---|
| Initial storage-unit sweep | `293 / 296` pass (`3` fail) | Static boundary/API snapshots in `test/ghost-store.test.mjs:478` (import list), `test/reference-ghost.test.mjs:405` (import list), and `test/scoring-version-records.test.mjs:392` (`Object.keys(r)` read-only key inventory) did not yet list R3's declarative `./vehicles.js` / `./session-config.js` imports or read-only `availableFor`/`readOnlyFor`/`refresh` helpers. | Updated those 3 allowlists AND strengthened forbidden-simulation regexes in `ghost-store.test.mjs` and `reference-ghost.test.mjs` to explicitly forbid `vehicle-physics`, `stepVehicleCar`, `stepSpinoutPolicyScoring`, `records.js`, etc. | `296 / 296` PASS |
| Initial full `npm test` | `1,082 / 1,101` pass (`19` fail) | 18 failures in `controller.test.mjs`, `handling.test.mjs`, and `scoring-r1.test.mjs` (hashed `JSON.stringify(game.ghost)` changed because `createGhost` added `vehicleId: 'muscle'` to Muscle's ghost object); 1 source-regex check in `handling.test.mjs:563` expecting single-line `createGhost(track, game.tuning)`. | Updated `src/ghost.js` to attach `vehicleId` only when `vehicleId !== 'muscle'` (defaulting absent `vehicleId` to `'muscle'` in `ghostIsCompatible`), and kept the single-line Muscle ternary in `src/game.js:86`. Zero test modifications needed. | `207 / 207` affected tests PASS |
| Initial `test/persistence-r3.test.mjs` | `10 / 11` pass (`1` fail) | Golden fixture generator (`generate-v010-fixture.mjs`) passed non-existent radio station `'after-hours'` instead of valid `'synth-fm'`, causing `readAudioPreferences` to fall back to `'off'`. | Fixed generator station to `'synth-fm'` and regenerated golden `v0.10.0` fixture from untouched `D:\Projects\mini-drifters` (`9cfffde`). | `11 / 11` PASS |

### 1.2 Pre-Commit Full Qualification Run 1 (`tmp/r3-qualify-run1`)

- **Command:** `npm run test:qualify -- --concurrency 2 --playwright D:\Projects\Steeped-in-Trouble\node_modules\playwright\index.mjs --out tmp/r3-qualify-run1`
- **Result:** **FAILED (`exit=1`, `1,695.46 s`)** — Unit: `1,112` pass / `0` fail / `1` TODO (`PASSED`). Browser: **`30 / 31` passed**, **`1` failed**.
- **Failure Detail:** `test:garage-r2c:browser` failed at `test/garage-r2c-browser.mjs:262` (`AssertionError`: expected `#gymkhana-records-note` to match `/existing Muscle records stay protected/i`, received `''`).
- **Root Cause:** Leftover temporary R2C pre-R3 assertion expecting Roadster Gymkhana persistence to still be disabled. Under R3, Roadster Gymkhana storage is enabled and writable (`#gymkhana-records-note` is `''`), `#challenge-best-label` displays `Personal best · Roadster`, and `#challenge-next` shows the uncalibrated-medal note.
- **Fix & Focused Verification:** Updated `test/garage-r2c-browser.mjs:258-264` to assert writable Roadster Gymkhana storage (`''`), Roadster personal-best label, and uncalibrated-medal copy -> re-ran `test/garage-r2c-browser.mjs` -> **PASSED in Chromium and Firefox**.
- **Commit:** Committed qualified implementation candidate as **`acbb0cd7fc68f728041548eed95426a653d1f335`** on `feature/v0.11.0-r3-persistence`.

### 1.3 Post-Commit Qualification Run 1 on Candidate `acbb0cd` (`tmp/r3-qualify-final`) & Focused Recheck

- **Command:** `npm run test:qualify -- --concurrency 2 --playwright D:\Projects\Steeped-in-Trouble\node_modules\playwright\index.mjs --out tmp/r3-qualify-final`
- **Result:** **FAILED (`exit=1`, `1,684.44 s`)** — Unit: `1,112` pass / `0` fail / `1` TODO (`PASSED`). Browser: **`30 / 31` passed** (including `test:garage-r2c:browser` in `16.97 s` and `test:persistence-r3:browser` in `21.68 s`), **`1` failed**.
- **Failure Detail:** `test:analytics:browser` failed in Firefox (`84.44 s`) after passing all 10 Chromium checks and the first 2 Firefox checks: `page.waitForFunction(() => window.__miniDrifters): Timeout 30000ms exceeded` at `test/analytics-browser.mjs:132` (`p.go(`${SITE}${query}`)` via `context.route`) while running concurrently alongside `test:getaway-records:browser` (`249.89 s`).
- **Focused Recheck on Untouched `acbb0cd` (`tmp/r3-qualify-analytics-recheck`):**
  - `npm run test:qualify -- --skip-unit --suites test:analytics:browser --playwright ... --out tmp/r3-qualify-analytics-recheck`
  - **PASSED in `94.89 s` (`exit=0`)** across Chromium & Firefox with zero code changes — confirming a transient Firefox concurrent-load timeout rather than a defect.

### 1.4 Clean Unbroken Final Qualification on Candidate `acbb0cd` (`tmp/r3-qualify-clean`)

- **Candidate Commit:** `acbb0cd7fc68f728041548eed95426a653d1f335` (`feature/v0.11.0-r3-persistence`)
- **Invocation ID:** `12e74d79-0459-43a7-b39b-7d8d82623941`
- **Window:** `2026-12-02T05:37:00.803Z` -> `2026-12-02T06:05:14.236Z` (`1,693.43 s`)
- **Command:** `npm run test:qualify -- --concurrency 2 --playwright D:\Projects\Steeped-in-Trouble\node_modules\playwright\index.mjs --out tmp/r3-qualify-clean`
- **Result:** **`PASSED` (`exitCode: 0`, `0` failures, `0` retries, `0` problems)**

---

## 2. Complete Clean Final Qualification Matrix (`tmp/r3-qualify-clean`)

### 2.1 Unit Regression Phase
- **Files executed:** `57` (`test/*.test.mjs`)
- **Tests executed:** `1,113` -> **`1,112` passed, `0` failed, `0` cancelled, `0` skipped, `1` pre-existing TODO** (`test/environment.test.mjs:419`)
- **Duration:** `34.65 s` (`exitCode: 0`)

### 2.2 All 31 Browser Suites (Chromium + Firefox)

| # | Browser Suite | Phase | CI Group | Duration (s) | Status |
|---:|---|---|---|---:|---|
| 1 | `test:gameplay-audio:browser` | isolated (c=1) | `audio-lessons` | `105.16` | **PASSED** |
| 2 | `test:radio:browser` | isolated (c=1) | `audio-lessons` | `80.40` | **PASSED** |
| 3 | `test:tutorial:browser` | isolated (c=1) | `audio-lessons` | `161.55` | **PASSED** |
| 4 | `test:wheelspin:browser` | isolated (c=1) | `audio-lessons` | `79.60` | **PASSED** |
| 5 | `test:showmanship:browser` | isolated (c=1) | `gymkhana-getaway` | `135.95` | **PASSED** |
| 6 | `test:r2-polish:browser` | isolated (c=1) | `circuits` | `29.65` | **PASSED** |
| 7 | `test:records:browser` | concurrent-c2 | `circuits` | `191.98` | **PASSED** |
| 8 | `test:controller:browser` | concurrent-c2 | `menus-input` | `63.74` | **PASSED** |
| 9 | `test:browser` | concurrent-c2 | `menus-input` | `33.78` | **PASSED** |
| 10 | `test:audio:browser` | concurrent-c2 | `audio-lessons` | `8.74` | **PASSED** |
| 11 | `test:coyote:browser` | concurrent-c2 | `audio-lessons` | `9.10` | **PASSED** |
| 12 | `test:ghost:browser` | concurrent-c2 | `circuits` | `52.71` | **PASSED** |
| 13 | `test:reference-ghost:browser` | concurrent-c2 | `circuits` | `49.61` | **PASSED** |
| 14 | `test:menus:browser` | concurrent-c2 | `menus-input` | `27.53` | **PASSED** |
| 15 | `test:tracks:browser` | concurrent-c2 | `circuits` | `223.35` | **PASSED** |
| 16 | `test:scoring:browser` | concurrent-c2 | `circuits` | `6.14` | **PASSED** |
| 17 | `test:handling:browser` | concurrent-c2 | `menus-input` | `382.72` | **PASSED** |
| 18 | `test:gymkhana:browser` | concurrent-c2 | `gymkhana-getaway` | `67.14` | **PASSED** |
| 19 | `test:medals:browser` | concurrent-c2 | `gymkhana-getaway` | `30.40` | **PASSED** |
| 20 | `test:dockyard-slalom:browser` | concurrent-c2 | `menus-input` | `128.84` | **PASSED** |
| 21 | `test:environment:browser` | concurrent-c2 | `circuits` | `13.54` | **PASSED** |
| 22 | `test:categories:browser` | concurrent-c2 | `gymkhana-getaway` | `40.98` | **PASSED** |
| 23 | `test:getaway:browser` | concurrent-c2 | `gymkhana-getaway` | `89.73` | **PASSED** |
| 24 | `test:getaway-records:browser` | concurrent-c2 | `gymkhana-getaway` | `255.36` | **PASSED** |
| 25 | `test:analytics:browser` | concurrent-c2 | `menus-input` | `103.38` | **PASSED** |
| 26 | `test:getaway-driver:browser` | concurrent-c2 | `audio-lessons` | `137.49` | **PASSED** |
| 27 | `test:circuits-r1:browser` | concurrent-c2 | `circuits` | `62.04` | **PASSED** |
| 28 | `test:tour:browser` | concurrent-c2 | `audio-lessons` | `81.63` | **PASSED** |
| 29 | `test:vehicles-r2b:browser` | concurrent-c2 | `audio-lessons` | `27.10` | **PASSED** |
| 30 | `test:garage-r2c:browser` | concurrent-c2 | `gymkhana-getaway` | `16.77` | **PASSED** |
| 31 | `test:persistence-r3:browser` | concurrent-c2 | `audio-lessons` | `21.67` | **PASSED** |

---

## 3. New R3 Automated Verification Coverage

### 3.1 `test/persistence-r3.test.mjs` (`11 / 11` PASS)
1. Authentic 12-key `v0.10.0` golden fixture (`test/fixtures/v0.10.0-legacy-storage.json`) zero-write load, complete Muscle preservation, empty non-Muscle initial state, and byte-for-byte Muscle invariance after Roadster/Street/Sport writes.
2. Strict invalid & retired vehicle ID rejection (`''`, `'unknown'`, `'MUSCLE'`, `'roadster-a'`, `'roadster-b'`, `'roadster-c'`, `'__proto__'`, `null`, `42`) across every write path vs safe preference fallback.
3. Full 8-combination (`4 vehicles × 2 handling modes`) independent persistence across Circuit records, Saved Reference Ghosts (8 distinct `rules` hashes, `'s2-context'` scoping), Gymkhana, Getaway, and Getaway Driver, plus tie non-overwrite rules.
4. Hash-pinned partitioned `VEHICLE_GHOST_COMPATIBILITY = 1` (`v0.11.0`) tripwire covering `VEHICLE_SIMULATION_SOURCES` (19 files) and `vehicleDriveHash` (42 non-Muscle slots).
5. All 12 directed cross-vehicle ghost rejections (`decodeEntry` + `ghostIsCompatible` + `store.offer`), v2-in-Muscle-slot `'incompatible'` (not `'newer'`) classification, and Sport Power `spinoutPolicy` tamper rejection even with recomputed checksum.
6. Circuit Tour vehicle identity validation (`RangeError` on invalid ID), `v0.9.0` & `v0.10.0` legacy save compatibility, immutable `vehicleId` enforcement across `update`/`sameAttempt`, and 3-part Muscle vs 4-part non-Muscle `bestsKey` validation.
7. Failure-injection matrix: malformed JSON, negative/NaN/oversized fields, per-key future schema version isolation (`version: 2/4/99`), `SecurityError` read/write failures, `QuotaExceededError` non-eviction + `refresh()` failure-state preservation, partial multi-key write failures, and repeated initialization idempotence.
8. Multi-tab concurrency across shared `localStorage` for circuit records, ghosts, Gymkhana, Getaway, Getaway Driver count accumulation (`1 + 1 = 2`), and Tour `moved` conflict rejection.
9. Live cross-checkout downgrade (`v0.11.0 R3` -> actual untouched `D:\Projects\mini-drifters` `v0.10.0` `9cfffde` -> re-upgrade to `v0.11.0 R3`) verifying bidirectional Muscle + Tour compatibility and intact preservation of R3 non-Muscle keys.
10. Full 56-slot ghost population across all 4 vehicles × 7 circuits × 2 handling modes + tight `100 KiB` quota isolation.
11. `TOUR_VEHICLE_IDS` exact alignment with `VEHICLE_IDS` while preserving `src/tour.js` and `src/tour-store.js` import purity.

### 3.2 `test/persistence-r3-browser.mjs` (Chromium + Firefox PASS)
1. Golden 12-key `v0.10.0` profile zero-write load, intact Muscle records/ghosts/medals/Tour, empty Roadster/Street/Sport states.
2. Independent 3-lap circuit runs + saved reference ghosts across all 4 vehicles, reload persistence, quick-restart (`R`) vehicle/handling retention, and distinct rendered reference-ghost silhouettes for all 4 vehicles.
3. Gymkhana, Getaway, and Getaway Driver independent non-Muscle saves with honest uncalibrated-medal messaging and untouched Muscle keys.
4. Active Muscle Circuit Tour remains locked to Muscle even after switching Garage to Sport.
5. Real 2-tab concurrency in a shared browser context (Roadster in Tab 1, Sport in Tab 2; zero clobbering + menu refresh without reload).
6. Live `QuotaExceededError` injection on Sport keys preserving Muscle and Roadster data verbatim with zero uncaught errors.
7. Responsive layout checks at `1024×600` and `1366×768` across Tracks, Gymkhana, and Garage sheets.

---

## 4. Audit of Updated Pre-Existing Test Files (No Test Weakened)

| File | Exact Change | Rationale |
|---|---|---|
| `test/ghost-store.test.mjs` | Added `'./vehicles.js'` to static import allowlist; expanded forbidden-simulation regex (`stepVehicleCar\|vehicle-physics\|stepSpinoutPolicyScoring`). | `ghost-store.js` reads declarative vehicle IDs/tuning; simulation isolation check is strictly stronger than before. |
| `test/reference-ghost.test.mjs` | Added `'./session-config.js'`, `'./vehicles.js'` to static import allowlist; added code-line isolation assertion. | `reference-ghost.js` validates vehicle IDs via shared helpers while remaining strictly isolated from simulation/storage internals. |
| `test/scoring-version-records.test.mjs` | Added read-only helpers `'availableFor'`, `'readOnlyFor'`, `'refresh'` to `Object.keys(records)` allowlist. | Exposes per-vehicle availability and cross-tab menu refresh without adding any public write API. |
| `test/support/ghost-compatibility.mjs` | Added `VEHICLE_SIMULATION_SOURCES`, `vehicleDriveHash()`, `vehicleSourcesHash()`; existing Muscle hashes completely untouched. | Establishes partitioned hash-pinned compatibility contract for Roadster/Street/Sport. |
| `test/vehicles-r2b.test.mjs` & `test/vehicles-r2b-browser.mjs` | Updated temporary pre-R3 "non-Muscle persistence disabled" assertions to assert R3 enabled persistence + untouched Muscle keys + retained Tour/Tutorial locks. | Supersedes R2B temporary placeholder gate now that R3 implements vehicle-aware persistence. |
| `test/garage-r2c.test.mjs` & `test/garage-r2c-browser.mjs` | Updated temporary pre-R3 `protectedData` / Gymkhana placeholder assertions to assert R3 enabled persistence (`tourLocked: id !== 'muscle'`, writable Roadster Gymkhana UI, uncalibrated-medal copy). | Supersedes R2C temporary placeholder gate while preserving all Garage layout, badge, preview, and Tour-lock assertions. |
