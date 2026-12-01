# Mini Drifters v0.11.0 R2C — Automated Qualification Evidence

**Qualified Candidate SHA:** `4417696eb8e6ac57736e3036d96aeafcd3423c0b`  
**Branch:** `feature/v0.11.0-r2c-garage`  
**Runtime:** Node.js v24.22.1 (Windows x64), Playwright Chromium 156.0.8078.4 & Firefox 157.0

---

## 1. Deterministic Simulation & Audio Parity (`verify-parity.mjs`)

Re-verified against untouched production `v0.10.0` (`9cfffde`) and R1/R2A reference worktree (`6ed0d83`):

| Verification Group | Cases | Result |
|---|---|---|
| Muscle vs Published `v0.10.0` (Classic & Power, all 7 tracks + Getaway) | 24 / 24 | **100% BIT-FOR-BIT EXACT** |
| R1 Lineup (Roadster, Street, Sport Classic vs R1 Lab) | 60 / 60 | **100% BIT-FOR-BIT EXACT** |
| Sport Power S2 vs R2A Lab | 12 / 12 | **100% BIT-FOR-BIT EXACT** |
| R2A Standalone S2 Recovery / Spinout / Anti-Hover Scenarios | 3 / 3 | **100% BIT-FOR-BIT EXACT** |
| FM I4 Audio Mapper & Gearbox Tuning (`roadster`, `street`, `sport`) | 3 / 3 | **tuningMatch=true, maxMapperDiff=0** |

**Overall Parity Verdict:** **PASS — 100% BIT-FOR-BIT EXACT**

---

## 2. Unit Test Suite (`npm test`)

- **Command:** `node --test test/*.test.mjs`
- **Result:** **1,101 PASS / 0 FAIL / 1 pre-existing Dockyard chicane TODO** (`1,102` total tests)
- **New R2C Unit Coverage (`test/garage-r2c.test.mjs`):**
  - Dedicated `'mini-drifters-vehicle'` key isolation, `'muscle'` default, zero writes on read, null/throwing storage resilience.
  - Round-trip storage for all 4 valid IDs; safe rejection & `'muscle'` fallback for unknown, uppercase, retired (`roadster-a`, `roadster-b`, `roadster-c`), and non-string values.
  - `vehicleRatings` finite integer bounds (`35..98`) and authentic spec ordering across all 8 vehicle × handling configurations.
  - `vehicleShowcaseMeta` exact scoping (`s2Active: true` exclusively on `sport` + `revised`; `protectedData: true` exclusively on non-Muscle).
  - Production hygiene: `dev/r2b-vehicle-bar.js` & `dev/` removed, `server.mjs` free of `DEV_VEHICLES` injection, refreshed slogan present, zero audio or `roadster-lab` references in `src/garage-ui.js` and `src/vehicle-preferences.js`.
- **CI Selector & Module Rules (`test/ci-select.test.mjs`, `test/audio-lifecycle.test.mjs`, `test/ghost-store.test.mjs`, `test/qualify.test.mjs`):** All PASS (`src/vehicle-preferences.js` Tier 3 persistence, `src/garage-ui.js` Tier 2 bounded rule, all 30 browser suites balanced across 4 CI groups, `GHOST_COMPATIBILITY = 1`, exact 6 isolated suites preserved).

---

## 3. Full Cross-Browser Regression Qualification (Chromium & Firefox)

All **30/30** Playwright browser suites passed in both **Chromium 156** and **Firefox 157** on the exact current production code (full `npm run test:qualify --concurrency 2` pass for 28/30 suites plus verified clean re-run of `test:radio:browser` and `test:tutorial:browser` after updating their 1-line title-menu Tab/ArrowDown step counts):

