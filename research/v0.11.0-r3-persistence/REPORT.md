# Mini Drifters v0.11.0 — R3 Records, Ghosts and Storage Migration Report

> **Original R3 Candidate Commit:** `acbb0cd7fc68f728041548eed95426a653d1f335` (`feature/v0.11.0-r3-persistence`)  
> **Qualified & Approved R3A Candidate Commit:** `8a5c89875247eade414a762e1c102e42e2366b8a` (evidence HEAD `b934a9ff3260befd234777d564ad82555e95077c`)  
> **R2C Closure Commit (Preserved):** `c12821fd65171661c5e980e1ff6654efea36b2ba` (`feature/v0.11.0-r2c-garage`)  
> **Central Verdict:** **APPROVED BY OWNER & INDEPENDENTLY VERIFIED (`PASS WITH DOCUMENTED LIMITATIONS`) — R3/R3A CLOSED**  
> All four production vehicles (`muscle`, `roadster`, `street`, `sport`) maintain independent, reliable circuit records, reference ghosts (with matching vehicle silhouettes), Gymkhana personal bests, Getaway Showmanship records, and Getaway Driver tallies while preserving 100% of existing `v0.10.0` player data byte-for-byte with zero startup writes, zero gameplay regressions, and 100% bit-for-bit simulation & audio parity.  
> **Gate Status:** Closed on `feature/v0.11.0-r3-persistence` with recorded owner acceptance and independent R3-V verdict. Authorization granted to branch `feature/v0.11.0-r4-gameplay`. `main` remains untouched.

---

## 1. Baseline & Branch Inventory

| Milestone / Baseline | Branch / Worktree | Commit SHA | Status |
|---|---|---|---|
| Published `v0.10.0` | `main` (`D:\Projects\mini-drifters`) | `9cfffde2cd2ca83d263af9c537c381587aecebaf` | Untouched |
| Accepted R1 / R2A lab reference | `research/v0.11.0-r2a-sport-recovery` (`D:\Projects\mini-drifters-v0.11-r0-roadster`) | `6ed0d83` | Preserved |
| Accepted R2B closure | `feature/v0.11.0-r2b-vehicles` | `03031617b253bc76c7c39c13b5e634fba6d9e854` | Preserved |
| Accepted R2C implementation | `feature/v0.11.0-r2c-garage` | `4417696eb8e6ac57736e3036d96aeafcd3423c0b` | Preserved |
| R2C documentation baseline | `feature/v0.11.0-r2c-garage` | `0c50a8c061e4898a09e9ccfcfea9fd4d0756319a` | Preserved |
| **R2C Closure (10/10 Acceptance + Badge Rename)** | `feature/v0.11.0-r2c-garage` | `c12821fd65171661c5e980e1ff6654efea36b2ba` | Preserved |
| **R3 Implementation Candidate** | `feature/v0.11.0-r3-persistence` (`D:\Projects\mini-drifters-v0.11-r2b-integration`) | **`acbb0cd7fc68f728041548eed95426a653d1f335`** | **Qualified (`exit=0`)** |

---

## 2. Executive Summary of Completed Work

### 2.1 R2C Official Closure (`c12821f`)
- Recorded official `10/10` owner human acceptance for candidate `4417696` (`4/5` Garage presentation rating; additional comments: None).
- Renamed player-facing `S2 RECOVERY` badge (`#garage-s2-badge`) to **`EXTENDED RECOVERY`** and removed internal `S2` phrasing from the Sport Power handling note (presentation-only; `src/spinout-policy.js` untouched; zero `1024×600` badge overlap verified in Chromium & Firefox).
- Reconciled the R2C deliverable inventory and explicitly separated initial qualification failures, assertion fixes, and clean reruns in `research/v0.11.0-r2c-garage/TEST_RESULTS.md`.
- Committed closure and preserved `feature/v0.11.0-r2c-garage`.

