# Mini Drifters v0.11.0 — R4 Multi-Vehicle Gameplay Integration and Calibration Report

**Branch:** `feature/v0.11.0-r4-gameplay`  
**Qualified Implementation Commit:** `5b082f9cee4a26afafedf82d6c7f64fa8af27dcb`  
**Baselines Verified:** Published v0.10.0 (`9cfffde2cd2ca83d263af9c537c381587aecebaf`), R2C (`c12821f`), R3 (`acbb0cd`), R3A (`8a5c898`), R3A evidence (`b934a9f`), R3/R3A closure (`a359265`)  
**Status:** **READY FOR OWNER PLAYTEST & FOCUSED INDEPENDENT VERIFICATION** *(human acceptance pending; production `main` untouched)*

---

## 1. Executive Summary

R4 completes full four-vehicle gameplay integration and competition calibration across **Tracks, Gymkhana, Circuit Tour, and Getaway** for **Muscle, Roadster, Street, and Sport** in both **Classic** and **Power** handling—without modifying any frozen vehicle physics, steering, weight transfer, torque curves, transmission, collision geometry, rendering, engine audio, Sport turbo, Sport Power S2 recovery, or drift scoring formulas.

### Key Deliverables Completed

1. **R3 / R3A Closure (`R3_CLOSURE.md`, `R3V_FINDINGS_DISPOSITION.md`):** Recorded explicit owner acceptance and the independent R3-V verdict (*PASS WITH DOCUMENTED LIMITATIONS*, 549,536 checks, 0 failures) as closure commit `a359265` on `feature/v0.11.0-r3-persistence`, and explicitly addressed or carried forward every R3-V finding.
2. **Mandatory Downgrade-Safe Circuit Tour Storage (`CIRCUIT_TOUR_PERSISTENCE.md`, `LEGACY_DOWNGRADE_VERIFICATION.md`):** Preserved `mini-drifters-tour-v1` strictly for Muscle (100% v0.9.0/v0.10.0 schema and 3-part `bests` key compatible) and isolated non-Muscle championships into dedicated per-vehicle namespaces (`mini-drifters-tour-{roadster,street,sport}-v1`). Extracted 8 verbatim v0.10.0 persistence modules into `test/support/v010/` with SHA-256 `MANIFEST.json`, removing the local machine dependency on `D:\Projects\mini-drifters` for live downgrade testing.
3. **Multi-Vehicle Circuit Tour Unlocked & Calibrated (`CIRCUIT_TOUR_CALIBRATION.md`):** Measured exact `n=256`-per-slot `VEHICLE_PAR` tables (`10,752` runs + `168,000` Monte Carlo championships), eliminating Roadster's unwinnable `0–9.4%` pre-R4 Club win rates (`→ 38.5–84.9%`) and reining in Sport's overpowered `83–89%` Club / `48%` National win rates (`→ 59–72%` Club / `18–21%` National) while preserving Muscle PAR and all championship rules identically. Refactored `src/main.js` and `src/tour-ui.js` to per-vehicle Tour slots with immutable championship vehicle identity, clickable `V` Garage switching (`Back to Circuit Tour`), and an *Other active Tours* indicator so simultaneous vehicle championships never overwrite one another.
4. **Calibrated Gymkhana Medals (`GYMKHANA_CALIBRATION.md`):** Derived data-driven `VEHICLE_MEDAL_TARGETS` from `4,144` challenge runs plus extended Precision 180 sweeps. Pre-R4 raw non-Muscle personal bests automatically derive calibrated medals on load with zero storage writes and zero impact on Muscle achievements; Gymkhana finish audio cues now evaluate vehicle-calibrated medals.
5. **Calibrated Getaway Pursuit & Showmanship (`GETAWAY_CALIBRATION.md`):** Identified and fixed the corner-exit acceleration unfairness where unmodified `URBAN_PURSUER (35 / 8.0)` overtook a zero-mistake flat-out Roadster (`29.4%` Industrial escape → `64.7%` Classic / `70.6%` Power with constant mechanical caps `32.0 / 6.8 / 9.8 / 11.1`, zero rubber-banding, and `2/2` reckless drivers still busted). Calibrated per-vehicle Showmanship targets (`VEHICLE_URBAN_TARGETS`) with every Silver threshold strictly above maximum city destruction-only bonus. Preserved Muscle pursuit, Showmanship, and Getaway Driver stealth runs bit-for-bit.
6. **Tutorial Boundary & Notice Hygiene:** Tutorial remains fixed to Muscle + Classic and clearly communicated without overwriting Garage selection. Removed obsolete temporary *"Circuit Tour runs Muscle"* and *"future balance update"* copy.
7. **Deterministic Parity & Full Qualification (`DETERMINISTIC_PARITY.md`, `TEST_RESULTS.md`):**
   - `git diff 8a5c898..5b082f9` across all 22 frozen vehicle/physics/scoring/rendering/audio modules: **0 lines changed**.
   - `verify-parity.mjs`: **102 / 102 bit-for-bit exact (`0.000000` delta)**.
   - `ghost-compatibility.mjs`: **5 / 5 hashes unchanged**.
   - Adversarial R4 Tour persistence & downgrade audit (`harness/r4-tour-audit.mjs`): **19,959 checks, 0 failures** (`1,200` full Tours, `40` live downgrade cycles across portable `test/support/v010/` and live v0.10.0 checkout).
   - **Full Unbroken Qualification (`npm run test:qualify -- --concurrency 2`):** **1,120 / 1,120 unit tests passed** (`0` fail, `1` pre-existing accepted Dockyard TODO) and **33 / 33 Chromium + Firefox browser suites passed** on the first run (`0` retries, `1,706.52 s`, `exitCode = 0`), including untouched v0.10.0 `test:tour:browser` and new `test:gameplay-r4:browser` (with expanded visual ghost silhouette verification on Switchback & Dockyard).

