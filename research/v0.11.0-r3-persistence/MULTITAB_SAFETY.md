# Mini Drifters v0.11.0 R3 — Multi-Tab Safety Analysis

## 1. Concurrency Model and Platform Constraints

Browser `localStorage` is synchronous within a single tab's JavaScript turn, shared across all same-origin tabs, and **does not provide a cross-process atomic compare-and-swap (CAS) primitive**. Mini Drifters mitigates multi-tab overwrite hazards through three layered defenses:

1. **Key partitioning:** Separating Muscle keys from non-Muscle keys and giving each vehicle its own reference ghost key eliminates cross-vehicle write contention entirely on ghosts and between Muscle and non-Muscle records.
2. **Read-before-write targeted merge:** Every record store and ghost store re-reads `localStorage` immediately prior to writing, compares against the freshest stored state, and mutates only the exact written leaf node while preserving all unrelated vehicles, tracks, modes, challenges, rules, and unknown fields.
3. **Explicit UI refresh and Circuit Tour CAS:** Menus refresh storage before rendering, and Circuit Tour validates exact byte snapshots, attempt IDs, round/restart revision, and immutable `vehicleId` on every transition.

---

## 2. Per-Domain Multi-Tab Contract

| Persistence Domain | Read-Before-Write Merge? | Granularity Preserved on Concurrent Write | Cross-Tab Behavior Verified |
| --- | --- | --- | --- |
| **Muscle Circuit Records** (`mini-drifters-records-v3`) | Yes (`readMuscle()` inside `improveMuscle`) | All other tracks, handling modes, scoring versions, and unknown fields | Identical to `v0.10.0`; slower tab cannot overwrite faster tab's PB |
| **Non-Muscle Circuit Records** (`mini-drifters-vehicle-records-v1`) | Yes (`loadVehicles()` inside `improveVehicle`) | `serializeVehicleRecord` updates only `[vehicleId].tracks[trackId][handlingId]`; all other vehicles, tracks, modes, and unknown fields are cloned untouched | Tab A writes Roadster, Tab B writes Sport -> both survive (`test/persistence-r3.test.mjs`, `test/persistence-r3-browser.mjs`); slower lap on same slot does not clobber faster lap |
| **Saved Reference Ghosts** (`mini-drifters-ghosts-v1` + 3 per-vehicle keys) | Yes (`readKey(key)` inside `offer`) | Per-vehicle key eliminates cross-vehicle contention completely; within one vehicle, preserves all other circuits/modes and rejects slower laps against fresher `slot.lapTime` | Tab A saves Roadster ghost, Tab B saves Sport ghost -> zero shared key; Tab A saves faster lap on same Roadster slot, Tab B offers slower lap -> rejected as `'not faster'` |
| **Gymkhana Records** (`mini-drifters-gymkhana-v1` & `mini-drifters-vehicle-gymkhana-v1`) | Yes (`loadMuscle()` / `loadVehicles()`) | `serializeVehicleGymkhana` updates only `[vehicleId].challenges[challengeId][handlingId][rules]` | Concurrent Roadster & Street PBs both survive; slower/lower score rejected against fresh value |
| **Getaway Records** (`mini-drifters-getaway-v1` & `mini-drifters-vehicle-getaway-v1`) | Yes (`loadMuscle()` / `loadVehicles()`) | `serializeVehicleGetaway` updates only `[vehicleId].challenges[challengeId][handlingId][rules]` | Concurrent vehicle PBs both survive; lower Showmanship rejected |
| **Getaway Driver Counts** (`mini-drifters-getaway-driver-v1` & `mini-drifters-vehicle-getaway-driver-v1`) | Yes (`loadMuscle()` / `loadVehicles()`) | `serializeVehicleDriver` increments fresh count for `[vehicleId].challenges[challengeId][handlingId][rules][outcome]` | Concurrent tabs incrementing the same or different vehicles accumulate cleanly (`1 + 1 = 2`, never `1`) |
| **Circuit Tour** (`mini-drifters-tour-v1`) | Yes — exact snapshot + `sameTour` + `sameAttempt` + `tourVehicleId` check | Active championship + history + bests protected by optimistic concurrency check | Stale tab update rejected with `{ ok: false, reason: 'moved' }`; `reconcileTour` detects remote progression (`conflict: true`) and never silently drops pending local progress when remote is corrupt/unsupported |
| **Preferences** (`mini-drifters-vehicle`, handling, ghost, audio) | Independent single-value keys | Last explicit user selection wins; active runs capture immutable `session.vehicleId` at `start` | Changing Garage vehicle in Tab B never alters the `vehicleId` under which Tab A's in-progress run saves its PB or ghost |