### 2.2 R3 Persistence Architecture (Approach A — Backward-Compatible Extension)
- **Zero-migration Muscle preservation:** Every existing `v0.10.0` storage key (`mini-drifters-records-v3` + read-only `v2`/`v1`, `mini-drifters-ghosts-v1`, `mini-drifters-gymkhana-v1`, `mini-drifters-getaway-v1`, `mini-drifters-getaway-driver-v1`, `mini-drifters-tour-v1`, and all preferences) remains **byte-for-byte unchanged** in key name, schema version, and semantics. Zero startup writes; zero `localStorage.clear()`; 100% bidirectional downgrade safety back to `v0.10.0`.
- **Independent non-Muscle namespaces:** Roadster, Street, and Sport store lazily under `mini-drifters-vehicle-records-v1`, `mini-drifters-vehicle-gymkhana-v1`, `mini-drifters-vehicle-getaway-v1`, `mini-drifters-vehicle-getaway-driver-v1`, and dedicated per-vehicle ghost keys `mini-drifters-ghosts-{roadster,street,sport}-v1`.
- **Strict session-captured identity:** Every write path captures immutable `session.vehicleId` at `start` (never from mutable Garage UI state) and strictly rejects unknown or retired research IDs without ever falling back to Muscle.
- **Partitioned Ghost Compatibility & Silhouette Fidelity:** Legacy Muscle ghosts remain on `ENTRY_FORMAT = 1` / `GHOST_COMPATIBILITY = 1` (`v0.6.0` baseline — zero invalidation of valid `v0.10.0` ghosts). Non-Muscle ghosts use `VEHICLE_ENTRY_FORMAT = 2` / `VEHICLE_GHOST_COMPATIBILITY = 1` (`v0.11.0` baseline) checksumming `vehicleId` and `spinoutPolicy` (`'s2-context'` for Sport Power, `'standard'` otherwise), hash-pinned across 19 `VEHICLE_SIMULATION_SOURCES` and 42 driven slots. Cross-vehicle ghosts are strictly rejected at decode and playback; `drawGhost` renders the recording's verified vehicle silhouette.
- **Empirical Capacity Validation (56 Slots):** Realistic full 56-slot occupancy totals `760,148` chars (`1.450 MiB` UTF-16 = `29.0%` of a `5 MiB` quota; `~0.34–0.39 MiB` per vehicle key). Pathological 5-minute laps across all 56 slots simultaneously would total `9.766 MiB` (exceeding `5 MiB`), validating per-vehicle key partitioning and non-eviction `QuotaExceededError` isolation.
- **Honest R3/R4 Scope Boundary:** Non-Muscle Gymkhana & Getaway save raw personal bests and show `NEW BEST` without displaying uncalibrated Muscle medals (so R4 calibration requires zero storage migration). Circuit Tour validates and persists immutable `vehicleId` and supports 4-part non-Muscle `bestsKey` while keeping Tour entry Muscle-only and active Muscle Tours locked to Muscle regardless of Garage selection.

### 2.3 Qualification Proof on Exact Candidate `acbb0cd`
- **Clean unbroken `npm run test:qualify` (`tmp/r3-qualify-clean`):** `exit=0` in `1,693.43 s` — **`1,112 / 1,112` unit tests passed** (`0` fail, `1` pre-existing Dockyard TODO) and **`31 / 31` browser suites passed in both Chromium and Firefox**.
- **Deterministic Parity (`verify-parity.mjs`):** **`24/24` Muscle vs `v0.10.0`**, **`60/60` R1 lineup**, **`12/12` Sport Power S2**, **`3/3` R2A scenarios**, **`3/3` FM I4 audio mappers** — **100% bit-for-bit exact (`0.000000` delta)**.
- **Live Downgrade Verification (`test/persistence-r3.test.mjs`):** Verified directly against untouched `D:\Projects\mini-drifters` (`v0.10.0`, `9cfffde`).

---

## 3. Complete Deliverable Inventory (`research/v0.11.0-r3-persistence/`)

