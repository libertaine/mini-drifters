# Mini Drifters v0.11.0 — Independent R4-V Findings Disposition

| Field | Value |
|---|---|
| **Independent Evidence Directory** | `D:\Projects\mini-drifters-review-v0.11-r4-v-evidence` |
| **Audited Candidate** | `5b082f9cee4a26afafedf82d6c7f64fa8af27dcb` (`aa0155e` evidence HEAD) |
| **Independent R4-V Verdict** | **PASS WITH DOCUMENTED LIMITATIONS** |
| **Critical / High Defects Found** | **0** (no data-loss, championship-identity, downgrade-compatibility, or Muscle gameplay regression defect) |

## 1. Independent Evidence Verified by R4-V

Reviewed directly from `REPORT.md`, `FINDINGS.md`, `R5_GATE_RECOMMENDATION.md`, `CALIBRATION_REVIEW.md`, `DOWNGRADE_VERIFICATION.md`, `TOUR_PERSISTENCE_VERIFICATION.md`, and `TEST_RESULTS.md`:

- **3,305,970** independent Circuit Tour persistence checks across 3 seeds (`r4v-tour-audit.mjs`, sections A–G): **0 failures**.
- **1,120 / 1,120** unit tests passing (`0` fail, `1` pre-existing v0.10.0 Dockyard TODO) and **33 / 33** browser suites passing (`0` retries, `2,155.13 s`) on clean candidate `5b082f9`.
- **Complete published v0.10.0 application** (`9cfffde`) tested on the same origin sharing `localStorage` with R4 in both Chromium and Firefox (`S1`: `116 / 116` browser checks across S1, S2, S3): v0.10.0 resumed, completed, and Rematched its Muscle Tour with zero corruption; all non-Muscle Tour/record/preference keys remained byte-identical; R4 resumed all four vehicles cleanly afterward.
- **No data loss**, **no cross-vehicle Tour contamination**, **no downgrade compatibility defect**, and **no Muscle gameplay regression** (`22` frozen modules `0` diff, `102 / 102` parity, `5 / 5` ghost hashes, `14 / 14` Muscle PAR, `60,008`-point Muscle medal grid, `15,600` boundary values, `42 / 42` non-Muscle `VEHICLE_PAR` exact).

### Explicit Scope Boundaries (NOT Independently Verified by R4-V)

Per R4-V `REPORT.md` and `TEST_RESULTS.md`, the following were **not** independently verified and are not claimed as R4-V verified:
1. Hosted GitHub Actions CI execution results.
2. Submitted media / screenshots in `research/v0.11.0-r4-gameplay/media/`.
3. The two unverified Getaway diagnostic studies (`harness/calibrate-getaway.mjs` and `harness/calibrate-deep-dive.mjs`, including straight-line/corner-exit probe tables and Getaway Driver stealth balance tables; the shipped constants and post-R4 verification `verify-getaway-post-r4.mjs` *were* independently verified).
4. Downgrade to **v0.9.0** (R4-V verified downgrade to published **v0.10.0** only).
5. Subjective gameplay feel (belongs strictly to owner human acceptance).

---

## 2. Disposition Matrix (F-1 through F-5)

