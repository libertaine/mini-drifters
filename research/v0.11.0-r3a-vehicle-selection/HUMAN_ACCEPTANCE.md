# Mini Drifters v0.11.0 R3A — Human Confirmation Guide

> **R3A Confirmation Status:** **CONFIRMED & ACCEPTED BY OWNER**  
> **R3 Human Acceptance Status:** **APPROVED** — *"All the Gymkhana / Tracks / Getaway work with the different cars. Best times are retained. R3 is approved."*  
> **Independent R3-V Verdict:** **PASS WITH DOCUMENTED LIMITATIONS** (`D:\Projects\mini-drifters-review-v0.11-r3-v-evidence\REPORT.md`)  
> **Qualified & Accepted R3A Candidate Commit:** `8a5c89875247eade414a762e1c102e42e2366b8a` (`feature/v0.11.0-r3-persistence`, evidence HEAD `b934a9ff3260befd234777d564ad82555e95077c`)  
> **Preserved Original R3 Candidate:** `acbb0cd7fc68f728041548eed95426a653d1f335`

---

## 1. What Was Found & Corrected

1. **Ordinary Circuit Races (`Tracks -> Start`):** Verified working cleanly on every circuit and handling mode — selecting **Sport** in Garage drives **Sport** (blue coupe, turbo boost, Extended Recovery on Power, I4 Sport audio, Sport records & ghosts).
2. **Fixed — Garage Keyboard Arrow Wrap (`src/main.js`):** Previously, pressing `ArrowRight` while focused on the `Drive Tracks` button inside Garage silently wrapped **Sport** back to **Muscle** and overwrote your saved vehicle preference. `ArrowRight`/`ArrowLeft` on Garage's `Drive Tracks` / `Back` buttons now moves focus cleanly between those two buttons without touching your selected car.
3. **Fixed — Post-Tour / Post-Tutorial Audio Sync (`src/main.js`):** Leaving Muscle-locked **Circuit Tour** or **Tutorial** now cleanly restores the menu's engine audio back to your selected Garage vehicle (e.g., **Sport**) instead of leaving it on Muscle.
4. **Clarified — Restricted-Mode Pre-Session Notices (`src/main.js`, `src/tour-ui.js`):** Because **Circuit Tour** (the only title button with the word *"Circuit"*) intentionally runs **Muscle** until R4, both the **Circuit Tour** menu and the final **Round** pre-race screen (right before **Drive**) now clearly state **`Muscle`** and confirm your selected Garage car stays saved for **Tracks**. **How to Play** also states that the driving lesson uses **Muscle** with Classic handling while keeping your Garage car selected.

---

## 2. Quick R3A Owner Confirmation Walkthrough (~3–4 minutes)

Open **`http://127.0.0.1:4345/`** (using a fresh Incognito/Private window if you want to keep your primary profile untouched):

### Check 1 — Ordinary Sport Power Circuit Races (`Tracks`)
1. Click **Garage** (`V`), select **Sport**, and select **Power** handling (`H`).
2. Click **Back** (`Esc`) to return to the Title screen and confirm **Sport · V** is shown (with the blue Sport coupe on the Title poster).
3. Click **Tracks** (first button on the Title screen), confirm **Sport · V** is shown in the header, choose **Original**, **Switchback**, or **Dockyard**, and click **Start**.
4. Confirm you are driving the **blue Sport coupe** (not the orange Muscle car), HUD shows **`Sport · Power`**, turbo I4 sound plays, and pressing **`R`** (quick restart) keeps **Sport · Power**.
5. Reload the page (`F5`) -> confirm **Sport · V** remains selected and launching **Tracks** still drives **Sport · Power**.

### Check 2 — Garage Keyboard Navigation Regression Check
1. From the Title screen, press **`V`** to open Garage with **Sport** selected.
2. Press **`ArrowDown`** twice so focus lands on **`Drive Tracks`**.
3. Press **`ArrowRight`** -> confirm focus moves cleanly to **`Back`** and the selected car **stays Sport** (does NOT wrap back to Muscle).
4. Press **`Enter`** to return to Title -> open **Tracks** -> start a race -> confirm you drive **Sport**.

### Check 3 — Circuit Tour vs Ordinary Circuit Races
1. With **Sport · Power** still selected in Garage, click **Circuit Tour** on the Title screen.
2. Confirm the header badge clearly reads **`Muscle · Circuit Tour runs Muscle (Sport kept for Tracks)`**.
3. Click **Start Tour** (or **Continue** if a Tour is active) to view the pre-race Round sheet.
4. Confirm the eyebrow includes **`Muscle`** and the note explicitly states **`Circuit Tour runs Muscle (Sport stays saved for Tracks).`** before pressing **Drive**.
5. Drive briefly (confirming Muscle runs in Tour), pause (`P`) -> **Return to Title** -> **Back**.
6. Confirm the Title screen still shows **Sport · V**, open **Tracks**, start a circuit race, and confirm you immediately drive **Sport · Power**.

### Check 4 — Driving Lesson Notice (`How to Play`)
1. With **Sport** selected, open **How to Play** and confirm the lesson note states **`The driving lesson uses Muscle with Classic handling (Sport stays selected).`**
2. *(Optional)* Enter **Try it** (`Esc` to leave) and confirm **Sport · V** stays selected and **Tracks** still launches **Sport**.

---

## 3. R3A Owner Confirmation Gate

| # | R3A Confirmation Check | Status |
|---:|---|---|
| 1 | Selecting Sport Power in Garage and starting a circuit race via **Tracks** reliably drives Sport (physics, blue coupe render, I4 Sport audio, HUD, quick restart, reload) | Confirmed |
| 2 | Keyboard navigation on Garage action buttons (`Drive Tracks` / `Back`) never wraps Sport back to Muscle | Confirmed |
| 3 | **Circuit Tour** (`#tour-menu` and `#tour-round`) and **How to Play** clearly communicate Muscle-only mode before launch and preserve Sport for **Tracks** | Confirmed (Tour restriction lifted in R4) |
| 4 | Returning from **Circuit Tour** or **Tutorial** immediately lets you race **Sport** in **Tracks** | Confirmed |

**Owner Confirmation & R3 Acceptance Decision:** **APPROVED** — *"All the Gymkhana / Tracks / Getaway work with the different cars. Best times are retained. R3 is approved."* Combined with the independent R3-V verdict (**PASS WITH DOCUMENTED LIMITATIONS**), R3 and R3A are formally closed.
