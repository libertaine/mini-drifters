# Mini Drifters v0.11.0 R3 — Ghost Compatibility Contract

## 1. Purpose and Design Goals

A saved reference ghost in Mini Drifters is a compact, delta-encoded pose replay of a valid flying circuit lap. Because a ghost is not an input replay, the compatibility system must guarantee that:

1. **Valid existing `v0.10.0` Muscle ghosts remain valid and playable** without global invalidation simply because Roadster, Street, and Sport were added.
2. **Every new vehicle's physics, collision model, handling mode, and spinout policy** is covered by an explicit compatibility contract and hash-pinned tripwire.
3. **Cross-vehicle ghosts can never be decoded or rendered as the wrong vehicle**, even if localStorage is manually edited or copied between keys.
4. **Ghost rendering uses the recording's verified vehicle silhouette**, not an assumed Muscle body or an unchecked garage selection.
5. **Malformed, tampered, incompatible, or future-version ghosts fail safely** without crashing the app, corrupting unrelated slots, or silently overwriting future-version saves.

---

## 2. Partitioned Compatibility Architecture

Rather than bumping the single global `GHOST_COMPATIBILITY` counter (which would have invalidated every `v0.10.0` Muscle reference ghost despite Muscle physics remaining 100% bit-for-bit identical), R3 partitions ghost compatibility into two explicit contracts in `src/ghost-store.js`:

| Dimension | Legacy Muscle Contract (`muscle`) | Vehicle-Aware Contract (`roadster`, `street`, `sport`) |
| --- | --- | --- |
| Storage key | `mini-drifters-ghosts-v1` | `mini-drifters-ghosts-{roadster,street,sport}-v1` |
| Store schema version | `GHOST_STORE_VERSION = 1` | `GHOST_STORE_VERSION = 1` |
| Entry format | `ENTRY_FORMAT = 1` | `VEHICLE_ENTRY_FORMAT = 2` |
| Compatibility version | `GHOST_COMPATIBILITY = 1` | `VEHICLE_GHOST_COMPATIBILITY = 1` |
| Compatibility baseline | `'v0.6.0'` | `'v0.11.0'` |
| `vehicleId` field in entry | Omitted (implicit `'muscle'`) | Explicit string (`'roadster' \| 'street' \| 'sport'`), checksummed |
| `spinoutPolicy` field in entry | Omitted (standard Muscle policy) | Explicit string (`'standard'` or `'s2-context'`), checksummed |
| `rules` fingerprint | FNV-1a of `handling.tuning` (exact v0.2.0 / v0.10.0 value) | FNV-1a of `resolveVehicleTuning(vehicle, handlingId)` |
| `track` fingerprint | FNV-1a of circuit centreline points | FNV-1a of circuit centreline points |
| Simulation source tripwire | `SIMULATION_SOURCES` (16 files) | `VEHICLE_SIMULATION_SOURCES` (19 files: + `vehicles.js`, `vehicle-physics.js`, `spinout-policy.js`) |

