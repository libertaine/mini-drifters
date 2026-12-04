# Mini Drifters v0.11.0 — R4 Circuit Tour PAR & Competition Calibration

## 1. Reproducing the Pre-R4 Imbalance

Before R4, Circuit Tour used Muscle's v0.9.0 `PAR` for every vehicle. Reproducing all four vehicles against unmodified Muscle `PAR` across our `n=256` adapted-driver dataset and 2,000-trial Sprint & Grand Monte Carlo simulations confirmed every earlier research concern:

- **Roadster was effectively unwinnable:** Roadster's 3-lap median scores average **`0.754×`** Muscle PAR in Classic and **`0.596×`** Muscle PAR in Power (`3,394–6,040` vs Muscle `4,102–9,850`). Against Muscle PAR, even an Ace Roadster driver won only **`9.4%`** of Classic Club Sprint Tours and **`0.0%`** of Power Club Sprint Tours (`0.0%` National and Pro!).
- **Street Power lagged Muscle Power:** Street Classic averaged **`0.993×`** Muscle PAR, but Street Power averaged **`0.860×`** (`5,126–7,852`), depressing Street Power Club Sprint win rates to **`27.7–30.9%`**.
- **Sport overpowered Muscle PAR:** Sport's boosted power and Sport Power S2 tight-corner recovery lifted medians to **`1.195×`** Muscle PAR in Classic and **`1.200×`** in Power (up to **`1.44×`** on Dockyard Classic: `5,922` vs `4,102`). Against Muscle PAR, even an Average Sport driver won **`67.8–71.1%`** of Club Sprint Tours, while Ace Sport won **`85.3–88.9%`** of Club and **`47.6–47.9%`** of National!

## 2. Data-Driven Calibration Model (`VEHICLE_PAR`) — *Corrected in R5A (R4-V Finding F-2)*

> **R5A Methodology Correction (R4-V Finding F-2):** An earlier R4 draft of this section described the non-Muscle `VEHICLE_PAR` sweep as using the "identical" v0.9.0 methodology. Independent R4-V verification (`D:\Projects\mini-drifters-review-v0.11-r4-v-evidence\CALIBRATION_REVIEW.md`) reproduced all **42 / 42** non-Muscle `VEHICLE_PAR` targets and all **14 / 14** Muscle `PAR` targets exactly, and documented that the non-Muscle sweep uses **vehicle-adapted scripted drivers** (`adapted: true` in `harness/calibrate-tour-worker.mjs`) rather than Muscle's plain v0.9.0 tier parameters. The exact methodology distinction, measured effect, Muscle baseline, and restart sensitivity are documented below. The accepted R4 `VEHICLE_PAR` constants remain frozen and unchanged.

Instead of altering vehicle physics or globally multiplying player scores, R4 preserves all existing championship rules verbatim (`TOUR_FIELDS` `0.95 / 1.30 / 1.70`, 5 `RIVALS`, `SERIES_POINTS` `10-7-5-3-2-1`, Joker ×2, double-points final, restart allowances) and introduces a clean, frozen, data-driven `VEHICLE_PAR` table in `src/tour.js`:

- **Muscle (`muscle`) — Original v0.9.0 Methodology:** Exact unchanged v0.9.0/v0.10.0 `PAR` reference (`VEHICLE_PAR.muscle === PAR`), established with the plain 4-tier × 16-driver × 4-run (`n=256`) scripted drift driver tiers (independently reproduced 14 / 14 exact through `calibrate-tour-worker.mjs` with `adapted: false`).
- **Roadster, Street, Sport — Vehicle-Adapted Scripted-Driver Methodology:** Measured as the exact `n=256` median counted 3-lap score per `(vehicle, circuit, handling)` slot (`10,752` runs in `harness/finalize-calibration-tables.mjs`) using the same 4-tier × 16-driver × 4-run sample structure, **plus vehicle-specific cornering/entry parameter adaptations** applied to every tier (`adapted: true` in `harness/calibrate-tour-worker.mjs`):