---

## 3. Menu Cache Refresh & Failure-State Invariant

To ensure a user returning to menus in Tab A sees records written by Tab B without reloading the page:

- `src/records.js`, `src/gymkhana-records.js`, `src/getaway-records.js`, and `src/getaway-driver-records.js` expose `refresh(vehicleId)`.
- `src/main.js` invokes `records.refresh(currentVehicleId)` when rendering `showPersonalBests`, and refreshes `gymkhanaRecords`, `getawayRecords`, and `driverRecords` when rendering `showGymkhanaMenu`.
- `referenceGhosts.peek(...)` and `ghostStore.slot(...)` always read fresh from `localStorage` on every menu render and run start.
- **Write-failure preservation invariant:** `loadVehicles()` and `refresh()` deliberately **do not reset** `available = true` or `vehicleAvailable = true` after a successful read. Only a successful `setItem` clears a prior write failure, so opening a menu after a `QuotaExceededError` never hides the storage-unavailable warning.

---

## 4. Live Session Identity Isolation Across Tabs

A subtle multi-tab hazard in a multi-vehicle game is:
1. Tab A starts a circuit run in **Roadster**.
2. Tab B opens the Garage and switches `mini-drifters-vehicle` to **Sport**.
3. Tab A finishes its run.

In R3, every record keeper (`records.js`, `reference-ghost.js`, `gymkhana-records.js`, `getaway-records.js`, `getaway-driver-records.js`) captures `session.vehicleId` strictly from the immutable `'start'` event emitted by `src/game.js`, validates subsequent `'lap'`, `'ghost'`, `'finish'`, and `'challenge'` events against `session.vehicleId`, and **never consults `mini-drifters-vehicle` or the Garage UI state when saving**. Tab A therefore writes strictly to Roadster's namespace even if Tab B switched the Garage preference to Sport mid-run.

Similarly, an active Muscle Circuit Tour in Tab A runs every round with `tourVehicleId(tour)` (`'muscle'`) regardless of Garage selection changes in Tab A or Tab B (`test/persistence-r3-browser.mjs` verifies this explicitly).

---

## 5. Mixed-Version Multi-Tab Behavior (`v0.10.0` + `v0.11.0`)

Because Approach A leaves all `v0.10.0` keys structurally untouched:
- If Tab A runs `v0.10.0` and Tab B runs `v0.11.0` on the same origin:
  - Tab B driving **Roadster, Street, or Sport** writes exclusively to `mini-drifters-vehicle-*-v1` and `mini-drifters-ghosts-{roadster,street,sport}-v1`, which `v0.10.0` never reads or writes — **zero interference**.
  - Tab B driving **Muscle** uses the exact same `v0.10.0` keys, schemas, and read-before-write merge rules as Tab A, so concurrent Muscle records, ghosts, Gymkhana/Getaway scores, and Circuit Tours interoperate safely across both versions.

---

## 6. Known Limitations

1. **Non-atomic `localStorage` read-modify-write window:** As documented in `src/tour-store.js` ("`localStorage` has no cross-process compare-and-swap"), two tabs committing writes to the *exact same key* within the same millisecond micro-window can experience a classic read-modify-write race. Key partitioning eliminates this race across different vehicles for ghosts and between Muscle and non-Muscle across all stores; for Circuit Tour, snapshot + attempt + revision checks catch every sequential stale write (`reason: 'moved'`).
2. **In-HUD live cross-tab notifications:** Mini Drifters does not subscribe to `window.addEventListener('storage', ...)` to mutate an active mid-run HUD in real time; cross-tab updates appear on menu refresh, run start, and pre-write merge so an active driving session's HUD and ghost replay never jump unpredictably mid-lap.

---

## 7. Automated Verification Coverage

- **Unit multi-tab tests (`test/persistence-r3.test.mjs`, test 8):** Simulated shared `localStorage` across two independent store instances for circuit records (concurrent different vehicles + faster/slower same slot), reference ghosts, Gymkhana, Getaway, Getaway Driver count accumulation (`1 + 1 = 2`), and Circuit Tour `moved` conflict rejection.
- **Existing v0.10.0 multi-tab browser suite (`test/tour-multitab-browser.mjs`):** Unmodified and passing in both Chromium and Firefox.
- **New R3 multi-tab browser test (`test/persistence-r3-browser.mjs`, test 6):** Opens two real browser tabs sharing the same `BrowserContext` origin; Tab 1 completes a Roadster run while Tab 2 completes a Sport run; verifies both records and both ghosts persist independently, and verifies Tab 1 refreshes to display Tab 2's Sport PB upon switching Garage vehicle without reloading.
