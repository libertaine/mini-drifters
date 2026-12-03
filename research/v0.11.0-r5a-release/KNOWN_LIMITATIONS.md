# Mini Drifters v0.11.0 — Known Limitations & Deferred Backlog

This document separates **current known limitations** present in `v0.11.0` from **deferred engineering backlog items** and **uncommitted future feature proposals**. No deferred item is represented as resolved in v0.11.0.

---

## 1. Current Known Limitations in v0.11.0

| # | Area | Limitation | Source / Reference |
|---|---|---|---|
| 1 | **Browser & Input Scope** | Desktop browsers only (qualified on Chromium & Firefox, `1024×600` to `1920×1080`) with keyboard or standard-mapped controller. No touch/mobile controls. Physical controller disconnect/reconnect was not exhaustively verified on all hardware adapters. | `README.md`, `docs/CONTROLLERS.md` |
| 2 | **Local-Only Browser Storage** | All records, reference ghosts, preferences, and Circuit Tours live locally in browser `localStorage` with no cloud sync and no in-game reset. Clearing browser data removes saves. | `docs/RECORDS.md`, `docs/CIRCUIT-TOUR.md` |
| 3 | **Simultaneous Same-Key Writes** | `localStorage` provides no cross-process atomic compare-and-swap (CAS). Sequential multi-tab conflicts and stale snapshots are guarded and refused, but two tabs writing to the exact same key in the same millisecond remain a browser platform limitation. | R3-V, R4-V, `docs/CIRCUIT-TOUR.md` |
| 4 | **Shared Non-Muscle Record Keys** | Roadster, Street, and Sport share `mini-drifters-vehicle-records-v1`, `mini-drifters-vehicle-gymkhana-v1`, `mini-drifters-vehicle-getaway-v1`, and `mini-drifters-vehicle-driver-v1`. Corruption in one shared key affects those three vehicles for that domain while remaining isolated from Muscle. (Circuit Tour and reference ghosts use separate per-vehicle keys.) | R3-V #3, `docs/RECORDS.md` |
| 5 | **Worst-Case Ghost Storage Quota** | Filling all 56 vehicle × circuit × handling reference ghost slots with maximum-length (5-minute) laps (~9.77 MiB) can exceed a typical 5 MiB browser origin quota. Quota exhaustion fails safely (`write failed`) without evicting or corrupting unrelated vehicles or records. | R3-V #5, `docs/GHOST.md` |
| 6 | **Roadster One Drift Classic Scripted Weave (R4-V F-3)** | On **Roadster · One Drift · Classic** (`one-drift-1+scoring-2`), the scripted straight-line weave driver (`exploit-weave`) scores **486** against the **475** Gold threshold (all 15 other Gymkhana drift slots keep every scripted exploit at Silver or below). **Accepted limitation for local-only v0.11.0; NOT resolved.** | R4-V F-3, `docs/GYMKHANA.md` |
| 7 | **Tour Calibration Versioning (R4-V F-4)** | `TOUR_RULES_ID` remains `'tour-1'`, so Tour bests do not identify which `VEHICLE_PAR` revision produced them. Running Tours freeze rival marks at creation, and v0.11.0 performs no retuning or migration. | R4-V F-4, `docs/CIRCUIT-TOUR.md` |
| 8 | **Scripted Calibration Methodology (R4-V F-2)** | Muscle `PAR` uses plain v0.9.0 scripted tiers (`14 / 14`), whereas non-Muscle `VEHICLE_PAR` uses vehicle-adapted scripted drivers (`Roadster +24.8%` vs plain tiers). Automated win rates do not substitute for human feel; Roadster Club Sprint is included in targeted R5A owner review. | R4-V F-2, `CALIBRATION_DOCUMENTATION_REVIEW.md` |
| 9 | **Tour UI & History** | Circuit Tour rivals are posted scores, not live AI cars. Stored Tour history (capped at 12) is not yet rendered in-game. Without a `storage` event listener, a second open tab's *Other active Tours* text refreshes when that tab next renders the Tour menu (stale writes are still refused; R4-V N-5). | `docs/CIRCUIT-TOUR.md`, R4-V N-5 |
| 10 | **Dockyard Chicane Shortcut** | Cutting across Dockyard's concrete chicane counts as a valid lap and is ~1.6–1.8 s faster in scripted runs. Preserved as an accepted known limitation; its unit test stays explicitly `TODO` (`test/environment.test.mjs:418`). | v0.6.0–v0.11.0, `docs/ROADMAP.md` |
| 11 | **Driving Lesson & Surface/Scoring Rules** | Try It runs Original in Muscle + Classic only (without changing Garage preference). Grass affects the whole car from its centre. Fishtailing down a straight still scores (at reduced speed), and drifting is slower than grip in scripted runs. | `README.md` |
| 12 | **Portable Fixture Provenance in Shallow CI** | In shallow Git clones (`fetch-depth: 1`), `test/support/v010/` provenance relies on pinned SHA-256 digests in `test/support/v010-provenance.mjs` rather than `git show 9cfffde:...`. Full-history checkouts cross-check against `9cfffde` directly. | `FIXTURE_PROVENANCE_VERIFICATION.md` |

---

## 2. Deferred Engineering Backlog (Post-v0.11.0)

Explicitly carried forward in [`docs/ROADMAP.md`](../../docs/ROADMAP.md) without reopening during release preparation:

1. **Competitive Score-Sharing / Roadster One Drift Classic Review (R4-V F-3):** Re-evaluate Roadster · One Drift · Classic Gold (`475`) and straight-line weave scoring before introducing competitive online leaderboards or score-sharing systems.
2. **Tour Calibration Versioning Review (R4-V F-4):** Conduct a compatibility and record-versioning review before any future change to `VEHICLE_PAR` (keeping Muscle's `tour-1` intact).
3. **Shared Non-Muscle Save-Key Splitting (R3-V #3):** Revisit only if a future persistence revision warrants schema expansion.
4. **Ghost Storage Budgeting / Compression (R3-V #5):** Evaluate compression or IndexedDB only if ghost quotas become a practical player constraint.
5. **Dockyard Chicane Enforcement (`TODO`):** Evaluate curbing/checkpoint changes carefully against v0.6.0–v0.11.0 lap-record compatibility.
6. **Prior Architectural & Cosmetic Findings:** Coordinator extraction out of `src/main.js` (v0.10.0 review), optional `storage` listener for live cross-tab *Other active Tours* refresh (R4-V N-5), keeping `tourNotice` across vehicle switches (R4-V N-4), and `Object.hasOwn` guards in `getaway-urban.js` / `getaway-driver.js` (R4-V N-2).

---

## 3. Future Feature Proposals (Uncommitted)

- No post-v0.11.0 release is currently scheduled.
- Uncommitted candidates: Gymkhana medal-based progression/variants, in-game Circuit Tour history viewer, Power-mode driving lesson, and additional or procedural circuits.
