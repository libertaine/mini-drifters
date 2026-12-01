# Mini Drifters v0.11.0 — R2B Production Vehicle Architecture Report

> **Review Gate Status:** **QUALIFIED R2B PRODUCTION INTEGRATION CANDIDATE READY — HUMAN ACCEPTANCE PENDING OWNER EVALUATION**
> Production `main` (`v0.10.0`, `9cfffde`) and the research worktree (`6ed0d83`) remain completely unmodified. Nothing has been merged into `main`, tagged, released, or deployed, R2C/R3/R4 have not been started, and **R2B human acceptance has not been declared**.

---

## 1. Executive Summary

Mini Drifters v0.11.0 **R2B** integrates the owner-accepted four-vehicle lineup (**Muscle**, **Roadster**, **Street**, **Sport**) and the owner-accepted R2A **S2** spinout policy (exclusively for **`sport` + Power**) into the production simulation, rendering, audio, and session architecture while maintaining **100% deterministic parity** and **100% persistence safety** for published v0.10.0 Muscle players.

- **Owner R2A Acceptance Recorded:** [`R2A_HUMAN_ACCEPTANCE.md`](./R2A_HUMAN_ACCEPTANCE.md) records the owner's full PASS sign-off on **Candidate S2** alongside the accepted R1 four-vehicle lineup (`Muscle 4/5`, `Roadster 4/5`, `Street 3/5`, `Sport 5/5`).
- **Bit-for-Bit Deterministic Parity (Mandatory Gate):** **`99 / 99` simulation runs** (`24` Muscle vs v0.10.0 `9cfffde`, `60` Roadster/Street/Sport Classic vs R1 `6155707`, `12` Sport Power S2 vs R2A `588d26d`, `3` targeted R2A scenarios) and **`3 / 3` FM I4 audio mappers & gearbox tunings** achieved **`0.000000` max delta** and exact SHA-256 parity.
- **Full Automated Qualification Passed:** **`1,097 PASS / 0 FAIL / 1 pre-existing Dockyard TODO`** in `npm test`, plus **`29 / 29` browser suites passing** across Chromium `156.0.8078.4` and Firefox `157.0` with zero frame-time regression.
- **Zero Production UI or Storage Contamination:** Published GitHub Pages builds exclude all dev preview code, default to Muscle, keep v0.10.0 UI/controls untouched, and protect all Muscle storage keys (`records`, `reference ghosts`, `gymkhana`, `getaway`, `getaway-driver`, `tour`) from non-Muscle writes until R3.
- **Local Integration Preview Live:** **`http://127.0.0.1:4345/`** (isolated `DEV_VEHICLES=1` preview bar; never shipped to production).

---

## 2. Verified Git References & Worktree Isolation

| Reference | Branch / Path | Git SHA | Status |
|---|---|---|---|
| **Published Production (`v0.10.0`)** | `main` (`D:\Projects\mini-drifters`) | `9cfffde2cd2ca83d263af9c537c381587aecebaf` | Clean & untouched |
| **Accepted R1 Prototype** | `research/v0.11.0-r1-lineup` | `61557079ac1fd628f7263b6e0db1396713392b6d` | Preserved untouched |
| **Accepted R1 Report** | `research/v0.11.0-r1-lineup` | `97e529e7fbbd14eb31ee9525d01e988a7be0c611` | Preserved untouched |
| **Accepted R2A Prototype** | `research/v0.11.0-r2a-sport-recovery` | `588d26d7f72b24d776b307b3b68066cdaf2b0047` | Preserved untouched |
| **Accepted R2A Final Report** | `research/v0.11.0-r2a-sport-recovery` (`D:\Projects\mini-drifters-v0.11-r0-roadster`) | `6ed0d831b0d0d57bc2f9e5708ce6d9cc34560f3b` | Clean & untouched |
| **R2B Integration Candidate** | `feature/v0.11.0-r2b-vehicles` (`D:\Projects\mini-drifters-v0.11-r2b-integration`) | `0cb37b75197d0ce53307b007bbb86acfc4701d78` | Qualified candidate *(this report commits directly on top)* |

---

## 3. Architectural Summary

All 16 hash-pinned v0.10.0 `SIMULATION_SOURCES` (`src/physics.js`, `src/tuning.js`, `src/handling.js`, `src/obstacles.js`, `src/track.js`, `src/laps.js`, `src/controls.js`, scenery modules) remain **100% untouched** (`GHOST_COMPATIBILITY = 1`), and production `src/` has **zero imports** from `roadster-lab/` or `dev/`:

