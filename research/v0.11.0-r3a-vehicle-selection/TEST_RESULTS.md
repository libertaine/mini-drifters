# Mini Drifters v0.11.0 R3A — Test & Qualification Results

> **Qualified R3A Candidate Commit:** `8a5c89875247eade414a762e1c102e42e2366b8a` (`feature/v0.11.0-r3-persistence`)  
> **Final Clean Unbroken Qualification Verdict (`tmp/r3a-qualify-8a5c898`):**  
> **PASSED (`exitCode: 0`, `1,766.1 s`, `0` failures, `0` retries, `0` missing suites)**
> - **Unit Regression (`57` files):** **`1,112 / 1,112` passed**, `0` failed, `0` skipped, `0` cancelled, `1` pre-existing TODO (`test/environment.test.mjs:419`)
> - **Browser Qualification (Chromium + Firefox):** **`32 / 32` suites passed** (all 31 existing suites + new `test:vehicle-identity-r3a:browser`)
> - **Deterministic Parity (`verify-parity.mjs`):** **`99 / 99` simulation runs + `3 / 3` FM I4 audio profiles — 100% BIT-FOR-BIT EXACT**

---

## 1. Chronological Accounting: Pre-Commit Test Authoring Checks & Final Unbroken Qualification

Per qualification discipline, test-authoring adjustments made while building the new regression suite are documented separately from the final clean unbroken qualification run against committed candidate `8a5c898`.

### 1.1 Pre-Commit New Suite Authoring Adjustments (`test/vehicle-identity-r3a-browser.mjs`)

No production code defects occurred during testing; three test-assertion refinements were made in the new test script prior to committing `8a5c898`:

| Run | Initial Result | Cause in New Test Script | Test Adjustment | Rerun Result |
|---:|---|---|---|---|
| 1 | Failed (`1.3 s`) | `assertVehiclePixels` checked `orangePx === 0` across the entire right half of the Title poster (`[0.5, 0.1, 0.5, 0.85]`), which includes Original circuit's red-orange track curbs (`16,758` curb pixels). | Changed Title poster check to verify visual hash change vs Muscle poster (`sportPoster.hash !== musclePoster.hash`), `sportPoster.bluePx > 100`, and 4 distinct Title poster hashes across all 4 vehicles; kept tight 128×128 asphalt-centered pixel checks during gameplay. | Section 1 passed |
| 2 | Failed (`7.0 s`) | On fresh storage with default Muscle already checked, clicking the already-checked Muscle radio does not fire `change` (intentionally maintaining R2C/R3's zero-startup-write invariant), so `localStorage.getItem('mini-drifters-vehicle')` remained `null` instead of `'muscle'`. | Verified initial fresh-default Muscle keeps `mini-drifters-vehicle === null`, verified all non-Muscle combos persist `vehicleId`, and added an explicit switch-back from Sport -> Muscle verifying `'muscle'` is persisted and survives `page.reload()`. | Section 1 passed, progressed into Section 2 |
| 3 | Failed (`10.4 s`) | `assertVehiclePixels` checked strict `orangePx === 0` on Roadster gameplay render; Roadster's warm tail-light/turn-signal anti-aliasing produced `4` pixels in the orange RGB band (vs `>1,000` pixels for Muscle's body). | Tightened own-body requirement from `> 40` to **`> 300` pixels** and other-car rejection to **`< 30` pixels** across all 4 vehicles (clean separation vs `>1,000` actual body pixels). | **`PASSED` in Chromium & Firefox (`64.4 s`, `exit=0`)** |

### 1.2 Pre-Commit Targeted Sanity Verification

- **Full unit suite (`node --test test/*.test.mjs`):** `1,112` pass, `0` fail, `1` pre-existing TODO (`34.7 s`, `exit=0`), confirming `test/ci-select.test.mjs` (all rules, Tier-2 module ownership, and balanced group timings) passed immediately.
- **Targeted `test/tour-browser.mjs` + `test/garage-r2c-browser.mjs` (Chromium + Firefox):** Both passed (`tour=0 garage=0`).

### 1.3 Deterministic Parity Verification on Committed Candidate `8a5c898`

