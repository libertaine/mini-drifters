# Mini Drifters v0.11.0 — R5A Release Preparation and Final Local Qualification Report

| Field | Value |
|---|---|
| **Release Version** | `v0.11.0` — *Four Drift Cars. Zero Good Ideas.* |
| **Branch** | `release/v0.11.0` (worktree: `D:\Projects\mini-drifters-v0.11-r2b-integration`) |
| **Locally Qualified R5A Candidate** | `5f5a3d3599db1e5610caa68338bf41a19164fc57` |
| **Preserved Accepted R4 Branch** | `feature/v0.11.0-r4-gameplay` (`aa0155e9102a75cd4913dab877982f97678844be`; R4 candidate `5b082f9cee4a26afafedf82d6c7f64fa8af27dcb`) |
| **Published v0.10.0 Baseline (`main`)** | `9cfffde2cd2ca83d263af9c537c381587aecebaf` (`D:\Projects\mini-drifters`, untouched & clean) |
| **Prior Baselines Verified** | R3A `8a5c89875247eade414a762e1c102e42e2366b8a`, R3/R3A closure `a359265d0a766b9bd257dbfc1425f763a79b1773` |
| **Local Release Preview URL** | `http://127.0.0.1:4350/` |
| **Gate Status** | **READY FOR TARGETED R5A OWNER REVIEW & R5B AUTHORIZATION** *(not merged, tagged, released, or deployed)* |

---

## 1. Executive Summary

Mini Drifters `v0.11.0` is feature-complete, frozen against the accepted and independently verified R4 implementation (`5b082f9`), and locally qualified on Windows across Chromium (`156.0.8078.4`) and Firefox (`157.0`).

- **Zero gameplay or persistence source changes:** `git diff 5b082f9..5f5a3d3 -- src/` is **empty** (`0` files, `0` lines). All 102 deterministic parity comparisons (`24` Muscle vs v0.10.0, `60` R1 lineup, `12` Sport Power S2, `3` R2A recovery, `3` audio) are **102 / 102 bit-for-bit exact**, and all **5 / 5** ghost compatibility hashes are unchanged.
- **Official R4 & R4-V records:** Recorded official 10/10 R4 owner acceptance (`5 / 5` Circuit Tour entertainment rating; `R4_HUMAN_ACCEPTANCE.md`) and the independent R4-V verdict (**PASS WITH DOCUMENTED LIMITATIONS**, `3,305,970` Tour persistence checks with `0` failures, `1,120` unit tests, `33 / 33` browser suites, complete v0.10.0 app downgrade in Chromium & Firefox; `R4V_FINDINGS_DISPOSITION.md`).
- **R4-V findings resolved or documented:**
  - **F-1 (Resolved):** Enforced cryptographic provenance verification of `test/support/v010/` (`test/support/v010-provenance.mjs`, `test/v010-provenance.test.mjs`) pinned to `9cfffde` without relying on mutable `MANIFEST.json` alone, with historical Git comparison where available, commit-pinned optional live-checkout cross-checks, and negative tamper-detection tests killing mutants `m10`, `m11`, and coordinated tamper (`FIXTURE_PROVENANCE_VERIFICATION.md`).
  - **F-2 (Documentation corrected + targeted owner review item):** Corrected `CIRCUIT_TOUR_CALIBRATION.md`, `CALIBRATION_METHODOLOGY.md`, and `docs/CIRCUIT-TOUR.md` to explain plain v0.9.0 Muscle vs vehicle-adapted non-Muscle scripted drivers (`Roadster +24.8%`), Muscle baselines, restart sensitivity, and automated-driver limits, and added Roadster Club Sprint to targeted R5A owner review (`CALIBRATION_DOCUMENTATION_REVIEW.md`, `HUMAN_ACCEPTANCE.md`).
  - **F-3 (Accepted documented limitation):** Preserved Roadster · One Drift · Classic Gold (`475`) without physics/scoring/threshold changes, corrected the contradicting methodology statement, documented the scripted weave (`486`), and added a competitive-leaderboard backlog entry (`KNOWN_LIMITATIONS.md`).
  - **F-4 (Deferred):** Preserved `TOUR_RULES_ID = 'tour-1'` with no storage migration and added a backlog requirement for a compatibility/versioning review before any future `VEHICLE_PAR` change (`KNOWN_LIMITATIONS.md`).
  - **F-5 (Resolved):** Added permanent regression tests in `test/gameplay-r4.test.mjs` detecting stale snapshot writes (`m5`) and smuggled Muscle-key top-level `vehicleId` stamps / write-shape violations (`m8`, `m8b`), proven via isolated mutation verification (`SAVE_SAFETY_REGRESSION_VERIFICATION.md`).
