# Mini Drifters v0.11.0 R2B — Production Vehicle Registry

## 1. Overview & Stable Identifiers

The production vehicle registry lives in [`src/vehicles.js`](../../src/vehicles.js) and defines the four owner-accepted vehicles as deeply frozen (`Object.freeze` recursively) configuration structures validated at module load time.

| Order | Stable ID | Name | Short Name | Role | Frozen Baseline | Default |
|---:|---|---|---|---|---|---|
| 1 | `muscle` | Muscle V8 | Muscle | Heavy rear-drive V8 drift car | Published v0.10.0 (`9cfffde`) | **Yes (`DEFAULT_VEHICLE_ID`)** |
| 2 | `roadster` | Roadster | Roadster | Light open-top naturally-aspirated 5-speed convertible | Accepted R1 (`6155707`) | No |
| 3 | `street` | Street | Street | High-revving JDM 16V ITB liftback | Accepted R1 (`6155707`) | No |
| 4 | `sport` | Sport | Sport | Turbocharged RWD coupe (+ R2A S2 spinout policy in Power) | Accepted R1 (`6155707`) + R2A S2 (`588d26d`) | No |

### Retired Research Identifiers

`RETIRED_RESEARCH_VEHICLE_IDS = Object.freeze(['roadster-a', 'roadster-b', 'roadster-c'])`

These R0 research candidate IDs are never registered in production, never accepted by `vehicleById()` / `resolveVehicle()`, and are permanently reserved against accidental reuse.

---

## 2. Schema Domains (11 Immutable Configuration Domains)

Every vehicle definition conforms to the following validated schema:

1. **`identity`** — `id`, `name`, `shortName`, `category`, `tagline`, `description`
2. **`powertrain`** — `engineAccel`, `topSpeed`, `reverseAccel`, `reverseTopSpeed`, `reverseEngageSpeed`, `brakeStrength`, `coastDrag`, `throttleRiseRate`, `throttleFallRate`, `brakeRiseRate`, `brakeFallRate`, `torqueCurve` (optional multi-segment curve), `turbo` (optional boost/spool/bleed/lift model on Sport)
3. **`chassis`** — `massKg`, `frontAxle`, `rearAxle`, `yawInertia`, `yawDamping`, `lowSpeedFloor`
4. **`steering`** — `steerResponse`, `steerResponseHighSpeed`, `steerReturnBoost`, `maxWheelAngle`, `steerGripMargin`, `counterSteerAuthority`, `casterAssist`, `maxCounterLock`
5. **`tyres`** — `normalLateralGrip`, `frontGripBias`, `rearGripBias`, `frontPeakSlip`, `rearPeakSlip`, `frontSlideGrip`, `rearSlideGrip`, `rearPowerSlideGrip`, `slideFalloff`, `surfaceBlendRate`, `offTrackTraction`, `offTrackEngine`, `offTrackDrag`, `curbTraction`, `curbEngine`
6. **`drift`** — `handbrakeLateralGrip`, `handbrakeEngageRate`, `driftRecovery`, `handbrakeDrag`, `handbrakeThrustCut`, `powerOversteer`, `brakeRearGripLoss`, `stabilityOnset`, `stabilityAssist`, `stabilityHandbrakeScale`, `weightTransfer` (optional lift-off / Scandinavian flick entry transfer)
7. **`powerMode`** — `tractionModel` (`'budget'`), `driveGripRatio`, `driveCorneringCost`, `wheelspinRise`, `wheelspinFall`, `wheelspinGripLoss`, `wheelspinThrustLoss`, `wheelspinFadeFrom`, `wheelspinFadeTo`
8. **`spinoutPolicy`** — `{ classic: null, revised: null | S2_SPINOUT_POLICY }` (only `sport.spinoutPolicy.revised` is `S2_SPINOUT_POLICY`)
9. **`dimensions`** — `length`, `width`, `halfLength`, `halfWidth`, `collisionModel` (`'circle'` or `'capsule'`), `carRadius`, `capsuleHalfSpine`, `capsuleRadius`, `boundingRadius`
10. **`render`** — `style`, `drawScale`, `length`, `width`, `frontAxle`, `rearAxle`, `frontTrack`, `rearTrack`, `skidWidth`, `headlightOrigin`, `headlightRange`, `headlightWidth`, `exhaustLayout`, `bodyRollGain`, `bodyPitchGain`, `palette`, `ghostPalette`, `minimapColor`
11. **`audio`** — static declarative metadata only (`defaultProfile`, `redlineRpm`, `gears`); `src/vehicles.js` never references `AudioContext` or imports audio modules.

