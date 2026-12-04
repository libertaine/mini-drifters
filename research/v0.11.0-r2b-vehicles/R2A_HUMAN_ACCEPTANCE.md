# Mini Drifters v0.11.0 — R2A Human Acceptance Record

> **Record Status:** **COMPLETED — ACCEPTED BY OWNER (2026-12-01)**
> This document records the owner's official human acceptance outcome for **v0.11.0 R2A** (`research/v0.11.0-r2a-sport-recovery`, prototype commit `588d26d7f72b24d776b307b3b68066cdaf2b0047`, final report commit `6ed0d831b0d0d57bc2f9e5708ce6d9cc34560f3b`), completing the vehicle research program (R0, R1, R2A) and authorizing **R2B Production Vehicle Architecture** integration.

---

## 1. Recorded R2A Owner Evaluation Results

| Criterion | Owner Outcome |
|---|---|
| **Overall R2A Human Acceptance** | **COMPLETE — ACCEPTED** |
| **More reasonable recovery opportunity around tight corners** | **PASS** |
| **Sport remains challenging** | **PASS** |
| **Sport remains at least as entertaining as R1** | **PASS** |
| **Genuine spinouts are appropriately penalized** | **PASS** |
| **Preferred configuration** | **S2 (`s2-context` — Context-Sensitive Recovery)** |
| **Additional comments** | **None** |

---

## 2. Prior Accepted R1 Lineup Record (Frozen)

| Vehicle | Stable ID | R1 Entertainment Rating | Accepted Configuration |
|---|---|---:|---|
| **Muscle** | `muscle` | **4 / 5** | Original published `v0.10.0` configuration (`9cfffde`) |
| **Roadster** | `roadster` | **4 / 5** | Accepted R1 configuration (`6155707` / `97e529e`) |
| **Street** | `street` | **3 / 5** | Accepted R1 configuration (`6155707` / `97e529e`) |
| **Sport (Classic)** | `sport` | **5 / 5** | Accepted R1 configuration (`6155707` / `97e529e`) |
| **Sport (Power)** | `sport` | **5 / 5** | Accepted R1 physics + **R2A S2 spinout policy** (`588d26d` / `6ed0d83`) |

- **Owner lineup decision:** Keep all four vehicles (`muscle`, `roadster`, `street`, `sport`).
- **Appearances & engine audio:** All four vehicle silhouettes, palettes, lighting, and engine audio profiles (Coyote V8 on Muscle + three A3-derived FM inline-4 voices) are accepted and frozen.

---

## 3. Verified Research & Production References

| Reference | Branch | Git SHA | Disposition |
|---|---|---|---|
| **Production `v0.10.0` Baseline** | `main` | `9cfffde2cd2ca83d263af9c537c381587aecebaf` | Verified clean; base of R2B integration branch |
| **Accepted R1 Prototype** | `research/v0.11.0-r1-lineup` | `61557079ac1fd628f7263b6e0db1396713392b6d` | Preserved untouched |
| **Accepted R1 Report** | `research/v0.11.0-r1-lineup` | `97e529e7fbbd14eb31ee9525d01e988a7be0c611` | Preserved untouched |
| **Accepted R2A Prototype** | `research/v0.11.0-r2a-sport-recovery` | `588d26d7f72b24d776b307b3b68066cdaf2b0047` | Preserved untouched |
| **R2A Final Report** | `research/v0.11.0-r2a-sport-recovery` | `6ed0d831b0d0d57bc2f9e5708ce6d9cc34560f3b` | Preserved untouched |

---

## 4. Known Accepted Residual Case (R2A S2)

Per R2A's `SPORT_HANDLING_COMPARISON.md`, S2 reduced false spinouts across the 16 primary non-reckless circuit runs from `68` to **`1`** (`-98.5%`, `0` below `90°`):
- **Single residual case (`dockyard / committed`):** A borderline `91.3°` slide lasting `0.658 s` above `75°` that dipped backward to `vf = -0.3 m/s` and triggered as `prolonged-recovery` — legitimately exceeding the recovery envelope.
- This single case is documented and accepted as part of the frozen S2 policy; handling research is not reopened in R2B.

---

## 5. R2B Scope Freeze

R2B is strictly an **engineering integration phase**:
- **Frozen:** Vehicle handling, physics, geometry, silhouettes, audio synthesis, and S2 spinout policy parameters are promoted without intentional rebalancing.
- **Deferred:** Production-facing vehicle selection UI and menu redesign (**R2C**), persistent record/ghost migration (**R3**), and vehicle-specific Gymkhana medals, Circuit Tour PAR, rival calibration, and Getaway pursuit pacing (**R4**).