| Vehicle | Lateral Cornering Bonus | Handbrake Tap Bonus | Measured Effect on Medians vs Plain v0.9.0 Tiers (Mean / Range) |
|---|---:|---:|---|
| **Muscle** | `0.0 m/s²` (plain v0.9.0) | `0.00 s` | Baseline (`14 / 14` exact reproduction of `PAR`) |
| **Roadster** | `+2.2 m/s²` | `+0.10 s` | **+24.8%** (`+11.2%` to `+46.5%`, largest on Redline Mesa Classic) |
| **Street** | `+0.6 m/s²` | `0.00 s` | **+4.8%** (`-2.8%` to `+16.3%`) |
| **Sport** | `+0.6 m/s²` | `-0.02 s` | **+6.6%** (`+0.3%` to `+18.2%`) |

**Why these adaptations were introduced:** The plain v0.9.0 scripted tiers were tuned for the heavier, lower-lateral-grip Muscle car. Driving the much lighter, higher-grip Roadster at Muscle corner-entry speeds fails to fully load Roadster's mechanical grip or initiate sustained momentum drifts, producing artificially conservative scripted medians. The adaptations model drivers adjusting entry speed and handbrake initiation to each car's accepted handling envelope.

**Calibration effect and limits as a predictor of human play:** For Street (+4.8%) and Sport (+6.6%), the adaptation is modest. For **Roadster (+24.8%)**, the adaptation raises `VEHICLE_PAR` substantially: under the adapted model, a Roadster Rookie plans corner-entry lateral acceleration (`8.7–10.8 m/s²`) higher than a Muscle Ace (`8.6–9.6 m/s²`). Automated scripted drivers cannot prove whether real human players adapt their cornering speed to the Roadster by that exact magnitude across skill levels. Accordingly, Roadster Club Sprint (Classic & Power) is carried as an explicit targeted owner-evaluation item in R5A (`research/v0.11.0-r5a-release/HUMAN_ACCEPTANCE.md`).

### Final `VEHICLE_PAR` Table (3-Lap Median Counted Drift Score)

| Circuit | Muscle C | Muscle P | Roadster C | Roadster P | Street C | Street P | Sport C | Sport P |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **Original** | 7,841 | 9,850 | 5,822 | 6,040 | 7,429 | 7,816 | 8,953 | 11,818 |
| **Switchback** | 7,431 | 8,829 | 5,222 | 5,268 | 7,027 | 7,555 | 7,477 | 9,999 |
| **Dockyard** | 4,102 | 5,857 | 3,435 | 3,394 | 4,518 | 5,126 | 5,922 | 7,574 |
| **Runway 27** | 7,154 | 7,673 | 5,503 | 5,720 | 7,308 | 7,852 | 8,184 | 10,232 |
| **Redline Mesa** | 4,165 | 7,137 | 3,867 | 3,988 | 4,791 | 5,449 | 5,680 | 8,334 |
| **Headland Run** | 5,769 | 7,614 | 4,009 | 4,096 | 5,866 | 6,577 | 7,529 | 9,429 |
| **Nightshift Viaduct** | 6,245 | 7,325 | 3,783 | 3,953 | 4,776 | 6,194 | 6,009 | 7,563 |
| **Mean Ratio vs Muscle PAR** | **1.000×** | **1.000×** | **0.754×** | **0.596×** | **0.993×** | **0.860×** | **1.195×** | **1.200×** |

### High-Skill Ceiling Verification (`results/deep-dive-calibration.json`)

High-skill ceilings confirm strong upward headroom above PAR across all four vehicles:
- **Muscle:** Classic `6,110–11,807` (`1.2–2.3×` PAR); Power `9,188–16,923` (`1.2–2.4×` PAR)
- **Roadster:** Classic `4,921–8,156` (`1.3–1.45×` PAR); Power `4,751–8,678` (`1.35–1.5×` PAR)
- **Street:** Classic `9,680–14,021` (`1.6–2.4×` PAR); Power `9,671–14,764` (`1.5–2.2×` PAR)
- **Sport:** Classic `9,161–15,823` (`1.2–1.95×` PAR); Power `10,935–21,238` (`1.3–2.1×` PAR)

## 3. Championship Outcomes: Before vs After Calibration (2,000-Trial Monte Carlo per Slot)

