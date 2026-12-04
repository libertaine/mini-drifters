# Mini Drifters v0.11.0 — R4 Qualification & Test Results

## 1. Final Clean Unbroken Qualification (Candidate `5b082f9cee4a26afafedf82d6c7f64fa8af27dcb`)

- **Command:**
  `npm run test:qualify -- --concurrency 2 --playwright D:\Projects\Steeped-in-Trouble\node_modules\playwright\index.mjs --out tmp/r4-qualify-clean`
- **Invocation ID:** `b19821ac-20b9-4ad8-97b6-e5bbc8a77c75`
- **Archived Summary:** `research/v0.11.0-r4-gameplay/results/qualification-summary.json`
- **Verdict:** **QUALIFICATION PASSED** — first unbroken run on exact committed candidate `5b082f9`, **zero retries**, **zero failures**, `exitCode = 0`, `1,706.52 s`.

### Summary Totals

| Layer | Planned | Executed | Passed | Failed | TODO | Elapsed |
|---|---:|---:|---:|---:|---:|---:|
| Unit suite (`node --test test/*.test.mjs`, 58 files) | 1 | 1 (`1,121` tests) | **1,120** | **0** | 1\* | `34.75 s` |
| Isolated browser suites (Chromium + Firefox, concurrency 1) | 6 | 6 | **6** | **0** | 0 | `608.77 s` |
| Concurrent browser suites (Chromium + Firefox, concurrency 2) | 27 | 27 | **27** | **0** | 0 | `1,063.00 s` |
| **Total Registered Browser Suites** | **33** | **33** | **33** | **0** | **0** | **`1,706.52 s`** |

*\*Pre-existing accepted Dockyard chicane concrete-cut TODO (`test/environment.test.mjs:418`), untouched by R4.*

### All 33 Browser Suites (Chromium + Firefox)

| # | Suite | Phase | Group | Elapsed | Status |
|---:|---|---|---|---:|---|
| 1 | `test:gameplay-audio:browser` | isolated | `audio-lessons` | 104.66 s | PASS |
| 2 | `test:radio:browser` | isolated | `audio-lessons` | 80.06 s | PASS |
| 3 | `test:tutorial:browser` | isolated | `audio-lessons` | 182.32 s | PASS |
| 4 | `test:wheelspin:browser` | isolated | `audio-lessons` | 77.90 s | PASS |
| 5 | `test:showmanship:browser` | isolated | `gymkhana-getaway` | 134.83 s | PASS |
| 6 | `test:r2-polish:browser` | isolated | `circuits` | 29.00 s | PASS |
| 7 | `test:records:browser` | concurrent-c2 | `circuits` | 186.35 s | PASS |
| 8 | `test:controller:browser` | concurrent-c2 | `menus-input` | 59.43 s | PASS |
| 9 | `test:browser` | concurrent-c2 | `menus-input` | 33.43 s | PASS |
| 10 | `test:audio:browser` | concurrent-c2 | `audio-lessons` | 8.67 s | PASS |
| 11 | `test:coyote:browser` | concurrent-c2 | `audio-lessons` | 9.17 s | PASS |
| 12 | `test:ghost:browser` | concurrent-c2 | `circuits` | 53.89 s | PASS |
| 13 | `test:reference-ghost:browser` | concurrent-c2 | `circuits` | 49.06 s | PASS |
| 14 | `test:menus:browser` | concurrent-c2 | `menus-input` | 27.67 s | PASS |
| 15 | `test:tracks:browser` | concurrent-c2 | `circuits` | 209.44 s | PASS |
| 16 | `test:scoring:browser` | concurrent-c2 | `circuits` | 6.39 s | PASS |
| 17 | `test:handling:browser` | concurrent-c2 | `menus-input` | 359.35 s | PASS |
| 18 | `test:gymkhana:browser` | concurrent-c2 | `gymkhana-getaway` | 64.91 s | PASS |
| 19 | `test:medals:browser` | concurrent-c2 | `gymkhana-getaway` | 29.69 s | PASS |
| 20 | `test:dockyard-slalom:browser` | concurrent-c2 | `menus-input` | 126.54 s | PASS |
| 21 | `test:environment:browser` | concurrent-c2 | `circuits` | 13.33 s | PASS |
| 22 | `test:categories:browser` | concurrent-c2 | `gymkhana-getaway` | 39.99 s | PASS |
| 23 | `test:getaway:browser` | concurrent-c2 | `gymkhana-getaway` | 79.14 s | PASS |
| 24 | `test:getaway-records:browser` | concurrent-c2 | `gymkhana-getaway` | 232.55 s | PASS |
| 25 | `test:analytics:browser` | concurrent-c2 | `menus-input` | 94.93 s | PASS |
| 26 | `test:getaway-driver:browser` | concurrent-c2 | `audio-lessons` | 126.06 s | PASS |
| 27 | `test:circuits-r1:browser` | concurrent-c2 | `circuits` | 60.83 s | PASS |
| 28 | `test:tour:browser` (untouched v0.10.0) | concurrent-c2 | `audio-lessons` | 80.18 s | PASS |
| 29 | `test:vehicles-r2b:browser` | concurrent-c2 | `audio-lessons` | 26.36 s | PASS |
| 30 | `test:garage-r2c:browser` | concurrent-c2 | `gymkhana-getaway` | 16.80 s | PASS |
| 31 | `test:persistence-r3:browser` | concurrent-c2 | `audio-lessons` | 22.11 s | PASS |
| 32 | `test:vehicle-identity-r3a:browser` | concurrent-c2 | `circuits` | 60.10 s | PASS |
| 33 | `test:gameplay-r4:browser` *(NEW in R4)* | concurrent-c2 | `menus-input` | 29.67 s | PASS |

