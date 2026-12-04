# Mini Drifters v0.11.0 — R4 Calibration Methodology

## 1. Guiding Principles

1. **Frozen Vehicles, Calibrated Competition:** Zero modifications to vehicle physics, steering, weight transfer, torque curves, transmission, collision geometry, rendering, engine audio, Sport turbo dynamics, Sport Power S2 spinout recovery, or drift scoring formulas. Competition targets and Getaway pursuit envelopes adapt around each vehicle's accepted driving personality.
2. **Preserve Muscle Baseline Bit-for-Bit:** Muscle Classic and Muscle Power keep exact v0.10.0 Circuit Tour `PAR`, rival generation, Gymkhana `MEDAL_TARGETS`, Getaway `URBAN_PURSUER`, and Getaway `TARGETS`.
3. **Never Treat the Strongest Automated Driver as Average Human Performance:** Scripted drivers are calibrated across multi-tier populations and multiple distinct driving archetypes, anchored against Muscle's existing human-accepted targets on the exact same harnesses to eliminate bot-vs-human absolute bias.
4. **Preserve Vehicle Personality:** Fair competition means each vehicle has a meaningful, winnable path to victory and medals—NOT identical lap times, drift scores, or driving tactics. Roadster shines on Slalom Sprint (`10.81 s` clean best) and technical composure while requiring calibrated drift targets; Sport carries huge drift upside with higher spinout/wall risk; Street rewards crisp transitions.
5. **Reproducible, Seeded, Data-Driven Harnesses:** Every measurement below is produced deterministically by committed harnesses in `research/v0.11.0-r4-gameplay/harness/` with raw JSON stored in `research/v0.11.0-r4-gameplay/results/`.

## 2. Benchmark Harnesses & Run Inventory (~26,200+ Runs)

| Harness | Scope | Runs Executed | Output Artifact |
|---|---|---|---|
| `harness/calibrate-tour.mjs` (+ `calibrate-tour-worker.mjs`) | 4 vehicles × 7 circuits × 2 handling modes × (144 standard-tier + 48 adapted-tier + 7 driving archetypes) + initial Monte Carlo | **10,472** 3-lap runs | `results/tour-calibration.json` |
| `harness/finalize-calibration-tables.mjs` | Vehicle-adapted `n=256` tier sweep (same 4 skill tiers × 16 drivers × 4 runs sample size as v0.9.0 Muscle, with per-vehicle cornering/tap adaptations in `calibrate-tour-worker.mjs`: Roadster `+2.2 m/s² / +0.10 s`, Street `+0.6 m/s²`, Sport `+0.6 m/s² / -0.02 s`) for Roadster/Street/Sport × 7 circuits × 2 modes + 2,000-trial Sprint & Grand Monte Carlo + extended Precision 180 trigger sweep (`triggerX = -10..+10`) + Roadster police candidate sweep | **10,752** 3-lap runs + **168,000** Monte Carlo championships | `results/final-calibration-tables.json` |
| `harness/calibrate-gymkhana.mjs` | All 4 challenges (`precision-180`, `linked-drift`, `one-drift`, `slalom-sprint`) × 4 vehicles × 2 handling modes across dense timing/drift grids + grip, 3-point, reckless, donut, and weave exploit probes | **4,144** challenge runs | `results/gymkhana-calibration.json` |
| `harness/calibrate-getaway.mjs` | Open-road straightaway escape probe + `Get the Footage` (Downtown & Industrial, 20 drivers incl. conservative/grip/alley/drift/banking/evasive/weave/reckless) + `Getaway Driver` (Downtown, 6 archetypes × 5 patrol phases) | **568** city & probe runs | `results/getaway-calibration.json` |
| `harness/calibrate-deep-dive.mjs` | Industrial bust root-cause analysis, corner-exit straightaway pursuit probe, police candidate comparison, Getaway Driver post-detection chase probe, high-skill Tour ceiling scan | **~300** diagnostic runs | `results/deep-dive-calibration.json` |
| `harness/verify-getaway-post-r4.mjs` | Apples-to-apples post-R4 verification of `Get the Footage` across all 4 vehicles × 2 cities × 2 modes × 19 drivers | **304** city runs | `results/getaway-post-r4.json` |
| `harness/r4-tour-audit.mjs` | Adversarial persistence, cross-vehicle poisoning, multi-tab matrix, medal boundary, and live portable/checkout v0.10.0 downgrade audit | **19,959** assertions (`1,200` full Tours) | `results/r4-tour-audit.json` |

