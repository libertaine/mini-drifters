# Mini Drifters v0.11.0 R3 — Human Acceptance Evaluation Guide

> **Status: ACCEPTED BY OWNER & INDEPENDENTLY VERIFIED (CLOSED)**  
> **Original R3 Candidate Commit:** `acbb0cd7fc68f728041548eed95426a653d1f335` (`feature/v0.11.0-r3-persistence`)  
> **Qualified & Accepted R3A Candidate Commit:** `8a5c89875247eade414a762e1c102e42e2366b8a` (evidence HEAD `b934a9ff3260befd234777d564ad82555e95077c`)  
> **Independent R3-V Verdict:** **PASS WITH DOCUMENTED LIMITATIONS** (`D:\Projects\mini-drifters-review-v0.11-r3-v-evidence\REPORT.md` — 549,536 adversarial/differential checks with 0 failures, 56/56 real-lap combinations passing, clean first-attempt full qualification across unit + 32/32 Chromium & Firefox browser suites)  
> **Owner Acceptance Statement:** *"All the Gymkhana / Tracks / Getaway work with the different cars. Best times are retained. R3 is approved."*

---

## 1. Safe Browser Setup (Protect Your Personal Records)

Before running the walkthrough, **open `http://127.0.0.1:4345/` in a fresh Incognito / Private window** (or a separate browser profile) so you can freely inspect empty states, seed legacy `v0.10.0` data, and reload without risking any personal records saved on your primary profile.

*(Optional: to verify existing `v0.10.0` legacy preservation directly in your private window using the authentic 12-key golden fixture, run this one-liner in PowerShell to copy the pasteable browser seed script to your clipboard, then paste it into DevTools Console on `http://127.0.0.1:4345/`:)*

```powershell
$f = Get-Content D:\Projects\mini-drifters-v0.11-r2b-integration\research\v0.11.0-r3-persistence\fixtures\v0.10.0-legacy-storage.json -Raw
"localStorage.clear(); for (const [k,v] of Object.entries(($f).keys)) localStorage.setItem(k,v); location.reload();" | Set-Clipboard
```

*(Note: `server.mjs` intentionally serves only production game assets and never exposes `test/` or `research/` over HTTP.)*

---

## 2. Focused Owner Walkthrough (~6–8 minutes)

### Check 1 — R2C Closure Check (`EXTENDED RECOVERY` Badge)
1. Open `http://127.0.0.1:4345/` -> click **Garage** (`V`).
2. Select **Sport** and switch handling to **Power** (`H`).
3. Confirm the badge reads **`EXTENDED RECOVERY`** (not `S2 RECOVERY`), sits cleanly inside the paddock bay without overlapping the footprint readout, and disappears when switching to Classic or any other car.

### Check 2 — Legacy `v0.10.0` Preservation & Clean Non-Muscle Empty States
1. With the seeded `v0.10.0` profile (or your own backup profile):
   - Open **Tracks** with **Muscle** selected -> verify Muscle personal bests and saved reference ghost status appear intact.
   - Open **Gymkhana** and **Getaway** with **Muscle** -> verify Muscle personal bests, medals, and Getaway Driver counts appear intact.
   - Open **Circuit Tour** -> verify the active Muscle Tour can be resumed cleanly.
2. Press `V` (Garage), switch to **Roadster**, and return to **Tracks**:
   - Confirm Roadster shows empty records (`--`) with clear empty-state copy (*"No Roadster records on ..."*), and does **not** fabricate or copy Muscle records.

### Check 3 — Independent Circuit Records & Reference Ghosts Across Vehicles
1. With **Roadster** selected, drive a quick 3-lap run on **Dockyard** (Classic or Power).
   - Confirm personal best score, fastest lap, and best combo save and display `NEW BEST` on the Results screen.
   - Open **Options** (`O`) -> set Ghost to **Saved reference** -> confirm Roadster's flying lap is saved.