| ID | Severity | Summary | R5A Disposition | Action & Evidence |
|---|---|---|---|---|
| **F-1** | Low | Authored downgrade gate did not enforce provenance of `test/support/v010/` (swallowed `try/catch` manifest assertion, local files never hashed, live checkout unpinned) | **RESOLVED** | Added `test/support/v010-provenance.mjs` and `test/v010-provenance.test.mjs`, wired into `test/gameplay-r4.test.mjs` and `test/persistence-r3.test.mjs`. Pins `9cfffde` + exact original & portable SHA-256 digests + strict 8-file inventory + non-swallowed git comparison + pinned `MINI_DRIFTERS_V010_CHECKOUT` resolver. Mutants `m10` and `m11` (plus coordinated tamper) are now killed (`FIXTURE_PROVENANCE_VERIFICATION.md`). |
| **F-2** | Medium | Non-Muscle `VEHICLE_PAR` used vehicle-adapted scripted drivers (`Roadster +24.8%`), whereas R4 docs described the methodology as "identical" to v0.9.0 Muscle; Roadster Club Sprint fairness depends on that adaptation | **DOCS CORRECTED + TARGETED OWNER REVIEW** | Corrected `research/v0.11.0-r4-gameplay/CIRCUIT_TOUR_CALIBRATION.md`, `CALIBRATION_METHODOLOGY.md`, and `docs/CIRCUIT-TOUR.md` with exact driver bonuses, plain-vs-adapted effects, Muscle baseline, restart sensitivity, and automated-driver limits. Preserved accepted R4 `VEHICLE_PAR` unchanged. Added **Roadster Club Sprint (Classic & Power)** as explicit targeted owner review item #1 (`CALIBRATION_DOCUMENTATION_REVIEW.md`, `HUMAN_ACCEPTANCE.md`). |
| **F-3** | Low | Scripted straight-line weave (`exploit-weave`) scores `486` against `475` Gold in Roadster · One Drift · Classic; methodology summary contradicted this | **ACCEPTED DOCUMENTED LIMITATION (DEFERRED)** | Preserved `475` Gold threshold and frozen physics/scoring/geometry. Corrected `CALIBRATION_METHODOLOGY.md:33`, updated `GYMKHANA_CALIBRATION.md` and `docs/GYMKHANA.md`, documented full details in `KNOWN_LIMITATIONS.md` and `docs/ROADMAP.md`, and logged backlog review prior to any competitive online leaderboards or score sharing. Explicitly **not** represented as resolved. |
| **F-4** | Low | Tour bests (`TOUR_RULES_ID = 'tour-1'`) do not tag which `VEHICLE_PAR` revision produced them | **DEFERRED** | No calibration retuning and no storage migration in v0.11.0. Added explicit backlog requirement in `docs/ROADMAP.md`, `docs/CIRCUIT-TOUR.md`, and `KNOWN_LIMITATIONS.md` mandating a compatibility and record-versioning review before any future `VEHICLE_PAR` change. |
| **F-5** | Low | Two `tour-store.js` guards (stale `snapshot` check in `change()` — `m5`; Muscle-key top-level `vehicleId` rejection / exact v0.10.0 write shape — `m8`) were not caught by authored suites | **RESOLVED** | Added two permanent save-safety regression tests in `test/gameplay-r4.test.mjs` covering `m5`, `m8`, and write-shape mutant `m8b`. Verified pass on pristine candidate, fail under every injected fault, and pass on restore (`SAVE_SAFETY_REGRESSION_VERIFICATION.md`). |

---

## 3. Disposition of R4-V Nits (N-1 through N-6)

| ID | Summary | R5A Disposition | Notes |
|---|---|---|---|
| **N-1** | `INDEPENDENT_REVIEW_HANDOFF.md:15` said "12 production files" instead of 13 (`index.html`, `style.css`, 11 under `src/`) | **Corrected in docs** | Updated `INDEPENDENT_REVIEW_HANDOFF.md:15` with R5A erratum. |
| **N-2** | `P_BY_VEHICLE[game.vehicleId] ?? P` lacks `Object.hasOwn` guard (unreachable — validated vehicle IDs only) | **Deferred (feature freeze)** | Recorded in `docs/ROADMAP.md` deferred backlog; `src/` frozen during R5A. |
| **N-3** | `session-config.js:99` `vehicleById(vehicleId) ?? MUSCLE_VEHICLE` fallback (unreachable for Tour — refused by `createTour` and `tour-store.js`) | **Deferred (feature freeze)** | Documented; `src/` frozen during R5A. |
| **N-4** | Vehicle switch clears `tourNotice` (cosmetic) | **Deferred (feature freeze)** | Recorded in `docs/ROADMAP.md` deferred backlog. |
| **N-5** | No `storage` listener to live-refresh *Other active Tours* in a second window until re-render (stale writes still refused) | **Documented & deferred** | Documented in `docs/CIRCUIT-TOUR.md` and `docs/ROADMAP.md` deferred backlog. |
| **N-6** | `package.json` version still `0.10.0` | **Resolved** | Updated `package.json` (`0.11.0`) and `index.html` (`v0.11.0`) with unit verification in `test/publish.test.mjs`. |
