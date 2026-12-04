# Mini Drifters v0.11.0 — Frozen Implementation & Deterministic Parity Verification

**Candidate Verified:** `5f5a3d3599db1e5610caa68338bf41a19164fc57` (`release/v0.11.0`)  
**Accepted R4 Baseline:** `5b082f9cee4a26afafedf82d6c7f64fa8af27dcb`  
**Published v0.10.0 Baseline:** `9cfffde2cd2ca83d263af9c537c381587aecebaf` (`D:\Projects\mini-drifters`, clean)  
**Accepted R1 / R2A Lab Baseline:** `6ed0d83` (`D:\Projects\mini-drifters-v0.11-r0-roadster`)

---

## 1. Frozen Source Diff Audit (`5b082f9..5f5a3d3`)

```
git diff --stat 5b082f9..5f5a3d3 -- src/
(empty — 0 files changed, 0 insertions, 0 deletions)
```

No gameplay, vehicle physics, steering, torque curve, collision geometry, rendering, engine audio, Sport Power S2 recovery, drift scoring, Tour PAR, Tour opponent calibration, Gymkhana medal threshold, Getaway pursuit parameter, championship rule, track layout, Garage design, or persistence schema code changed in R5A.

---

## 2. Deterministic Parity Harness (`102 / 102` Exact)

Command executed against clean commit `5f5a3d3`:
```powershell
node research/v0.11.0-r2b-vehicles/harness/verify-parity.mjs
```
Raw outputs preserved in [`logs/parity.log`](logs/parity.log) and [`results/parity-results.json`](results/parity-results.json).

| Comparison Group | Comparisons | Result | Max Delta |
|---|---:|---|---:|
| **Muscle (Classic & Power) vs Published v0.10.0 (`9cfffde`)** | 24 (4 circuits × 3 drivers × 2 modes) | **24 / 24 EXACT** | `0.000000` |
| **R1 Lineup (Roadster C/P, Street C/P, Sport Classic) vs R1 Lab** | 60 (5 combos × 4 circuits × 3 drivers) | **60 / 60 EXACT** | `0.000000` |
| **Sport Power S2 vs R2A Lab (`s2-context`)** | 12 (4 circuits × 3 drivers) | **12 / 12 EXACT** | `0.000000` |
| **R2A Targeted Recovery Scenarios** (`tight-corner-recovery`, `no-countersteer-spin`, `handbrake-held-spin`) | 3 | **3 / 3 EXACT** | `0.000000` |
| **Audio Mapper & Gearbox Telemetry Parity** (`i4-roadster`, `i4-street`, `i4-sport`) | 3 | **3 / 3 EXACT** (`tuningMatch=true`, `maxMapperDiff=0`) | `0.000000` |
| **Total** | **102** | **102 / 102 BIT-FOR-BIT EXACT** | **`0.000000`** |

---

## 3. Ghost Compatibility Hash Verification (`5 / 5` Unchanged)

Command executed against clean commit `5f5a3d3`:
```powershell
node test/support/ghost-compatibility.mjs
```
Raw output preserved in [`logs/ghost-compat.log`](logs/ghost-compat.log).

| Hash Key | R5A Candidate (`5f5a3d3`) | Accepted R4 (`5b082f9`) / R4-V | Match |
|---|---|---|:---:|
| `drive` | `55a2f626c349285a2081cb34417ca21147fbf90fdf49bcf6e758773539808849` | `55a2f626c349285a2081cb34417ca21147fbf90fdf49bcf6e758773539808849` | **EXACT** |
| `geometry` | `4f034d15eb88558b1b923afd14f21f060c25495d68f55f363c2be7dd63e4371a` | `4f034d15eb88558b1b923afd14f21f060c25495d68f55f363c2be7dd63e4371a` | **EXACT** |
| `sources` | `c3142f0657f08e250dc9753c83ba3f45540e6c5f0675e747ef6aa9409ff83c0f` | `c3142f0657f08e250dc9753c83ba3f45540e6c5f0675e747ef6aa9409ff83c0f` | **EXACT** |
| `vehicleDrive` | `38b8685590ea48065f2e7cc189ff96aab98b2618f1388bad2cbcb71284f74df5` | `38b8685590ea48065f2e7cc189ff96aab98b2618f1388bad2cbcb71284f74df5` | **EXACT** |
| `vehicleSources` | `4f16deae27d5b6081b7301dce6436bca8eb1f9984923d51b408aa500f1f34b08` | `4f16deae27d5b6081b7301dce6436bca8eb1f9984923d51b408aa500f1f34b08` | **EXACT** |

Existing valid Muscle (`GHOST_COMPATIBILITY = 1`) and non-Muscle (`VEHICLE_GHOST_COMPATIBILITY = 1`) reference ghosts remain 100% valid with zero invalidation.