- **Command:** `node research/v0.11.0-r2b-vehicles/harness/verify-parity.mjs`
- **Archived Output:** [`parity-results.json`](parity-results.json)
- **Result (`exit=0`):**
  - Muscle vs Published `v0.10.0` (`9cfffde`): **`24 / 24` EXACT**
  - R1 Lineup (Roadster / Street / Sport Classic) vs R1 Lab: **`60 / 60` EXACT**
  - Sport Power S2 vs R2A Lab: **`12 / 12` EXACT**
  - R2A Standalone Scenarios: **`3 / 3` EXACT**
  - Audio Mapper & Gearbox Tuning (`i4-roadster`, `i4-street`, `i4-sport`): **`3 / 3` EXACT** (`tuningMatch=true`, `maxMapperDiff=0`)
  - **OVERALL PARITY: `100% BIT-FOR-BIT EXACT`**

### 1.4 Clean Unbroken Final Qualification on Committed Candidate `8a5c898`

- **Candidate Commit:** `8a5c89875247eade414a762e1c102e42e2366b8a` (`feature/v0.11.0-r3-persistence`, clean working tree)
- **Invocation ID:** `5ad62d7e-c2c0-4598-949f-1ada96605bc1`
- **Window:** `2026-12-02T13:23:50.980Z` -> `2026-12-02T13:53:17.086Z` (`1,766.1 s`)
- **Command:** `node scripts/ci/qualify.mjs --concurrency 2 --playwright D:\Projects\Steeped-in-Trouble\node_modules\playwright\index.mjs --out tmp/r3a-qualify-8a5c898`
- **Result:** **`PASSED` (`exitCode: 0`, `0` failures, `0` retries, `problems: []`)**

---

## 2. Complete Clean Final Qualification Matrix (`tmp/r3a-qualify-8a5c898`)

### 2.1 Unit Regression Phase
- **Files executed:** `57` (`test/*.test.mjs`)
- **Tests executed:** `1,113` -> **`1,112` passed, `0` failed, `0` cancelled, `0` skipped, `1` pre-existing TODO** (`test/environment.test.mjs:419`)
- **Duration:** `34.76 s` (`exitCode: 0`)

### 2.2 All 32 Browser Suites (Chromium + Firefox)

| # | Browser Suite | Phase | CI Group | Duration (s) | Status |
|---:|---|---|---|---:|---|
| 1 | `test:gameplay-audio:browser` | isolated (c=1) | `audio-lessons` | `106.51` | **PASSED** |
| 2 | `test:radio:browser` | isolated (c=1) | `audio-lessons` | `82.62` | **PASSED** |
| 3 | `test:tutorial:browser` | isolated (c=1) | `audio-lessons` | `189.51` | **PASSED** |
| 4 | `test:wheelspin:browser` | isolated (c=1) | `audio-lessons` | `79.92` | **PASSED** |
| 5 | `test:showmanship:browser` | isolated (c=1) | `gymkhana-getaway` | `138.48` | **PASSED** |
| 6 | `test:r2-polish:browser` | isolated (c=1) | `circuits` | `31.29` | **PASSED** |
| 7 | `test:records:browser` | concurrent-c2 | `circuits` | `191.56` | **PASSED** |
| 8 | `test:controller:browser` | concurrent-c2 | `menus-input` | `60.10` | **PASSED** |
| 9 | `test:browser` | concurrent-c2 | `menus-input` | `33.75` | **PASSED** |
| 10 | `test:audio:browser` | concurrent-c2 | `audio-lessons` | `8.44` | **PASSED** |
| 11 | `test:coyote:browser` | concurrent-c2 | `audio-lessons` | `8.54` | **PASSED** |
| 12 | `test:ghost:browser` | concurrent-c2 | `circuits` | `55.28` | **PASSED** |
| 13 | `test:reference-ghost:browser` | concurrent-c2 | `circuits` | `52.11` | **PASSED** |
| 14 | `test:menus:browser` | concurrent-c2 | `menus-input` | `29.98` | **PASSED** |
| 15 | `test:tracks:browser` | concurrent-c2 | `circuits` | `212.03` | **PASSED** |
| 16 | `test:scoring:browser` | concurrent-c2 | `circuits` | `6.49` | **PASSED** |
| 17 | `test:handling:browser` | concurrent-c2 | `menus-input` | `373.30` | **PASSED** |
| 18 | `test:gymkhana:browser` | concurrent-c2 | `gymkhana-getaway` | `66.38` | **PASSED** |
| 19 | `test:medals:browser` | concurrent-c2 | `gymkhana-getaway` | `30.40` | **PASSED** |
| 20 | `test:dockyard-slalom:browser` | concurrent-c2 | `menus-input` | `131.07` | **PASSED** |
| 21 | `test:environment:browser` | concurrent-c2 | `circuits` | `13.77` | **PASSED** |
| 22 | `test:categories:browser` | concurrent-c2 | `gymkhana-getaway` | `41.39` | **PASSED** |
| 23 | `test:getaway:browser` | concurrent-c2 | `gymkhana-getaway` | `81.64` | **PASSED** |
| 24 | `test:getaway-records:browser` | concurrent-c2 | `gymkhana-getaway` | `238.93` | **PASSED** |
| 25 | `test:analytics:browser` | concurrent-c2 | `menus-input` | `97.64` | **PASSED** |
| 26 | `test:getaway-driver:browser` | concurrent-c2 | `audio-lessons` | `130.43` | **PASSED** |
| 27 | `test:circuits-r1:browser` | concurrent-c2 | `circuits` | `62.64` | **PASSED** |
| 28 | `test:tour:browser` | concurrent-c2 | `audio-lessons` | `81.26` | **PASSED** |
| 29 | `test:vehicles-r2b:browser` | concurrent-c2 | `audio-lessons` | `28.05` | **PASSED** |
| 30 | `test:garage-r2c:browser` | concurrent-c2 | `gymkhana-getaway` | `18.62` | **PASSED** |
| 31 | `test:persistence-r3:browser` | concurrent-c2 | `audio-lessons` | `25.77` | **PASSED** |
| 32 | **`test:vehicle-identity-r3a:browser` (NEW)** | concurrent-c2 | `circuits` | `64.35` | **PASSED** |