### Sprint Tour (4 Rounds, 2 Restarts, Joker ×2, Final ×2)

| Vehicle / Mode | Club Avg Title (Pre → Cal) | Club Skilled Title (Pre → Cal) | Club Ace Title (Pre → Cal) | National Ace Title (Pre → Cal) | Pro Ace Title (Pre → Cal) | Undecided Entering Final (Skilled Club) |
|---|---:|---:|---:|---:|---:|---:|
| **Roadster Classic** | 1.1% → **38.5%** | 3.0% → **57.4%** | 9.4% → **84.9%** | 0.1% → **4.6%** | 0.0% → **0.0%**\* | **95.9%** |
| **Roadster Power** | 0.0% → **49.8%** | 0.0% → **56.0%** | 0.0% → **69.2%** | 0.0% → **2.4%** | 0.0% → **0.0%**\* | **95.2%** |
| **Street Classic** | 45.0% → **47.3%** | 58.0% → **63.0%** | 75.6% → **79.0%** | 14.6% → **14.1%** | 0.3% → **0.1%** | **91.5%** |
| **Street Power** | 28.4% → **59.8%** | 27.7% → **57.5%** | 30.9% → **64.3%** | 0.8% → **6.6%** | 0.0% → **0.0%** | **93.4%** |
| **Sport Classic** | 67.8% → **41.4%** | 82.8% → **59.2%** | 88.9% → **72.4%** | 47.9% → **17.8%** | 8.4% → **0.5%** | **91.3%** |
| **Sport Power** | 71.1% → **45.3%** | 83.0% → **61.7%** | 85.3% → **68.1%** | 47.6% → **20.8%** | 11.2% → **1.7%** | **91.1%** |

### Grand Tour (7 Rounds, 3 Restarts, Joker ×2, Final ×2)

| Vehicle / Mode | Club Avg Title (Pre → Cal) | Club Skilled Title (Pre → Cal) | Club Ace Title (Pre → Cal) | National Ace Title (Pre → Cal) |
|---|---:|---:|---:|---:|
| **Roadster Classic** | 0.1% → **35.1%** | 0.7% → **63.8%** | 4.4% → **92.0%** | 0.0% → **1.8%** |
| **Roadster Power** | 0.0% → **53.2%** | 0.0% → **63.8%** | 0.0% → **78.1%** | 0.0% → **0.5%** |
| **Street Classic** | 46.2% → **50.9%** | 63.3% → **67.7%** | 84.5% → **89.1%** | 8.5% → **10.2%** |
| **Street Power** | 24.1% → **66.1%** | 21.6% → **60.5%** | 26.8% → **68.3%** | 0.1% → **2.9%** |
| **Sport Classic** | 77.5% → **42.1%** | 90.1% → **64.4%** | 95.8% → **78.2%** | 50.0% → **13.0%** |
| **Sport Power** | 78.3% → **42.4%** | 88.1% → **63.9%** | 92.3% → **75.1%** | 48.1% → **15.1%** |

### Sprint Tour — Independent Production `tour.js` Comparison (Muscle Baseline, Adapted vs Plain Tiers, and Restart Sensitivity)

Independent R4-V simulations (`2,000` championships per cell executed directly through production `src/tour.js`, random Joker round, against shipped `VEHICLE_PAR`; `CALIBRATION_REVIEW.md` §1.3) provide the missing Muscle baseline, show the plain-vs-adapted driver sensitivity, and measure single-restart impact:

