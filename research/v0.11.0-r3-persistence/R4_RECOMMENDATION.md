# Mini Drifters v0.11.0 — R4 Handoff & Recommendations

## 1. What R3 Completes and Leaves Ready for R4

R3 establishes complete, zero-migration, vehicle-aware persistence across all four production vehicles (`muscle`, `roadster`, `street`, `sport`) while deliberately keeping all gameplay physics, scoring, medal thresholds, Circuit Tour PAR/rivals, and police pursuit pacing frozen at their accepted baselines:

- **Circuit Lap & Drift Records:** Live and independent across all 4 vehicles × 7 circuits × 2 handling modes (`mini-drifters-records-v3` for Muscle; `mini-drifters-vehicle-records-v1` for Roadster, Street, Sport).
- **Saved Reference Ghosts:** Live, partitioned, hash-pinned, and silhouette-accurate across all 56 slots (`mini-drifters-ghosts-v1` + 3 per-vehicle keys).
- **Gymkhana & Getaway Raw Personal Bests + Getaway Driver Counts:** Live and independent for all 4 vehicles (`mini-drifters-gymkhana-v1`, `mini-drifters-getaway-v1`, `mini-drifters-getaway-driver-v1`, plus `mini-drifters-vehicle-*-v1`).
- **Circuit Tour Identity Foundation:** `src/tour.js` and `src/tour-store.js` already validate, persist, summarize, and isolate `vehicleId` across active Tours, Tour history, and 4-part non-Muscle `bestsKey` entries (`length|field|handling|vehicleId`), while `isTourUnlockedForVehicle` keeps Tour entry Muscle-only until R4 calibrates vehicle-specific PAR.

---

## 2. How R3 Persistence Supports R4 Without Re-Migration

### 2.1 Gymkhana & Getaway Medal Calibration
- **Medals are never written to storage.** `src/gymkhana-records.js` and `src/getaway-records.js` store only raw best times (seconds) and raw best scores (integer points), keyed by `(vehicleId, challengeId, handlingId, rulesId)`.
- During R3, `isMedalCalibratedForVehicle(vehicleId)` returns `true` only for `'muscle'`. Non-Muscle players can already drive every Gymkhana and Getaway challenge, set and beat independent personal bests, and see `NEW BEST` feedback, while uncalibrated Muscle medal badges/thresholds are held back with plain-English notes (`"Vehicle medal targets arrive in a future balance update."`).
- **In R4:** Once per-vehicle Gymkhana and Getaway medal thresholds are empirically calibrated (for both Classic and Power handling), R4 simply adds the per-vehicle threshold lookup and enables `isMedalCalibratedForVehicle` for `roadster`, `street`, and `sport`. Every valid raw personal best already earned in R3 will automatically resolve to its calibrated medal on display — **zero storage migration or record reset required**, provided challenge geometry and scoring rules remain unchanged. (If any challenge's scoring or geometry changes in R4, bumping that challenge's `rules` ID cleanly partitions old vs new records without deleting prior data.)

### 2.2 Circuit Tour Unlock & PAR Calibration — **Important Downgrade Caveat**
R3 prepared `src/tour.js` and `src/tour-store.js` with `TOUR_VEHICLE_IDS`, `tourVehicleId()`, immutable mid-Tour vehicle enforcement, and 4-part `bestsKey` (`length|field|handling|vehicleId`). Before R4 unlocks `isTourUnlockedForVehicle` for Roadster, Street, and Sport, R4 must address **two** requirements:

1. **Per-Vehicle PAR Calibration:** Current `PAR` values in `src/tour.js` were calibrated exclusively from 3,584 scripted Muscle runs (`v0.9.0 R2`). Roadster, Street, and Sport have meaningfully different drift-scoring ceilings across circuits and Classic/Power modes (as visible in the R2B/R3 deterministic parity telemetry). R4 must calibrate vehicle-aware `PAR` (and rival field scaling if needed) so Club, National, and Pro fields remain balanced for all four cars.
2. **`v0.10.0` Downgrade Isolation for Non-Muscle Tours (CRITICAL):**
   - Because R3 keeps Tour entry Muscle-only, `mini-drifters-tour-v1` only ever contains 3-part Muscle `bests` keys today, so downgrading from R3 to `v0.10.0` preserves `mini-drifters-tour-v1` cleanly (`test/persistence-r3.test.mjs`, test 9).
   - However, `v0.10.0`'s `validBest()` strictly expects 3-part keys (`length|field|handling`). If R4 writes a 4-part non-Muscle key (`sprint|club|classic|roadster`) directly into `mini-drifters-tour-v1`, opening `v0.10.0` afterwards would flag `mini-drifters-tour-v1` as `status: 'corrupt'` (`issue: 'structure'`).
   - **Recommended R4 approach:** Follow the same Approach A pattern used in R3 — keep Muscle Tours in `mini-drifters-tour-v1` (preserving 100% bidirectional `v0.10.0` compatibility) and store non-Muscle Tours/history/bests in a sibling key (e.g., `mini-drifters-vehicle-tour-v1`), OR explicitly bump `TOUR_RULES_ID` / `TOUR_STORE_VERSION` if `v0.10.0` should treat R4+ Tours as read-only `'unsupported'` rather than `'corrupt'`. Keeping a sibling key is strictly safer because it preserves Muscle Tour readability even after a downgrade.

---

## 3. Recommended R4 Execution Priorities

1. **Circuit Tour PAR & Rival Field Calibration:** Run a deterministic scripted-driver sweep across all 4 vehicles × 7 circuits × 2 handling modes to derive per-vehicle PAR tables, validate Club/National/Pro win rates via Monte Carlo, and choose sibling-key vs rules-version storage isolation before setting `isTourUnlockedForVehicle` to `true` for Roadster/Street/Sport.
2. **Gymkhana Medal Calibration:** Measure achievable times and drift scores for Roadster, Street, and Sport (Classic & Power) across all Gymkhana challenges, define calibrated bronze/silver/gold targets, and flip `isMedalCalibratedForVehicle` while leaving Muscle targets byte-for-byte unchanged.
3. **Getaway (`Get the Footage`) & Getaway Driver Balancing:** Evaluate police pursuit speed, bust margins, and Showmanship scoring across Roadster (nimble/lower top speed), Street (balanced), and Sport (high speed/S2 recovery) without altering Muscle's accepted v0.10.0 pursuit feel.
4. **Ghost Compatibility Discipline:** If R4 leaves `src/vehicles.js`, `src/vehicle-physics.js`, and `src/spinout-policy.js` untouched (calibrating only Tour PAR, Gymkhana medals, and Getaway police/targets), **both** `GHOST_COMPATIBILITY = 1` and `VEHICLE_GHOST_COMPATIBILITY = 1` stay unbroken and zero players lose saved reference ghosts.
5. **Cross-Vehicle Ghost Comparison (Optional Post-v0.11.0):** Intentionally deferred from R3 and not required for v0.11.0 launch; if ever explored later, it should be an explicit opt-in display mode rather than relaxing `decodeEntry`'s strict vehicle identity check.

---

## 4. Gate Status

Per the R3 directive, R4 work has **not** begun. Execution stops cleanly at the R3 independent review and human acceptance gate.
