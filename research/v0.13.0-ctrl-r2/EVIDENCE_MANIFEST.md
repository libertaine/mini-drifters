# Evidence Manifest

Root: `D:\Projects\_scratch\mini-drifters\ctrl-r2\` (the project's scratch folder; nothing is stored in another project).

`SHA256SUMS.txt` in that folder hashes all 338 evidence files: screenshots, JSON reports, logs, qualification outputs, tools and the owner candidate. Its own SHA-256 is:

`06ee5e65e53acf9b39418a0879e7f8cc9437414d0793da94c7f0071ff7c87e1a`

To verify, run `sha256sum -c SHA256SUMS.txt` from the root. Every screenshot's hash also appears in the `shots` array of its JSON report.

## Key items

| Item | Path (relative to root) | SHA-256 |
| --- | --- | --- |
| Owner candidate archive (identical bytes to `dist/standalone/mini-drifters-v0.12.0-linux-x64.tar.gz`, built from `be6f98f`) | `owner-candidate/mini-drifters-ctrl-r2-candidate-be6f98f-linux-x64.tar.gz` | `5344abdffced215d5b01460c13df5cf2c8856866c016c73a75c13768d4e3688c` |
| Build summary | `owner-candidate/build-summary.json` | `5be942c3f16c4aabdf45f928e4a868be6d4f2cb3c0d43484d5bfe42f2cf57bdb` |
| Provenance recomputation | `evidence/provenance.json` | `ff9ba6b9e4b7f3aed5d9145f94db3995e1ef2189682c7fde69d3cfcc3f7ae343` |
| Research vs production canvas | `evidence/research-canvas-comparison.json` | `8706fbd491171b8919cfb1499e26e10b68b637bb20135d439a8f5dbb438e3346` |
| v0.12.0 vs production canvas | `evidence/baseline-canvas-comparison.json` | `ebc5d5957eca5e1017d4f264d607cceb30931346001a01008806db48b5114f88` |
| Candidate screenshots report (136 shots, profiles, Deck browser) | `evidence/visual-candidate/candidate-evidence.json` | `0e65172507427e9a951b2da7b317b952eb09e22644e7e2bad2eb26772abbe3be` |
| Baseline screenshots report (38 shots) | `evidence/visual-baseline/baseline-evidence.json` | `9411a292c255e8b17deb611ca58543f00b7eda0c117e1728d3e4be02282fec6b` |
| Frame cost, candidate | `evidence/perf/candidate-evidence-perf.json` | `c3afed4dd52cad7227eb2e55b3f0e45cdb5f129e1a2e4b6e5324fbbc01f0a6f8` |
| Frame cost, v0.12.0 | `evidence/perf/baseline-evidence-perf.json` | `513e1c5e2e09da04da4e5ab844fb4883cd07c4882dd88563e20c8a8e66f9bc5e` |
| Standalone presentation check (4 sizes, persistence, 12 shots) | `evidence/standalone-presentation/standalone-presentation.json` | `43c7e1bb881f743ad66d4721d2ba63b428c7bfa549bd31b7689dfdcb16095e17` |
| Standalone qualification, run 3 | `evidence/standalone-qualify-run3/standalone-electron-qualify.json` | `7fc8a760c85439b33b0a2c4fa68f4880e6533746cb44a05dc7cf3296ed4f1a78` |
| Unit qualification, baseline | `qual-baseline-unit-5680bba/summary.json` | `d8df90670a6e829e21d02eaaa116de3b356e502aa003c233dd032a222adb4cbb` |
| Browser qualification, baseline | `qual-baseline-browser-5680bba/summary.json` | `707979bd2e8884db2fba275b98b22e0c7ac673af855435618bd5f0fa4da7fa77` |
| Unit qualification, candidate | `qual-candidate-unit-final/summary.json` | `86fb0a2ac9616cdf84dd71589b6c023708ac68600d88603d4ec2fa9d3fa208ed` |
| Browser qualification, candidate | `qual-candidate-browser-final/summary.json` | `86d62ca5a0d1902528302601182c7d4c00dbbdcdf4584e14367c483e518befed` |
| Canvas comparison tool | `tools/compare-research-canvas.mjs` | `4daed1e8beda1eb009f659fa79b9cd08a5bddb5079146cde4c1e0ee2c3257a7d` |
| Capture tool | `tools/capture-evidence.mjs` | `8020ab86184d24fc8e3ffd8b694f9adecc9c6ad18797e9d1bcf7e9db41752ea4` |
| Standalone presentation tool | `tools/standalone-presentation-check.mjs` | `2dc285ce5e38ceb9edf3dab8f07ce29bdce1fd87d7ccc28a3d1221344927d259` |
| Provenance tool | `tools/verify-provenance.mjs` | `4fa64fc7a7919b0255a1132bd3e950926c45442437353e761f9c3bf93ee92bc3` |

## Folders

| Folder | Files | Contents |
| --- | --- | --- |
| `evidence/visual-candidate/` | 137 | Candidate screenshots and their report |
| `evidence/visual-baseline/` | 39 | v0.12.0 screenshots and their report |
| `evidence/standalone-presentation/` | 13 | Electron harness screenshots and report |
| `evidence/standalone-qualify-run2/`, `-run3/` | 3 each | Standalone qualification JSON and screenshots |
| `qual-baseline-*-5680bba/`, `qual-candidate-*-final/` | 4–39 | `summary.json`, `plan.json`, `owner.json`, CI results, per-suite logs |
| `qual-candidate-browser-1/`, `qual-candidate-browser-2-targeted/`, `qual-candidate-unit-1/` | — | Earlier triage runs, kept as history and not hashed. They ran before the fixes |
| `tools/` | 25 | Every script used here (provenance, captures, comparisons, repros) |
| `research-src/`, `research-shots/` | — | Research documents and screenshots read for provenance (copies; the research worktree was not modified) |
| `baseline-snapshot-5680bba/` | — | Read-only export of the baseline tree, used to serve v0.12.0 |
| `*.log` (root) | 22 | Console logs of every qualification, build, standalone run and fix rerun |

In the worktree, `dist/standalone/` (the build) and `tmp/deck-r3a-evidence/` (the harness's default output) are git-ignored. Copies of the harness output are kept in the scratch folders above.
