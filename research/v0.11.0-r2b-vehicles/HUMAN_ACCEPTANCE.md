# Mini Drifters v0.11.0 R2B — Human Acceptance Checklist

> **Status: PENDING OWNER EVALUATION**
> Do not declare R2B accepted or proceed to R2C/R3/R4 until the owner completes this short regression-detection check and provides explicit sign-off.

---

## 1. Local R2B Integration Preview

- **Preview URL:** **`http://127.0.0.1:4345/`**
- **Launch Command (if restarted later):**
  ```powershell
  $env:DEV_VEHICLES = '1'; $env:PORT = '4345'; node server.mjs
  # or: npm run preview:r2b
  ```
- **Isolated Dev Bar Controls (preview-only; NOT shipped to ordinary production builds):**
  - Click buttons or press **`1` `2` `3` `4`** to switch vehicles: `1` **Muscle**, `2` **Roadster**, `3` **Street**, `4` **Sport**.
  - Click **`Classic`** / **`Power`** in the top preview bar (or use the normal title screen Handling toggle) to switch handling modes.
  - Look for the green **`S2 Spinout`** badge — it should appear **only** on **Sport + Power**.
  - Look for the amber **`Records Protected`** badge — it appears on **Roadster**, **Street**, and **Sport** to confirm your Muscle v0.10.0 records, reference ghosts, and Tour saves cannot be overwritten.
  - Click **`−`** on the right of the dev bar anytime to collapse it while driving.

---

## 2. Short Regression-Detection Verification (5–10 Minutes)

This is an engineering integration verification, not a rebalance phase. Check that each frozen accepted experience survived promotion into production intact:

1. **Muscle Parity (v0.10.0 Baseline)**
   - Select **`1 Muscle`** in **Classic** and **Power** on **Original** or **Switchback**.
   - Confirm: familiar silhouette, Coyote V8 audio, steering/drift feel, and personal bests/records behavior feel unchanged from v0.10.0.
2. **Roadster & Street (Accepted R1 Lineup)**
   - Switch to **`2 Roadster`** (open-top green convertible, Smooth NA 5-speed) and **`3 Street`** (two-tone Panda JDM liftback, Raw 16V ITB 5-speed with overrun burble).
   - Confirm: each car matches its accepted R1 handling, capsule wall clearance, silhouette, skid alignment, and distinct engine sound.
3. **Sport Classic vs Sport Power S2 (Accepted R1 + R2A S2)**
   - Select **`4 Sport`** in **Power** on **Dockyard** (verify green **`S2 Spinout`** chip is active).
   - Confirm: turbo surge + lift flutter sound intact, tight-corner countersteer recoveries match accepted R2A S2, genuine spinouts still penalize cleanly, and switching to **Classic** turns **`S2 Spinout`** off.
4. **Session Hygiene, Switching & Audio**
   - Switch between all 4 vehicles mid-session, press **`R`** (restart), **`P`** (pause/resume), toggle **Sound On/Off**, and change circuits (e.g., **Original → Dockyard → Nightshift Viaduct**).
   - Confirm: no lingering audio voices, no stuck skid marks/smoke, correct headlights on Nightshift Viaduct, and clean camera/HUD behavior.
5. **Mode Boundaries & Persistence Safety**
   - Try a quick run in **Practice Pad**, **Gymkhana**, or **Getaway** with a non-Muscle car.
   - Verify **Tutorial** and **Circuit Tour** cleanly lock to Muscle (temporary R2B safeguard) and your existing Muscle records remain untouched.

---

## 3. Owner Sign-Off Form (Pending)

- [ ] **Muscle parity (handling, visuals, Coyote V8 audio, records):** PASS / FAIL
- [ ] **Roadster & Street match accepted R1 experience:** PASS / FAIL
- [ ] **Sport Classic & Sport Power S2 match accepted R1/R2A experience:** PASS / FAIL
- [ ] **Vehicle switching, restart, pause/resume, audio & rendering hygiene:** PASS / FAIL
- [ ] **Persistence protection & temporary mode boundaries clear and safe:** PASS / FAIL
- [ ] **Approve R2B integration candidate and authorize R2C (Production Vehicle Selection UI)?** YES / NO
- **Comments / Issues Observed:** *(none yet — pending owner evaluation)*
