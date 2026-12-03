# Mini Drifters v0.11.0 — R3-V Independent Findings Disposition

This document tracks every limitation and design note reported by the independent Opus R3-V audit (`D:\Projects\mini-drifters-review-v0.11-r3-v-evidence\REPORT.md`) and its explicit disposition in R4.

## Summary Disposition Matrix

| # | R3-V Documented Limitation | R4 Action | Disposition | Evidence |
|---|---|---|---|---|
| 1 | **Circuit Tour downgrade incompatibility** (`mini-drifters-tour-v1` rejects non-Muscle saves on v0.10.0 as `corrupt`) | **Mandatory architecture fix implemented** | **RESOLVED** | `src/tour-store.js` (`VEHICLE_TOUR_STORE_KEYS`), `test/gameplay-r4.test.mjs`, `LEGACY_DOWNGRADE_VERIFICATION.md` |
| 2 | **Live downgrade test portability** (`persistence-r3.test.mjs` depended on local `D:\Projects\mini-drifters`) | **Extracted frozen verbatim v0.10.0 baseline into `test/support/v010/` with SHA-256 `MANIFEST.json`** | **RESOLVED (PORTABLE)** | `test/support/v010/`, `test/persistence-r3.test.mjs`, `test/gameplay-r4.test.mjs`, `LEGACY_DOWNGRADE_VERIFICATION.md` |
| 3 | **Shared non-Muscle save keys** (Roadster, Street, Sport share storage keys for records, Gymkhana, Getaway, Driver) | Preserved without redesigning R3 persistence architecture | **ACCEPTED / CARRIED FORWARD** | Documented limitation; corruption stays isolated from Muscle keys |
| 4 | **Same-key concurrent writes** (`localStorage` lacks cross-process CAS) | Preserved read-modify-write & revision/snapshot checks; per-vehicle Tour keys reduce cross-vehicle contention | **PRESERVED / IMPROVED FOR TOUR** | `src/tour-store.js`, `test/gameplay-r4.test.mjs`, `test/gameplay-r4-browser.mjs` |
| 5 | **Worst-case ghost storage quota** (56 × 5-min laps ~9.77 MiB > 5 MiB browser quota) | Preserved safe failure (`write failed`, zero eviction, unrelated keys intact) | **ACCEPTED / PRESERVED** | `test/persistence-r3.test.mjs`, `test/persistence-r3-browser.mjs` |
| 6 | **Ghost visual qualification scope** (pixel-level playback previously covered Original only) | **Expanded targeted visual regression to Switchback & Dockyard across vehicles/modes in Chromium & Firefox** | **EXPANDED (TARGETED)** | `test/gameplay-r4-browser.mjs` (Scenario 6: Switchback Roadster/Sport, Dockyard Muscle/Street) |
| 7 | **Deferred gameplay balance** (non-Muscle medals, Tour PAR/rivals, Muscle-only Tour lock) | **Completed full multi-vehicle calibration and unlocked Circuit Tour for all 4 vehicles** | **RESOLVED** | `CIRCUIT_TOUR_CALIBRATION.md`, `GYMKHANA_CALIBRATION.md`, `GETAWAY_CALIBRATION.md` |

## Detailed Notes per Finding

### 1. Circuit Tour Downgrade Incompatibility — RESOLVED (Release-Blocking Gate)
R3-V confirmed that writing a non-Muscle Tour (or a 4-part `bests` key) into `mini-drifters-tour-v1` caused published v0.10.0 to treat the entire Tour store as `corrupt`. In R4, `src/tour-store.js` strictly restricts `mini-drifters-tour-v1` to Muscle (`version: 1`, 3-part `bests` keys, legacy schema intact) and routes Roadster, Street, and Sport championships to dedicated sibling keys:
- `mini-drifters-tour-roadster-v1`
- `mini-drifters-tour-street-v1`
- `mini-drifters-tour-sport-v1`

Downgrading to published v0.10.0 after creating, advancing, retiring, and completing Roadster, Street, and Sport championships leaves v0.10.0 able to read, resume, complete, and start new Muscle championships with zero corruption; re-upgrading to v0.11.0 restores all four vehicles' Tours cleanly.

### 2. Live Downgrade Test Portability — RESOLVED
Previously, live v0.10.0 downgrade checks only ran when `D:\Projects\mini-drifters` existed on disk; hosted CI ran structural assertions only. R4 extracted the 8 verbatim v0.10.0 (`9cfffde`) persistence modules (`tour.js`, `tour-store.js`, `records.js`, `ghost.js`, `ghost-store.js`, `gymkhana-records.js`, `getaway-records.js`, `getaway-driver-records.js`) via `harness/extract-v010-baseline.mjs` into `test/support/v010/` with a SHA-256 `MANIFEST.json`. Both `test/persistence-r3.test.mjs` and `test/gameplay-r4.test.mjs` now ALWAYS run live v0.10.0 downgrade & re-upgrade verification against `test/support/v010/` (with zero network dependency and zero machine-path dependency), while continuing to cross-check `D:\Projects\mini-drifters` whenever present.

### 3. Shared Non-Muscle Save Keys — ACCEPTED / CARRIED FORWARD
Roadster, Street, and Sport continue to share `mini-drifters-vehicle-records-v1`, `mini-drifters-vehicle-gymkhana-v1`, `mini-drifters-vehicle-getaway-v1`, and `mini-drifters-vehicle-driver-v1`. As directed, R4 does not redesign R3 persistence. Notably, the new Circuit Tour storage uses per-vehicle keys (matching reference ghosts), so corruption in one non-Muscle Tour namespace cannot affect any other vehicle's Tour.

### 4. Concurrent Storage Writes — PRESERVED (IMPROVED FOR CIRCUIT TOUR)
Because `localStorage` has no native cross-process atomic CAS, simultaneous same-millisecond writes targeting the exact same key remain a browser platform limitation. R4 preserves all R2A/R3 snapshot, attempt-ID, and revision guards (`reconcileTour`, `sameTour`, `expected` snapshot checks) and reduces contention further by separating Circuit Tour namespaces by vehicle (verified in both unit multi-tab matrix tests and live 2-tab Chromium/Firefox browser tests).

### 5. Worst-Case Ghost Quota — ACCEPTED / PRESERVED
No ghost encoding or storage changes were introduced in R4. Safe quota exhaustion (`write failed`, zero eviction, zero corruption of unrelated records or vehicles) remains preserved and covered by `test/persistence-r3.test.mjs` and `test/persistence-r3-browser.mjs`.

### 6. Ghost Visual Qualification — EXPANDED
In addition to Original Classic & Power across all 4 vehicles (`test/persistence-r3-browser.mjs`) and headless pose/identity checks across all 56 combinations, `test/gameplay-r4-browser.mjs` now adds live canvas pixel-diff & silhouette-hash verification in both Chromium and Firefox on **Switchback** (Roadster Classic vs Sport Power) and **Dockyard** (Muscle Classic vs Street Power). Full visual inspection of every one of the 56 circuit/vehicle/handling permutations remains bounded to targeted automated pixel checks plus headless pose verification rather than manual owner playthrough of all 56 slots.

### 7. Scope Boundary on R3-V Verification Credit
The R3-V independent audit verified commit `8a5c898` and does **not** cover R4's new multi-vehicle Circuit Tour storage, per-vehicle PAR tables, calibrated Gymkhana/Getaway targets, or Getaway pursuer overrides. Those new R4 areas require focused independent review (`INDEPENDENT_REVIEW_HANDOFF.md`) and owner acceptance (`HUMAN_ACCEPTANCE.md`).
