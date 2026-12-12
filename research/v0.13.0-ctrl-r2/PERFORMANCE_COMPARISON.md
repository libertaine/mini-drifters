# Performance Comparison

**These are desktop measurements. They do not establish Steam Deck performance.** The target, a steady 60 FPS on Steam Deck during representative gameplay, still needs the owner evaluation (finding R2-11, point 11 in [OWNER_EVALUATION.md](OWNER_EVALUATION.md)).

## 1. Frame cost, v0.12.0 vs the candidate (browser)

Method (`tools/capture-evidence.mjs`, perf section):

- Headless Chromium 156 on the Windows development host, viewport 1280×800.
- A keyboard drift on the default circuit: 120 warm-up frames, then 600 measured frames.
- Each frame is one complete `requestAnimationFrame` callback: simulation ticks, canvas drawing, the HUD, and the new presentation work (modality tracking, guidance observer, prompt context).
- Three fresh pages per configuration.

The measurement is the callback's wall-clock time. Headless rendering has no vsync, and the compositor's rasterisation is not included.

| Configuration | Mean ms | p50 | p95 | p99 | Per-rep means |
| --- | --- | --- | --- | --- | --- |
| **v0.12.0** (`5680bba`) | 1.656 | 0.200 | 0.300 | 0.567 | 1.505, 1.717, 1.745 |
| Classic · Native Console | 1.522 | 0.200 | 0.333 | 0.600 | 1.497, 1.607, 1.462 |
| Moderate · Native Console | 1.557 | 0.200 | 0.300 | 0.767 | 1.534, 1.596, 1.541 |
| Close · Native Console | 1.665 | 0.200 | 0.367 | 0.767 | 1.637, 1.648, 1.709 |
| **Dynamic · Native Console** (desktop default) | 1.755 | 0.200 | 0.333 | 0.700 | 1.791, 1.729, 1.746 |
| **Look-Ahead · Native Console** (handheld default) | 1.656 | 0.200 | 0.300 | 0.667 | 1.695, 1.636, 1.638 |
| Look-Ahead · Minimalist | 1.658 | 0.200 | 0.300 | 0.600 | 1.677, 1.645, 1.652 |
| Look-Ahead · Adaptive Arcade | 1.643 | 0.200 | 0.333 | 0.733 | 1.648, 1.668, 1.614 |

Reading:

- The median frame costs 0.2 ms in every configuration, the same as v0.12.0.
- p95 moves by at most +0.07 ms and p99 by at most +0.2 ms. That is within the run-to-run spread: v0.12.0's own per-rep means vary by 0.24 ms.
- Means are dominated by one large outlier frame per run, 470–566 ms, which v0.12.0 shows too (566 ms). Its cause was not isolated: a host pause such as garbage collection or compilation is likely. It is not a per-frame cost.
- No configuration approaches the 16.7 ms frame budget on this host.
- No meaningful regression was found, so there was nothing to investigate further.

The Deck's CPU is several times slower than this host. These numbers show only that the presentation layer adds no measurable per-frame work relative to v0.12.0 here.

Raw data: `evidence/perf/baseline-evidence-perf.json`, `evidence/perf/candidate-evidence-perf.json`.

## 2. Rendering workload

- The camera modes change only the view transform (zoom, offset and look-ahead). The draw list is the same: the canvas content at a pose is pixel-identical to the research build ([VISUAL_COMPARISON.md](VISUAL_COMPARISON.md)).
- No camera adds cinematic effects. Reduced motion shortens the look-ahead lead (`ctrl-r2-browser` §17).

## 3. Standalone (Electron harness, Windows host)

From `standalone-electron-qualify` (run 3, `evidence/standalone-qualify-run3/standalone-electron-qualify.json`). The harness labels these as Windows host measurements, not Steam Deck measurements.

| Measure | Electron 45.6.1 standalone | Chromium browser, same host |
| --- | --- | --- |
| Cold start to title | 642 ms | 610 ms |
| Working set, title / driving | 406.5 / 700.5 MB | 625.5 / 739.5 MB |
| Frame pacing over 150 frames (avg, p95, max) | 11.76, 18.2, 18.4 ms (~85 FPS, windowed on the host display) | 6.06, 6.2, 6.3 ms |

The package is 122.33 MiB compressed and 280.13 MiB unpacked, with a 4.17 MiB game payload: 90 files, 9 more than v0.12.0.

## 4. Limits of these measurements

- One Windows desktop host; no GPU or display pacing equivalent to the Steam Deck's.
- Headless Chromium timing covers the main-thread frame callback only.
- Electron pacing depends on the host monitor's refresh and compositor, so it is not comparable across machines.
- None of this establishes 60 FPS on Steam Deck. That remains owner evaluation point 11.
