# Mini Drifters v0.11.0 R3A — Owner Finding & Reproduction Matrix

> **Reported Feedback (Interrupting R3 Human Acceptance for `acbb0cd`):**  
> *"When I did a circuit race I went to a default Muscle car even though I had selected Sport model. Need to review this first."*
>
> **R3 Human Acceptance Status:** **HOLD** (all other criteria remain **NOT EVALUATED**).

---

## 1. Investigation Approach

Without assuming the owner entered the wrong gameplay mode, we executed systematic live reproduction against the **exact untouched R3 candidate (`acbb0cd` / `dfcc52c`)** served on `http://127.0.0.1:4345/` through the ordinary production UI (zero dev helpers or config injection), across both **Chromium** and **Firefox**, verifying:

- Actual physical car identity (`game.vehicle.identity.id`, `topSpeed`, `collisionModel`, `torqueCurve.turbo`, live `car.boost`, `weightTransfer`, and `spinoutPolicy`).
- Rendered overhead canvas pixels (tight 120×120 crop around the car on asphalt verifying Sport blue body pixels vs Muscle orange body pixels).
- Engine audio selection (`audio.vehicleId`, `audio.engine` — `i4-sport` vs `coyote`).
- HUD vehicle/handling label (`#handling-status`) and debug readout (`D`).
- Persisted vehicle preference (`localStorage['mini-drifters-vehicle']`), record namespace, and ghost namespace.

---

## 2. Complete Reproduction Matrix on Untouched R3 Candidate (`acbb0cd`)

### 2.1 Ordinary Circuit Races (`Garage -> Sport -> Title -> Tracks -> Circuit -> Start`)

| # | Scenario | Browser(s) | Storage State | Input Method | Actual Vehicle Driven | Physics / Render / Audio / HUD / Records Agreement | Reproduced Muscle Fallback? |
|---:|---|---|---|---|---|---|---|
| 1 | Exact owner flow (`Sport` + `Power`) on **Original** | Chromium, Firefox | Fresh | Mouse | `sport` (`revised`) | `topSpeed=40.5`, capsule, `boost > 0`, `s2-context`, blue pixels `>1000` / orange `0`, `i4-sport`, `Sport · Power`, `mini-drifters-vehicle-records-v1` | **No** |
| 2 | Exact owner flow (`Sport` + `Power`) on **Switchback** | Chromium, Firefox | Fresh | Mouse | `sport` (`revised`) | All subsystems agree on `sport` + `revised` (`s2-context`) | **No** |
| 3 | Exact owner flow (`Sport` + `Power`) on **Dockyard** | Chromium, Firefox | Fresh | Mouse | `sport` (`revised`) | All subsystems agree on `sport` + `revised` (`s2-context`) | **No** |
| 4 | Remaining 4 circuits (`Runway 27`, `Redline Mesa`, `Headland Run`, `Nightshift Viaduct`) | Chromium, Firefox | Fresh | Mouse | `sport` (`revised`) | All subsystems agree on `sport` + `revised` (`s2-context`) | **No** |
| 5 | `Sport` + `Classic` on Original, Switchback, Dockyard | Chromium, Firefox | Fresh | Mouse | `sport` (`classic`) | All subsystems agree on `sport` + `classic` (`spinoutPolicy=null`) | **No** |
| 6 | Quick restart (`KeyR`) during Sport Power & Sport Classic runs | Chromium, Firefox | Fresh | Keyboard | `sport` | Preserves `sport`, handling, blue render, `i4-sport`, S2 policy | **No** |
| 7 | Return to menu (`P` -> `Return to Title`) and start another circuit race | Chromium, Firefox | Fresh | Mouse & Keyboard | `sport` | Title chip `Sport · V`, poster Sport, second race starts in `sport` | **No** |
| 8 | Full browser reload (`F5`) after selecting Sport Power, before entering Tracks | Chromium, Firefox | Populated (`mini-drifters-vehicle='sport'`) | Mouse | `sport` (`revised`) | Reload restores `sport` + `revised`; Tracks starts in `sport` | **No** |
| 9 | Pre-populated authentic `v0.10.0` 12-key golden storage (`localStorage` seeded) | Chromium, Firefox | Golden `v0.10.0` | Mouse | `sport` (`revised`) | Legacy Muscle keys intact; Tracks launches `sport` (`revised`) | **No** |
| 10 | Denied browser storage (`localStorage.getItem/setItem` throwing `SecurityError`) | Chromium, Firefox | Denied | Mouse | `sport` (`revised`) | In-memory selection carries cleanly from Garage -> Title -> Tracks -> `sport` | **No** |
| 11 | Keyboard-only flow using `Esc` from Garage (`V -> Right x3 -> Down -> Right -> Esc -> Up -> Enter -> Enter`) | Chromium, Firefox | Fresh | Keyboard (`Esc`) | `sport` (`revised`) | All subsystems agree on `sport` + `revised` | **No** |
| 12 | **Keyboard-only flow using `ArrowDown` to `Drive Tracks` then `ArrowRight` toward `Back` (`V -> Right x3 -> Down -> Right -> Down -> Right`)** | **Chromium, Firefox** | **Fresh & Legacy** | **Keyboard (`ArrowRight` on button row)** | **`muscle` (`revised`)** | **REPRODUCED!** `ArrowRight` on `#garage-drive` wrapped `sport` (index 3) -> `muscle` (index 0), overwrote `localStorage['mini-drifters-vehicle']='muscle'`, left focus on `#garage-drive`, and `Enter` launched a **Muscle** circuit race! | **YES — DEFECT A** |
| 13 | Mocked standard Gamepad controller flow (`D-pad` -> Garage -> Sport Power -> `B` -> Tracks -> Dockyard -> `A`) | Chromium, Firefox | Fresh | Controller | `sport` (`revised`) | All subsystems agree on `sport` + `revised` | **No** |
| 14 | Other compatible modes with Sport Power: **Practice Pad**, **Gymkhana**, **Getaway** | Chromium, Firefox | Fresh | Mouse | `sport` (`revised`) | All 3 modes drive `sport` (`revised`, `s2-context`, `i4-sport`) | **No** |

