# Mini Drifters v0.11.0 — F-5 Save-Safety Regression Verification

## 1. Finding Resolved

Independent R4-V mutation testing (`TOUR_PERSISTENCE_VERIFICATION.md` §3 and `FINDINGS.md` F-5) identified two `src/tour-store.js` save-safety faults that were caught by the independent audit harness (`r4v-tour-audit.mjs`) but survived all three pre-R5A authored persistence test suites (`gameplay-r4.test.mjs`, `persistence-r3.test.mjs`, `tour-persistence.test.mjs`):

1. **Mutant `m5` (`m5_snapshot_ignored`) — `src/tour-store.js:335` (`change()`):**
   - **Fault:** Removing `(expected !== undefined && snapshot !== expected)` from `change()` causes `store.update(expect, next, { snapshot })` to ignore stale storage snapshots whenever `sameTour(data.active, expect)` still evaluates to `true` (for example, after another tab updates the `driving` marker or surrounding envelope bytes without changing `attempt`, `code`, `round`, or `restartsLeft`).
   - **Why prior tests missed it:** Existing multi-tab tests advanced `round` or `restartsLeft`, which already caused `sameTour(data.active, expect)` to fail before the snapshot comparison was tested.

2. **Mutant `m8` (`m8_muscle_key_top_stamp_allowed`) — `src/tour-store.js:158` (`inspectV1()`), plus Muscle write-shape contract (`m8b`):**
   - **Fault (`m8`):** Disabling `parsed.vehicleId !== undefined && parsed.vehicleId !== TOUR_DEFAULT_VEHICLE_ID` in `inspectV1` allows a smuggled non-Muscle top-level `vehicleId` stamp (e.g. `'roadster'`, `'street'`, `'sport'`) inside `mini-drifters-tour-v1` to load as `'ok'` instead of `'corrupt' / 'structure'`.
   - **Related contract (`m8b`):** Writing any top-level `vehicleId` property into `mini-drifters-tour-v1` violates the byte-for-byte v0.10.0 Muscle envelope shape (`{ version: 1, active, history, bests }` with strictly 3-part bests keys).

## 2. Permanent Regression Tests Added

Added directly inside [`test/gameplay-r4.test.mjs`](../../test/gameplay-r4.test.mjs) (Section 3B, lines 441–569) so they run automatically in `npm test`, `npm run test:qualify`, hosted GitHub Actions `unit` job, and any targeted Tour persistence test run:

1. **`R5A save-safety (F-5 / m5): stale snapshot guard refuses update and begin even when active Tour identity still matches sameTour`**
   - Covers all 4 vehicles (`muscle`, `roadster`, `street`, `sport`).
   - Loads Tab A's snapshot, then advances storage via `store.setDriving(active, active.round)` so storage bytes change while `sameTour(data.active, expect)` remains **true**.
   - Verifies `store.update(loadedA.active, next, { snapshot: loadedA.snapshot })` returns `{ ok: false, reason: 'moved' }` and leaves storage byte-identical across `recordRound`, `useRestart`, `leaveRound`, and `retireTour`.
   - Verifies `store.begin(fresh, loadedA.snapshot)` returns `{ ok: false, reason: 'moved' }` and leaves storage byte-identical.
   - Verifies `store.update` succeeds cleanly once called with the fresh snapshot.

2. **`R5A save-safety (F-5 / m8): Muscle Tour key rejects smuggled non-Muscle top-level vehicleId stamp and preserves exact v0.10.0 write shape`**
   - **Part A (kills `m8`):** Injects top-level `vehicleId` values `'roadster'`, `'street'`, `'sport'`, `'unknown'`, `''`, `null`, and `42` into an otherwise valid golden Muscle Tour payload (`mini-drifters-tour-v1`). Asserts `readTourStore` and `store.load('muscle')` return `{ status: 'corrupt', issue: 'structure' }` (`setAside: true`) with `vehicleId` stripped from sanitized `data`; asserts plain `store.begin` and `store.update` return `{ ok: false, reason: 'damaged' }` leaving bytes intact; asserts authorized `store.begin(..., { replaceDamaged: true })` recovers cleanly without a top-level `vehicleId` and reads `ok` in portable v0.10.0.
   - **Part B (kills `m8b`):** Exercises every Muscle write path (`recover`, `setDriving`, `useRestart`, `recordRound` through completion, `begin`, and `retire`) and asserts after every write: `!Object.hasOwn(parsed, 'vehicleId')`, exact top-level keys `['active', 'bests', 'history', 'version']`, strictly 3-part `bests` keys, omitted `vehicleId` on legacy Muscle history entries, and `status === 'ok'` in portable v0.10.0 `readTourStore`.

## 3. Pass → Fault Injection → Restore Proof (`5f5a3d3`)

Executed reproducibly via [`harness/verify-r5a-mutants.mjs`](harness/verify-r5a-mutants.mjs) against committed candidate `5f5a3d3` (`logs/mutants.log`, `results/r5a-mutant-verification.json`). No production code was modified in the candidate; each fault was injected into an isolated temporary copy of `5f5a3d3`:

| Stage / Mutant | Target File & Mutation | Result | Failing Test(s) |
|---|---|---|---|
| **1. Accepted Candidate (Before)** | None (`5f5a3d3`) | **PASS** (`exit=0`) | None |
| **2a. `m5_snapshot_ignored`** | `src/tour-store.js`: drop `snapshot !== expected` in `change()` | **KILLED** (`exit=1`) | `R5A save-safety (F-5 / m5): stale snapshot guard refuses update and begin even when active Tour identity still matches sameTour` |
| **2b. `m8_muscle_key_top_stamp_allowed`** | `src/tour-store.js`: replace Muscle `topVehicleBad` check with `false` | **KILLED** (`exit=1`) | `R5A save-safety (F-5 / m8): Muscle Tour key rejects smuggled non-Muscle top-level vehicleId stamp and preserves exact v0.10.0 write shape` |
| **2c. `m8b_muscle_key_writes_top_stamp`** | `src/tour-store.js`: write `vehicleId: 'muscle'` into `empty('muscle')` | **KILLED** (`exit=1`) | `R5A save-safety (F-5 / m8): Muscle Tour key rejects smuggled non-Muscle top-level vehicleId stamp and preserves exact v0.10.0 write shape` |
| **3. Accepted Candidate (Restored)** | Pristine `5f5a3d3` | **PASS** (`exit=0`) | None (`git status --porcelain` empty) |

All existing persistence contracts and earlier regression tests remain intact and unweakened.
