# Mini Drifters v0.11.0 R3 — Migration Safety & Failure-Injection Audit

## 1. Zero-Migration Safety Model

Under **Approach A (Backward-Compatible Extension)**, R3 performs **zero eager or in-place data migration**:

- **Zero startup writes:** Loading any store (`createRecords`, `createGhostStore`, `createGymkhanaRecords`, `createGetawayRecords`, `createDriverRecords`, `createTourStore`, `readVehiclePreference`) never calls `localStorage.setItem`, `removeItem`, or `clear`.
- **No broad `localStorage.clear()`:** Prohibited across the entire `src/` tree (verified by source audit).
- **No interrupted-migration hazard:** Because Muscle data stays permanently in its validated `v0.10.0` keys and non-Muscle keys are created on demand only when a qualifying non-Muscle run completes, closing a tab, crashing mid-startup, or encountering a `QuotaExceededError` can never leave player storage in a half-migrated state.
- **No migration-completion flag to get out of sync:** Repeated startup or duplicate initialization is trivially idempotent.
- **Lazy non-Muscle reads:** A Muscle-only player's session never reads or creates any non-Muscle key.

---

## 2. Failure-Injection Matrix (Unit & Live Browser Verified)

Every read, write, validation, and recovery path was audited and tested under fault injection (`test/persistence-r3.test.mjs`, `test/persistence-r3-browser.mjs`, and existing v0.10.0 storage suites):

| Failure Class | Injection Method | Classification | Verified Behavior | Player-Facing Presentation |
|---|---|---|---|---|
| **JSON parse error** | Truncated / malformed strings (`{broken`, `""`, `{truncated-json`) | Isolated, recoverable | Reads as empty (`none` / `null` / `0`), zero eager write, leaves all other keys untouched; replaced cleanly by next qualifying write. Tour requires explicit user confirmation (`replaceDamaged: true`) before replacing damaged Tour data. | Records show `--` / no reference yet; Tour menu reports damaged Tour data before replacement. |
| **Invalid record shapes / fields** | Negative scores, fractional counts, `NaN`, `Infinity`, `> MAX_SHOWMANSHIP`, arrays instead of objects | Isolated, recoverable | Invalid field sanitized to `null` / `0` while valid sibling fields and unknown keys survive untouched. | Valid sibling records stay visible; invalid slot treated as unset. |
| **Unknown / retired vehicle IDs** | `''`, `'unknown'`, `'MUSCLE'`, `'roadster-a'`, `'roadster-b'`, `'roadster-c'`, `'__proto__'`, `null`, `42` | Isolated, blocked on write | Strictly rejected on all write paths (`session = null`, `reason: 'unknown slot'`, `RangeError` on `createTour`); never falls back to Muscle; zero bytes written. Preference reads safely fall back to `'muscle'`. | Transparent; Garage only offers the 4 valid cars. |
| **Unknown / future schema version** | `version: 4` on `records-v3`, `version: 2` on `vehicle-records-v1`, `version: 99` on `vehicle-gymkhana/getaway/driver-v1`, `version: 2` on `ghosts-sport-v1`, `compatibility: 2` / `format: 3` | Isolated, read-only (non-blocking to gameplay) | Protected strictly read-only on the affected key ONLY: zero writes, zero `NEW BEST` claims, future bytes preserved verbatim. Sibling keys (e.g., Muscle when non-Muscle is newer, or Roadster when Sport ghost is newer) remain 100% writable! | Honest read-only note naming newer Mini Drifters version; gameplay continues normally. |
| **Storage access exceptions (`SecurityError`)** | Provider throws on open, `getItem` throws after startup, `null` / broken storage object | Isolated, non-blocking | Caught safely without throwing into simulation/render/audio; `availableFor(vid)` becomes `false`; zero overwrites of unreadable data; gameplay continues unimpeded. | Honest `"Record storage unavailable"` / `"Ghost storage is unavailable"` note; no internal error codes exposed. |
| **`QuotaExceededError`** | `setItem` throws `QuotaExceededError` (both deterministic tight byte cap and browser `Storage.prototype.setItem` override) | Isolated, recoverable | Failed write never mutates in-memory bests, never claims `NEW BEST`, preserves previous valid bytes and all unrelated vehicle/mode keys verbatim. Subsequent `refresh()` reads do NOT mask the write failure; next successful write restores `available`. | `"Record storage unavailable. New improvements cannot be saved."` / lap banner `"· REFERENCE NOT SAVED"`. |
| **Partial write across multiple keys** | Circuit record `setItem` succeeds while ghost `setItem` throws `QuotaExceededError` (and vice-versa) | Isolated, recoverable | Circuit personal best saves cleanly while ghost reports `{ saved: false, reason: 'write failed' }`; if record fails while ghost succeeds, ghost is saved honestly as `'reference'` (never `'best'`). | Honest lap banner + Options status; zero cross-key corruption. |
| **Repeated startup / initialization** | Re-instantiating all 6 stores multiple times against fresh, populated, or corrupt storage | Idempotent | **0 writes**, identical state across every initialization. | Invisible. |
| **Stale browser tabs & concurrent writes** | Two store instances / two live Playwright pages sharing `localStorage` | Isolated, merge-safe | All record/ghost stores re-read storage immediately before comparing and writing, preserving other vehicles, other tracks/modes, higher scores, faster laps, and concurrent Driver completion counts. Tour uses exact-snapshot + attempt + revision CAS. | Seamless; stale Tour tab reports `"carried on in another tab or window"`. |
| **Old (`v0.10.0`) & new (`v0.11.0`) builds on same origin** | Live cross-checkout execution against untouched `v0.10.0` (`9cfffde`) | Harmonious | Both builds read and write Muscle keys safely; `v0.10.0` leaves R3 non-Muscle keys untouched. | Transparent. |

---

## 3. Player-Facing Copy Hygiene Audit

All player-facing strings introduced or modified in R3 were reviewed to ensure no internal milestone codenames (`R2B`, `R3`, `R4`, `S2`) or storage key names leak into the UI:
- Garage badge: `EXTENDED RECOVERY` (renamed from `S2 RECOVERY` in R2C closure).
- Garage status note: *"Independent records, reference ghosts, Gymkhana & Getaway bests saved. Circuit Tour & Tutorial run Muscle."*
- Tracks empty state (non-Muscle): *"No Roadster records on Original (Classic) yet."*
- Gymkhana / Getaway uncalibrated medal note (non-Muscle): *"Personal best saved for Roadster. Vehicle medal targets arrive in a future balance update."*
- Storage unavailable / newer-version notes: reuse the established plain-English Mini Drifters copy.