- **`src/vehicles.js`** — Deeply frozen, startup-validated 4-vehicle registry (`muscle`, `roadster`, `street`, `sport`), fail-safe `resolveVehicle()` / `resolveVehicleTuning()`, retired R0 research ID exclusion (`roadster-a`/`b`/`c`), exact Muscle identity to `TUNING`/`REVISED`.
- **`src/vehicle-physics.js`** — Shared multi-vehicle stepping (torque curves, lift/flick weight transfer, Sport turbo boost/bleed/lift), 5-point capsule spine collision + barrier handling, with verbatim fast-path delegation for Muscle.
- **`src/spinout-policy.js`** — Production promotion of owner-accepted **S2 (`s2-context`)**, strictly scoped via `resolveSpinoutPolicy()` to `vehicleId === 'sport' && handlingId === 'revised'` only; S1 and research comparison selectors are excluded. Preserves zero physics assist, zero drift points at `|slip| >= 75°`, anti-hovering (`0.54 s`), and `55°–75°` leaky-bucket oscillation protection. Documents R2A's single residual extreme case (`dockyard / committed`, `91.3°`, `0.658 s`, `vf = -0.3 m/s`) without reopening handling research.
- **`src/vehicle-render.js` & `src/render.js`** — Promoted accepted Roadster convertible, Street JDM liftback, and Sport coupe silhouettes, cached per-vehicle ghost sprites, wheel-aligned skid/smoke coordinates, per-vehicle headlight cones, reduced-motion-safe cosmetic body roll/pitch, capsule debug contact outlines, and preserved native Muscle rendering.
- **`src/vehicle-audio.js` & `src/audio.js`** — Promoted shared A3 FM inline-4 voices (`i4-roadster`, `i4-street`, `i4-sport`) with 5-speed gearbox telemetry, overrun burble, restrained turbo spool, and `0.70 s` cooldown-gated BOV flutter alongside untouched Muscle Coyote V8 recordings (`s.coyoteCache`, race-free `engineBuildSeq` hot-swapping, zero leaks, zero new external audio files, strictly read-only simulation boundary).
- **`src/session-config.js`, `src/game.js`, `src/main.js`, `src/gymkhana.js`, `src/getaway-urban.js`, `src/getaway-driver.js`** — Minimal MD-002 session configuration seam + surgical wiring across session lifecycle, cone/breakable footprints, and S2 scoring; zero unrelated refactoring.
- **Persistence Safety (`src/records.js`, `src/reference-ghost.js`, `src/gymkhana-records.js`, `src/getaway-records.js`, `src/getaway-driver-records.js`)** — Store-level `muscleOnly` guards + Muscle lock on Tutorial and Circuit Tour protect all 6 storage domains without migrating or reinterpreting v0.10.0 data.
- **Isolated Dev Preview (`dev/r2b-vehicle-bar.js`, opt-in `DEV_VEHICLES=1` in `server.mjs`)** — Excluded from `index.html`, `style.css`, `src/`, `DEPLOYED`, `publishedSiteFiles()`, and ordinary `npm start`.

---

## 4. Deliverables Index (`research/v0.11.0-r2b-vehicles/`)

1. [`REPORT.md`](./REPORT.md) — Executive summary, verified SHAs, architecture, parity & test verdicts, and review gate status
2. [`R2A_HUMAN_ACCEPTANCE.md`](./R2A_HUMAN_ACCEPTANCE.md) — Recorded R2A human acceptance (S2 approved) and frozen lineup lock
3. [`INTEGRATION_ARCHITECTURE.md`](./INTEGRATION_ARCHITECTURE.md) — Promote/adapt/consolidate/discard review and production module boundaries
4. [`VEHICLE_REGISTRY.md`](./VEHICLE_REGISTRY.md) — 11-domain frozen schema, parameter matrix, and fail-safe validation rules
5. [`DETERMINISTIC_PARITY.md`](./DETERMINISTIC_PARITY.md) — `99/99` exact SHA-256 parity report, R1/R2A benchmark repetitions, and documented R2A residual case
6. [`AUDIO_RENDER_INTEGRATION.md`](./AUDIO_RENDER_INTEGRATION.md) — Rendering & multi-vehicle audio architecture, lifecycle checks, and FPS comparisons
7. [`PERSISTENCE_SAFETY.md`](./PERSISTENCE_SAFETY.md) — Two-layer non-contamination protection and complete R3 persistence inventory
8. [`GAMEPLAY_COMPATIBILITY.md`](./GAMEPLAY_COMPATIBILITY.md) — Circuit, Practice, Tutorial, Gymkhana, Getaway, and Tour readiness + temporary R2B restrictions
9. [`TEST_RESULTS.md`](./TEST_RESULTS.md) — Full `1,097`-pass unit suite, `29/29` Chromium+Firefox browser suites, and frame-time measurements
10. [`HUMAN_ACCEPTANCE.md`](./HUMAN_ACCEPTANCE.md) — Owner regression-detection checklist at `http://127.0.0.1:4345/` (**PENDING OWNER EVALUATION**)
11. [`R2C_RECOMMENDATION.md`](./R2C_RECOMMENDATION.md) — Recommended R2C production vehicle-selection UI scope and R3/R4 dependencies
12. Supporting harness & data: [`harness/verify-parity.mjs`](./harness/verify-parity.mjs), [`parity-results.json`](./parity-results.json).

---

## 5. Next Step (Human Review Gate)

Stopped cleanly at the **R2B human review gate**.
Please evaluate the local R2B integration preview at **`http://127.0.0.1:4345/`** using the concise checklist in [`HUMAN_ACCEPTANCE.md`](./HUMAN_ACCEPTANCE.md). Upon explicit owner sign-off on R2B, the next authorized phase is **R2C (Production Vehicle Selection UI)**.
