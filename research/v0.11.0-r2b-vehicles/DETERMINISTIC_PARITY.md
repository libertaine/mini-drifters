# Mini Drifters v0.11.0 R2B — Deterministic Parity & Benchmark Qualification

## 1. Mandatory Gate Verdict

> **RESULT: 100% BIT-FOR-BIT EXACT PARITY ACROSS ALL 99 DETERMINISTIC SIMULATION RUNS AND ALL 3 FM I4 AUDIO PROFILES**

Verification harness: [`harness/verify-parity.mjs`](./harness/verify-parity.mjs) (raw dataset: [`parity-results.json`](./parity-results.json)).
Permanent standalone CI lock: [`test/vehicles-r2b.test.mjs`](../../test/vehicles-r2b.test.mjs) (14 pinned SHA-256 locks verified on every `npm test` run without requiring external worktrees).

---

## 2. Comparison Matrix (22 Per-Tick State Fields)

Every tick (`dt = 1/120 s`, up to `45 s` = `5,400` ticks per run) hashes and compares:
`x, y, heading, vx, vy, speed, forwardSpeed, lateralSpeed, slipAngle, yawRate, steer, wheelAngle, wheelspin, boost, drifting, spinouts, score, comboPoints, bestCombo, lapsCompleted, lastLap, lastImpact`.

| Comparison Group | Reference Baseline | Runs Compared | Exact SHA-256 Parity | Max Numeric Delta |
|---|---|---:|---:|---:|
| **1. Muscle (Classic & Power)** | Published v0.10.0 (`9cfffde`) in `D:\Projects\mini-drifters` | `24` (2 modes × 4 tracks × 3 drivers) | **24 / 24 (100%)** | `0.000000` |
| **2. Roadster (Classic & Power)** | Accepted R1 (`6155707` / `6ed0d83` `r1-control`) | `24` (2 modes × 4 tracks × 3 drivers) | **24 / 24 (100%)** | `0.000000` |
| **3. Street (Classic & Power)** | Accepted R1 (`6155707` / `6ed0d83` `r1-control`) | `24` (2 modes × 4 tracks × 3 drivers) | **24 / 24 (100%)** | `0.000000` |
| **4. Sport Classic** | Accepted R1 (`6155707` / `6ed0d83` `r1-control`) | `12` (1 mode × 4 tracks × 3 drivers) | **12 / 12 (100%)** | `0.000000` |
| **5. Sport Power (S2 Policy)** | Accepted R2A S2 (`588d26d` / `6ed0d83` `s2-context`) | `12` (1 mode × 4 tracks × 3 drivers) | **12 / 12 (100%)** | `0.000000` |
| **6. R2A Targeted Scenarios** | Accepted R2A S2 (`588d26d` / `6ed0d83` `s2-context`) | `3` (tight-corner recovery, no-countersteer spin, HB-held spin) | **3 / 3 (100%)** | `0.000000` |
| **7. FM I4 Audio Mappers & Gearbox Tuning** | Accepted R1 (`roadster-lab/roadster-audio.js`) | `3` (`i4-roadster`, `i4-street`, `i4-sport` × 5 RPM/load/boost/BOV points) | **3 / 3 (100%)** | `0.000000` |

**Unexplained divergences:** `0`.
**Existing v0.10.0 regression locks preserved untouched:**
- `test/controller.test.mjs` & `test/handling.test.mjs`: `6 / 6` v0.2.0 (`0239cc1`) keyboard & controller Classic baselines exact.
- `test/ghost-store.test.mjs`: All 16 pinned `SIMULATION_SOURCES` SHA-256 hashes, `driveHash`, and `geometryHash` unchanged (`GHOST_COMPATIBILITY = 1`).
- `test/handling.test.mjs`: `classic: a28e0bdc`, `revised: fbaaabad` tuning fingerprints unchanged.

---

## 3. Sample Drift-Driver Parity Hashes (45 s, 5,400 Ticks)

