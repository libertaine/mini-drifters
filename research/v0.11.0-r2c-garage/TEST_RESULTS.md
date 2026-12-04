# Mini Drifters v0.11.0 R2C — Automated Qualification Evidence

**Accepted Candidate SHA:** `4417696eb8e6ac57736e3036d96aeafcd3423c0b`  
**R2C Closure Adjustment:** Presentation-only badge rename (`S2 RECOVERY` -> `EXTENDED RECOVERY` per owner acceptance feedback; zero physics/spinout/audio/rendering changes)  
**Branch:** `feature/v0.11.0-r2c-garage`  
**Runtime:** Node.js v24.22.1 (Windows x64), Playwright Chromium 156.0.8078.4 & Firefox 157.0

---

## 1. Initial Qualification Failures, Corrected Assertions, and Reruns

To maintain transparent qualification accounting, initial failures encountered during R2C integration, the assertion updates applied, and clean reruns are recorded separately below:

### 1.1 Pre-Qualification Existing-Suite Assertion Updates (Title Menu & Shortcut Inventory)
Adding `#garage-open` under `Getaway`, refreshing the title tagline to `FOUR DRIFT CARS. ZERO GOOD IDEAS.`, and registering `KeyV` (Garage shortcut) updated explicit UI/shortcut inventory snapshots in existing suites (matching the v0.9.0 Circuit Tour title-button precedent — zero behavioral assertions were weakened):
- `test/categories-browser.mjs`: updated expected `.tagline` string (`FOUR DRIFT CARS. ZERO GOOD IDEAS.`).
- `test/analytics-browser.mjs`: added `#garage-open` to title-menu overlap-audit selector list.
- `test/controller-browser.mjs`: added explicit `#garage-open` focus assertion between `getaway` and `how-to-play`.
- `test/ghost.test.mjs`: added `KeyV` to `src/main.js` keyboard code inventory (`KeyG` remains unique).
- `test/gymkhana-browser.mjs`, `test/menus-browser.mjs`, `test/tour-browser.mjs`, `test/tracks-browser.mjs`, `test/handling-browser.mjs`: updated explicit `.title-menu button` word lists and keyboard step counts to include `Garage`.

### 1.2 Initial Full Qualification Run Failures & Corrections
During the initial full `npm run test:qualify --concurrency 2` run of all 30 browser suites:
- **Initial Run Result:** `28 / 30` browser suites passed; **`2 / 30` failed** on stale title-menu focus-traversal counts:
  1. `test:radio:browser`: failed because Tab traversal from `#getaway` to `.options-open` landed on `#how-to-play` (missing 1 `Tab` across the new `#garage-open` button).
  2. `test:tutorial:browser`: failed because `ArrowDown`/`ArrowUp` step counts between `#tracks-open` and `#how-to-play` did not yet include the extra step across `#garage-open`.
- **Corrected Assertions (committed in `4417696`):**
  1. Added one `Tab` step across `#garage-open` in `test/radio-browser.mjs` (line 515).
  2. Added explicit `#garage-open` focus verification and matching `ArrowDown`/`ArrowUp` steps in `test/tutorial-browser.mjs`.
- **Successful Reruns (on `4417696`):**
  - Clean rerun of `test:radio:browser` (Chromium & Firefox): **PASS**.
  - Clean rerun of `test:tutorial:browser` (Chromium & Firefox): **PASS**.
  - Combined result on accepted candidate `4417696`: **30 / 30 browser suites PASS** in both Chromium and Firefox, plus **1,101 PASS / 0 FAIL / 1 pre-existing Dockyard TODO** unit tests.

### 1.3 Post-Acceptance Closure Verification (`EXTENDED RECOVERY` Badge Rename)
Following owner acceptance (10/10 PASS, 4/5 presentation rating, requested rename of `S2 RECOVERY` -> `EXTENDED RECOVERY`):
- Updated `#garage-s2-badge` copy in `index.html` (`Extended Recovery`, rendered uppercase `EXTENDED RECOVERY`), player-facing handling note in `src/garage-ui.js`, and explicit badge text + `1024×600` bay-overlap assertions in `test/garage-r2c.test.mjs` and `test/garage-r2c-browser.mjs`.
- **Post-Rename Reruns:**
  - `npm test`: **1,101 PASS / 0 FAIL / 1 pre-existing Dockyard TODO**.
  - `test:garage-r2c:browser` (Chromium & Firefox, including Sport Power `EXTENDED RECOVERY` badge `1024×600` non-overlap check): **PASS**.
  - `test:vehicles-r2b:browser` (Chromium & Firefox): **PASS**.

