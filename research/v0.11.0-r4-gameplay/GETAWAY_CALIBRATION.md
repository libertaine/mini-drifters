# Mini Drifters v0.11.0 — R4 Getaway Pursuit & Showmanship Calibration

## 1. Root-Cause Diagnosis: Why Unmodified Police Were Unfair to Roadster

The straightaway escape probe (`results/getaway-calibration.json`) and corner-exit diagnostic (`results/deep-dive-calibration.json`) exposed a fundamental mechanical mismatch between Roadster and the Muscle-calibrated `URBAN_PURSUER` (`vMax = 35.0 m/s`, `accel = 8.0 m/s²`, `grip = 10.5 m/s²`, `gripPlan = 11.8 m/s²`):

| Vehicle | Top Speed | 0–60 mph | Straightaway Margin vs Unmodified Police (`35 m/s`) | 15 s Unobstructed End Gap | Corner-Exit Probe (12 m/s exit, 14 m gap) |
|---|---:|---:|---:|---:|---|
| **Muscle** | `42.0 m/s` | `2.65 s` | `+7.0 m/s` | `127.5 m` | Clean escape (`0%` bust) |
| **Sport** | `40.5 m/s` | `3.08 s` | `+5.5 m/s` | `108.5 m` | Clean escape (`0%` bust) |
| **Street** | `38.4 m/s` | `3.39 s` | `+3.4 m/s` | `79.2 m` | Narrow exit squeeze (`accel 8.0` closes momentarily) |
| **Roadster** | `36.2 m/s` | `4.00 s` | **`+1.2 m/s`** | `46.5 m` | **Overtaken and busted (`minGap = 0.0 m`, `endGap = -2.5 m`)!** |

Because Roadster's torque curve (`acceleration = 7.7 m/s²`, `lowFactor = 0.72` off-peak) accelerates slower out of slow corners than `URBAN_PURSUER`'s constant `8.0 m/s²`, police literally ran down a **zero-mistake flat-out Roadster** exiting Industrial's sweeping blocks, depressing pre-R4 Roadster Industrial escape rates to **`29.4%` (`5/17`)** (even `grip_competent` got busted!).

## 2. Calibrated Constant Police Envelopes (`VEHICLE_PURSUER_OVERRIDES`)

R4 introduces constant, deterministic, per-vehicle mechanical cruiser limits in `src/getaway-urban.js` (shared automatically with `src/getaway-driver.js` during `u.mode === 'pursue'`), with **zero rubber-banding**, **zero distance-dependent scaling**, and **exact Muscle preservation**:

| Vehicle | `vMax` | `accel` | `grip` | `gripPlan` | Straightaway Margin | Corner-Exit Probe Result |
|---|---:|---:|---:|---:|---:|---|
| **Muscle** (`muscle`) | `35.0 m/s` (unchanged) | `8.0 m/s²` (unchanged) | `10.5` | `11.8` | `+7.0 m/s` | Unchanged v0.10.0 reference |
| **Sport** (`sport`) | `35.0 m/s` (unchanged) | `8.0 m/s²` (unchanged) | `10.5` | `11.8` | `+5.5 m/s` | Unchanged standard cruiser |
| **Street** (`street`) | **`34.0 m/s`** | **`7.7 m/s²`** | `10.5` | `11.8` | `+4.4 m/s` | Fair corner exits; retains full cornering pressure |
| **Roadster** (`roadster`) | **`32.0 m/s`** | **`6.8 m/s²`** | **`9.8`** | **`11.1`** | `+4.2 m/s` | **`minGap = 9.2 m`, `endGap = 23.9 m`, `0%` bust!** |

*Important design discovery during candidate tuning:* Testing an accel/vMax-only Roadster candidate (`33.0 / 7.4` with unchanged `gripPlan = 11.8`) unexpectedly *dropped* Roadster Power Downtown escapes from `8/8` to `5/8` because the slower cruiser stopped overshooting tight Downtown junctions! Scaling `grip` (`10.5 → 9.8`) and `gripPlan` (`11.8 → 11.1`) proportionally preserved the exact police overshoot/cornering dynamics (`gripPlan / grip ≈ 1.13`), delivering clean escapes across both cities while keeping police lethal whenever the player stalls, spins, or donuts.

## 3. Get the Footage — Before vs After Verification (17 Non-Reckless + 2 Reckless Drivers)