| Configuration | Track | Candidate SHA-256 (Prefix) | Reference Match | Laps | Best Lap (s) | Score | Spinouts |
|---|---|---|---|---:|---:|---:|---:|
| `muscle / classic` | Original | `fc3ee06e3530d4bc` | v0.10.0 Exact | 0 | -- | 253 | 1 |
| `muscle / classic` | Dockyard | `4a33e3d165e31ffe` | v0.10.0 Exact | 1 | 37.575 | 968 | 1 |
| `muscle / revised` | Switchback | `b984b8a87662a570` | v0.10.0 Exact | 0 | -- | 1,518 | 1 |
| `muscle / revised` | Dockyard | `5fdbc3c55fabd25e` | v0.10.0 Exact | 1 | 40.533 | 631 | 1 |
| `roadster / classic` | Original | `53c0f78f199030fc` | R1 Exact | 0 | -- | 1,322 | 0 |
| `roadster / revised` | Dockyard | `3ccfda863cf92706` | R1 Exact | 1 | 37.967 | 1,105 | 1 |
| `street / classic` | Switchback | `3299afa938fd7170` | R1 Exact | 0 | -- | 1,752 | 1 |
| `street / revised` | Dockyard | `01daa9838688be58` | R1 Exact | 1 | 38.617 | 2,526 | 0 |
| `sport / classic` | Original | `e88ad9b0635afd39` | R1 Exact | 0 | -- | 274 | 2 |
| `sport / classic` | Dockyard | `3958f1c5f08d4287` | R1 Exact | 0 | -- | 778 | 2 |
| `sport / revised` (S2) | Original | `ceb7bb46c0623cfa` | R2A S2 Exact | 0 | -- | 2,595 | 0 |
| `sport / revised` (S2) | Switchback | `51d71e2449a98fff` | R2A S2 Exact | 0 | -- | 1,806 | 1 |
| `sport / revised` (S2) | Dockyard | `c83bb51e81e58247` | R2A S2 Exact | 1 | 38.883 | 1,116 | 0 |
| `sport / revised` (S2) | Runway 27 | `1b384aa9a99529e2` | R2A S2 Exact | 0 | -- | 2,785 | 1 |

---

## 4. Repeated Representative R1 & R2A Benchmarks (90 s `driftDriver` Runs)

| Vehicle | Handling | Original (Best Lap / Score / Spins) | Switchback (Best Lap / Score / Spins) | Dockyard (Best Lap / Score / Spins) | Top Speed (m/s) |
|---|---|---|---|---|---:|
| **Muscle** | Classic | `59.750 s` / `3,475` / `2` | `61.983 s` / `5,668` / `0` | `36.750 s` / `3,051` / `3` | `40.39` |
| **Muscle** | Power | `73.675 s` / `3,262` / `1` | `71.375 s` / `2,814` / `2` | `40.533 s` / `5,657` / `2` | `38.10` |
| **Roadster** | Classic | `57.533 s` / `2,426` / `0` | `60.792 s` / `3,053` / `0` | `37.042 s` / `1,954` / `1` | `35.65` |
| **Roadster** | Power | `57.117 s` / `3,285` / `0` | `62.175 s` / `1,859` / `0` | `37.967 s` / `2,737` / `1` | `33.61` |
| **Street** | Classic | `55.208 s` / `4,062` / `1` | `60.075 s` / `3,606` / `1` | `36.683 s` / `5,450` / `0` | `37.77` |
| **Street** | Power | `58.717 s` / `4,775` / `0` | `65.800 s` / `1,213` / `2` | `36.525 s` / `5,160` / `0` | `37.56` |
| **Sport** | Classic | `62.875 s` / `1,820` / `5` | `68.050 s` / `4,887` / `3` | `37.392 s` / `5,647` / `2` | `37.60` |
| **Sport (S2)** | Power | `61.125 s` / `2,595` / `0` | `66.942 s` / `6,312` / `1` | `38.883 s` / `4,760` / `1` | `37.60` |

---

## 5. S2 Spinout Policy Verification & Documented R2A Residual Case

- **Scoping verified:** `resolveSpinoutPolicy(vehicle, handlingId)` returns `S2_SPINOUT_POLICY` **exclusively** for `vehicleId === 'sport' && handlingId === 'revised'`, and `null` for all 7 other vehicle × handling combinations.
- **Zero physics assist verified:** Running Sport Power with `S2_SPINOUT_POLICY` vs `null` produces bit-for-bit identical `car` state on every tick (`assert.deepEqual(carB, carA)`).
- **Zero excessive-angle points verified:** `ptsOver75 === 0` across every recovery episode (`angleScore(76°) === 0`).
- **Genuine spinouts & anti-exploit verified:**
  - Reckless Dockyard driving triggers `>= 2` spinouts (identical to R2A).
  - Handbrake-held spins and no-countersteer spins trigger immediately (`<= 0.14 s`).
  - Steady `82°` hover is caught by `hardMaxTime = 0.54 s`.
  - `2 Hz` `68°↔82°` boundary oscillation is caught by the `55°–75°` leaky-bucket re-entry timer (`decayRate = 0.18`).
- **Documented R2A Residual Case (Not Reopened):** As recorded in R2A (`6ed0d83`, `SPORT_HANDLING_COMPARISON.md`), a single extreme synthetic benchmark case (`dockyard / committed`: peak slip `91.3°`, `0.658 s` continuously `>= 75°`, forward velocity briefly reaching `vf = -0.3 m/s`) legitimately triggers `prolonged-recovery` past the `0.54 s` anti-hover cap. Zero clean recoveries below `90°` fail. Per the R2B brief, S2 parameters remain frozen without reopening handling research.