| # | Deliverable | Purpose |
|---:|---|---|
| 1 | [`REPORT.md`](REPORT.md) | Executive summary, baseline/candidate references, central verdict, and deliverable index |
| 2 | [`R2C_HUMAN_ACCEPTANCE.md`](R2C_HUMAN_ACCEPTANCE.md) | Official 10/10 R2C owner acceptance sign-off & closure verification (`c12821f`) |
| 3 | [`STORAGE_INVENTORY.md`](STORAGE_INVENTORY.md) | Complete pre-R3 inventory of every persistent key, schema, identity dimension, cache, and contract |
| 4 | [`PERSISTENCE_ARCHITECTURE.md`](PERSISTENCE_ARCHITECTURE.md) | Approach A vs Approach B evaluation, selected architecture, identity rules, and per-domain schemas |
| 5 | [`LEGACY_COMPATIBILITY.md`](LEGACY_COMPATIBILITY.md) | Authentic 12-key `v0.10.0` golden fixture provenance, upgrade matrix, and live rollback/downgrade proof |
| 6 | [`MIGRATION_SAFETY.md`](MIGRATION_SAFETY.md) | Zero-migration safety model, failure-injection matrix, and UI copy hygiene audit |
| 7 | [`GHOST_COMPATIBILITY.md`](GHOST_COMPATIBILITY.md) | Partitioned Muscle v1 vs Vehicle v2 ghost contracts, decode pipeline, silhouette fidelity, and SHA-256 tripwires |
| 8 | [`STORAGE_CAPACITY.md`](STORAGE_CAPACITY.md) | Empirical 56-slot realistic & 5-minute worst-case ghost sizing, 50x replacement stability, and quota isolation |
| 9 | [`MULTITAB_SAFETY.md`](MULTITAB_SAFETY.md) | Read-before-write merge rules, per-vehicle ghost isolation, menu refresh invariant, Tour CAS, and platform limits |
| 10 | [`DETERMINISTIC_PARITY.md`](DETERMINISTIC_PARITY.md) | 99-run simulation + 3-profile audio bit-for-bit parity verification on candidate `acbb0cd` |
| 11 | [`TEST_RESULTS.md`](TEST_RESULTS.md) | Separate accounting of development failures, initial runs, transient retry, and clean final 31/31 qualification |
| 12 | [`INDEPENDENT_REVIEW_HANDOFF.md`](INDEPENDENT_REVIEW_HANDOFF.md) | Self-contained independent-audit package, reproduction commands, known limitations, and R4 caveats |
| 13 | [`HUMAN_ACCEPTANCE.md`](HUMAN_ACCEPTANCE.md) | Playable owner walkthrough at `http://127.0.0.1:4345/` (isolated private-window protocol; status: PENDING) |
| 14 | [`R4_RECOMMENDATION.md`](R4_RECOMMENDATION.md) | Zero-migration R4 medal calibration handoff, Circuit Tour PAR & downgrade-isolation plan, and pursuit scope |

**Supporting Reproducible Artifacts:**
- `fixtures/v0.10.0-legacy-storage.json` (mirrored at `test/fixtures/v0.10.0-legacy-storage.json`)
- `harness/generate-v010-fixture.mjs`
- `harness/measure-ghost-capacity.mjs`
- `capacity-results.json`
- `parity-results.json`

---

## 4. Closure Record (R3 / R3A / R3-V)

1. **Owner Acceptance:** *"All the Gymkhana / Tracks / Getaway work with the different cars. Best times are retained. R3 is approved."*
2. **Independent R3-V Verification (`D:\Projects\mini-drifters-review-v0.11-r3-v-evidence\REPORT.md`):** **PASS WITH DOCUMENTED LIMITATIONS** — `549,536` automated adversarial/differential checks with `0` failures, `56/56` real-lap combinations passing (`728/728`), `4/4` mutation-sensitivity kills, empty frozen-module diffs, and a clean first-attempt full qualification (`1,112` unit tests + `32/32` Chromium & Firefox browser suites, `0` retries).
3. **Carried-Forward Limitations:** Shared non-Muscle keys (accepted), mandatory R4 non-Muscle Circuit Tour storage separation, live downgrade portability, same-key concurrency semantics, worst-case ghost quota isolation, and ghost visual verification scope are carried explicitly into R4 (`feature/v0.11.0-r4-gameplay`).
4. **Branch Preservation:** `feature/v0.11.0-r3-persistence` is preserved with this closure commit; `main` (`v0.10.0`, `9cfffde`) remains untouched.
