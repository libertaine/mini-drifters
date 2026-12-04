# Mini Drifters v0.11.0 — R4 Gymkhana Medal Calibration

## 1. Benchmark Findings Across All 4 Challenges (`4,144` Runs + Extended Precision 180 Floor Sweep)

Evaluating all 4 vehicles × 2 handling modes against Muscle's untouched v0.7.0 `MEDAL_TARGETS` revealed where each vehicle's frozen physics naturally aligned with Muscle and where Muscle targets broke fairness:

| Challenge | Muscle Baseline (Unchanged) | Key Cross-Vehicle Empirical Finding |
|---|---|---|
| **Precision 180** (`time`) | Gold `7.6 s` / Silver `8.3 s` / Bronze `30.0 s` | Roadster (`8.025 s` grid best, **`7.792 s`** extended `triggerX` floor; grip `9.54 s`) and Street (`7.825 s` grid best, **`7.608 s`** floor; grip `9.82 s`) have lower launch acceleration than Muscle (`7.350 s` floor) and Sport (`7.358 s` floor). Against Muscle's `7.6 s` Gold, Roadster had `0%` Gold attainment and only `14.4–16.3%` Silver+. |
| **Linked Drift** (`score`) | Classic `850 / 450 / 1`; Power `950 / 450 / 1` | Roadster's lower top speed yields `p90 = 558` (Classic, best `910`) and `p90 = 634` (Power, best `732`) — **`0.0%` Power Gold** and **`0.8%` Classic Gold** against Muscle targets! Meanwhile Street (`p90 = 1118 / 1139`, best `1328 / 1607`) matches or slightly exceeds Muscle, and Sport (`p90 = 914 / 1003`, best `1235 / 1495`) scores ~`5–8%` below Muscle on the short pad due to turbo spool ramp. |
| **One Drift** (`score`) | Classic `800 / 400 / 1`; Power `850 / 400 / 1` | Same pattern: Roadster `p90 = 505 / 634` (`0.0%` Power Gold vs Muscle `850`); Street `p90 = 1204 / 1216` (high consistency on crisp flicks, `48–49%` Gold vs Muscle `800/850`); Sport `p90 = 957 / 1004`. |
| **Slalom Sprint** (`time`) | Gold `14.8 s` / Silver `18.5 s` / Bronze `40.0 s` | **All 4 vehicles align naturally!** Roadster's agility shines here (`10.81 s` clean best, `79.5–86.7%` completion); Street (`11.38–12.31 s`), Sport (`11.29–12.37 s`), and Muscle (`12.12–12.20 s`) all earn Gold cleanly with skill (`10–17.5%` scripted Gold across all 8 combos), and straight-lining cones always fails at cone 1! |

## 2. Final Calibrated `VEHICLE_MEDAL_TARGETS` (`src/medals.js`)

Muscle retains its exact v0.7.0/v0.10.0 `MEDAL_TARGETS` object reference (`VEHICLE_MEDAL_TARGETS.muscle === MEDAL_TARGETS`).

### Precision 180 (Total Time — Lower is Better, Seconds)

| Vehicle | Classic (G / S / B) | Power (G / S / B) | Extended Slide Floor | Clean Grip Best | Exploit Check |
|---|---|---|---|---|---|
| **Muscle** | `7.6 / 8.3 / 30.0` | `7.6 / 8.3 / 30.0` | `7.350 s / 7.383 s` | `9.51 s` (Bronze only) | 3-pt `10.61 s` (Bronze) |
| **Roadster** | **`8.0 / 8.7 / 30.0`** | **`8.0 / 8.7 / 30.0`** | `7.792 s / 7.808 s` | `9.54 s` (Bronze only) | Grip cannot Silver (`> 8.7 s`) |
| **Street** | **`7.9 / 8.5 / 30.0`** | **`7.9 / 8.5 / 30.0`** | `7.608 s / 7.625 s` | `9.82 s` (Bronze only) | Grip cannot Silver (`> 8.5 s`) |
| **Sport** | **`7.6 / 8.3 / 30.0`** | **`7.6 / 8.3 / 30.0`** | `7.358 s / 7.367 s` | `9.41 s` (Bronze only) | Grip cannot Silver (`> 8.3 s`) |

### Linked Drift (Banked Drift Score — Higher is Better)