| Vehicle · Handling | Driver Model | Club Avg | Club Skilled | Club Ace | National Skilled / Ace | Club Skilled + 1 Restart |
|---|---|---:|---:|---:|---:|---:|
| **Muscle · Classic** | Plain (v0.9.0 method) | 46.8% | **63.9%** | 65.2% | 12.4% / 13.1% | 86.4% |
| **Muscle · Power** | Plain (v0.9.0 method) | 52.7% | **59.8%** | 54.8% | 16.6% / 16.7% | 81.8% |
| **Roadster · Classic** | Adapted (as calibrated) | 35.8% | **55.2%** | 82.1% | 0.6% / 3.8% | 74.6% |
| **Roadster · Classic** | Plain (v0.9.0 method) | 1.6% | **10.2%** | 46.0% | 0.1% / 0.9% | 19.1% |
| **Roadster · Power** | Adapted (as calibrated) | 48.0% | **54.4%** | 69.3% | 0.5% / 1.9% | 73.7% |
| **Roadster · Power** | Plain (v0.9.0 method) | 3.5% | **15.4%** | 49.5% | 0.1% / 1.1% | 26.9% |
| **Street · Classic** | Adapted / Plain | 47.7% / 28.1% | **60.9% / 53.1%** | 79.5% / 78.0% | 4.2% / 13.9% · 2.8% / 8.0% | 82.8% / 75.5% |
| **Street · Power** | Adapted / Plain | 58.1% / 36.5% | **54.0% / 48.6%** | 61.1% / 72.8% | 6.5% / 5.5% · 3.2% / 11.3% | 77.2% / 73.5% |
| **Sport · Classic** | Adapted / Plain | 43.1% / 30.6% | **57.4% / 51.4%** | 71.8% / 59.9% | 7.3% / 16.5% · 3.7% / 8.3% | 80.8% / 76.3% |
| **Sport · Power** | Adapted / Plain | 43.0% / 29.0% | **58.9% / 50.8%** | 67.5% / 53.3% | 8.6% / 18.1% · 6.0% / 9.3% | 83.9% / 75.5% |

*Submitted Monte Carlo note:* The R4 submission's standalone Monte Carlo tables below drew scores in-sample from the adapted pools, resolved exact score ties in the player's favor, and omitted restarts; across all 108 cells they match the production `src/tour.js` simulation above within `-0.8 pp` mean (`4.3 pp` max absolute difference). Also note that restarts benefit higher-variance cars slightly more (`81–86%` Skilled Club with 1 restart for Muscle/Street/Sport vs `74–75%` for tighter-variance Roadster).

### Key Competition Findings & Open Human Playtest Note

1. **Under the adapted driver model, Club is competitive across all 8 combos:** Adapted Skilled players win **54.0–60.9%** of production `tour.js` Sprint Tours across Roadster, Street, and Sport against Muscle's **59.8–63.9%** plain baseline, with **97–100%** of championships mathematically undecided entering the double-points final round.
2. **Roadster balance depends materially on driver adaptation (F-2):** Under plain v0.9.0 scripted tiers, Roadster Skilled Club Sprint wins fall to **10.2% Classic / 15.4% Power** (vs **55.2% / 54.4%** adapted). Street and Sport shift only modestly (`5–12 pp`). Because scripted drivers cannot prove human adaptation magnitude, Roadster Club Sprint is an explicit targeted owner check in R5A.
3. **Sport is no longer an automatic win:** Calibrated Sport PAR brings Club from `83–89%` down to `57–59%` Skilled (`68–72%` Ace) and National from `48%` down to `16–18%` Ace, aligning with Muscle's competitiveness.
4. **\*Explicit Uncertainty — Roadster National & Pro Tour (`1.30×` / `1.70×` PAR):** Roadster's physics produce a notably narrower score spread (CV `~0.23–0.24` vs Muscle `0.32–0.51` and Sport `0.32–0.38`) because Roadster rarely spins out (`1.5–1.7` avg vs Sport `3.1–4.7`) and has lower top-speed multiplier headroom. Consequently, scripted Ace Roadster scores top out around `1.4–1.5×` PAR (producing `1.9–3.8%` National Sprint / `0.0%` Pro Sprint title rates for scripted drivers; human players who manually link full-lap ×3 combos can score substantially above scripted bots, just as on Muscle where scripted Pro is also ~`0–1%`). Rather than inventing speculative per-vehicle field multipliers without human data, R4 preserves the unified `0.95 / 1.30 / 1.70` field structure.
5. **Calibration versioning note (R4-V Finding F-4 — Deferred):** `TOUR_RULES_ID` remains `'tour-1'` and Tour bests do not currently tag which `VEHICLE_PAR` revision produced them. No retuning is performed in v0.11.0; any future post-v0.11.0 change to `VEHICLE_PAR` requires a compatibility and record-versioning review first.
