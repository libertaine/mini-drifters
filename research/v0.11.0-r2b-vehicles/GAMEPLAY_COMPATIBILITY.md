# Mini Drifters v0.11.0 R2B — Gameplay Mode Compatibility & Boundaries

## 1. Mode Readiness Matrix

All five gameplay mode categories were audited and integrated at the production session boundary (`src/game.js`, `src/session-config.js`, `src/gymkhana.js`, `src/getaway-urban.js`, `src/getaway-driver.js`, `src/main.js`). Balancing decisions (vehicle-specific medal targets, Tour PAR values, rival scores, and police pursuit pacing) remain intentionally deferred to **R4**, and storage migration remains deferred to **R3**.

| Mode Category | Vehicles in R2B Preview | Physics / Collision / S2 Wiring | Persistence in R2B | Temporary R2B Restrictions & R4 Dependencies |
|---|---|---|---|---|
| **1. Circuit Driving (all 7 circuits)** | All 4 (`muscle`, `roadster`, `street`, `sport`) | Complete: 5-pt capsule & circle collisions, vehicle-scaled camera/speed lines/curb FX, S2 exclusively on Sport Power, vehicle-unique previous-lap ghost | Muscle persists normally; Roadster/Street/Sport write-protected | None for driving; per-vehicle records & saved reference ghosts await **R3** |
| **2. Practice Pad** | All 4 | Complete: free open-asphalt driving with vehicle physics, rendering, audio, and S2 on Sport Power | Never persists (by design across all vehicles) | None |
| **3. Driving Lesson / Tutorial** | **Locked to `muscle` + `classic`** | `resolveSessionConfig({ mode: 'tutorial' })` and `startTutorial()` explicitly lock vehicle to `MUSCLE_VEHICLE` + `LESSON_HANDLING` | Never persists | **Temporary R2B restriction:** Lesson prompts and slip/handbrake progression gates were written and verified for Muscle + Classic. Keep Muscle-only unless future R4/R2C work decides to support tutorial vehicle selection |
| **4. Gymkhana (Precision 180, Linked Drift, One Drift, Slalom Sprint)** | All 4 | Complete: `knockCones()` reads each vehicle's `dimensions.halfLength` / `dimensions.halfWidth` (exact `2.45 × 1.15 m` parity for Muscle; narrower footprints for Roadster/Street/Sport); `linkedChallenge` routes Sport Power through `stepSpinoutPolicyScoring()` | Muscle persists normally; Roadster/Street/Sport write-protected (`src/gymkhana-records.js`) | Displayed medal thresholds remain v0.10.0 Muscle targets; per-vehicle medal calibration is deferred to **R4**, per-vehicle records to **R3** |
| **5a. Getaway Drift (`Get the Footage` — Industrial & Downtown)** | All 4 | Complete: player breakables check `vehicle.dimensions.carRadius` (police cruisers remain `TUNING.carRadius`), urban night headlight cones use per-vehicle origin/range/width, scoring routes Sport Power through S2 | Muscle persists normally; Roadster/Street/Sport write-protected (`src/getaway-records.js`) | Showmanship medal targets and police pursuit top-speed/capture pacing remain v0.10.0 Muscle calibration; per-vehicle calibration deferred to **R4**, records to **R3** |
| **5b. Getaway Driver (Downtown stealth/escape)** | All 4 | Complete: player breakables check `vehicle.dimensions.carRadius`, scoring routes Sport Power through S2, siren/busted audio untouched | Muscle counts persist normally; Roadster/Street/Sport write-protected (`src/getaway-driver-records.js`) | Police pursuit speeds and attention speed threshold (`45 mph` / `20.1 m/s`) remain v0.10.0 Muscle values; per-vehicle pursuit balancing deferred to **R4**, counts to **R3** |
| **6. Circuit Tour (Sprint / Full, Club / Pro)** | **Locked to `muscle`** | `resolveSessionConfig({ mode: 'tour' })` and `beginTourRound()` explicitly lock rounds to `MUSCLE_VEHICLE`; mid-Tour vehicle switching via dev bar is rejected cleanly (`reason: 'tour-locked'`) | Muscle Tour saves, history, and bests remain 100% intact | **Temporary R2B restriction:** Locking Tour to Muscle prevents uncalibrated non-Muscle runs from polluting `mini-drifters-tour-v1` saves, best scores, or PAR-driven rival standings before **R3** storage identity and **R4** per-vehicle PAR / rival calibration |

---

## 2. Specific Mode Integration Details Verified

- **Cone Footprint Scaling (`src/gymkhana.js`):**
  - `muscle`: `halfLength = 2.45 m`, `halfWidth = 1.15 m` (bit-for-bit identical to v0.10.0 `CAR_HALF_LENGTH` / `CAR_HALF_WIDTH`).
  - `roadster`: `2.01 × 0.97 m`; `street`: `2.12 × 0.99 m`; `sport`: `2.26 × 1.05 m`.
- **Breakable Props (`src/getaway-urban.js`, `src/getaway-driver.js`):**
  - Player car uses `game.vehicle?.dimensions?.carRadius ?? TUNING.carRadius` (`1.75 m` for Muscle — bit-for-bit v0.10.0 parity; `1.44 / 1.50 / 1.59 m` for Roadster / Street / Sport).
  - Police cruisers retain `TUNING.carRadius` (`1.75 m`).
- **Spinout Policy Consistency Across Modes:**
  - `stepSpinoutPolicyScoring()` is invoked identically for Sport Power (`game.spinoutPolicy !== null`) across Circuit driving (`src/game.js`), Gymkhana `Linked Drift` & `One Drift` (`src/gymkhana.js`), `Getaway Drift` (`src/getaway-urban.js`), and `Getaway Driver` (`src/getaway-driver.js`), while all other 7 vehicle × handling pairs execute unmodified `updateScoring()`.
- **Unit & Browser Verification:**
  - `test/vehicles-r2b.test.mjs` steps all 4 vehicles cleanly through Practice, Precision 180, Linked Drift, Slalom Sprint, Getaway Drift (Industrial), and Getaway Driver (Downtown) with zero NaN/crash/mutation.
  - `test/vehicles-r2b-browser.mjs` verifies live Tutorial (`muscle` + `classic`) and Circuit Tour (`muscle`) locks in Chromium and Firefox even when `sport` is pre-selected in the dev preview bar.
