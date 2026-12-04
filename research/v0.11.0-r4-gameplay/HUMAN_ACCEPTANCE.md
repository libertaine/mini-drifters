# Mini Drifters v0.11.0 — R4 Human Acceptance & Evaluation Guide

## Acceptance Status

**ACCEPTED BY OWNER (10/10 PASS; Circuit Tour entertainment: 5/5) against `5b082f9cee4a26afafedf82d6c7f64fa8af27dcb`.**

Independent R4-V verification (`D:\Projects\mini-drifters-review-v0.11-r4-v-evidence\REPORT.md`) completed with verdict **PASS WITH DOCUMENTED LIMITATIONS**. R5A release preparation is authorized (`research/v0.11.0-r5a-release/`).

---

## Preview Server

- **URL:** `http://127.0.0.1:4345/`
- **Branch:** `feature/v0.11.0-r4-gameplay` (committed R4 candidate `5b082f9cee4a26afafedf82d6c7f64fa8af27dcb`)
- **Production `main` (`9cfffde`) status:** Untouched.

---

## Focused Owner Evaluation Plan (~15–20 Minutes)

You do **not** need to re-test every R3 persistence permutation or every vehicle/track combination. Focus on the **new R4 gameplay integration and competition feel**:

### 1. Multi-Vehicle Circuit Tour (Primary Objective — Sport Power & Roadster)
1. Open **Garage** (`V`), choose **Sport** + **Power**, and return to the title screen (or open **Circuit Tour** directly and press `V` / click `Sport · V` to switch cars from inside Circuit Tour).
2. Open **Circuit Tour**, verify the sheet displays `Sport · V`, `Power handling`, and calibrated bests (and notes any other active vehicle's Tour under *Other active Tours* if you already have one).
3. Start a **Sprint Tour (Club or National)** in **Sport Power**:
   - Confirm Round 1 intro clearly displays `Sport · Power` and calibrated scores to beat.
   - Drive Round 1 (feel Sport physics, blue coupe visuals, Turbo I4 audio, S2 tight-corner recovery, and HUD placement).
   - Test **Play Joker** on a round you like and confirm points double on the result sheet.
   - Leave or reload mid-championship, reopen **Circuit Tour**, and confirm your Sport championship resumes cleanly in Sport Power.
4. Switch to **Roadster** (Classic or Power) in Garage (`V`) without retiring your Sport Tour:
   - Confirm `#tour-menu` shows Roadster's clean Tour slot AND notes your active Sport Tour under *Other active Tours*.
   - Start a **Roadster** Sprint Tour and drive a round — confirm scores to beat feel fair for Roadster's lower drift-scoring envelope.
   - Switch back to **Sport** (or **Muscle**) in Garage and confirm your earlier Tour is still intact and resumable.

### 2. Calibrated Gymkhana Medals (Roadster & Street / Sport)
1. Select **Roadster** (Classic or Power) and open **Gymkhana**.
2. Check **Precision 180** (`8.0 / 8.7 / 30.0 s`), **Linked Drift** (`500 / 275` Classic · `550 / 300` Power), **One Drift** (`475 / 250` Classic · `525 / 275` Power), and **Slalom Sprint** (`14.8 / 18.5 / 40.0 s`):
   - Confirm any previously saved R3 Roadster bests automatically show their calibrated medals.
   - Run **Linked Drift** and **Precision 180** in Roadster — confirm Gold feels earned (not impossible like pre-R4 and not trivial).
   - Try **Slalom Sprint** in Roadster — confirm Roadster's agility shines cleanly.

### 3. Calibrated Getaway Pursuit & Showmanship (Roadster Industrial + Downtown)
1. Select **Roadster** and open **Getaway → Get the Footage → Industrial**.
2. Confirm escaping police out of corners feels fair and exciting (no longer overtaken on straight exits by faster police) while mistakes/stalls still threaten a bust.
3. Check **Showmanship** targets (`Roadster: 1000/600 & 1300/650 Downtown · 950/450 & 1200/550 Industrial`; `Sport: 1600/600 & 2800/950 Downtown · 1600/550 & 2800/850 Industrial`).
4. Optionally spot-check **Getaway Driver** in Roadster or Sport to verify stealth and pursuit escape both feel balanced.

### 4. Tutorial Boundary & Notice Cleanliness
1. With a non-Muscle car selected (e.g., Sport), open **How to Play** and verify the driving lesson notice states it runs Muscle with Classic handling while keeping your Garage car selected.
2. Confirm no obsolete *"Circuit Tour runs Muscle"* or *"future balance update"* text appears anywhere in Garage, Gymkhana, Getaway, or Circuit Tour.

---

## Specific Calibration Questions for Owner Feedback

Automated testing identified three areas with genuine human-vs-bot uncertainty. Please note your impressions on:

1. **Roadster National & Pro Circuit Tour (`1.30×` / `1.70×` PAR):** Roadster has narrower score variance than Muscle/Sport. Does Roadster Club feel fun and winnable, and do Roadster National / Pro feel appropriately tough or slightly too steep compared to Muscle/Sport?
2. **Roadster One Drift Classic (`475 pts` Gold):** Does `475` feel like a genuine skilled single-drift target, or slightly too soft/strict?
3. **Downtown Getaway Showmanship Gold (`Roadster 1000/1300`, `Street 1400/2000`, `Sport 1600/2800`):** Do Downtown Showmanship Silver and Gold feel fair when balancing tight-block evasion against chaining drifts?

---

## Optional Isolated Evaluation Fixtures (Testing Later Tour Rounds Quickly)

To jump straight into a **decisive Round 4/4 double-points final** (Sport Power National) with simultaneous active **Roadster (Round 3/4, Joker last chance)** and **Muscle (Round 2/4)** championships—or to inspect automatic R4 medal derivation from pre-R4 raw Roadster bests—an isolated fixture bundle is saved outside production at:

`research/v0.11.0-r4-gameplay/fixtures/owner-evaluation-fixtures.json`

*(This file is strictly outside production: `server.mjs` returns `404` for `research/`, and no production code references it.)*

**Optional DevTools Console Snippet (use in a Private/Incognito window at `http://127.0.0.1:4345/` so your personal saves are untouched):**

1. Copy the desired fixture's `storageKeys` JSON object from `research/v0.11.0-r4-gameplay/fixtures/owner-evaluation-fixtures.json` (`multiVehicleTours.storageKeys` or `preR4RawBests.storageKeys`).
2. In DevTools Console on `http://127.0.0.1:4345/`, run:
   ```js
   const keys = /* paste storageKeys JSON here */;
   for (const [k, v] of Object.entries(keys)) localStorage.setItem(k, v);
   location.reload();
   ```
3. To clear the temporary fixture afterward: `localStorage.clear(); location.reload();`.

---

## Owner Decision Record

- **Candidate:** `5b082f9cee4a26afafedf82d6c7f64fa8af27dcb` (`feature/v0.11.0-r4-gameplay`)
- **Owner Verdict:** **ACCEPTED (10/10 PASS)**
  - Sport Power works correctly in Circuit Tour: **PASS**
  - Other vehicles work correctly in Circuit Tour: **PASS**
  - Championship competition feels reasonable: **PASS**
  - Separate vehicle championships can be resumed: **PASS**
  - Championship vehicle and handling remain consistent: **PASS**
  - Non-Muscle Gymkhana medals work correctly: **PASS**
  - Getaway pursuit difficulty feels reasonable: **PASS**
  - Existing Muscle gameplay remains satisfactory: **PASS**
  - Garage and menu navigation work correctly: **PASS**
  - No noticeable gameplay or performance regressions: **PASS**
- **Circuit Tour Entertainment Rating:** **5 / 5**
- **Owner Notes / Requested Adjustments:** None.
- **Independent R4-V Verdict:** **PASS WITH DOCUMENTED LIMITATIONS** (see `research/v0.11.0-r5a-release/R4V_FINDINGS_DISPOSITION.md`).