---

## 2. Deterministic Simulation & Audio Parity (`verify-parity.mjs`)

Verified against untouched production `v0.10.0` (`9cfffde`) and R1/R2A reference worktree (`6ed0d83`):

| Verification Group | Cases | Result |
|---|---|---|
| Muscle vs Published `v0.10.0` (Classic & Power, all 7 tracks + Getaway) | 24 / 24 | **100% BIT-FOR-BIT EXACT** |
| R1 Lineup (Roadster, Street, Sport Classic vs R1 Lab) | 60 / 60 | **100% BIT-FOR-BIT EXACT** |
| Sport Power S2 vs R2A Lab | 12 / 12 | **100% BIT-FOR-BIT EXACT** |
| R2A Standalone S2 Recovery / Spinout / Anti-Hover Scenarios | 3 / 3 | **100% BIT-FOR-BIT EXACT** |
| FM I4 Audio Mapper & Gearbox Tuning (`roadster`, `street`, `sport`) | 3 / 3 | **tuningMatch=true, maxMapperDiff=0** |

**Overall Parity Verdict:** **PASS — 100% BIT-FOR-BIT EXACT**

---

## 3. Unit Test Suite (`npm test`)

- **Command:** `node --test test/*.test.mjs`
- **Result:** **1,101 PASS / 0 FAIL / 1 pre-existing Dockyard chicane TODO** (`1,102` total tests)
- **R2C Unit Coverage (`test/garage-r2c.test.mjs`):**
  - Dedicated `'mini-drifters-vehicle'` key isolation, `'muscle'` default, zero writes on read, null/throwing storage resilience.
  - Round-trip storage for all 4 valid IDs; safe rejection & `'muscle'` fallback for unknown, uppercase, retired (`roadster-a`, `roadster-b`, `roadster-c`), and non-string values.
  - `vehicleRatings` finite integer bounds (`35..98`) and authentic spec ordering across all 8 vehicle × handling configurations.
  - `vehicleShowcaseMeta` exact scoping (`s2Active: true` exclusively on `sport` + `revised`; `protectedData: true` exclusively on non-Muscle).
  - Production hygiene: `dev/r2b-vehicle-bar.js` & `dev/` removed, `server.mjs` free of `DEV_VEHICLES` injection, refreshed slogan & `Extended Recovery` badge verified, zero audio or `roadster-lab` references in `src/garage-ui.js` and `src/vehicle-preferences.js`.

---

## 4. Full Cross-Browser Regression Matrix (Chromium & Firefox)

