# Mini Drifters v0.11.0 — R4 Circuit Tour Storage Architecture

## 1. Mandatory Downgrade-Safe Namespace Design

To eliminate the R3-V finding where storing a non-Muscle championship in `mini-drifters-tour-v1` caused published v0.10.0 (`9cfffde`) to reject the entire Tour store as `corrupt`, R4 separates Circuit Tour storage into **per-vehicle namespaces** in `src/tour-store.js`:

| Vehicle | `localStorage` Key | Schema Version | Top-Level Shape | `bests` Key Format | v0.10.0 Compatibility |
|---|---|---|---|---|---|
| **Muscle** (`muscle`) | `mini-drifters-tour-v1` (`TOUR_STORE_KEY`) | `1` | `{ version: 1, active, history, bests }` | 3-part: `<length>|<field>|<handling>` | **100% Byte-for-Byte Compatible** |
| **Roadster** (`roadster`) | `mini-drifters-tour-roadster-v1` | `1` | `{ version: 1, vehicleId: 'roadster', active, history, bests }` | 4-part: `<length>|<field>|<handling>|roadster` | Ignored safely on downgrade; restored on upgrade |
| **Street** (`street`) | `mini-drifters-tour-street-v1` | `1` | `{ version: 1, vehicleId: 'street', active, history, bests }` | 4-part: `<length>|<field>|<handling>|street` | Ignored safely on downgrade; restored on upgrade |
| **Sport** (`sport`) | `mini-drifters-tour-sport-v1` | `1` | `{ version: 1, vehicleId: 'sport', active, history, bests }` | 4-part: `<length>|<field>|<handling>|sport` | Ignored safely on downgrade; restored on upgrade |

### Key Architectural Properties

1. **Strict Muscle Key Protection:** Non-Muscle championships can **never** be written to `mini-drifters-tour-v1`. `inspectV1(parsed, 'muscle')` rejects any top-level non-Muscle `vehicleId`, any non-Muscle `active` or `history` entry, and any 4-part `bests` key as `corrupt`. Existing v0.9.0 saves (omitting `attempt` and `vehicleId`) and v0.10.0 saves load and resume unchanged without silent schema mutation.
2. **Strict Non-Muscle Namespace Validation:** Each non-Muscle key requires `parsed.vehicleId === expectedVehicleId`, explicit matching `entry.vehicleId === expectedVehicleId` on every active and historical Tour, and strictly 4-part `bests` keys ending in `|<expectedVehicleId>`. Cross-vehicle smuggling is rejected as `corrupt` and isolated to that single vehicle's key.
3. **Strict Write Identity Guard (`strictTourWriteVehicleId`):** Unknown, retired (`roadster-a`, `roadster-b`, `roadster-c`, etc.), uppercase (`MUSCLE`), prototype (`__proto__`), or non-string vehicle identifiers return `{ ok: false, reason: 'invalid vehicle' }` (or `false` for `setDriving`) and never touch any valid namespace.
4. **Lazy Namespace Creation & Zero-Write Reads:** `load(vehicleId)` and `peekOtherActives(excludeVehicleId)` never write to `localStorage`. Muscle-only players never create any non-Muscle Tour keys.
5. **Per-Vehicle Failure & Read-Only Isolation:** `statusByVehicle` tracks `readFailed`, `writeFailed`, and `readOnly` independently per vehicle via `availableFor(vid)` and `readOnlyFor(vid)`. A corrupt JSON payload, future schema version (`version: 2`), foreign rules (`rules: 'tour-99'`), or `QuotaExceededError` in Sport's key never affects Muscle, Roadster, or Street.
6. **Preserved Revision, Attempt, and Snapshot Protection:** All v0.10.0 R2A concurrency protections (`attempt` IDs for same-seed Rematches, exact `snapshot` compare before replacement, `sameTour` including immutable `vehicleId`, `reconcileTour` for window-only / pending writes, `driving` checkpoint marker for mid-round reloads) are preserved identically within each vehicle's namespace.
7. **Pure Module Boundary Preserved:** `src/tour.js` still imports only `./track.js`, and `src/tour-store.js` still imports only `./tour.js` (verified by `test/tour.test.mjs`).

## 2. Multi-Vehicle Menu & Session Organization (`src/main.js` + `src/tour-ui.js`)

Because players can hold independent active championships simultaneously across up to four vehicles:

- **Per-Vehicle In-Memory Slots (`tourSlots`):** `src/main.js` keeps `{ tour, saved, snapshot, menuSnapshot }` per vehicle ID rather than a single global variable. Switching cars in Garage never silently discards a saved or unsaved window-only championship on another car.
- **Immutable Active Session Lock (`tourSessionVehicleId`):** While a championship round or Tour sheet (`intro`, `result`, `final`) is open, `tourSessionVehicleId` locks all loads, saves, restarts (`R`), leaves, settlements, Rematches, and New Tours from the final sheet to the championship's own `tourVehicleId(t)`, never the mutable Garage preference.
- **Clear Multi-Vehicle Menu Presentation:**
  - `#tour-menu` displays the selected vehicle pill (`Sport · V`, clickable or `V` shortcut to open Garage returning directly to Circuit Tour via `Back to Circuit Tour`), the active handling pill (`Power handling. Press H to change it.`), the selected vehicle's own Continue/Retire panel and Tour bests, AND a compact amber indicator (`#tour-other-active`) whenever any sibling vehicle has an active saved or window-only championship (e.g., `Other active Tours: Muscle (R2/4) — switch car in Garage to resume.`).
  - `#tour-round`, `#tour-result`, and `#tour-final` eyebrows explicitly display the championship's vehicle and handling mode for all 4 vehicles.
  - Muscle's `#tour-continue-text` preserves the exact v0.10.0 formatting so the untouched `test/tour-browser.mjs` suite passes verbatim.
