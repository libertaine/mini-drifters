# Mini Drifters v0.11.0 R2B — Human Acceptance Record

> **Status: ACCEPTED — R2B HUMAN ACCEPTANCE PASS (9/9)**
> Evaluated by the owner against qualified R2B integration candidate `0cb37b75197d0ce53307b007bbb86acfc4701d78` (`feature/v0.11.0-r2b-vehicles`, documentation HEAD `c3326ef5f357f2555273b5c4a6e73136fbd76fc0`; all intervening commits verified documentation-only). Authorization granted to proceed to **R2C (`feature/v0.11.0-r2c-garage`)**.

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

## 3. Official Owner Sign-Off Results (Recorded)

- **Tested Candidate Commit:** `0cb37b75197d0ce53307b007bbb86acfc4701d78`
- **Documentation HEAD Verified Docs-Only:** `c3326ef5f357f2555273b5c4a6e73136fbd76fc0`
- **Verdict:** **R2B HUMAN ACCEPTANCE PASS — 9/9**

| # | Acceptance Criterion | Result |
|---:|---|---|
| 1 | Muscle behaves as previously released | **PASS** |
| 2 | Roadster retains its accepted personality | **PASS** |
| 3 | Street retains its accepted personality | **PASS** |
| 4 | Sport retains its accepted personality | **PASS** |
| 5 | Sport Power S2 recovery behaves correctly | **PASS** |
| 6 | Vehicle appearance remains satisfactory | **PASS** |
| 7 | Engine audio remains satisfactory | **PASS** |
| 8 | Vehicle switching and restarts work correctly | **PASS** |
| 9 | No noticeable performance degradation | **PASS** |

- **Additional Owner Comments:** None.
- **Next Authorized Phase:** **R2C — Production Vehicle Selection and Menu Integration** (`feature/v0.11.0-r2c-garage`).