2. Press `R` (Quick Restart) or drive another run:
   - Confirm **Roadster** and your chosen handling mode are retained, and on Lap 2 the **Roadster silhouette** reference ghost appears on track.
3. Reload the page (`F5`):
   - Confirm Roadster remains selected, Roadster's Dockyard records persist, and switching back to **Muscle** still shows Muscle's untouched records and **Muscle silhouette** reference ghost.
4. Repeat a quick Dockyard run in **Street** or **Sport** and verify each car keeps its own independent records and matching silhouette ghost.

### Check 4 — Classic vs Power Isolation
1. In **Tracks** (or **Garage**), toggle handling between **Classic** and **Power** (`H`) for your tested car.
2. Confirm Classic and Power display independent records and independent saved reference ghost slots.

### Check 5 — Gymkhana, Getaway & Getaway Driver Persistence
1. Select **Roadster** (or **Street** / **Sport**) and open **Gymkhana** -> complete **Precision 180**.
   - Confirm Roadster saves its own raw personal best and shows `NEW BEST` when beaten, without showing misleading uncalibrated Muscle medals (plain-English note explains vehicle medal targets arrive in a future balance update).
2. Switch back to **Muscle** -> confirm Muscle's Gymkhana medals and records are untouched.
3. Open **Getaway** -> **Get the Footage** or **Getaway Driver** with a non-Muscle car -> confirm independent personal best / completion tally saves and survives reload without affecting Muscle.

### Check 6 — Active Muscle Circuit Tour Safety
1. If an active Muscle Circuit Tour is saved, select **Sport** in Garage, open **Circuit Tour**, and click **Resume**.
2. Confirm the Tour round still runs in **Muscle** (matching the championship's identity) and never corrupts or mixes vehicle state.

### Check 7 — Multi-Tab & Overall Polish
1. Open `http://127.0.0.1:4345/` in a second tab in the same private window.
2. Save a **Roadster** best in Tab 1 and a **Sport** best in Tab 2; switch vehicles in Tab 1's Tracks menu and confirm both cars' records are preserved without overwriting each other.
3. Confirm no console errors, clean layout fit, and no noticeable gameplay, handling, or audio regressions.

---

## 3. Owner Sign-Off Criteria

| # | Criterion | Status |
|---:|---|---|
| 1 | `EXTENDED RECOVERY` badge rename looks clean with no layout overlap | Accepted |
| 2 | Existing `v0.10.0` Muscle records, ghosts, Gymkhana/Getaway medals, and Tour remain intact | Accepted (Automated + R3-V verified) |
| 3 | Independent circuit lap/drift records save and reload cleanly for all 4 vehicles | Accepted |
| 4 | Classic and Power records and ghosts stay isolated per vehicle | Accepted |
| 5 | Saved reference ghosts reload and render with the correct vehicle silhouette | Accepted (Automated + R3-V 56/56 verified) |
| 6 | Gymkhana, Getaway, and Getaway Driver records save independently with honest uncalibrated-medal messaging | Accepted |
| 7 | Quick restart, track switching, and vehicle switching preserve the right record context | Accepted |
| 8 | Active Muscle Circuit Tour stays locked to Muscle regardless of Garage selection | Accepted (R3-V verified; multi-vehicle Tour unlocked in R4) |
| 9 | Multi-tab usage preserves independent vehicle records without clobbering | Verified by R3-V (600 interleaved writes, 0 lost) |
| 10 | No noticeable gameplay, audio, or UI regressions | Accepted |

**Owner Feedback / Decision:** **APPROVED** — *"All the Gymkhana / Tracks / Getaway work with the different cars. Best times are retained. R3 is approved."*  
**Independent Audit Verdict (R3-V):** **PASS WITH DOCUMENTED LIMITATIONS** (549,536 checks, 0 failures; 56/56 real-lap combinations; clean 32/32 Chromium/Firefox qualification). Documented limitations (including mandatory R4 non-Muscle Circuit Tour storage separation) are carried forward explicitly into `feature/v0.11.0-r4-gameplay`.