## 3. Driving Archetypes Evaluated

Across Circuit Tour, Gymkhana, and Getaway, drivers explicitly span the required skill and intent spectrum:

- **Conservative:** Low corner speed, cautious inputs, zero handbrake aggression (`0.0–1.0` spinouts/run; establishes accessibility floor).
- **Competent Grip:** Clean, fast non-drift racing line (`bestLap` reference; verifies grip-only cannot unintentionally win drift-scored events or Gold drift medals while remaining fair in escape/survival).
- **Deliberate Drift:** Intentional controlled corner entries (`28°–42°` slip), reliable banking, moderate combo chaining.
- **Skilled / Vehicle-Adapted Drift:** Slip target, handbrake timing, and countersteer parameters adapted to each car's accepted R1/R2A envelope (e.g., Roadster momentum entry vs Sport Power turbo/S2 control).
- **Aggressive Skilled:** Higher entry speeds and deeper target slip (`38°–50°`), pushing scoring ceiling at increased spinout/wall risk.
- **Reckless:** Over-cooked entries, stalls, donuts, or uncontrolled over-rotation (verifies spinouts, lost combos, and Getaway busts still punish reckless driving).
- **Exploit-Oriented:** Straight-line weaving (`exploit-weave`), stationary donuts (`donutScore`), straight-lining Slalom cones, and smash-only Getaway runs without drifting (probes whether scripted exploits can earn Gold medals or subvert scoring rules; **documented R5A exception [R4-V F-3]:** in **15 of 16** Gymkhana drift slots every scripted exploit stays at Silver or below, while on **Roadster · One Drift · Classic** the scripted weave probe scores **486** against the `475` Gold threshold — accepted as a documented limitation for v0.11.0 and deferred for reconsideration before any competitive online leaderboards or score-sharing systems).

## 4. Circuit Archetype Baseline Snapshot (7-Circuit Averages, 3-Lap Runs)

| Vehicle / Mode | Conservative | Grip | Deliberate Drift | Skilled Adapted | Aggressive Skilled | Reckless | Exploit Weave |
|---|---|---|---|---|---|---|---|
| **Muscle Classic** | 1,108 (45.9s, 0.0 sp) | 65 (40.9s, 0.0 sp) | 8,167 (47.0s, 1.7 sp) | 5,298 (46.9s, 5.1 sp) | 2,893 (50.9s, 7.4 sp) | 1,262 (73.6s, 10.6 sp) | 6,170 (51.5s, 4.9 sp) |
| **Muscle Power** | 7,261 (48.8s, 0.3 sp) | 393 (41.2s, 0.0 sp) | 11,192 (53.1s, 3.9 sp) | 7,071 (50.7s, 6.6 sp) | 4,814 (53.7s, 9.6 sp) | 1,365 (75.1s, 12.7 sp) | 3,815 (58.2s, 9.9 sp) |
| **Roadster Classic** | 771 (48.5s, 0.0 sp) | 544 (44.0s, 0.0 sp) | 3,779 (48.4s, 0.4 sp) | 4,392 (55.7s, 1.6 sp) | 4,491 (52.4s, 1.4 sp) | 208 (70.1s, 7.7 sp) | 5,437 (60.4s, 1.7 sp) |
| **Roadster Power** | 1,065 (48.7s, 0.0 sp) | 396 (43.7s, 0.0 sp) | 3,726 (49.0s, 1.0 sp) | 4,492 (56.6s, 1.7 sp) | 4,658 (52.9s, 1.1 sp) | 156 (70.5s, 7.7 sp) | 6,739 (63.2s, 1.7 sp) |
| **Street Classic** | 1,295 (46.4s, 0.0 sp) | 1,910 (42.2s, 0.0 sp) | 6,267 (47.2s, 1.0 sp) | 7,173 (47.0s, 3.3 sp) | 6,571 (48.7s, 3.9 sp) | 244 (69.4s, 11.4 sp) | 7,028 (52.0s, 5.3 sp) |
| **Street Power** | 1,816 (46.8s, 0.1 sp) | 4,530 (44.1s, 0.0 sp) | 8,020 (49.4s, 1.7 sp) | 9,625 (50.5s, 3.0 sp) | 8,461 (50.6s, 3.7 sp) | 256 (68.7s, 11.6 sp) | 4,699 (54.7s, 6.3 sp) |
| **Sport Classic** | 5,132 (47.6s, 1.0 sp) | 8,298 (44.7s, 0.0 sp) | 9,047 (51.3s, 4.9 sp) | 6,986 (50.4s, 6.3 sp) | 6,066 (53.1s, 7.3 sp) | 243 (70.4s, 11.1 sp) | 3,812 (53.7s, 11.9 sp) |
| **Sport Power** | 8,843 (50.4s, 0.1 sp) | 12,372 (48.5s, 0.0 sp) | 9,489 (55.0s, 3.1 sp) | 8,519 (53.2s, 5.4 sp) | 5,168 (56.3s, 6.4 sp) | 589 (70.4s, 11.0 sp) | 4,227 (57.7s, 6.9 sp) |