## 2. Additional Verification Suites Executed

| Check | Scope | Result |
|---|---|---|
| `verify-parity.mjs` | 102 checks (Muscle vs v0.10.0, R1 lineup, Sport Power S2, audio mappers) | **102 / 102 EXACT (`0.000000`)** |
| `test/support/ghost-compatibility.mjs` | 5 hashes (`sources`, `drive`, `geometry`, `vehicleSources`, `vehicleDrive`) | **5 / 5 UNCHANGED** |
| `harness/r4-tour-audit.mjs` | 1,200 full Tours, cross-vehicle poisoning, 16-pair multi-tab matrix, 40 live downgrade trials (`portable-v010` + `live-v010`), medal boundaries | **19,959 / 19,959 checks PASS (`0` fail, `293 ms`)** |
| `git diff 8a5c898 -- <22 frozen modules>` | Physics, vehicles, scoring, S2, rendering, audio, Gymkhana geometry | **0 lines changed** |

## 3. Pre-Commit Development Failures Caught & Fixed (Recorded Separately)

Before committing `5b082f9` and running the clean final qualification above, pre-commit test iterations caught and resolved two genuine defects plus test-authoring adjustments:

1. **Real UI Layout Defect Caught (`1024×600` Getaway Sheet):** When Roadster's calibrated Getaway Showmanship targets (`#challenge-targets`) rendered alongside the multi-word Roadster handling note at `1024×600`, `#gymkhana-menu[data-category="getaway"]` overflowed by `10 px` (`scroll: 10`). **Fix:** Tightened `@media (max-height: 620px)` padding/margins on `#gymkhana-menu[data-category="getaway"]` in `style.css`, restoring zero-scroll fit across all four viewports.
2. **Real Regression Caught (`test/tour-browser.mjs` `D-01` & `R2A-C2 MD-018`):** Inserting `Muscle` inside `settings(t)` broke Muscle's `#tour-continue-text` prefix expected by the untouched v0.10.0 Tour browser suite. **Fix:** Kept Muscle's `settings(t)` concise (`Sprint Tour · Club · Classic`) while displaying `Muscle` explicitly on `#tour-vehicle` (`Muscle · V`) and on every round/result/final eyebrow (`settingsWithVehicle`), allowing untouched `test/tour-browser.mjs` to pass 100% verbatim in Chromium and Firefox.