- **Release presentation & media:** Updated `package.json` (`0.11.0`) and `index.html` (`Mini Drifters v0.11.0`, `.release-version` = `v0.11.0`) with unit verification, created `CHANGELOG.md` and `docs/RELEASE-v0.11.0.md`, refreshed `README.md` and supporting docs, and captured refreshed `docs/media/title_screen.png`, `docs/media/garage.png`, and `docs/media/mini_drifter1.gif` (`5.75 MiB`, four vehicles including Sport Power in Circuit Tour) for owner review (`README_MEDIA_REVIEW.md`).
- **Clean full local qualification on `5f5a3d3`:**
  - **Unit suite (`59` files):** **1,130 passed**, **0 failed**, **1 pre-existing accepted Dockyard TODO** (`35.42 s`, `exitCode = 0`).
  - **Browser matrix (`33 / 33` suites, Chromium & Firefox):** **33 / 33 passed** on the first unbroken run (`0` failures, `0` retries, `1,972.45 s`, `exitCode = 0`).
  - **Publishing verification:** Prospective GitHub Pages `_site` inventory contains **81 files (`4.019 MiB`)**, `0` forbidden paths, `6 / 6` excluded paths return `404`, live served under `/mini-drifters/` verified in Chromium and Firefox at `v0.11.0` with `0` console/page errors and `0` external requests (`RELEASE_FILE_INVENTORY.md`).
  - **Ubuntu qualification scope disclosure:** Local WSL Ubuntu lacks Node.js and Playwright, so **Ubuntu qualification was NOT executed locally**. Exact Ubuntu instructions are documented in `TEST_RESULTS.md`, and hosted `ubuntu-latest` CI runs during R5B.

---

## 2. Deliverable Index (`research/v0.11.0-r5a-release/`)

| File | Contents |
|---|---|
| `REPORT.md` | This executive release-preparation and local qualification report |
| `R4_HUMAN_ACCEPTANCE.md` | Official R4 10/10 owner acceptance and 5/5 Circuit Tour entertainment record |
| `R4V_FINDINGS_DISPOSITION.md` | Complete independent R4-V verdict, scope boundaries, and disposition of F-1–F-5 and N-1–N-6 |
| `FIXTURE_PROVENANCE_VERIFICATION.md` | F-1 provenance architecture, negative tests, mutation results, guarantee and limits |
| `SAVE_SAFETY_REGRESSION_VERIFICATION.md` | F-5 fault scenarios (`m5`, `m8`, `m8b`), test locations, and mutation pass/fail/restore evidence |
| `CALIBRATION_DOCUMENTATION_REVIEW.md` | F-2 methodology corrections, plain vs adapted tables, and F-3/F-4 documentation disposition |
| `RELEASE_NOTES.md` | Release notes summary mirroring `docs/RELEASE-v0.11.0.md` and `CHANGELOG.md` |
| `README_MEDIA_REVIEW.md` | Proposed refreshed README media specs, inspection frames, and pending owner approval status |
| `KNOWN_LIMITATIONS.md` | Consolidated v0.11.0 known limitations vs deferred engineering backlog vs uncommitted future ideas |
| `RELEASE_FILE_INVENTORY.md` | Complete `5b082f9..5f5a3d3` changed-file inventory and exact 81-file GitHub Pages `_site` inventory |
| `DETERMINISTIC_PARITY.md` | Frozen-code proof, `102 / 102` deterministic parity results, and `5 / 5` ghost compatibility hashes |
| `TEST_RESULTS.md` | Exact tool versions, commands, full 33-suite qualification ledger, Ubuntu instructions, and development snag log |
| `HUMAN_ACCEPTANCE.md` | Concise 3-item targeted R5A owner review checklist (Roadster Club Sprint, README media, version presentation) |
| `R5B_PUBLICATION_PLAN.md` | Exact gated R5B PR, hosted CI, merge, Pages verification, annotated tag, and GitHub Release sequence |
| `harness/` | Reproducible R5A scripts (`verify-r5a-mutants.mjs`, `verify-pages-publishing.mjs`, `capture-readme-media.mjs`) |
| `results/` & `logs/` | Raw JSON results and full console logs (`qualification-summary.json`, `parity-results.json`, `r4-tour-audit.json`, `r5a-mutant-verification.json`, `publishing-inventory.json`, etc.) |
| `media/` | Representative inspection frames from the refreshed `mini_drifter1.gif` |

---

## 3. Stop Condition Honored

Per §21, execution stops at the final owner release-readiness gate:
- `release/v0.11.0` holds the committed locally qualified R5A candidate (`5f5a3d3`) plus this evidence commit (`0` diff outside `research/`).
- `main` (`D:\Projects\mini-drifters`) remains clean and untouched at published v0.10.0 `9cfffde`.
- `feature/v0.11.0-r4-gameplay` remains preserved at `aa0155e`.
- No merge, tag, GitHub Release, or deployment has been performed.
- Local preview is live at `http://127.0.0.1:4350/` awaiting targeted owner review (`HUMAN_ACCEPTANCE.md`) and explicit R5B authorization (`R5B_PUBLICATION_PLAN.md`).