| Vehicle | Classic (G / S / B) | Power (G / S / B) | Scripted p50 / p90 / Best (C / P) | Exploit Check (Grip / Donut / Weave) |
|---|---|---|---|---|
| **Muscle** | `850 / 450 / 1` | `950 / 450 / 1` | `618 / 1108 / 1637` · `575 / 1101 / 1466` | Grip `0`, Donut `362`, Weave `617` (`< Gold`) |
| **Roadster** | **`500 / 275 / 1`** | **`550 / 300 / 1`** | `268 / 558 / 910` · `274 / 634 / 732` | Grip `0`, Donut `285/186`, Weave `486/337` (`< Gold`) |
| **Street** | **`850 / 450 / 1`** | **`950 / 500 / 1`** | `660 / 1118 / 1328` · `670 / 1139 / 1607` | Grip `0`, Donut `594/209`, Weave `613` (`< Gold`) |
| **Sport** | **`800 / 425 / 1`** | **`900 / 450 / 1`** | `526 / 914 / 1235` · `553 / 1003 / 1495` | Grip `0`, Reckless `174/80` (`< Silver`) |

### One Drift (Single-Combo Score — Higher is Better)

| Vehicle | Classic (G / S / B) | Power (G / S / B) | Scripted p50 / p90 / Best (C / P) | Exploit Check (Grip / Weave) |
|---|---|---|---|---|
| **Muscle** | `800 / 400 / 1` | `850 / 400 / 1` | `703 / 1181 / 1637` · `618 / 1154 / 1466` | Grip `0`, Reckless `573/649` (`< Gold`) |
| **Roadster** | **`475 / 250 / 1`** | **`525 / 275 / 1`** | `114 / 505 / 910` · `272 / 634 / 710` | Grip `0`, Weave `486` (Classic only — borderline; flagged below) |
| **Street** | **`850 / 450 / 1`** | **`950 / 500 / 1`** | `754 / 1204 / 1328` · `838 / 1216 / 1607` | Grip `0`, Donut/Weave fail single-combo gate |
| **Sport** | **`750 / 400 / 1`** | **`850 / 425 / 1`** | `572 / 957 / 1235` · `613 / 1004 / 1495` | Grip `0`, Reckless `168/67` (`< Silver`) |

*Accepted Documented Limitation for v0.11.0 (R4-V Finding F-3):* On **Roadster · One Drift · Classic** (`one-drift-1+scoring-2`), the scripted straight-line weave driver (`exploit-weave` in `harness/calibrate-gymkhana.mjs`) reaches **486** against the **475** Gold threshold (`337` on Power, below Power's `525` Gold) by maintaining a single high-speed pendulum across the open pad. In all other 15 Gymkhana drift slots across the four vehicles and both handling modes, every scripted exploit remains at Silver or below. Because legitimate scripted Roadster One Drift Classic runs have `p90 = 505` (best `910`), raising the threshold solely to block a scripted weave would risk making legitimate human Classic Gold unduly harsh, and Mini Drifters v0.11.0 stores records locally with no competitive online leaderboards or score sharing. Remediation is **deferred** (not resolved) and tracked in the backlog for reconsideration before introducing competitive online leaderboards or other score-sharing systems.

### Slalom Sprint (Total Time — Lower is Better, Seconds)

| Vehicle | Classic (G / S / B) | Power (G / S / B) | Clean Best (C / P) | Clean Median (C / P) |
|---|---|---|---|---|
| **All 4 Vehicles** | **`14.8 / 18.5 / 40.0`** | **`14.8 / 18.5 / 40.0`** | M `12.12/12.20`, R `10.81/10.84`, St `11.38/12.31`, Sp `11.29/12.37` | `13.30–14.20 s` |

## 3. Dynamic Medal Derivation & Pre-R4 Raw Best Compatibility

Medals are **never persisted** in `localStorage`. Existing R3 non-Muscle Gymkhana personal bests saved under `mini-drifters-vehicle-gymkhana-v1` automatically display their calibrated R4 medals and targets upon loading Gymkhana, with **zero storage writes** and **zero modifications** to Muscle's `mini-drifters-gymkhana-v1` key. Outcome audio fanfare (`src/main.js`) also evaluates `medalFor(def, handlingId, value, vehicleId)` so Gold/Silver/Bronze cues match each car's calibrated thresholds.
