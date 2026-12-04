# Mini Drifters v0.11.0 — R4 Deterministic Parity & Frozen Module Verification

## 1. Frozen Vehicle & Simulation Diff Audit

R4 explicitly froze all vehicle physics, steering, weight transfer, acceleration, torque curves, transmission, collision geometry, rendering, engine audio, Sport turbo behavior, Sport Power S2 recovery, and drift scoring formulas.

### Diff Against Accepted R3A Candidate (`8a5c89875247eade414a762e1c102e42e2366b8a`)

Checked across all 22 frozen simulation, rendering, audio, and challenge-geometry modules:

- `src/physics.js`, `src/vehicle-physics.js`, `src/vehicles.js`, `src/tuning.js`, `src/handling.js`
- `src/scoring.js`, `src/spinout-policy.js`, `src/laps.js`, `src/game.js`, `src/controls.js`
- `src/obstacles.js`, `src/track.js`, `src/gymkhana.js`
- `src/render.js`, `src/vehicle-render.js`
- `src/audio.js`, `src/audio-voices.js`, `src/audio-telemetry.js`, `src/vehicle-audio.js`, `src/coyote.js`, `src/coyote-model.js`, `src/getaway-sfx.js`

**Result:** `git diff 8a5c898 -- <all 22 modules>` = **0 lines changed**.

### Muscle Parity in Modified Competition Modules

In every competition module modified for R4:
- `src/tour.js`: `VEHICLE_PAR.muscle === PAR` (exact frozen reference to v0.9.0/v0.10.0 `PAR`). Exact 20,400-case Muscle Championship SHA-256 hash in `test/tour.test.mjs` (`665e26b9...`) passes verbatim.
- `src/medals.js`: `VEHICLE_MEDAL_TARGETS.muscle === MEDAL_TARGETS` (exact frozen reference to v0.7.0/v0.10.0 targets). All `test/medals.test.mjs` assertions pass verbatim.
- `src/getaway-urban.js` & `src/getaway-driver.js`: `pursuerTuningForVehicle(P, 'muscle') === P` (exact unchanged reference); `VEHICLE_URBAN_TARGETS` leaves Muscle `TARGETS` verbatim. All `test/getaway-urban.test.mjs`, `test/getaway-showmanship.test.mjs`, and `test/getaway-driver.test.mjs` accepted-run hashes pass verbatim.

## 2. Bit-for-Bit Parity Harness (`verify-parity.mjs`)

Executed `node research/v0.11.0-r2b-vehicles/harness/verify-parity.mjs` against the R4 candidate (raw output archived at `research/v0.11.0-r4-gameplay/results/parity-results.json`):

| Parity Group | Checks | Result | Max Numerical Delta |
|---|---|---|---|
| Muscle vs Published v0.10.0 (`9cfffde`) | 24 / 24 | **EXACT** | `0.000000` |
| R1 Lineup (Roadster / Street / Sport Classic) vs R1 Lab | 60 / 60 | **EXACT** | `0.000000` |
| Sport Power S2 vs R2A Lab | 12 / 12 | **EXACT** | `0.000000` |
| R2A Standalone S2 Recovery Scenarios | 3 / 3 | **EXACT** | `0.000000` |
| FM I4 Audio Mapper & Gearbox Tuning (`roadster`, `street`, `sport`) | 3 / 3 | **EXACT** | `0.000000` |
| **TOTAL** | **102 / 102** | **100% BIT-FOR-BIT EXACT** | **`0.000000`** |

## 3. Ghost Compatibility Hashes (`test/support/ghost-compatibility.mjs`)

All five compatibility hashes remain 100% identical to R3A (`8a5c898`) and Muscle baseline (`9cfffde`):

| Hash | Value | Status |
|---|---|---|
| `sources` (Muscle v0.10.0) | `c3142f0657f08e250dc9753c83ba3f45540e6c5f0675e747ef6aa9409ff83c0f` | **UNCHANGED** |
| `drive` (Muscle v0.10.0) | `55a2f626c349285a2081cb34417ca21147fbf90fdf49bcf6e758773539808849` | **UNCHANGED** |
| `geometry` (All 7 tracks) | `4f034d15eb88558b1b923afd14f21f060c25495d68f55f363c2be7dd63e4371a` | **UNCHANGED** |
| `vehicleSources` (v0.11.0) | `4f16deae27d5b6081b7301dce6436bca8eb1f9984923d51b408aa500f1f34b08` | **UNCHANGED** |
| `vehicleDrive` (v0.11.0) | `38b8685590ea48065f2e7cc189ff96aab98b2618f1388bad2cbcb71284f74df5` | **UNCHANGED** |

`GHOST_COMPATIBILITY = 1` and `VEHICLE_GHOST_COMPATIBILITY = 1` remain unbumped, guaranteeing zero invalidation of saved Muscle or non-Muscle reference ghosts.
