# Mini Drifters v0.11.0 — R4 Circuit Tour PAR & Competition Calibration

## 1. Reproducing the Pre-R4 Imbalance

Before R4, Circuit Tour used Muscle's v0.9.0 `PAR` for every vehicle. Reproducing all four vehicles against unmodified Muscle `PAR` across our `n=256` adapted-driver dataset and 2,000-trial Sprint & Grand Monte Carlo simulations confirmed every earlier research concern:

- **Roadster was effectively unwinnable:** Roadster's 3-lap median scores average **`0.754×`** Muscle PAR in Classic and **`0.596×`** Muscle PAR in Power (`3,394–6,040` vs Muscle `4,102–9,850`). Against Muscle PAR, even an Ace Roadster driver won only **`9.4%`** of Classic Club Sprint Tours and **`0.0%`** of Power Club Sprint Tours (`0.0%` National and Pro!).
- **Street Power lagged Muscle Power:** Street Classic averaged **`0.993×`** Muscle PAR, but Street Power averaged **`0.860×`** (`5,126–7,852`), depressing Street Power Club Sprint win rates to **`27.7–30.9%`**.
- **Sport overpowered Muscle PAR:** Sport's boosted power and Sport Power S2 tight-corner recovery lifted medians to **`1.195×`** Muscle PAR in Classic and **`1.200×`** in Power (up to **`1.44×`** on Dockyard Classic: `5,922` vs `4,102`). Against Muscle PAR, even an Average Sport driver won **`67.8–71.1%`** of Club Sprint Tours, while Ace Sport won **`85.3–88.9%`** of Club and **`47.6–47.9%`** of National!

## 2. Data-Driven Calibration Model (`VEHICLE_PAR`)

Instead of altering vehicle physics or globally multiplying player scores, R4 preserves all existing championship rules verbatim (`TOUR_FIELDS` `0.95 / 1.30 / 1.70`, 5 `RIVALS`, `SERIES_POINTS` `10-7-5-3-2-1`, Joker ×2, double-points final, restart allowances) and introduces a clean, frozen, data-driven `VEHICLE_PAR` table in `src/tour.js`:

- **Muscle (`muscle`):** Exact unchanged v0.9.0/v0.10.0 `PAR` reference (`VEHICLE_PAR.muscle === PAR`).
- **Roadster, Street, Sport:** Measured directly as the exact `n=256` median counted 3-lap score per `(vehicle, circuit, handling)` slot using the identical 4-tier × 16-driver × 4-run methodology used to establish Muscle `PAR` in v0.9.0 (`10,752` runs in `harness/finalize-calibration-tables.mjs`).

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

### Key Competition Findings & Open Human Playtest Note

1. **Club is accessible and tight across all 8 combos:** Skilled players win **56.0–63.0%** of Sprint Tours and **60.5–67.7%** of Grand Tours across Roadster, Street, and Sport, with **91.1–95.9%** of championships still undecided entering the double-points final round.
2. **Sport is no longer an automatic win:** Calibrated Sport PAR brings Club from `83–89%` down to `59–72%` and National from `48%` down to `18–21%`, matching the competitiveness of Muscle.
3. **\*Explicit Uncertainty — Roadster Pro Tour (`1.70×` PAR):** Roadster's physics produce a notably narrower score spread (CV `~0.24` vs Muscle `0.37–0.43` and Sport `0.32–0.38`) because Roadster rarely spins out (`1.5–1.7` avg vs Sport `3.1–4.7`) and has lower top-speed multiplier headroom. Consequently, scripted Ace Roadster scores top out around `1.4–1.5×` PAR (producing `4.6%` National Sprint / `0.0%` Pro Sprint title rates for scripted drivers; human players who manually link full-lap ×3 combos can score substantially above scripted bots, just as on Muscle where scripted Pro is also ~`0–1%`). Rather than inventing speculative per-vehicle field multipliers without human data, R4 preserves the unified `0.95 / 1.30 / 1.70` field structure and flags Roadster National & Pro feel specifically for owner evaluation in `HUMAN_ACCEPTANCE.md`.