---

## 3. New Regression Coverage Added (`test/vehicle-identity-r3a-browser.mjs`)

Registered in `package.json` (`test:vehicle-identity-r3a:browser`) and `scripts/ci/test-plan.config.mjs` (CI group `circuits`, `seconds: 60`, included in `AUDIO_SUITES`, `CONTROLLER_SUITES`, `audio-voices`, `garage-ui`, and `tour-ui`). Exercises real player UI navigation (zero dev helpers or config injection) in both **Chromium** and **Firefox**:

1. **Exact Owner Sport Power Navigation Sequence:** `Garage -> Sport -> Power -> Title -> Tracks -> Original / Switchback / Dockyard -> Start` verifying title poster visual update, real keyboard throttle driving (`car.speed > 10` & live Sport `car.boost > 0.05`), physics config (`topSpeed=40.5`, capsule collision, `s2-context`), rendered Sport blue pixels (`> 300`, orange `< 30`), `i4-sport` audio, HUD (`Sport · Power`), debug panel (`vehicle sport (S2)` + `boost`), quick restart (`KeyR`), and return to title.
2. **Full 8-Combination Matrix (`4 vehicles × 2 handling modes` across all 7 circuits):** For every combo (`muscle/classic`, `muscle/revised`, `roadster/classic`, `roadster/revised`, `street/classic`, `street/revised`, `sport/classic`, `sport/revised`), drives `Garage -> Title -> full page.reload() -> Tracks -> Start -> live throttle driving -> rendered vehicle pixels -> audio -> KeyR -> 3-lap completion -> record & ghost namespace verification -> return to menu`, verifying 4 distinct title poster renders, 4 distinct gameplay vehicle renders, byte-for-byte Muscle record/ghost preservation during all 6 non-Muscle runs, and explicit switch-back persistence to `'muscle'`.
3. **Restricted Modes & Golden `v0.10.0` Storage:** Seeds the 12-key golden `v0.10.0` fixture, selects **Sport Power**, opens **Circuit Tour**, verifies pre-session Muscle + Sport-kept notices on **both** `#tour-menu` and `#tour-round`, drives the resumed Muscle Tour round (verifying Muscle physics, orange pixels, Coyote audio, and untouched `mini-drifters-vehicle='sport'`), exits Tour (verifying `leaveSession()` restores `audio.vehicleId === 'sport'`), immediately starts a **Tracks** race on Dockyard in **Sport Power**, and repeats the full verification for **Tutorial** (`#help` `#lesson-handling` -> Muscle Classic lesson -> exit -> `audio.vehicleId === 'sport'` -> ordinary Sport Power race).
4. **Keyboard-Only (Including Defect A Regression) & Mocked Gamepad Controller:** Verifies `V -> ArrowRight x3 -> ArrowDown -> ArrowRight -> ArrowDown (#garage-drive) -> ArrowRight (#garage-back)` moves focus without wrapping Sport -> Muscle, navigates back to Title -> Tracks -> Switchback -> Start in Sport Power, and repeats a full mocked Gamepad controller flow from fresh storage through Garage -> Sport Power -> Title -> Tracks -> Dockyard -> Start.
