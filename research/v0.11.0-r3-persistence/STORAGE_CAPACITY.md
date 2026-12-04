# Mini Drifters v0.11.0 R3 — Ghost and Storage Capacity Analysis

## 1. Slot Inventory Validation

The R1 architecture report estimated **56 saved reference ghost slots**. Inspection of the production codebase confirms this exact figure:

- **Vehicles:** 4 (`muscle`, `roadster`, `street`, `sport`)
- **Circuits:** 7 (`original`, `switchback`, `dockyard`, `runway-27`, `redline-mesa`, `headland-run`, `nightshift-viaduct`)
- **Handling modes:** 2 (`classic`, `revised` / Power)
- **Total reference ghost slots:** `4 × 7 × 2 = 56` slots

Under Approach A (per-vehicle partitioned ghost keys), those 56 slots are split evenly into **4 independent `localStorage` keys of 14 slots each**:

- `mini-drifters-ghosts-v1` (`muscle`, 14 slots, `ENTRY_FORMAT = 1`)
- `mini-drifters-ghosts-roadster-v1` (`roadster`, 14 slots, `VEHICLE_ENTRY_FORMAT = 2`)
- `mini-drifters-ghosts-street-v1` (`street`, 14 slots, `VEHICLE_ENTRY_FORMAT = 2`)
- `mini-drifters-ghosts-sport-v1` (`sport`, 14 slots, `VEHICLE_ENTRY_FORMAT = 2`)

---

## 2. Guardrail Constants (`src/ghost-store.js`)

| Constant | Value | Meaning |
| --- | --- | --- |
| `TICK_RATE` | `120` Hz | Fixed simulation step (`1 / TUNING.simStep`) |
| `SAMPLE_EVERY` | `4` ticks | 30 Hz pose sampling + exact finish-line sample |
| `MAX_SAVED_TICKS` | `36,000` ticks | Maximum saved flying lap duration: **5 minutes** (`300.0 s`) |
| `MAX_SAMPLES` | `9,001` samples | `Math.floor((36000 - 1) / 4) + 2` |
| `MAX_ENTRY_CHARS` | `160,000` chars | Serialized single-entry size cap (`~312.5 KiB` UTF-16) |
| `MAX_STORE_CHARS` | `2,500,000` chars | Serialized **per-vehicle** store cap (`~4.77 MiB` UTF-16) before JSON parse |

---

## 3. Empirical Measurement Methodology

All figures below were measured directly against the production simulation and encoder using the reproducible harness:

```bash
node research/v0.11.0-r3-persistence/harness/measure-ghost-capacity.mjs
```

Full per-slot raw data is recorded in [`capacity-results.json`](capacity-results.json). The harness measures:
1. **All 56 real driven flying laps** using `gripDriver` across every `(vehicleId, trackId, handlingId)` combination through the real `createGhostStore().offer(...)` pipeline.
2. **Worst-case 5-minute (`36,000`-tick, `9,001`-sample) laps** for all 4 vehicles (synthetic curving high-speed trajectory producing realistic multi-digit delta integers).
3. **Repeated replacement stability** across 50 consecutive improving laps on the same slot.
4. **Tight-quota exhaustion isolation** under a constrained `102,400`-byte (`100 KiB` UTF-16) storage budget.

---

## 4. Realistic Fully-Populated Storage (All 56 Real Driven Slots)

### 4.1 Single-Entry Distribution (56 Real Laps)

| Metric | Serialized Chars | UTF-16 Bytes | Example Slot |
| --- | ---: | ---: | --- |
| Minimum | `8,861` | `17,722 B` (`17.3 KiB`) | `muscle` / `dockyard` / `classic` (`29.567 s`, `888` samples) |
| Median | `13,623` | `27,246 B` (`26.6 KiB`) | `sport` / `headland-run` / `classic` (`44.383 s`, `1,333` samples) |
| Mean | `13,553` | `27,106 B` (`26.5 KiB`) | Across all 56 real driven flying laps |
| Maximum | `19,009` | `38,018 B` (`37.1 KiB`) | `sport` / `switchback` / `revised` (`62.083 s`, `1,864` samples) |

The v2 metadata overhead (`"vehicleId":"..."`, `"spinoutPolicy":"..."`) adds only **~48–50 characters per entry** (~0.35% of a typical lap).

### 4.2 Per-Vehicle Key Sizes (14 Slots Each) and Combined Total

| Vehicle | `localStorage` Key | 14-Slot Chars | UTF-16 Size | Share of 5 MiB Quota |
| --- | --- | ---: | ---: | ---: |
| Muscle | `mini-drifters-ghosts-v1` | `178,805` | `357,610 B` (`0.341 MiB`) | `6.8%` |
| Roadster | `mini-drifters-ghosts-roadster-v1` | `187,647` | `375,294 B` (`0.358 MiB`) | `7.2%` |
| Street | `mini-drifters-ghosts-street-v1` | `188,197` | `376,394 B` (`0.359 MiB`) | `7.2%` |
| Sport | `mini-drifters-ghosts-sport-v1` | `205,499` | `410,998 B` (`0.392 MiB`) | `7.8%` |
| **All 56 Slots Combined** | **4 keys** | **`760,148`** | **`1,520,296 B` (`1.450 MiB`)** | **`29.0%`** |

### 4.3 Non-Ghost Persistence Overhead

