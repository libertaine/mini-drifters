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

---

## 4. Official Independent R5A-V Finding Closure & R5B HOLD Clearance

| Field | Value |
|---|---|
| **Independent R5A-V Evidence Directory** | `D:\Projects\mini-drifters-review-v0.11-r5a-v-evidence` (`SHA256SUMS` verified: `60 / 60` files exact) |
| **Independent R5A-V Verdict** | **PASS WITH DOCUMENTED LIMITATIONS** |
| **Independent Technical Clearance for R5B** | **YES** (previous R5B publication HOLD cleared) |
| **Qualified Release Candidate** | `5f5a3d3599db1e5610caa68338bf41a19164fc57` |
| **R5A Evidence HEAD** | `3c36f3b7ad20df5a408a0ed7068c1e93ff9dd711` (`release/v0.11.0`) |
| **Accepted R4 Implementation** | `5b082f9cee4a26afafedf82d6c7f64fa8af27dcb` |
| **Published v0.10.0 Baseline** | `9cfffde2cd2ca83d263af9c537c381587aecebaf` |
| **Final Owner Acceptance (`5f5a3d3`)** | **PASS — 7/7** (`HUMAN_ACCEPTANCE.md`; Additional comments: None; no additional human testing required) |

### Official Final Finding Status (F-1 through F-5)

| ID | Official Final Status | Closure Basis |
|---|---|---|
| **F-1** | **CLOSED** | Independent fixture provenance verification passed (`61 / 61` gate checks against Git `9cfffde`, E1 `14/14`, E2 `8/8`, E3 `3/3` mutants killed, L1–L7 real-Git live pinning, `npm test` & `test:qualify --unit-only` gate participation verified). |
| **F-2** | **CLOSED** | Calibration methodology documentation corrected (including §2 lateral-acceleration wording nit N-2) and owner accepts unchanged Roadster calibration (`HUMAN_ACCEPTANCE.md`: PASS). |
| **F-3** | **ACCEPTED LIMITATION** | Roadster · One Drift · Classic scripted weave exploit (`486` vs `475` Gold) remains unchanged and documented consistently across release and project docs (not represented as resolved). |
| **F-4** | **DEFERRED** | Future Circuit Tour calibration versioning deferred (`TOUR_RULES_ID = 'tour-1'`, `VEHICLE_PAR` unchanged; versioning review required before any future `VEHICLE_PAR` retune). |
| **F-5** | **CLOSED** | Independent save-safety regression verification passed (original R4 faults `m5`, `m8` and variants `m5b`, `m8b`, `m8c`, `m8d`, `m8e` reproduced on `5b082f9` and killed on `5f5a3d3` in E1 and E2, plus `test:qualify --unit-only` failure under `m5` and clean pass on restore). |

### Independently Documented Limitations Preserved into R5B

- **L-1 (Shallow Git history):** On a depth-1 clone (such as the hosted CI `unit` job) or no-git export, `9cfffde` is absent so the provenance gate relies on the pinned constants in `test/support/v010-provenance.mjs` (a Tier 3 file); full-history checkouts additionally verify byte-for-byte against `git show 9cfffde:src/<file>`.
- **L-2 (Shared-module dependencies):** Portable v0.10.0 fixtures import the candidate's current shared `src/` modules (`gymkhana.js`, `medals.js`, `getaway-driver.js` changed in bytes since `9cfffde`; `getaway-missions.js` is byte-identical while its transitive dependency `getaway-urban.js` added per-vehicle fields). All symbols consumed by the v0.10.0 records modules—and all `48,048` getaway medal points—are independently verified identical; fully unmodified v0.10.0 code is covered by R4-V S1 and the live checkout cross-check.
- **L-3 (Automatic disabling of historical checkout cross-check):** The local live-checkout cross-check runs only while `D:\Projects\mini-drifters` is clean at `9cfffde` (or when `MINI_DRIFTERS_V010_CHECKOUT` explicitly names a clean `9cfffde` checkout). Once `main` advances after publication, it skips itself automatically with a diagnostic while cryptographic and Git-object checks remain active.

### Explicit Scope Boundaries of R5A-V (Not Claimed as Independently Repeated)

R5A-V was a narrow finding-closure verification and did **not** independently repeat:
- Full 33-suite cross-browser qualification (covered locally on `5f5a3d3` in R5A, on `5b082f9` in R4-V with zero `src/` diff, and on hosted Ubuntu Chromium/Firefox in R5B).
- The large multimillion-check Circuit Tour persistence audit (`3,305,970` checks verified in R4-V with zero `src/` diff).
- Hosted GitHub Actions CI or Ubuntu testing (executed in R5B).
- Human gameplay acceptance (final owner acceptance `7/7 PASS` recorded directly in `HUMAN_ACCEPTANCE.md`).

### Non-Blocking R5A-V Nits & Observations Addressed Before Release PR

- **N-1:** Corrected `FIXTURE_PROVENANCE_VERIFICATION.md` §5 shared-module inventory (`gymkhana.js` changed in `0cb37b7`; `getaway-missions.js` unchanged in bytes with transitive data change in `getaway-urban.js`) and replaced abbreviated hashes in §3 with exact full 64-character SHA-256 digests.
- **N-2:** Corrected `research/v0.11.0-r4-gameplay/CIRCUIT_TOUR_CALIBRATION.md` §2 to describe `8.7–10.8 m/s²` / `8.6–9.6 m/s²` as planned corner-entry lateral acceleration rather than speed, preserving all numerical values and calibration unchanged.
- **O-1:** Recorded all 7 official owner acceptance verdicts (`PASS — 7/7`) in `HUMAN_ACCEPTANCE.md` and updated `README_MEDIA_REVIEW.md` approval status.
- **O-2:** Closed by R5A-V E1 real-Git mutation verification; no repository code change required.