*Note:* All 56 archetype combinations completed 7/7 circuits with `0.0` average barrier collisions except mild weave-exploit barrier grazes (`0.1–0.6`). Notice how Muscle & Sport naturally score much higher on deliberate/high-speed slides, while Roadster maintains lower spinouts (`0.4–1.7`) and a narrower score variance—an empirical property explicitly accounted for and flagged as a human-playtest focus area in `CIRCUIT_TOUR_CALIBRATION.md`.

## 5. Known Measurement Uncertainties & R5A Corrections (Explicitly Disclosed)

1. **Driver Adaptation Assumption on Non-Muscle Tour PAR (R4-V Finding F-2):** Muscle `PAR` uses the plain v0.9.0 scripted tiers (`14 / 14` reproduced). Non-Muscle `VEHICLE_PAR` uses the same 4-tier × 16-driver × 4-run sample structure with vehicle-specific cornering/tap adaptations (`Roadster +2.2 m/s² / +0.10 s`, `Street +0.6 m/s²`, `Sport +0.6 m/s² / -0.02 s`), raising medians by **Roadster +24.8%**, **Street +4.8%**, and **Sport +6.6%** relative to plain tiers. Under plain tiers, Skilled Roadster Club Sprint win rate is `10.2% / 15.4%` vs `55.2% / 54.4%` adapted (Muscle plain: `63.9% / 59.8%`). Automated scripted drivers cannot determine which adaptation level matches real human play; Roadster Club Sprint is therefore an explicit targeted owner evaluation item in R5A.
2. **Roadster One Drift Classic Scripted Weave Exception (R4-V Finding F-3):** The `exploit-weave` probe scores **486** on Roadster · One Drift · Classic against the `475` Gold target (the sole exception across all 16 Gymkhana drift slots). Accepted as a documented v0.11.0 limitation; not resolved and deferred to the competitive-leaderboard backlog.
3. **Human vs Scripted Skill Ceiling on Roadster National & Pro Tour:** Roadster's scripted score distribution has a tighter coefficient of variation (`~0.23–0.24` vs Muscle `0.32–0.51` and Sport `0.32–0.38`). Because `TOUR_FIELDS` (`0.95 / 1.30 / 1.70`) are kept unchanged to preserve championship structure, scripted Roadster National/Pro win rates sit lower than Muscle/Sport; human players who link full-lap ×3 combos can exceed scripted ceilings.
4. **Human vs Scripted City Lines in Getaway:** Scripted city drivers follow fixed waypoint routing and cannot improvise creative human alley cuts, handbrake J-turns, or deliberate bait-and-lose maneuvers. Human evaluation is the final authority on whether Roadster/Street/Sport Getaway pursuit tension and Gold Showmanship thresholds feel right.
5. **Human vs Scripted Precision 180 Trigger Timing:** Extended `triggerX` sweeps tightened the scripted floor (`Roadster 7.792 s`, `Street 7.608 s`, `Sport 7.358 s`), but skilled human players often time handbrake release slightly differently than fixed-angle scripted triggers.