| # | Suite | Group | Initial Run | Correction / Rerun | Final Chromium | Final Firefox |
|---|---|---|---|---|---|---|
| 1 | `test:garage-r2c:browser` *(new R2C)* | `gymkhana-getaway` | PASS | Re-verified after badge rename | PASS | PASS |
| 2 | `test:vehicles-r2b:browser` *(updated for Garage)* | `audio-lessons` | PASS | Re-verified after badge rename | PASS | PASS |
| 3 | `test:browser` *(smoke)* | `menus-input` | PASS | — | PASS | PASS |
| 4 | `test:menus:browser` | `menus-input` | PASS | — | PASS | PASS |
| 5 | `test:categories:browser` | `gymkhana-getaway` | PASS | — | PASS | PASS |
| 6 | `test:controller:browser` | `menus-input` | PASS | — | PASS | PASS |
| 7 | `test:handling:browser` | `menus-input` | PASS | — | PASS | PASS |
| 8 | `test:tracks:browser` | `circuits` | PASS | — | PASS | PASS |
| 9 | `test:circuits-r1:browser` | `circuits` | PASS | — | PASS | PASS |
| 10 | `test:tour:browser` | `audio-lessons` | PASS | — | PASS | PASS |
| 11 | `test:records:browser` | `circuits` | PASS | — | PASS | PASS |
| 12 | `test:scoring:browser` | `circuits` | PASS | — | PASS | PASS |
| 13 | `test:ghost:browser` | `circuits` | PASS | — | PASS | PASS |
| 14 | `test:reference-ghost:browser` | `circuits` | PASS | — | PASS | PASS |
| 15 | `test:gymkhana:browser` | `gymkhana-getaway` | PASS | — | PASS | PASS |
| 16 | `test:medals:browser` | `gymkhana-getaway` | PASS | — | PASS | PASS |
| 17 | `test:dockyard-slalom:browser` | `menus-input` | PASS | — | PASS | PASS |
| 18 | `test:environment:browser` | `circuits` | PASS | — | PASS | PASS |
| 19 | `test:getaway:browser` | `gymkhana-getaway` | PASS | — | PASS | PASS |
| 20 | `test:showmanship:browser` | `gymkhana-getaway` | PASS | — | PASS | PASS |
| 21 | `test:getaway-records:browser` | `gymkhana-getaway` | PASS | — | PASS | PASS |
| 22 | `test:getaway-driver:browser` | `audio-lessons` | PASS | — | PASS | PASS |
| 23 | `test:analytics:browser` | `menus-input` | PASS | — | PASS | PASS |
| 24 | `test:r2-polish:browser` | `circuits` | PASS | — | PASS | PASS |
| 25 | `test:gameplay-audio:browser` | `audio-lessons` | PASS | — | PASS | PASS |
| 26 | `test:radio:browser` | `audio-lessons` | **FAIL** *(stale Tab count)* | Updated Tab count -> Rerun PASS | PASS | PASS |
| 27 | `test:tutorial:browser` | `audio-lessons` | **FAIL** *(stale ArrowDown count)* | Updated ArrowDown/Up count -> Rerun PASS | PASS | PASS |
| 28 | `test:wheelspin:browser` | `audio-lessons` | PASS | — | PASS | PASS |
| 29 | `test:audio:browser` | `audio-lessons` | PASS | — | PASS | PASS |
| 30 | `test:coyote:browser` | `audio-lessons` | PASS | — | PASS | PASS |

---

## 5. R2C-Specific Browser Verification Highlights

- **Four Vehicle Previews & Dynamic Title Poster:** Verified 4 distinct non-blank `#garage-stage` canvas hashes, 4 distinct `.garage-thumb` card hashes, and 4 distinct Title poster hero-car hashes across Muscle, Roadster, Street, and Sport in both Chromium and Firefox.
- **Responsive Layout Matrix:** Verified zero scrolling, zero clipping, zero overlap (including `#garage-car-footprint` vs `#garage-s2-badge` `EXTENDED RECOVERY` at `1024×600`), and 100% element reachability across `1024×600`, `1280×720`, `1366×768`, and `1920×1080` under both default poster fonts and `Arial, sans-serif` fallback.
- **Reduced Motion:** Verified pixel-identical `#garage-stage` across frames under `prefers-reduced-motion: reduce`.
- **Cross-Input & Persistence:** Verified keyboard (`V`, arrows, `1`–`4`, `H`, `Enter`, `Escape`), mouse, standard Gamepad, reload persistence under `'mini-drifters-vehicle'`, safe `'muscle'` fallback on corrupt/retired storage values, zero writes on initial load, and byte-for-byte protection of existing Muscle records and Tour saves.
- **Live Frame Performance (`test:vehicles-r2b:browser` post-badge-rename rerun):**

| Vehicle | Chromium Avg / P95 (ms) | Firefox Avg / P95 (ms) |
|---|---|---|
| Muscle | 16.12 / 16.80 | 16.02 / 16.68 |
| Roadster | 16.17 / 16.70 | 15.97 / 16.68 |
| Street | 16.12 / 16.70 | 16.09 / 16.68 |
| Sport | 16.14 / 16.70 | 16.28 / 16.68 |
