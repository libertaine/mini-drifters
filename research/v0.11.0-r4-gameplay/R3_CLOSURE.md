# Mini Drifters v0.11.0 — R3 / R3A Closure Record

## Verified Baseline & Milestone Commits

| Milestone | Commit SHA | Branch / Location | Status |
|---|---|---|---|
| Published v0.10.0 baseline | `9cfffde2cd2ca83d263af9c537c381587aecebaf` | `main` (`D:\Projects\mini-drifters`) | Untouched production baseline |
| Accepted R2C Garage closure | `c12821fd65171661c5e980e1ff6654efea36b2ba` | `feature/v0.11.0-r2b-vehicles` | Accepted & preserved |
| Original R3 persistence candidate | `acbb0cd7fc68f728041548eed95426a653d1f335` | `feature/v0.11.0-r3-persistence` | Preserved in history |
| Qualified & human-approved R3A candidate | `8a5c89875247eade414a762e1c102e42e2366b8a` | `feature/v0.11.0-r3-persistence` | Owner-approved & R3-V verified |
| R3A evidence HEAD | `b934a9ff3260befd234777d564ad82555e95077c` | `feature/v0.11.0-r3-persistence` | Preserved in history |
| R3/R3A closure commit | `a359265` | `feature/v0.11.0-r3-persistence` | Recorded closure (docs-only) |
| R4 branch start | `feature/v0.11.0-r4-gameplay` (branched from `a359265`) | `D:\Projects\mini-drifters-v0.11-r2b-integration` | Active R4 work |

## Owner Acceptance

Owner verdict recorded verbatim on `feature/v0.11.0-r3-persistence`:

> "All the Gymkhana / Tracks / Getaway work with the different cars. Best times are retained. R3 is approved."

## Independent R3-V Persistence Audit Verdict

- **Report:** `D:\Projects\mini-drifters-review-v0.11-r3-v-evidence\REPORT.md`
- **Audited Candidate:** `8a5c89875247eade414a762e1c102e42e2366b8a` (clean detached worktree `D:\Projects\mini-drifters-review-v0.11-r3-v`)
- **Verdict:** **PASS WITH DOCUMENTED LIMITATIONS**
- **Independent Verification Totals:**
  - Reviewer-authored differential & adversarial harness (`r3v-audit.mjs` across seeds `20261202`, `7`, `424242`): **549,536 checks, 0 failures**
  - Real-lap end-to-end 56-slot verification (`r3v-real-laps.mjs`, 4 vehicles × 7 circuits × 2 handling modes): **728/728 checks passed** (all 56 combinations; all 336 cross-vehicle playback attempts rejected)
  - Full unbroken qualification (`npm run test:qualify -- --concurrency 2`): **1,112/1,112 unit tests** (`0` fail, `1` pre-existing Dockyard TODO) and **32/32 Chromium + Firefox browser suites** passed on the first attempt with zero retries (`1,901 s`, exit `0`)
  - Frozen module audits (`git diff c12821f..8a5c898` across 18 frozen modules; `git diff 9cfffde..8a5c898` across Muscle simulation modules): **both empty**

## Closure Actions Executed

1. Recorded owner acceptance and the independent R3-V verdict in:
   - `research/v0.11.0-r3-persistence/HUMAN_ACCEPTANCE.md`
   - `research/v0.11.0-r3-persistence/REPORT.md`
   - `research/v0.11.0-r3a-vehicle-selection/HUMAN_ACCEPTANCE.md`
   - `research/v0.11.0-r3a-vehicle-selection/REPORT.md`
2. Committed closure cleanly as commit `a359265` on `feature/v0.11.0-r3-persistence`, leaving `8a5c898` and `b934a9f` untouched in branch history and leaving production `main` (`9cfffde`) untouched.
3. Created `feature/v0.11.0-r4-gameplay` from `a359265` and carried all R3-V documented limitations forward explicitly in `R3V_FINDINGS_DISPOSITION.md`.