---

## 3. Frozen Vehicle Parameter Summary

| Parameter | `muscle` | `roadster` | `street` | `sport` |
|---|---:|---:|---:|---:|
| **Dimensions (`L × W`, m)** | `4.90 × 2.30` | `4.02 × 1.94` | `4.24 × 1.98` | `4.52 × 2.10` |
| **Collision Model** | `circle` (`r = 1.75 m`) | `capsule` (5-pt spine, `r = 0.97 m`) | `capsule` (5-pt spine, `r = 0.99 m`) | `capsule` (5-pt spine, `r = 1.05 m`) |
| **Mass (`massKg`)** | `1680` | `960` | `1020` | `1240` |
| **Top Speed (`m/s`)** | `42.0` (`TUNING`) | `36.2` | `38.4` | `40.5` |
| **Engine Accel (`m/s²`)** | `24.0` (`TUNING`) | `19.6` | `21.2` | `23.2` (+ turbo boost `×1.16`) |
| **Normal Lateral Grip** | `15.5` (`TUNING`) | `18.8` | `17.4` | `16.4` |
| **Power `driveGripRatio`** | `1.30` (`REVISED`) | `1.22` | `1.34` | `1.38` |
| **Power `wheelspinFadeFrom/To`** | `22 / 32 m/s` | `18.5 / 27.0 m/s` | `20.0 / 29.0 m/s` | `21.5 / 31.0 m/s` |
| **Weight Transfer** | `null` (v0.10.0) | Enabled (gentle lift/flick) | Enabled (crisp lift/flick) | Enabled (balanced lift/flick) |
| **Turbo Model** | `null` | `null` | `null` | Enabled (boost spool/bleed/lift) |
| **Spinout Policy (Classic)** | `null` (verbatim `scoring.js`) | `null` | `null` | `null` |
| **Spinout Policy (Power)** | `null` (verbatim `scoring.js`) | `null` | `null` | **`S2_SPINOUT_POLICY` (`s2-context`)** |
| **Render Silhouette** | Native Muscle coupe | Open-top convertible (`#1f7a52`) | Two-tone JDM liftback (`#edf0f3`) | Wide turbo coupe (`#2868b8`) |
| **Skid Width / Body Motion** | `0.58 m` / `0` | `0.42 m` / `0.14 / 0.09` | `0.46 m` / `0.12 / 0.08` | `0.52 m` / `0.09 / 0.06` |
| **Engine Audio Profile** | `coyote` (4-speed, 6,500 RPM) | `i4-roadster` (5-speed, 7,700 RPM) | `i4-street` (5-speed, 8,400 RPM) | `i4-sport` (5-speed, 7,400 RPM) |

---

## 4. Validation & Fail-Safe Resolution Contract

- **Startup self-validation:** `src/vehicles.js` runs `validateVehicleDefinition(vehicle)` on every entry in `VEHICLES` at import time and throws immediately if any invariant fails.
- **Range checks:** Enforces finite positive/bounded ranges for top speed, acceleration, mass, axle geometry, steering angles, tyre grip/slip thresholds, drift recovery, power-mode wheelspin budgets, spinout policy invariants (`validateSpinoutPolicy`), capsule length/width consistency, render geometry, and audio metadata.
- **Fail-safe resolution (`resolveVehicle`):**
  - `undefined` or `null` → returns `MUSCLE_VEHICLE` (preserves backward compatibility for all existing production entry points and tests).
  - Valid string ID (`'muscle'`, `'roadster'`, `'street'`, `'sport'`) → returns the frozen vehicle object.
  - Registered frozen vehicle object → returns immediately.
  - Custom object → runs `validateVehicleDefinition()`; throws `RangeError` if invalid.
  - Unknown, uppercase, empty, or retired research string ID → throws `RangeError` (never silently drives the wrong car).
- **Tuning resolution (`resolveVehicleTuning`):**
  - Rejects unknown handling IDs (such as retired `'tuned'`) with `RangeError`.
  - For `muscle`, returns exact frozen references to `TUNING` (Classic) or `REVISED` (Power) from `src/tuning.js` / `src/handling.js`.
  - For `roadster`, `street`, and `sport`, caches deeply frozen resolved tuning objects so `WeakMap`-keyed ghost rules fingerprints hit deterministically.
