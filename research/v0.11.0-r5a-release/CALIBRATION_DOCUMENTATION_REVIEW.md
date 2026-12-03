# Mini Drifters v0.11.0 — Calibration Documentation Review (R4-V F-2, F-3, F-4)

## 1. F-2 — Circuit Tour Calibration Methodology Correction

### What Was Corrected

Independent R4-V verification (`CALIBRATION_REVIEW.md` §1) reproduced all **42 / 42** non-Muscle `VEHICLE_PAR` medians and all **14 / 14** Muscle `PAR` medians identically from `harness/calibrate-tour-worker.mjs`, and identified that the R4 documentation inaccurately described the non-Muscle methodology as "identical" to the v0.9.0 Muscle methodology.

In fact, the two sweeps share the same `n = 256` sample structure (`4` skill tiers × `16` drivers × `4` runs per slot) while differing in **driver adaptation assumptions**:

- **Original Muscle Methodology (v0.9.0, `adapted: false`):** Plain 4-tier scripted drift driver parameters tuned for Muscle (`14 / 14` exact reproduction of `PAR`).
- **Non-Muscle Vehicle-Adapted Methodology (v0.11.0 R4, `adapted: true`):** Applies vehicle-specific planned cornering acceleration (`lateral`) and handbrake tap (`tapTime`) bonuses to every skill tier in `harness/calibrate-tour-worker.mjs`:

| Vehicle | Lateral Cornering Bonus | Tap Bonus | Mean Effect on Medians vs Plain Tiers | Range Across 14 Slots |
|---|---:|---:|---:|---|
| **Muscle** | `0.0 m/s²` (plain) | `0.00 s` | Baseline | `14 / 14` exact `PAR` |
| **Roadster** | `+2.2 m/s²` | `+0.10 s` | **+24.8%** | `+11.2%` to `+46.5%` (Redline Mesa Classic) |
| **Street** | `+0.6 m/s²` | `0.00 s` | **+4.8%** | `-2.8%` to `+16.3%` |
| **Sport** | `+0.6 m/s²` | `-0.02 s` | **+6.6%** | `+0.3%` to `+18.2%` |

### Why Adaptations Were Introduced

Plain v0.9.0 scripted tiers plan corner entry speeds around Muscle's heavier, lower-lateral-grip chassis. Driving the lightweight, high-grip Roadster with Muscle's slower scripted corner-entry speeds leaves much of Roadster's grip unused and produces conservative scripted medians. The bonuses model human players adjusting corner entry speed and handbrake initiation to each car's accepted handling envelope.

### Effect on Competition Outcomes & Limits of Automated Drivers

Independent production `src/tour.js` simulations (`2,000` Sprint Tours per cell against shipped `VEHICLE_PAR`, random Joker):

| Vehicle · Handling | Driver Model | Club Avg | Club Skilled | Club Ace | Club Skilled + 1 Restart |
|---|---|---:|---:|---:|---:|
| **Muscle · Classic** | Plain (v0.9.0) | 46.8% | **63.9%** | 65.2% | 86.4% |
| **Muscle · Power** | Plain (v0.9.0) | 52.7% | **59.8%** | 54.8% | 81.8% |
| **Roadster · Classic** | Adapted (as calibrated) | 35.8% | **55.2%** | 82.1% | 74.6% |
| **Roadster · Classic** | Plain (v0.9.0) | 1.6% | **10.2%** | 46.0% | 19.1% |
| **Roadster · Power** | Adapted (as calibrated) | 48.0% | **54.4%** | 69.3% | 73.7% |
| **Roadster · Power** | Plain (v0.9.0) | 3.5% | **15.4%** | 49.5% | 26.9% |
| **Street · Classic** | Adapted / Plain | 47.7% / 28.1% | **60.9% / 53.1%** | 79.5% / 78.0% | 82.8% / 75.5% |
| **Street · Power** | Adapted / Plain | 58.1% / 36.5% | **54.0% / 48.6%** | 61.1% / 72.8% | 77.2% / 73.5% |
| **Sport · Classic** | Adapted / Plain | 43.1% / 30.6% | **57.4% / 51.4%** | 71.8% / 59.9% | 80.8% / 76.3% |
| **Sport · Power** | Adapted / Plain | 43.0% / 29.0% | **58.9% / 50.8%** | 67.5% / 53.3% | 83.9% / 75.5% |

**Key limitation:** Automated scripted drivers cannot determine whether real human players carry Roadster's extra cornering speed across skill levels at the exact magnitude assumed by `+2.2 m/s² / +0.10 s`. Therefore:
- The accepted R4 `VEHICLE_PAR` table is **preserved frozen** (no unauthorized retuning).
- **Roadster Club Sprint (Classic & Power)** is an explicit targeted owner-evaluation item in `HUMAN_ACCEPTANCE.md`. If the owner identifies an unacceptable balance problem, R5A stops and presents a narrowly scoped remediation proposal before making any code change.

### Documents Corrected

- [`research/v0.11.0-r4-gameplay/CIRCUIT_TOUR_CALIBRATION.md`](../v0.11.0-r4-gameplay/CIRCUIT_TOUR_CALIBRATION.md) — replaced "identical" wording, added exact adaptation table, Muscle baseline, adapted vs plain table, restart sensitivity, and Monte Carlo caveats (`-0.8 pp` mean / `4.3 pp` max vs production `tour.js`).
- [`research/v0.11.0-r4-gameplay/CALIBRATION_METHODOLOGY.md`](../v0.11.0-r4-gameplay/CALIBRATION_METHODOLOGY.md) — replaced "Exact v0.9.0-equivalent" wording and added explicit F-2 disclosure in §5.
- [`docs/CIRCUIT-TOUR.md`](../../docs/CIRCUIT-TOUR.md) — documented Muscle plain vs non-Muscle adapted calibration transparently.

---

## 2. F-3 — Roadster One Drift Classic Scripted Weave Disclosure

- **Affected Vehicle / Challenge / Handling:** Roadster (`roadster`) · One Drift (`one-drift`, `one-drift-1+scoring-2`) · Classic (`classic`).
- **Reproduction & Observed Score:** Scripted straight-line weave driver (`exploit-weave` in `harness/calibrate-gymkhana.mjs`) scores **486** against the existing **475** Gold threshold by maintaining a single high-speed pendulum across the open pad. All other 15 Gymkhana drift slots across all four vehicles and both modes remain Silver or below.
- **Documentation Corrected:** Updated `research/v0.11.0-r4-gameplay/CALIBRATION_METHODOLOGY.md` (removing the blanket claim that exploits cannot earn Gold), `research/v0.11.0-r4-gameplay/GYMKHANA_CALIBRATION.md`, `docs/GYMKHANA.md`, `docs/ROADMAP.md`, `docs/RELEASE-v0.11.0.md`, `CHANGELOG.md`, `README.md`, and `KNOWN_LIMITATIONS.md`.
- **Disposition:** Accepted documented limitation for local-only v0.11.0 (not resolved); backlog entry added for reconsideration prior to any competitive online leaderboards or score sharing.

---

## 3. F-4 — Tour Calibration Versioning (Deferred)

- `TOUR_RULES_ID` remains `'tour-1'` with no calibration retune and no storage migration in v0.11.0.
- Documented in `docs/CIRCUIT-TOUR.md`, `docs/ROADMAP.md`, `docs/RELEASE-v0.11.0.md`, `CHANGELOG.md`, and `KNOWN_LIMITATIONS.md` as a deferred backlog requirement: any future post-v0.11.0 change to `VEHICLE_PAR` requires a compatibility and record-versioning review first (leaving Muscle's `tour-1` untouched).
