# Mini Drifters v0.11.0 — Official R4 Owner Human Acceptance Record

| Field | Value |
|---|---|
| **Accepted R4 Candidate** | `5b082f9cee4a26afafedf82d6c7f64fa8af27dcb` |
| **Preserved R4 Branch / Evidence HEAD** | `feature/v0.11.0-r4-gameplay` (`aa0155e9102a75cd4913dab877982f97678844be`) |
| **Overall Owner Verdict** | **ACCEPTED — 10 / 10 PASS** |
| **Circuit Tour Entertainment Rating** | **5 / 5** |
| **Additional Owner Comments** | None |

## Official R4 Acceptance Checklist

| # | Evaluation Criterion | Result |
|---|---|---|
| 1 | Sport Power works correctly in Circuit Tour | **PASS** |
| 2 | Other vehicles work correctly in Circuit Tour | **PASS** |
| 3 | Championship competition feels reasonable | **PASS** |
| 4 | Separate vehicle championships can be resumed | **PASS** |
| 5 | Championship vehicle and handling remain consistent | **PASS** |
| 6 | Non-Muscle Gymkhana medals work correctly | **PASS** |
| 7 | Getaway pursuit difficulty feels reasonable | **PASS** |
| 8 | Existing Muscle gameplay remains satisfactory | **PASS** |
| 9 | Garage and menu navigation work correctly | **PASS** |
| 10 | No noticeable gameplay or performance regressions | **PASS** |

## Validity in R5A

Because the R5A release candidate (`5f5a3d3599db1e5610caa68338bf41a19164fc57`) modifies **zero files under `src/`** (`git diff 5b082f9..5f5a3d3 -- src/` is empty) and preserves `102 / 102` deterministic parity and `5 / 5` ghost compatibility hashes, this completed R4 human acceptance remains fully valid. No second general R4 gameplay acceptance session is requested; R5A owner review is scoped strictly to the three new R5A items in `HUMAN_ACCEPTANCE.md`.