### 2.2 Intentionally Restricted Modes (`Circuit Tour` & `Tutorial`) with Sport Power Selected

| # | Scenario | Browser(s) | Pre-Session Notice on Untouched `acbb0cd` | Actual Vehicle Driven | Post-Exit State on Untouched `acbb0cd` | Defect / Gap Established |
|---:|---|---|---|---|---|---|
| 15 | **Circuit Tour (New Tour)** via title screen button **Circuit Tour** | Chromium, Firefox | `#tour-menu` showed small pill `Muscle · Circuit Tour runs Muscle`. **`#tour-round` (final screen before `Drive`) had ZERO mention of `Muscle` anywhere!** | `muscle` (`revised`) — intentional until R4 | `selectedVehicle` remained `'sport'`, **BUT `audio.vehicleId` reverted to `'muscle'` (`coyote`)** after `leaveSession()`! | **YES — DEFECT B (audio clobber) & DEFECT C (`#tour-round` blind spot)** |
| 16 | **Circuit Tour (Resume active `v0.10.0` Tour)** | Chromium, Firefox | `#tour-menu` showed pill; clicking `Continue` opened `#tour-round` with **zero mention of `Muscle`** before `Drive` | `muscle` (`revised`) — intentional until R4 | Same: `selectedVehicle` stayed `'sport'`; **`audio.vehicleId` clobbered to `'muscle'`** upon exit! | **YES — DEFECT B & DEFECT C** |
| 17 | **Tutorial (`How to Play -> Try it`)** | Chromium, Firefox | `#help`'s `#lesson-handling` read only *"The driving lesson uses Classic handling."* — **did not mention `Muscle`** | `muscle` (`classic`) — intentional | Same: `selectedVehicle` stayed `'sport'`; **`audio.vehicleId` clobbered to `'muscle'`** upon exit! | **YES — DEFECT B & DEFECT C** |

---

## 3. Summary of Findings Relative to the Owner Report

The investigation identified **two direct ways** a player who selected **Sport** in Garage could land in a **Muscle** car when trying to start a circuit race on `acbb0cd`, plus a third post-exit audio synchronization bug:

1. **Ordinary Circuit Race Regression via Keyboard Navigation (Defect A):** Navigating down to the `Drive Tracks` / `Back` button row in Garage and pressing `ArrowRight` (a natural way to move from `Drive Tracks` to `Back` to return to the title screen) silently stepped the vehicle carousel past `Sport` and wrapped it back to `Muscle`, saving `'muscle'` to `localStorage` without moving button focus.
2. **Circuit Mode Naming & Missing `#tour-round` Pre-Session Notice (Defect C):** On the title screen, the only button containing the word **"Circuit"** is **Circuit Tour** (ordinary single-circuit races are labeled **Tracks**). Entering **Circuit Tour** — where Muscle is intentionally locked until R4 — displayed **no vehicle notice at all** on the final `#tour-round` pre-race sheet immediately before pressing **Drive**, nor did `#tour-menu` clarify that Sport stays saved for **Tracks**.
3. **Post-Tour / Post-Tutorial Audio State Clobber (Defect B):** Exiting either Muscle-locked mode left `audio.vehicleId` stuck on `'muscle'` (`coyote`) on the menu because `audio.newRun(game)` ran *after* `audio.setVehicle(selectedVehicleId, game)` and overwrote it from the ended session's stale `game.vehicleId`.

Crucially, once on **Tracks** with `selectedVehicle === 'sport'`, **no defect exists anywhere in the `Tracks -> Start` session initialization pipeline** — every circuit, handling mode, storage state, reload, and quick restart drives **Sport** consistently across all subsystems.
