# Mini Drifters v0.11.0 R3 — Deterministic Parity Verification

## 1. Gate Verdict

> **RESULT: 100% BIT-FOR-BIT EXACT PARITY ON R3 CANDIDATE COMMIT `acbb0cd7fc68f728041548eed95426a653d1f335`**  
> **All 99 deterministic simulation runs (24 Muscle vs `v0.10.0`, 60 R1 lineup, 12 Sport Power S2 vs R2A, 3 R2A targeted scenarios) and all 3 FM I4 audio mapper / gearbox profiles match their accepted baselines with `0.000000` numeric delta.**

- **Verified Candidate Commit:** `acbb0cd7fc68f728041548eed95426a653d1f335` (`feature/v0.11.0-r3-persistence`)
- **Verification Harness:** [`research/v0.11.0-r2b-vehicles/harness/verify-parity.mjs`](../v0.11.0-r2b-vehicles/harness/verify-parity.mjs)
- **Raw R3 Parity Output:** [`parity-results.json`](parity-results.json)
- **Standalone CI Locks:** `test/vehicles-r2b.test.mjs` (14 pinned SHA-256 simulation locks), `test/controller.test.mjs` & `test/handling.test.mjs` (v0.2.0 `0239cc1` baselines), `test/ghost-store.test.mjs` (Legacy Muscle `GHOST_COMPATIBILITY = 1` hashes), `test/persistence-r3.test.mjs` (Vehicle-Aware `VEHICLE_GHOST_COMPATIBILITY = 1` hashes).

---

## 2. Full Comparison Matrix (22 Per-Tick State Fields)

Every tick (`dt = 1/120 s`, `5,400` ticks = `45 s` per run) hashes and compares:
`x, y, heading, vx, vy, speed, forwardSpeed, lateralSpeed, slipAngle, yawRate, steer, wheelAngle, wheelspin, boost, drifting, spinouts, score, comboPoints, bestCombo, lapsCompleted, lastLap, lastImpact`.

| Comparison Group | Reference Baseline | Runs Compared | Exact SHA-256 Parity | Max Numeric Delta |
|---|---|---:|---:|---:|
| **1. Muscle (Classic & Power)** | Published `v0.10.0` (`9cfffde`) in `D:\Projects\mini-drifters` | `24` (2 modes × 4 tracks × 3 drivers) | **24 / 24 (100%)** | `0.000000` |
| **2. Roadster (Classic & Power)** | Accepted R1 (`6ed0d83` `r1-control`) | `24` (2 modes × 4 tracks × 3 drivers) | **24 / 24 (100%)** | `0.000000` |
| **3. Street (Classic & Power)** | Accepted R1 (`6ed0d83` `r1-control`) | `24` (2 modes × 4 tracks × 3 drivers) | **24 / 24 (100%)** | `0.000000` |
| **4. Sport Classic** | Accepted R1 (`6ed0d83` `r1-control`) | `12` (1 mode × 4 tracks × 3 drivers) | **12 / 12 (100%)** | `0.000000` |
| **5. Sport Power (S2 Policy)** | Accepted R2A S2 (`6ed0d83` `s2-context`) | `12` (1 mode × 4 tracks × 3 drivers) | **12 / 12 (100%)** | `0.000000` |
| **6. R2A Targeted Scenarios** | Accepted R2A S2 (`6ed0d83` `s2-context`) | `3` (tight-corner recovery, no-countersteer spin, HB-held spin) | **3 / 3 (100%)** | `0.000000` |
| **7. FM I4 Audio Mappers & Gearbox Tuning** | Accepted R1 (`roadster-lab/roadster-audio.js`) | `3` (`i4-roadster`, `i4-street`, `i4-sport`) | **3 / 3 (100%)** | `0.000000` |

**Unexplained divergences:** `0`.

---

## 3. Frozen Gameplay Boundary Verification

Inspection of `git diff c12821f..acbb0cd --stat` confirms zero modifications to any frozen simulation, rendering-silhouette, audio, or gameplay balancing module:
- Unmodified simulation & physics: `src/physics.js`, `src/vehicle-physics.js`, `src/vehicles.js`, `src/spinout-policy.js`, `src/scoring.js`, `src/laps.js`, `src/handling.js`, `src/tuning.js`, `src/controls.js`, `src/track.js`, `src/obstacles.js`, `src/scenery*.js`, `src/dockyard-scenery.js`.
- Unmodified audio & vehicle art: `src/engine-audio.js`, `src/coyote-audio.js`, `src/radio.js`, `src/vehicle-render.js`.
- Unmodified mode balancing: `src/gymkhana.js`, `src/medals.js`, `src/getaway.js`, `src/getaway-driver.js`, `src/police*.js`, `PAR` and `TOUR_FIELDS` in `src/tour.js`.
- Single-line `src/game.js` touch (`line 86`): passes `game.vehicleId` into `createGhost` **only** when `game.vehicleTuning` is present (non-Muscle), leaving Muscle's `game.ghost` JSON structure and hash bit-for-bit identical to `v0.2.0` / `v0.10.0`.

---

## 4. Partitioned Ghost Compatibility Tripwires Verified on `acbb0cd`

| Contract | Constant / Hash | Pinned Value | Status |
|---|---|---|---|
| Legacy Muscle (`v0.6.0`) | `GHOST_COMPATIBILITY` | `1` (`v0.6.0`) | Exact |
| Legacy Muscle | `baselineDrive` (3 circuits) | `58f07dfe5e47bb5b7e0bb66fd3b5edba650697a4f0f9724300d0e5dd42354b99` | Exact |
| Legacy Muscle | `baselineGeometry` (3 circuits) | `ea5f7664d1bf50ae8fb8cfd0eb6bc5b631dc071c15fb29db7c652998796ad2ae` | Exact |
| Legacy Muscle | `drive` (7 circuits) | `55a2f626c349285a2081cb34417ca21147fbf90fdf49bcf6e758773539808849` | Exact |
| Legacy Muscle | `geometry` (7 circuits) | `4f034d15eb88558b1b923afd14f21f060c25495d68f55f363c2be7dd63e4371a` | Exact |
| Legacy Muscle | `sources` (16 files) | `c3142f0657f08e250dc9753c83ba3f45540e6c5f0675e747ef6aa9409ff83c0f` | Exact |
| Vehicle-Aware (`v0.11.0`) | `VEHICLE_GHOST_COMPATIBILITY` | `1` (`v0.11.0`) | Exact |
| Vehicle-Aware (`v0.11.0`) | `vehicleDrive` (42 non-Muscle slots) | `38b8685590ea48065f2e7cc189ff96aab98b2618f1388bad2cbcb71284f74df5` | Exact |
| Vehicle-Aware (`v0.11.0`) | `vehicleSources` (19 files) | `4f16deae27d5b6081b7301dce6436bca8eb1f9984923d51b408aa500f1f34b08` | Exact |
