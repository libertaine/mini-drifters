# Mini Drifters v0.11.0 R3 — Persistence Architecture & Strategy Selection

## 1. Decision Summary

**Selected Architecture: Approach A — Backward-Compatible Extension.**

Existing `v0.10.0` Muscle storage keys (`mini-drifters-records-v3`, read-only `v2`/`v1`, `mini-drifters-ghosts-v1`, `mini-drifters-gymkhana-v1`, `mini-drifters-getaway-v1`, `mini-drifters-getaway-driver-v1`, and `mini-drifters-tour-v1`) are preserved in place without destructive migration. Roadster, Street, and Sport records and reference ghosts are stored in dedicated vehicle-aware namespaces exposed through a unified, backward-compatible production API.

---

## 2. Trade-Off Evaluation: Approach A vs. Approach B

| Criterion | Approach A — Backward-Compatible Extension *(Selected)* | Approach B — Versioned Unified Schema *(Rejected)* |
|---|---|---|
| **Existing v0.10.0 Muscle data risk** | **Zero migration risk.** Muscle keys remain byte-for-byte untouched during non-Muscle play and startup. | Requires copying/importing all 6 Muscle keys into new unified keys; introduces interrupted-migration and import-parity edge cases. |
| **Downgrade / Rollback to v0.10.0** | **100% lossless bidirectional compatibility.** v0.10.0 continues reading/writing Muscle records, ghosts, Gymkhana, Getaway, Driver, and R3 Muscle Tours directly; non-Muscle keys sit untouched until re-upgrade. | New Muscle records and ghosts written in v0.11.0 would disappear on downgrade to v0.10.0 (only the frozen pre-migration Muscle snapshot would remain visible). |
| **Mixed-version open tabs (v0.10.0 + v0.11.0)** | **Fully harmonious.** An open v0.10.0 tab and v0.11.0 tab driving Muscle share `mini-drifters-records-v3` and `mini-drifters-ghosts-v1` seamlessly via existing read-modify-write semantics. | Divergent writes: an older v0.10.0 tab writing to legacy keys would diverge from the migrated unified key unless continuously re-folded on every read across all 6 stores. |
| **Ghost storage quota & parse overhead** | **Optimal.** 4 per-vehicle ghost keys (`14` slots each, matching v0.10.0) avoid parsing/rewriting a multi-megabyte monolithic 56-slot blob on every flying lap and isolate `QuotaExceededError`/JSON corruption per vehicle. | A single monolithic 56-slot ghost key would reach `~760 KB` typical and `~5.12 MB` worst case (exceeding `MAX_STORE_CHARS = 2.5M`), increasing write latency and making one corrupt/oversized write threaten all 4 vehicles. |
| **Ghost compatibility contract** | **Cleanly partitioned.** Muscle keeps `GHOST_COMPATIBILITY = 1` (`v0.6.0`), `ENTRY_FORMAT = 1` with zero global invalidation; Roadster/Street/Sport use `VEHICLE_GHOST_COMPATIBILITY = 1` (`v0.11.0`), `VEHICLE_ENTRY_FORMAT = 2` with explicit `vehicleId` + `spinoutPolicy`. | Forces either upgrading/rewriting Muscle ghost entries (breaking v0.10.0 checksums) or keeping dual entry formats inside a single key anyway. |
| **Existing v0.10.0 storage contract tests** | **100% preserved without weakening.** Strict key assertions in `records.test.mjs`, `scoring-records.test.mjs`, `tour-persistence.test.mjs`, `dockyard.test.mjs`, and `slalom.test.mjs` remain intact because non-Muscle keys are read lazily. | Would require rewriting mock storage key assertions across dozens of v0.10.0 contract tests. |
| **API ergonomics for callers** | Clean unified adapter (`forTrack(t, h, vid)`, `slot(t, h, vid)`, `bestFor(c, h, vid)`, `countsFor(c, h, vid)`, `availableFor(vid)`, `readOnlyFor(vid)`, `refresh(vid)`). | Same caller API surface. |