| # | Suite | Group | Chromium | Firefox |
|---|---|---|---|---|
| 1 | `test:garage-r2c:browser` *(new R2C)* | `gymkhana-getaway` | PASS | PASS |
| 2 | `test:vehicles-r2b:browser` *(updated for Garage)* | `audio-lessons` | PASS | PASS |
| 3 | `test:browser` *(smoke)* | `menus-input` | PASS | PASS |
| 4 | `test:menus:browser` | `menus-input` | PASS | PASS |
| 5 | `test:categories:browser` | `gymkhana-getaway` | PASS | PASS |
| 6 | `test:controller:browser` | `menus-input` | PASS | PASS |
| 7 | `test:handling:browser` | `menus-input` | PASS | PASS |
| 8 | `test:tracks:browser` | `circuits` | PASS | PASS |
| 9 | `test:circuits-r1:browser` | `circuits` | PASS | PASS |
| 10 | `test:tour:browser` | `audio-lessons` | PASS | PASS |
| 11 | `test:records:browser` | `circuits` | PASS | PASS |
| 12 | `test:scoring:browser` | `circuits` | PASS | PASS |
| 13 | `test:ghost:browser` | `circuits` | PASS | PASS |
| 14 | `test:reference-ghost:browser` | `circuits` | PASS | PASS |
| 15 | `test:gymkhana:browser` | `gymkhana-getaway` | PASS | PASS |
| 16 | `test:medals:browser` | `gymkhana-getaway` | PASS | PASS |
| 17 | `test:dockyard-slalom:browser` | `menus-input` | PASS | PASS |
| 18 | `test:environment:browser` | `circuits` | PASS | PASS |
| 19 | `test:getaway:browser` | `gymkhana-getaway` | PASS | PASS |
| 20 | `test:showmanship:browser` | `gymkhana-getaway` | PASS | PASS |
| 21 | `test:getaway-records:browser` | `gymkhana-getaway` | PASS | PASS |
| 22 | `test:getaway-driver:browser` | `audio-lessons` | PASS | PASS |
| 23 | `test:analytics:browser` | `menus-input` | PASS | PASS |
| 24 | `test:r2-polish:browser` | `circuits` | PASS | PASS |
| 25 | `test:gameplay-audio:browser` | `audio-lessons` | PASS | PASS |
| 26 | `test:radio:browser` | `audio-lessons` | PASS | PASS |
| 27 | `test:tutorial:browser` | `audio-lessons` | PASS | PASS |
| 28 | `test:wheelspin:browser` | `audio-lessons` | PASS | PASS |
| 29 | `test:audio:browser` | `audio-lessons` | PASS | PASS |
| 30 | `test:coyote:browser` | `audio-lessons` | PASS | PASS |

---

## 4. R2C-Specific Browser Verification Highlights

- **Four Vehicle Previews & Dynamic Title Poster:** Verified 4 distinct non-blank `#garage-stage` canvas hashes, 4 distinct `.garage-thumb` card hashes, and 4 distinct Title poster hero-car hashes across Muscle, Roadster, Street, and Sport in both Chromium and Firefox.
- **Responsive Layout Matrix:** Verified zero scrolling, zero clipping, zero overlap, and 100% element reachability across `1024×600`, `1280×720`, `1366×768`, and `1920×1080` under both default poster fonts and `Arial, sans-serif` fallback.
- **Reduced Motion:** Verified pixel-identical `#garage-stage` across frames under `prefers-reduced-motion: reduce`.
- **Cross-Input & Persistence:** Verified keyboard (`V`, arrows, `1`–`4`, `H`, `Enter`, `Escape`), mouse (cards, handling, return pills), standard Gamepad (D-pad into Garage, car & handling selection, `A` confirm, `B` back), reload persistence under `'mini-drifters-vehicle'`, safe `'muscle'` fallback on corrupt/retired storage values, zero writes on initial load, and byte-for-byte protection of existing Muscle records and Tour saves.
- **Live Frame Performance (`test:vehicles-r2b:browser`):**

| Vehicle | Chromium Avg / P95 (ms) | Firefox Avg / P95 (ms) |
|---|---|---|
| Muscle | 16.00 / 16.70 | 16.23 / 16.68 |
| Roadster | 16.36 / 16.70 | 16.35 / 16.68 |
| Street | 15.96 / 16.80 | 15.99 / 16.68 |
| Sport | 16.44 / 16.80 | 16.22 / 16.68 |
