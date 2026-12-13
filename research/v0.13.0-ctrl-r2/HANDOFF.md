# CTRL-R2 Handoff to Independent Verification (CTRL-R2-V)

CTRL-R2 stops here. It does not self-certify CTRL-R2-V, and nothing in this folder authorizes a merge, a publication, owner testing or CTRL-R3.

## Where everything is

| What | Location |
| --- | --- |
| Integration worktree | `D:\Projects\_worktrees\mini-drifters\ctrl-r2` |
| Branch | `feature/v0.13.0-ctrl-r2` (local only, not pushed) |
| Candidate commit | see [CTRL_R2_REPORT.md](CTRL_R2_REPORT.md) (*Identity*) |
| Production baseline | `5680bba0d20e49726c7e74e5462c205156e2dea2` (`main`, published v0.12.0 line) |
| Research sources (read-only) | runtime `79307c4991ec70d72149157ace97eac10f5f34d4`, docs `2db466c6c4de474650a7d3be597b9434d11a326b`, worktree `D:\Projects\mini-drifters-research-v0.13.0-ctrl-r0` |
| Documents | `research/v0.13.0-ctrl-r2/` in the worktree (this folder) |
| Evidence, logs, tools | `D:\Projects\_scratch\mini-drifters\ctrl-r2\` (manifest with hashes: [EVIDENCE_MANIFEST.md](EVIDENCE_MANIFEST.md)) |
| Owner candidate (isolated) | `D:\Projects\_scratch\mini-drifters\ctrl-r2\owner-candidate\` |

## What the verifier should establish, and where to start

| Question (task §22) | Start here | Independent check |
| --- | --- | --- |
| Correct research provenance | [RESEARCH_PROVENANCE.md](RESEARCH_PROVENANCE.md) | Run `tools/verify-provenance.mjs` (camera body hash, thresholds, zoom curves, unchanged modules) |
| Faithfulness to owner-accepted treatments | [CTRL_R1_OWNER_ACCEPTANCE.md](CTRL_R1_OWNER_ACCEPTANCE.md), [VISUAL_COMPARISON.md](VISUAL_COMPARISON.md) | Run `tools/compare-research-canvas.mjs`: the same drive in research and in production, with canvas pixels and simulation compared |
| Correct production defaults | [PLATFORM_PROFILE_CONTRACT.md](PLATFORM_PROFILE_CONTRACT.md) | `ctrl-r2.test.mjs` "presentation defaults"; `ctrl-r2-browser` §1 and §8 |
| Correct Options implementation | [OPTIONS_INTEGRATION.md](OPTIONS_INTEGRATION.md) | `ctrl-r2-browser` §3, §4, §7, §9, §10 and §16; Options screenshots |
| Reliable preference precedence | [PREFERENCE_PERSISTENCE.md](PREFERENCE_PERSISTENCE.md) | `ctrl-r2.test.mjs` "precedence"; `ctrl-r2-browser` §5 and §6; standalone relaunch check |
| Safe platform fallback | [PLATFORM_PROFILE_CONTRACT.md](PLATFORM_PROFILE_CONTRACT.md) | `ctrl-r2-browser` §2; standalone check (`standalone-unknown` → Desktop); Deck-browser capture |
| No research state contamination | [FINDINGS.md](FINDINGS.md), [CONTROLLER_INTEGRATION.md](CONTROLLER_INTEGRATION.md) | `ctrl-r2-browser` §15; grep production `src/`, `index.html`, `style.css` and `desktop/` for `ctrl-r0`, `treatment`, `F2`, `#ctrl` and `Z0`–`Z4` |
| No unintended gameplay changes | [CAMERA_INTEGRATION.md](CAMERA_INTEGRATION.md) | `ctrl-r2-browser` §11, §12 and §17; unit simulation parity; byte-identical simulation modules |
| Existing save compatibility | [COMPATIBILITY_MATRIX.md](COMPATIBILITY_MATRIX.md) | Persistence browser suites; standalone save export, import and relaunch |
| Browser and standalone consistency | [COMPATIBILITY_MATRIX.md](COMPATIBILITY_MATRIX.md) | Standalone presentation check and `standalone-electron-qualify` |
| Adequate qualification evidence | [QUALIFICATION.md](QUALIFICATION.md) | Rerun the commands there; the counts must reconcile |
| Appropriate architectural boundaries | [PRESENTATION_ARCHITECTURE.md](PRESENTATION_ARCHITECTURE.md), [ARCH_R0_OBSERVATIONS.md](ARCH_R0_OBSERVATIONS.md) | Diff `5680bba..HEAD` with plumbing (`git diff-tree -r --numstat`) |
| No unauthorized scope expansion | [INTEGRATION_PLAN.md](INTEGRATION_PLAN.md) | The changed-file inventory in the report: no new content, physics, scoring, tracks, vehicles or release metadata |