| Vehicle / Mode | Downtown Escape (Pre → Post) | Industrial Escape (Pre → Post) | Reckless Busted (DT / IND) | Post-R4 Medals Earned (DT: G/S/B · IND: G/S/B) |
|---|---|---|---|---|
| **Muscle Classic** | `76.5%` → **`76.5%`** (exact) | `82.4%` → **`82.4%`** (exact) | `2/2` · `2/2` | `0 / 6 / 7` · `6 / 2 / 6` |
| **Muscle Power** | `58.8%` → **`58.8%`** (exact) | `11.8%` → **`11.8%`** (exact) | `2/2` · `2/2` | `2 / 3 / 5` · `1 / 0 / 1` |
| **Roadster Classic** | `100.0%` → **`100.0%`** | `29.4%` → **`64.7%`** (+35.3 pp) | `2/2` · `2/2` | `0 / 7 / 10` · `6 / 2 / 3` |
| **Roadster Power** | `94.1%` → **`94.1%`** | `29.4%` → **`70.6%`** (+41.2 pp) | `2/2` · `2/2` | `0 / 2 / 14` · `5 / 3 / 4` |
| **Street Classic** | `70.6%` → **`76.5%`** (+5.9 pp) | `35.3%` → **`58.8%`** (+23.5 pp) | `2/2` · `2/2` | `0 / 8 / 5` · `5 / 3 / 2` |
| **Street Power** | `52.9%` → **`52.9%`** | `23.5%` → **`41.2%`** (+17.7 pp) | `2/2` · `2/2` | `0 / 4 / 5` · `2 / 5 / 0` |
| **Sport Classic** | `52.9%` → **`52.9%`** (exact) | `35.3%` → **`35.3%`** (exact) | `2/2` · `2/2` | `0 / 3 / 6` · `4 / 1 / 1` |
| **Sport Power** | `41.2%` → **`41.2%`** (exact) | `29.4%` → **`29.4%`** (exact) | `2/2` · `2/2` | `0 / 4 / 3` · `4 / 0 / 1` |

*Note on Downtown scripted Gold:* Just as on accepted Muscle Classic Downtown (`best scripted = 913` vs Gold `1,600`), scripted city bots cannot chain human-style alley-to-block slides through Downtown's tight intersections, so Downtown Gold is intentionally calibrated to human Showmanship skill (anchored directly to Muscle Classic `1,600` / Power `2,600`!).

## 4. Calibrated Showmanship Medal Targets (`VEHICLE_URBAN_TARGETS`)

Maximum destruction-only bonus per city is **`550`** in Downtown (2 fruit stands + 1 barricade) and **`400`** in Industrial. **Every single Silver target across all 4 vehicles and both modes remains strictly above maximum destruction-only bonus**, guaranteeing that smashing props without drifting can earn at most Bronze (escape).

| Vehicle | Downtown Classic (G / S / B) | Downtown Power (G / S / B) | Industrial Classic (G / S / B) | Industrial Power (G / S / B) |
|---|---|---|---|---|
| **Muscle** (unchanged) | `1,600 / 600 / 0` | `2,600 / 900 / 0` | `1,300 / 500 / 0` | `2,300 / 700 / 0` |
| **Roadster** | **`1,000 / 600 / 0`** | **`1,300 / 650 / 0`** | **`950 / 450 / 0`** | **`1,200 / 550 / 0`** |
| **Street** | **`1,400 / 600 / 0`** | **`2,000 / 800 / 0`** | **`1,250 / 500 / 0`** | **`1,900 / 650 / 0`** |
| **Sport** | **`1,600 / 600 / 0`** | **`2,800 / 950 / 0`** | **`1,600 / 550 / 0`** | **`2,800 / 850 / 0`** |

## 5. Getaway Driver Stealth & Chase Balance (`src/getaway-driver.js`)

Across all 4 vehicles × 2 handling modes × 5 patrol phases (`240` runs in `results/getaway-calibration.json`):
- **Stealth outcomes (`Ghost run` / `Low profile`) are already naturally balanced across all four vehicles:** `calm_ghost` achieves `5/5` Ghost runs on every car/mode; `brisk_stealth` achieves `4–5/5` Ghost runs and `0–1/5` Low profile; `fast_evasive` escapes stealthily `3–5/5` on Roadster/Street and `1–3/5` on Muscle/Sport.
- **No patrol, vision-cone, attention-gain, speed-limit, or lose-time thresholds were altered.** Only active-pursuit cruiser physics (`u.mode === 'pursue'`) inherit `pursuerTuningForVehicle(P, vehicleId)` so that if Roadster or Street *is* detected in Getaway Driver, escaping the chase to unlock the safehouse is just as fair as in `Get the Footage`. All Muscle `ACCEPTED_DRIVER`, `ACCEPTED_PATROLS`, and `ACCEPTED_RUNS` bit-for-bit assertions in `test/getaway-driver.test.mjs` pass unchanged.