Even with every circuit record, Gymkhana best, Getaway score, Getaway Driver tally, active Circuit Tour + 12-entry Tour history + bests, and all user preferences fully populated across all 4 vehicles, all non-ghost keys combined consume **< 30 KB UTF-16 (~0.6% of a 5 MiB quota)**:

- Circuit records (`records-v3` + `vehicle-records-v1` + legacy `v2`/`v1`): ~4–8 KB
- Gymkhana + Getaway + Getaway Driver (Muscle + vehicle namespaces): ~4–8 KB
- Circuit Tour (`mini-drifters-tour-v1`, active + 12 history + bests): ~6–12 KB
- Preferences (vehicle, handling, ghost, audio, hint): < 0.5 KB

**Combined realistic fully-populated origin footprint:** **~1.48 MiB (~29.6% of a standard 5 MiB `localStorage` quota)**, leaving > 3.5 MiB of headroom in both Chromium and Firefox.

---

## 5. Worst-Case Capacity Analysis (5-Minute Laps)

| Scope | Chars | UTF-16 Size | Within Guardrail? | Within 5 MiB Origin Quota? |
| --- | ---: | ---: | --- | --- |
| Single 5-min Muscle entry (`9,001` samples) | `91,396` | `182,792 B` (`178.5 KiB`) | Yes (`< 160,000` `MAX_ENTRY_CHARS`) | Yes |
| Single 5-min Roadster/Street/Sport entry | `91,444`–`91,446` | `182,888`–`182,892 B` (`178.6 KiB`) | Yes (`< 160,000` `MAX_ENTRY_CHARS`) | Yes |
| Single vehicle key (14 × 5-min laps) | `1,279,544`–`1,280,244` | `2.441`–`2.442 MiB` | Yes (`< 2,500,000` `MAX_STORE_CHARS`) | Yes |
| **All 56 slots simultaneously at 5 min** | **`5,120,234`** | **`9.766 MiB`** | Per-key yes | **No — exceeds 5 MiB quota** |

### Architectural Implication Proven by Worst-Case Data
A single unified ghost key holding all 56 slots would have hit `MAX_STORE_CHARS` (`2.5M` chars) and failed **all** vehicles simultaneously once ~27 five-minute laps were stored, and would rewrite ~1.5 MB on every single flying lap PB.

Partitioning into **4 per-vehicle keys (`mini-drifters-ghosts-v1`, `-roadster-v1`, `-street-v1`, `-sport-v1`)** gives three critical capacity guarantees:
1. Each vehicle key stays bounded to 14 slots (exact `v0.10.0` ceiling of ~2.44 MiB worst-case, ~0.35–0.40 MiB typical).
2. Each flying-lap PB serializes and writes only that single vehicle's key (~0.35–0.40 MiB instead of ~1.5 MiB).
3. If an origin reaches its browser quota (either from extreme multi-minute laps or external origin data), `setItem` throws `QuotaExceededError` on **only** the incoming vehicle's write.

---

## 6. Repeated Replacement, Oversized Payloads & Quota Failure Behavior

### 6.1 Repeated Replacement (Zero Bloat)
- Harness test: 50 consecutive strictly faster flying laps saved to the same Roadster slot (`original` / `classic`).
- Store size after 1st write: `17,687` chars; after 50th write: `17,206` chars (`noBloat: true`).
- Each replacement overwrites only `out.ghosts[trackId][handlingId]` in place without accumulating historical snapshots or orphan fields.

### 6.2 Oversized or Corrupt Payloads
- **Lap > 5 minutes (`durationTicks > 36000`):** Rejected immediately before encoding (`saved: false, reason: 'too long'`), zero storage writes; lap still works as the in-memory previous-lap ghost.
- **Entry > `MAX_ENTRY_CHARS` (`160,000`) or vehicle key > `MAX_STORE_CHARS` (`2,500,000`):** Rejected before `setItem` (`saved: false, reason: 'too large'`), preserving existing storage byte-for-byte.
- **Corrupt / oversized existing key (`raw.length > MAX_STORE_CHARS`):** `readGhostStore` rejects before `JSON.parse` (`status: 'corrupt'`), preventing main-thread parse stalls or OOM crashes while affecting only that one vehicle's ghost key.

### 6.3 Quota Exhaustion Isolation (No Silent Eviction)
- **Policy:** Mini Drifters **never** silently evicts existing personal bests, Tour saves, or valid reference ghosts from another vehicle or slot to make room for a new ghost.
- **Unit verification (`capacity-results.json` & `test/persistence-r3.test.mjs`):** Under a `102,400`-byte (`100 KiB`) UTF-16 quota with Muscle records and a Muscle ghost already stored, attempting to save a Sport ghost returns `{ saved: false, reason: 'write failed' }`; both `mini-drifters-records-v3` and `mini-drifters-ghosts-v1` remain byte-for-byte identical.
- **Live browser verification (`test/persistence-r3-browser.mjs`):** Injecting a `QuotaExceededError` on `Storage.prototype.setItem` when `key.includes('sport')` during a Sport session leaves Muscle keys, Roadster keys, and existing records completely intact, shows no uncaught errors, and lets the app continue playing cleanly.
- **Recovery:** If storage space later frees up (or another slot writes a shorter faster lap), the next qualifying flying lap retries normally and succeeds without requiring a reload.