### Why Partitioning Is Sound
- **Muscle bit-for-bit invariance:** Verified by both the existing `test/ghost-store.test.mjs` tripwire and the 24-run `v0.10.0` deterministic parity suite (`DETERMINISTIC_PARITY.md`), Muscle's circle collision physics, Classic/Power handling tuning, lap timing, and circuit geometry are byte-for-byte identical to `v0.6.0` and `v0.10.0`.
- **Non-Muscle independence:** Roadster, Street, and Sport run on `src/vehicle-physics.js` (capsule collision physics, per-vehicle torque/mass/grip/wheelbase definitions in `src/vehicles.js`, and Sport Power's accepted `s2-context` recovery policy in `src/spinout-policy.js`). If a future release modifies `vehicle-physics.js`, `vehicles.js`, or `spinout-policy.js` without changing Muscle physics, only `VEHICLE_GHOST_COMPATIBILITY` needs review and potential bumping — Muscle ghosts remain untouched.
- **Zero-migration Muscle compatibility:** Muscle entries keep `ENTRY_FORMAT = 1` and the exact `CHECKED_V1` field list (`format`, `compatibility`, `trackId`, `handlingId`, `track`, `rules`, `tickRate`, `sampleEvery`, `durationTicks`, `lapTime`, `kind`, `n`) plus delta arrays `dx`, `dy`, `dh`. Existing `v0.10.0` Muscle ghosts pass `decodeEntry` directly and can also be downgraded back to `v0.10.0` unchanged.

---

## 3. Identity Dimensions & Validation Pipeline

Every saved reference ghost is validated by `expectedIdentity(trackId, handlingId, vehicleId)` and `decodeEntry(entry, expect)` in `src/ghost-store.js`:

### 3.1 Distinct Identity Matrix
- Across all **4 vehicles × 2 handling modes = 8 combinations**, `expectedIdentity` produces **8 distinct `rules` hashes** (`test/persistence-r3.test.mjs` verifies `rulesHashes.size === 8`).
- `spinoutPolicy` resolves directly from `vehicle.spinoutPolicy?.[handlingId]?.id ?? STANDARD_SPINOUT_POLICY`:
  - `sport` + `revised` (Power): `'s2-context'`
  - All other 7 vehicle × handling pairs: `'standard'`
- Unknown or retired research vehicle IDs (`'v1'`, `'r0-roadster'`, `'street-coupe'`, `'sport-gt'`, `'unknown-car'`) return `null` from `ghostStoreKeyFor` and `expectedIdentity`, causing `slot()` to return `{ status: 'none' }` and `offer()` to return `{ saved: false, reason: 'unknown slot' }` with zero storage reads/writes.

### 3.2 Decode Order and Classification
`decodeEntry(entry, expect)` never throws and classifies every failure into one of three explicit statuses:

1. **Cross-vehicle guard (runs BEFORE `format` version checks):**
   - If `entry.vehicleId !== undefined`: non-string -> `'corrupt' ('vehicleId')`; mismatch against `expect.vehicleId` -> `'incompatible' ('vehicleId')`.
   - Why this order matters: If a v2 Roadster/Street/Sport entry (`format: 2`) is copied or injected into Muscle's v1 slot (`expectFormat: 1`), checking `entry.vehicleId` first ensures it is rejected as `'incompatible' ('vehicleId')` rather than misclassified as `'newer' ('format')` (which would falsely lock Muscle's slot against replacement).
2. **Format & Compatibility version checks:**
   - Non-integer -> `'corrupt'`.
   - `entry.format > expectFormat` or `entry.compatibility > expect.compatibility` -> `'newer'` (preserved untouched, never shown, never replaced).
   - `entry.format !== expectFormat` or `entry.compatibility !== expect.compatibility` -> `'incompatible'`.
3. **v2 Vehicle & Spinout Policy checks (for `VEHICLE_ENTRY_FORMAT === 2`):**
   - Missing or non-string `vehicleId` -> `'corrupt' ('vehicleId')`; unknown or mismatched `vehicleId` -> `'incompatible' ('vehicleId')`.
   - Missing or non-string `spinoutPolicy` -> `'corrupt' ('spinoutPolicy')`; mismatched `spinoutPolicy` (e.g., tampering `'s2-context'` to `'standard'` on Sport Power, even with recomputed checksum) -> `'incompatible' ('spinoutPolicy')`.
4. **Track, Handling, Rules, and Clock checks:**
   - Exact string match on `trackId`, `handlingId`, `track` (centreline hash), and `rules` (resolved tuning hash); exact match on `tickRate` (`120`) and `sampleEvery` (`4`).
5. **Structural, Checksum, and Kinematic Bounds checks:**
   - `kind` in `['best', 'reference']`, `1 <= durationTicks <= 36000`, `n === Math.floor((durationTicks - 1) / sampleEvery) + 2`, `|lapTime - durationTicks / tickRate| <= 1e-6`.
   - Exact length and safe-integer checks on `dx`, `dy`, `dh`.
   - FNV-1a 32-bit `checksum` verified over `CHECKED_V1` (for v1) or `CHECKED_V2` (for v2, including `vehicleId` and `spinoutPolicy`) plus `dx`, `dy`, `dh`.
   - Undelta bounds: `|x|, |y| <= 5000 m`, `|heading| <= 10000 rad`, inter-sample speed `<= 120 m/s`.

### 3.3 Runtime & Playback Guard (`src/ghost.js` & `src/ghost-store.js`)
- `createGhost(track, tuning, vehicleId)` attaches `ghost.vehicleId = vehicleId` and `recording.vehicleId = vehicleId` **only when `vehicleId !== 'muscle'`**.
  - Keeping Muscle's `game.ghost` and `recording` object keys identical to `v0.10.0` guarantees zero drift in existing deterministic JSON hash checks (`test/ghost.test.mjs`, `test/controller.test.mjs`, `test/handling.test.mjs`, `test/scoring-r1.test.mjs`).
- `ghostIsCompatible(ghost, recording)` normalizes omitted `vehicleId` to `'muscle'` on both sides and requires:
  ```js
  recording.format === GHOST_FORMAT
    && recording.track === ghost.track
    && recording.rules === ghost.rules
    && recording.tickRate === TICK_RATE
    && (recording.vehicleId ?? 'muscle') === (ghost.vehicleId ?? 'muscle')
  ```
