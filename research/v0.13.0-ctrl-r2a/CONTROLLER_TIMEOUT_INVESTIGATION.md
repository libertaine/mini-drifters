# Controller timing investigation (R2-19 and the CTRL-R2A Return to Title trace)

Evidence root: `D:\Projects\_scratch\mini-drifters\ctrl-r2a\` (abbreviated `ctrl-r2a\` below).

## 1. The new failure, as retained

`standalone-7156a7c-1` ran the Windows Electron harness against the first remediation build. It failed in the repeated-activation section at trial 2:

```
page.waitForFunction: Timeout 5000ms exceeded.
  at consecutiveActivations (test/standalone-electron-qualify.mjs:360)   <- waiting for Tracks to open
```

The original trace is preserved unchanged at `ctrl-r2a\standalone-7156a7c-1\controller-samples-2.json` (1,694 renderer polls). Its state changes are:

| Poll | ms after trace start | Focus | A | Screen |
|---:|---:|---|---|---|
| 0 | 0.0 | `tracks-open` | **pressed** | title |
| 10 | 67.8 | `tracks-open` | released | title |
| 1693 | 5161.2 | `tracks-open` | released | title (timeout) |

The renderer's first sample after Return to Title already saw A down. It never saw a neutral → pressed edge, so Tracks never opened. Trial 1 in the same run, and all nine trials in `standalone-7156a7c-2` and `standalone-fcd4ce2-1`, show the expected `0 → 1 → 0 → 1 → 0` sequence.

## 2. The established contract

* `src/controller.js` is byte-identical to the published v0.12.0 file (blob `5af26e9c`, same at `5680bba` and `7b07a65`).
* `Controller.reset()` sets `gated = true`. While gated, `poll()` records the buttons and reports no presses until it sees a neutral pad. Its comment reads "even a pad connected with controls held must first be released".
* `returnToTitle()` → `leaveSession()` → `clearInput()` → `controller.reset()` is the same call chain as at v0.12.0. Opening Tracks also resets input through `syncScreens`.

So a press that is already down at the first poll after a screen change is treated as held from the previous screen, by design. The retained trace is that rule working. The harness had pressed A from a separate Playwright call immediately after clicking Return to Title, before the renderer's next animation-frame poll.

## 3. Realistic timing, repeated sequences and negative controls

Instrument: `ctrl-r2a\controller-timing\controller-timing-r2a.mjs`. It used a virtual standard pad, real frame timing and no harness neutral wait in the realistic families. It ran on the exact Windows Electron evaluation harness (`build-fcd4ce2`) and on Chromium 156 and Firefox 157, serving the exact `7b07a65` tree. Every poll, click, focus change and button edge is recorded in `traces.jsonl`.

The invariant checked on every trial is: **a fresh A press activates if and only if a focused neutral sample was observed after the reset and before the press.**

| Family | What it does | Electron | Chromium | Firefox |
|---|---|---|---|---|
| F1 realistic | Mouse Return to Title, then a delay of 16, 33, 50, 80, 120 or 200 ms. Then A presses of 50–150 ms with 40–120 ms gaps, two per trial (Tracks, then Start). | 24/24 started | 23/24 started | 24/24 started |
| F2 controller-driven | D-pad to Return to Title. A is held for 90–250 ms across the screen change, released, then pressed twice after 40–200 ms. | 6/6, held A never activated the title | 6/6 | 6/6 |
| N1 control | A pressed in the same task as the Return to Title click, with no poll between. | 0/4 opened; a sampled press then opened 4/4 | 0/4; 4/4 | 0/4; 4/4 |
| N2 control | The second A is released and re-pressed with no poll between. This is the only R2-19 mechanism CTRL-R2-V could demonstrate. | Tracks 4/4, run 0/4 | 4/4, 0/4 | 4/4, 0/4 |

Totals (`controller-timing\aggregate.json`): 114 trials, **0 invariant violations**, no focus loss. The largest gap between polls was 42.7 ms, in headless Chromium.

By delay after the click, every F1 press made 33 ms or more after Return to Title activated: 12/12 at each of 33, 50, 80, 120 and 200 ms. The one miss is Chromium F1 trial 3 at 16 ms (`controller-timing\chromium-1-trial-3.json`). The press began 23.2 ms after the click. Chromium's next poll came at 27.7 ms, after a 37 ms frame gap during the screen change. So the press was down at the first post-reset sample. This is the same shape as the retained trace, and the invariant held.

## 4. Classification of the CTRL-R2A trace

**Correct enforcement of an existing neutral-input requirement, exposed by synthetic harness timing.** It is not a production input defect. A press is lost only if it began before the renderer's first frame after the screen change, which was at most about one frame interval in these runs. A player can reach that window only by pressing while the screen is changing. That case is the held-through-transition press the contract deliberately ignores, and F2 shows the next press works. Every press that started after the first post-transition frame activated.

The harness change in `fcd4ce2` (`test/standalone-electron-qualify.mjs`) waits until the trace contains a focused sample with A released before each trial's first press. That reproduces what a player's own reaction time guarantees. It is consistent with the contract and does not hide the R2-19 path:

* it adds no wait between the first and second press, which is where R2-19 failed;
* every trial still asserts that both presses and both releases were sampled (`[true, false, true, false]`) and that the app kept focus;
* every trial writes its full poll trace, pass or fail.

## 5. Relationship to R2-19, and its disposition

R2-19 failed at the **second** press (ready-state wait, after Tracks had opened), after five passes and with no samples retained. The CTRL-R2A trace failed at the **first** press (Tracks never opened). The two share a class: an A press the renderer never observed as a neutral → pressed edge. They differ in step and cause. The CTRL-R2A trace is explained by a press issued before the first post-reset sample. R2-19's only demonstrated mechanism (N2) needs the release between the two presses to go unsampled. In the original harness that release lasted at least 70 ms, so a renderer stall of at least 70 ms would be needed. No such stall occurred in the 114 trials here (largest poll gap 42.7 ms). Stalls of that size do happen, though. CTRL-R2-V's cold-start trial 0 (`ctrl-r2-v\timing.jsonl`) had a 120 ms poll gap. It still sampled both edges, because the gap did not fall on the release. The R2-19 mechanism therefore remains plausible, though unobserved.

**R2-19 remains unresolved.** Explaining the CTRL-R2A trace does not explain the original timeout. Since `fcd4ce2` the harness retains full per-trial poll traces. It has passed nine-trial sequences in `standalone-7156a7c-2` and `standalone-fcd4ce2-1`. These are supporting history, not a root cause. One residual risk is inherent to polling the Gamepad API: a complete press and release that fits inside a renderer stall cannot be seen. This is unchanged from v0.12.0.

## 6. What the verifier should reproduce

1. Rerun `controller-timing-r2a.mjs` on the exact harness and both browsers. Confirm 0 invariant violations, F1 at 33 ms or more always starting, and N1/N2 failing as described.
2. Inspect `standalone-7156a7c-1\controller-samples-2.json` directly.
3. Run the standalone harness several times on the exact build and keep every `controller-samples-*.json`. Any timeout at the ready-state wait is an R2-19 recurrence and must be reported, not retried away.