Pay particular attention to these:

1. **The test ledger.** Fifteen existing browser suites, plus the standalone harness count, changed expectations, each to a research-accepted behaviour. Decide whether each one is intended ([QUALIFICATION.md](QUALIFICATION.md)).
2. **The decisions taken without the owner:** R2-12 to R2-16 in [FINDINGS.md](FINDINGS.md).
3. **R2-16 and R2-17,** where production deliberately departs from the research.
4. **R2-19,** the one intermittent standalone harness timeout.

## Reproducing (Windows host, as used here)

```bash
# environment used: Node 24.22.1; Playwright from the documented shared install (P-02)
export TEMP='D:\Projects\_scratch\mini-drifters\tmp' TMP='D:\Projects\_scratch\mini-drifters\tmp'
cd D:/Projects/_worktrees/mini-drifters/ctrl-r2
node scripts/ci/qualify.mjs --unit-only --out <dir>
node scripts/ci/qualify.mjs --skip-unit --playwright <playwright/index.mjs> --out <dir>
node desktop/scripts/build-linux-x64.mjs --target=all
DECK_R2_HARNESS_EXE=<nonexistent path> node test/standalone-electron-qualify.mjs <playwright/index.mjs>
node <scratch>/tools/standalone-presentation-check.mjs <worktree> <playwright> <outDir>
node <scratch>/tools/capture-evidence.mjs <root> <outDir> <playwright> candidate|baseline
node <scratch>/tools/compare-research-canvas.mjs <researchRoot> <worktree> <playwright> <out.json>
node <scratch>/tools/verify-provenance.mjs <worktree> <out.json>
```

Pointing `DECK_R2_HARNESS_EXE` at a nonexistent path skips the optional DECK-R2 prototype comparison. That keeps the run from executing anything in another project's folder.

## Remaining before v0.13.0 publication (not done here)

1. Independent CTRL-R2-V verification of this candidate.
2. Physical owner evaluation on Steam Deck, using [OWNER_EVALUATION.md](OWNER_EVALUATION.md), once CTRL-R2-V finds the candidate ready (finding R2-11).
3. Owner decisions on R2-12 to R2-15 (defaults for keyboard players, the retire confirm, guidance writes, the practice hint), and acknowledgement of the narrowed research behaviour in R2-16 and R2-17.
4. CTRL-R3: production Exit Game and application lifecycle. Larger onboarding work deferred from CTRL-R2: the research's onboarding reset and its first-run treatment selector are excluded by design; the guidance cards integrated here are the accepted subset.
5. Release preparation: version bump to 0.13.0 (R2-05), release notes, README and links. Then standalone packaging and the hosted Linux runtime verification (`verify-linux-package.sh --github-hosted`, R2-21) on the release commit, and the full qualification rerun there.
6. Merge to `main`, tag, GitHub release and Pages deployment. Each needs separate owner authorization.

## Unchanged by this phase

`main` was not modified. Nothing was pushed, tagged, released or deployed. The research worktree, the v0.12.0 artifacts and the owner's installed game were not touched.