- `store.offer(...)` also validates `(recording.vehicleId ?? 'muscle') === vehicleId` before encoding so a cross-vehicle in-memory recording can never be offered into another vehicle's slot (`reason: 'invalid: vehicleId'`).

---

## 4. Ghost Rendering & Silhouette Identity

In `src/render.js`:
- `ghostForFrame(game, pose, alpha)` calls `ghostDisplay(game.ghost, tick, pose.x, pose.y, replay)` (which enforces `ghostIsCompatible`), and when non-null returns `{ ...display, vehicleId: replay.vehicleId ?? 'muscle' }`.
- `drawGhost(r, game, ghost)` resolves the ghost's vehicle descriptor via `vehicleById(ghost.vehicleId) ?? game.vehicle` and passes it to `drawVehicleBody` (and dimensions `length` / `width` / `drawScale` / `style`).
- Result:
  - Previous-lap ghosts and saved reference ghosts both render with the exact verified vehicle silhouette: Muscle (`muscle`), Roadster (`roadster`), Street (`street`), or Sport (`sport`).
  - Browser qualification (`test/persistence-r3-browser.mjs`) verifies all 4 vehicles produce saved reference ghosts that reload after page refresh and render with distinct matching vehicle silhouettes during flying laps.

---

## 5. Hash-Pinned Compatibility Tripwires

Both contracts are guarded by deterministic SHA-256 tripwires in `test/support/ghost-compatibility.mjs`, verified automatically on every unit test run:

### 5.1 Legacy Muscle Tripwire (`test/ghost-store.test.mjs`)
- `GHOST_COMPATIBILITY = 1`, `GHOST_COMPATIBILITY_BASELINE = 'v0.6.0'`
- `baselineDrive` (Original, Switchback, Dockyard; Classic & Power; grip & reckless):
  `58f07dfe5e47bb5b7e0bb66fd3b5edba650697a4f0f9724300d0e5dd42354b99`
- `baselineGeometry` (Original, Switchback, Dockyard):
  `ea5f7664d1bf50ae8fb8cfd0eb6bc5b631dc071c15fb29db7c652998796ad2ae`
- `drive` (all 7 circuits; Classic & Power; grip & reckless):
  `55a2f626c349285a2081cb34417ca21147fbf90fdf49bcf6e758773539808849`
- `geometry` (all 7 circuits + solid scenery):
  `4f034d15eb88558b1b923afd14f21f060c25495d68f55f363c2be7dd63e4371a`
- `sources` (`SIMULATION_SOURCES` — 16 files):
  `c3142f0657f08e250dc9753c83ba3f45540e6c5f0675e747ef6aa9409ff83c0f`

### 5.2 Partitioned Vehicle Tripwire (`test/persistence-r3.test.mjs`)
- `VEHICLE_GHOST_COMPATIBILITY = 1`, `VEHICLE_GHOST_COMPATIBILITY_BASELINE = 'v0.11.0'`
- `vehicleDrive` (all 42 non-Muscle slots: 3 vehicles × 7 circuits × 2 handling modes, 2 driven laps each, hashing every tick's pose + lap state + active `spinoutPolicy`):
  `38b8685590ea48065f2e7cc189ff96aab98b2618f1388bad2cbcb71284f74df5`
- `vehicleSources` (`VEHICLE_SIMULATION_SOURCES` — 19 files: all 16 `SIMULATION_SOURCES` plus `vehicles.js`, `vehicle-physics.js`, `spinout-policy.js`):
  `4f16deae27d5b6081b7301dce6436bca8eb1f9984923d51b408aa500f1f34b08`

### 5.3 Future Maintenance Rule
- Any edit to `SIMULATION_SOURCES` trips **both** Muscle and Vehicle tripwires (both contracts must be reviewed).
- Any edit to `vehicles.js`, `vehicle-physics.js`, or `spinout-policy.js` trips **only** the Vehicle tripwire — allowing R4+ to decide whether `VEHICLE_GHOST_COMPATIBILITY` needs incrementing without disturbing `v0.10.0` Muscle ghosts.

---

## 6. Out-of-Scope Boundaries
- Cross-vehicle ghost racing (e.g., racing a Roadster against a Muscle ghost) is explicitly out of R3 scope and rejected by design at both `decodeEntry` and `ghostIsCompatible`.
- Ghost data remains pose-only (`x`, `y`, `heading` sampled at 30 Hz + line crossing); it is not anti-cheat telemetry and `src/ghost-store.js` remains strictly isolated from simulation modules (enforced by static import/pattern checks in `test/ghost-store.test.mjs` and `test/reference-ghost.test.mjs`).