**Conclusion:** Approach A achieves the exact same unified vehicle-aware production API as Approach B while delivering materially lower migration risk, zero data rewrite for existing players, superior ghost quota/corruption isolation, zero cross-vehicle multi-tab contention, and full bidirectional v0.10.0 rollback safety.

---

## 3. Stable Vehicle Identity & Validation Boundaries

Production storage accepts **exclusively** the four frozen identifiers from `src/vehicles.js`:

- `'muscle'` (default / legacy Muscle partition)
- `'roadster'`
- `'street'`
- `'sport'`

Retired research identifiers (`roadster-a`, `roadster-b`, `roadster-c`, `miata`, `ae86`, `s15`, etc.), unknown strings, wrong-case strings (`'MUSCLE'`, `'Sport'`), prototype keys (`'__proto__'`, `'constructor'`), empty strings, `null`, and non-strings are **never valid storage identities**.

### Strict Separation: Preference Fallback vs. Record-Write Validation (`src/session-config.js`)

1. **Preferences (`src/vehicle-preferences.js` / `normalizeVehicleId`):** Safe fallback to `'muscle'` so a corrupt preference never blocks startup.
2. **Storage Reads (`resolveStorageReadVehicleId`):**
   - Omitted `vehicleId` (`undefined`) defaults to `'muscle'` for v0.10.0 API compatibility.
   - Explicit valid production ID routes to that vehicle's partition.
   - Explicit invalid/retired/`null` ID returns `null` -> empty record / `{ status: 'none' }` / zero counts (never silently displays Muscle data).
3. **Storage Writes (`resolveEventWriteVehicleId` & `matchesEventVehicleId`):**
   - On `'start'`: if `Object.hasOwn(event, 'vehicleId')`, `event.vehicleId` **must** pass `isValidVehicleId`; otherwise `session = null` and **zero writes occur** (never falls back to Muscle!). Only legacy events completely omitting the `vehicleId` property map to `'muscle'`.
   - `session.vehicleId` is captured immutably from the gameplay session at `'start'`, never inferred from mutable Garage selection (`selectedVehicleId`) at save time.
   - Follow-up events (`'lap'`, `'ghost'`, `'finish'`, `'challenge'`) must match `session.vehicleId`; an event omitting `vehicleId` only matches legacy Muscle sessions and never matches Roadster, Street, or Sport.

---

## 4. Circuit Tour Identity Architecture

Circuit Tour (`src/tour.js`, `src/tour-store.js`) stays on `mini-drifters-tour-v1` (store version `1`, rules `'tour-1'`):

- `tourVehicleId(t)` returns `'muscle'` when `t.vehicleId === undefined` (preserving every v0.9.0 and v0.10.0 save without modifying its bytes), returns `t.vehicleId` when valid, and returns `null` (rejected by `isTour` / `validIdentity` as `corrupt`) for any unknown or retired ID.
- `createTour()` accepts `vehicleId = 'muscle'`, validates strictly (`RangeError` on invalid ID), and writes `vehicleId` into new championships.
- `sameAttempt(a, b)` and `sameTour(a, b)` enforce `tourVehicleId(a) === tourVehicleId(b)`, making it impossible to mutate an active championship's vehicle mid-Tour.
- `bestsKey(t)` preserves the 3-segment `'length|field|handling'` key for Muscle (100% compatible with v0.9.0/v0.10.0) and partitions non-Muscle Tours under `'length|field|handling|vehicleId'` (rejecting duplicate `|muscle` or invalid 4th segments in `validBest`).
- `src/main.js` resolves the round's vehicle exclusively from `tourVehicleId(t)` in `beginTourRound()`, so changing Garage preference between rounds cannot alter an active Tour's car.
- Temporary R4 entry lock remains in `resolveSessionConfig({ mode: 'tour' })` until R4 calibrates vehicle-specific PAR and rival marks.