## 4. Explicit Inventory of Modified Existing Test Assertions

Every modified existing test assertion reflects the intentional lifting of temporary pre-R4 restrictions (zero assertions were weakened; untouched v0.10.0 `test/tour-browser.mjs`, `test/tour.test.mjs`, `test/tour-persistence.test.mjs`, `test/medals.test.mjs`, `test/getaway-*.test.mjs` required **zero** changes):

| File | Assertion(s) Updated | Justification |
|---|---|---|
| `test/garage-r2c.test.mjs:96` | `meta.tourLocked` expected `false` for all 4 vehicles (was `vehicle.identity.id !== 'muscle'`) | R4 unlocks Circuit Tour for all 4 accepted vehicles |
| `test/vehicles-r2b.test.mjs:732-744` | `MUSCLE_ONLY_MODES` expected `['tutorial']` (was `['tutorial', 'tour']`); `resolveSessionConfig({ mode: 'tour', vehicleId: 'roadster' })` resolves Roadster with `lockedToMuscle: false` | R4 unlocks Circuit Tour while preserving Tutorial Muscle Classic lock |
| `test/persistence-r3.test.mjs:307-310` | `isTourUnlockedForVehicle('sport') === true`, `isMedalCalibratedForVehicle('roadster') === true`; added explicit `false` checks for unknown/retired IDs | R4 unlocks Tour & calibrated medals for valid vehicles only |
| `test/persistence-r3.test.mjs:598-621` | Roadster Tour now writes to `VEHICLE_TOUR_STORE_KEYS.roadster` (`mini-drifters-tour-roadster-v1`), leaving `mini-drifters-tour-v1` strictly Muscle-only; corrupt key checks cover both Muscle and Roadster namespaces | Implements R3-V mandatory downgrade-safe Tour separation |
| `test/persistence-r3.test.mjs:805-872` | Added active Sport Tour to downgrade cycle and ran live downgrade verification unconditionally against portable `test/support/v010/` PLUS `D:/Projects/mini-drifters` when present | Strengthens downgrade test portability & coverage |
| `test/persistence-r3.test.mjs:947-950` | `resolveSessionConfig({ mode: 'tour', vehicleId: vid })` expects `tour.vehicleId === vid`, `lockedToMuscle === false` | R4 multi-vehicle Circuit Tour |
| `test/garage-r2c-browser.mjs:162-167, 264, 274-279, 307-309` | `tourLockedAttr === 'false'` for all 4 cars; Roadster Gymkhana checks calibrated targets (`3` items + `Bronze:`); `#tour-vehicle` checks active vehicle pill (`Sport · V`, `Muscle · V`) opening Garage (`Back to Circuit Tour`) | Reflects R4 calibrated Gymkhana medals & multi-vehicle Tour pill |
| `test/vehicles-r2b-browser.mjs:283-286` | Sport Circuit Tour checks `activeVehicle() === 'sport'` and still enforces `tour-locked` on mid-Tour `selectVehicle('muscle')` | Verifies Sport drives Tour while keeping immutable championship lock |
| `test/persistence-r3-browser.mjs:337-338, 354-365` | Roadster Gymkhana checks `3` calibrated targets; Sport Tour menu checks clean Sport slot + `Other active Tours: Muscle`, then switches to Muscle to resume v0.10.0 Muscle Tour | Verifies calibrated Gymkhana targets & per-vehicle Tour namespaces |
| `test/vehicle-identity-r3a-browser.mjs:507-549` | Sport Power Circuit Tour verifies `Sport · V`, `Other active Tours: Muscle`, actual Sport physics/blue coupe pixels/audio, dedicated `mini-drifters-tour-sport-v1` key, and byte-for-byte protection of `mini-drifters-tour-v1` | Verifies R4 multi-vehicle Tour identity while keeping Tutorial Muscle Classic checks unchanged |