---

## 2. Representative Media

Captured cleanly by `test/gameplay-r4-browser.mjs` (Chromium, `1366×768`) in `research/v0.11.0-r4-gameplay/media/`:
- `tour-menu-sport-power.png` — Circuit Tour menu with `Sport · V`, `Power handling`, and *Other active Tours: Muscle (R2/4)*
- `tour-round-sport-power.png` — Runway 27 Round 1 intro displaying `SPRINT TOUR · CLUB · SPORT · POWER · ROUND 1 OF 4` and calibrated Sport scores
- `tour-final-sport-power.png` — Final championship standings showing dramatic Sport Power Runner-Up finish (`34 pts` vs `36 pts`)
- `gymkhana-roadster-calibrated.png` — Roadster Power Linked Drift automatically deriving calibrated Gold (`560` vs `550 / 300 / 1`)
- `getaway-roadster-calibrated.png` — Roadster Power Get the Footage (Downtown) automatically deriving calibrated Gold (`1,350` vs `1,300 / 650 / Escape`)

---

## 3. Complete Deliverable Index (`research/v0.11.0-r4-gameplay/`)

| Document | Purpose |
|---|---|
| `REPORT.md` | This executive R4 report |
| `R3_CLOSURE.md` | R3/R3A closure record, owner acceptance & R3-V verdict |
| `R3V_FINDINGS_DISPOSITION.md` | Explicit disposition of all 7 R3-V findings & limitations |
| `CALIBRATION_METHODOLOGY.md` | Multi-archetype harness methodology, baselines & open uncertainties |
| `CIRCUIT_TOUR_CALIBRATION.md` | `VEHICLE_PAR` table, ceilings, and 168,000-trial Sprint & Grand Monte Carlo |
| `CIRCUIT_TOUR_PERSISTENCE.md` | Mandatory downgrade-safe per-vehicle Tour namespace architecture |
| `GYMKHANA_CALIBRATION.md` | `VEHICLE_MEDAL_TARGETS`, exploit checks & pre-R4 recalculation |
| `GETAWAY_CALIBRATION.md` | `VEHICLE_PURSUER_OVERRIDES`, `VEHICLE_URBAN_TARGETS`, before/after escape rates |
| `LEGACY_DOWNGRADE_VERIFICATION.md` | Portable `test/support/v010/` extraction, SHA-256 manifest & live downgrade proofs |
| `DETERMINISTIC_PARITY.md` | Frozen module diff audit, 102/102 parity & unchanged ghost hashes |
| `TEST_RESULTS.md` | Full clean qualification ledger (33/33 browser suites + 1,120 unit tests) & modified assertion log |
| `INDEPENDENT_REVIEW_HANDOFF.md` | Focused R4 independent verification handoff brief |
| `HUMAN_ACCEPTANCE.md` | Preview URL (`http://127.0.0.1:4345/`), focused owner playtest plan, open calibration questions & optional isolated fixtures |
| `R5_RECOMMENDATION.md` | Release-readiness recommendation for R5 after R4 gates clear |

---

## 4. Gate Status & Next Action

- **Production `main`:** Untouched (`9cfffde`). Nothing merged, tagged, released, or deployed.
- **Live Preview:** Running at `http://127.0.0.1:4345/` (serving exact R4 candidate; `research/` blocked with `404`).
- **Required Before R5:**
  1. Owner gameplay evaluation & calibration feedback (`HUMAN_ACCEPTANCE.md`).
  2. Focused independent verification of R4 Circuit Tour persistence, downgrade safety, and calibration (`INDEPENDENT_REVIEW_HANDOFF.md`).
