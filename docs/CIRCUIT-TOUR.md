# Circuit Tour

Circuit Tour is a short championship across the seven circuits, introduced in v0.9.0 and expanded
in v0.11.0 to support **all four vehicles** (Muscle, Roadster, Street, and Sport). Five fictional
rival drifters post their scores for each round before you drive, scaled to your active car and
handling mode. You always drive last, knowing exactly what it takes. Your finishing place earns
championship points, and a table is kept across the rounds.

Open **Circuit Tour** from the title screen. Press **V** (or click the active vehicle pill on the
Tour sheet) to switch cars in the Garage before starting or resuming a car's championship.

![The Circuit Tour sheet, with the Joker rules card](media/circuit-tour/tour-menu.png)

## The rules

- **Length.** A **Sprint Tour** is 4 circuits, about 10 minutes. A **Grand Tour** is all 7
  circuits, about 20 minutes. The circuits are drawn at random from all seven, with no repeats, and
  the full lineup is shown on every round sheet.
- **Field.** **Club**, **National** or **Pro**. The same five rivals appear in each, in better form
  as the field gets stronger.
- **Vehicle & Handling.** The Tour takes your active Garage car and Classic or Power handling when
  it starts and locks both for every round. **H** changes handling and **V** opens the Garage before
  you start; switching cars in the Garage never affects another car's active championship.
- **Each round is an ordinary three-lap circuit run.** It uses the same physics, drift scoring,
  combo banking and lap validation as a run from the Tracks menu. The Tour reads only the run's
  final counted score, the same score the results screen would show.
- **The field posts first.** Before each round, the round sheet lists the five posted scores and
  what each finishing place is worth. During the run, the HUD shows your place among the rivals,
  the next score to beat and the gap to it. When banking the combo you're holding would move you
  up, it shows **Bank it → P2**. Passing a rival pops a banner.
- **Points by finishing place**, out of six drivers: **10, 7, 5, 3, 2, 1**. To beat a posted score
  you must score strictly more than it. A tie leaves you behind.
- **The final round counts double for everyone.**
- **The Joker** doubles your own points in one round. See below.
- **Each round sheet says what the round decides**, worked out from the posted scores. For example:
  *Finish P2 or better and you lead the Tour*, or *Final round: you are champion if you finish P3
  or better*.
- **The championship.** The table adds up the points. Ties are broken by more round wins, then more
  second places and so on, then the higher total drift score. Finishing P1 to P3 overall wins a
  gold, silver or bronze trophy.

## The Joker

**JOKER: Double your championship points in one round. Choose wisely.**

| | |
|---|---|
| What it does | Doubles **your** championship points for one round. The rivals' points are never doubled. |
| How often | **Once per Tour.** |
| When | On a round's sheet, **before you drive**, choose **Play Joker**. Choose it again to take it back. Once you press **Drive**, it is set for that round. |
| Where not | **Not in the final round.** The final already counts double for everyone, so no round is ever worth more than double. |
| When it is spent | When that round's result is recorded. The Joker stays available if you leave the round (Save & leave, or Leave mid-run), close the page, or the round ends as a DNF. A restart within the round keeps it selected. |
| Why save it | A win with the Joker is worth 20 instead of 10, so it earns the most on a round where you expect a strong drive. The round sheet warns you when you reach the last round it can be played. |

The game explains the Joker in three places:

- **On the Tour sheet:** a rules card with the headline above and the full rules.
- **On every round sheet:** a Joker panel whose badge shows the Joker's state:

  | Badge | Meaning |
  |---|---|
  | **Joker available** | Unplayed, and it can be played in this round. The text says what a win would be worth with it. |
  | **Joker · last chance** | The last round before the final, so the last round it can be played. |
  | **Joker selected ×2** | Chosen for this round. The *Scores to beat* column shows each place's points doubled, and the HUD shows *Joker ×2* while you drive. |
  | **Joker used** | Already played. The panel names the round and circuit and what it turned into, for example *7 pts → 14 pts*. |
  | **Joker unused** | The final round, with the Joker never played. It can't be played here. |

- **On the round result:** the points line spells out the multiplication, for example
  *P2 = 7 pts × 2 Joker = 14 pts*, or *P1 = 10 pts × 2 final = 20 pts* in the final. Your row in
  the round table is marked **×2**. The Tour menu's Continue box and the final sheet say whether
  the Joker was used, and where.

![A round sheet with the Joker available](media/circuit-tour/joker-available.png)
![A round sheet with the Joker selected: every place's points doubled](media/circuit-tour/joker-selected.png)
![The round result spelling out the Joker's doubling](media/circuit-tour/joker-result.png)
![The next round: the Joker shown as used](media/circuit-tour/joker-used.png)
![The final round: the Joker can't be played, and every place already counts double](media/circuit-tour/joker-final-locked.png)

To play the Joker:

- **Keyboard:** Up and Down (or Tab) reach **Play Joker**. Enter or Space presses it.
- **Mouse:** click it.
- **Controller:** D-pad to it, then press A.

The Joker has no key of its own.

## Restarts, leaving and resuming

This is the human-tested R2 policy, unchanged:

- **Restarts belong to the whole Tour:** 2 in a Sprint, 3 in a Grand.
- **R on the grid is free.** Once the car has moved, **R uses one of the Tour's restarts**, and the
  banner says how many are left. With none left, R does nothing and says so.
- **Leaving from a round sheet or from the grid is free** (Esc, or **Save & leave**). The Tour is
  saved, and **Continue** on the Tour sheet picks it up.
- **Leaving once the car has moved uses a restart**, and the round is driven again. Closing the
  page while driving counts as leaving, and the cost is charged when you continue the Tour. With no
  restarts left, leaving ends the round as a **DNF**: last place and no points. The pause sheet's
  buttons say what each will cost: *Restart (1 left)*, *Leave (uses a restart)* or *Leave (DNF)*.
- **Between rounds**, Esc or **Save & leave** keeps the Tour for later.
- **Retire** on the Tour sheet ends the Tour in progress. A retired Tour is kept in history and
  earns no bests. Starting a **New Tour** while one is in progress retires it the same way.

## The end of a Tour

The final sheet shows:

- the final standings, with a trophy for a championship podium
- your rounds, with the Joker round marked ×2
- whether and where the Joker was used
- your Tour bests for those settings (Tours finished, titles, best finish and best points), kept
  for each length, field and handling mode

Its buttons:

- **Rematch** plays the same circuits in the same order against the same posted scores, with a
  fresh Joker and fresh restarts. In other words, the Tour code shown on the sheet is played again.
- **New Tour** draws new circuits and posted scores with the same settings.
- **Tour menu** goes back to the Tour sheet.

## Records, ghosts, audio and analytics

- **Records.** A Tour round is a normal three-lap run, so it can set the ordinary circuit records
  (score, combo and fastest lap for its circuit and handling mode) and save reference ghosts,
  exactly as a run from the Tracks menu would. That's deliberate: the driving rules are identical,
  and the Tour's own rules (limited restarts) can only make a run harder. A round's result notes a
  new best score or fastest lap. The Tour never writes to the keys of the records, ghosts,
  Gymkhana, Getaway or preferences itself.
- **Ghosts.** The ghost choice in Options (Previous Lap, Saved Reference or Off) applies to Tour
  rounds as to any circuit run, and G still shows or hides the ghost.
- **Audio.** Engine, tyres, radio and effects work as in any circuit run. Choosing the Joker and
  passing a rival play cues, and the last round ends on the Tour's trophy sting.
- **Analytics.** A Tour round is counted exactly like a Tracks run: one `md_run_start` and, if it
  finishes, one `md_run_complete`, both with `{ category: 'tracks' }`, plus the usual lap
  milestones. Nothing about the Tour itself is sent. See [ANALYTICS](ANALYTICS.md#circuit-tour).

## Storage

From v0.11.0, Circuit Tour isolates each vehicle in its own `localStorage` key so Muscle stays
byte-for-byte compatible with v0.9.0/v0.10.0 (including downgrade safety) and all four vehicles can
hold simultaneous active championships:

- **Muscle:** **`mini-drifters-tour-v1`** (unchanged v0.9.0 / v0.10.0 shape; no top-level `vehicleId`; 3-part bests keys `"<length>|<field>|<handling>"`)
- **Roadster:** **`mini-drifters-tour-roadster-v1`** (explicit top-level `vehicleId: "roadster"`, entry `vehicleId`, 4-part bests keys `"<length>|<field>|<handling>|roadster"`)
- **Street:** **`mini-drifters-tour-street-v1`** (explicit `vehicleId: "street"`, 4-part bests keys)
- **Sport:** **`mini-drifters-tour-sport-v1`** (explicit `vehicleId: "sport"`, 4-part bests keys)

```
// Muscle (mini-drifters-tour-v1):
{ version: 1,
  active:  <the Tour in progress, as src/tour.js makes it, plus `driving` and `attempt`> | null,
  history: [ <the last 12 finished or retired Tours: settings, outcome, each round> ],
  bests:   { "<length>|<field>|<handling>": { finished, champion, podium, sweeps,
                                              bestPlace, bestTrophy, bestPoints } } }

// Roadster / Street / Sport (mini-drifters-tour-<vehicle>-v1):
{ version: 1,
  vehicleId: "<vehicle>",
  active:  <active Tour carrying vehicleId: "<vehicle>"> | null,
  history: [ <last 12 Tours carrying vehicleId: "<vehicle>"> ],
  bests:   { "<length>|<field>|<handling>|<vehicle>": { ... } } }
```

Opening the Tour sheet also performs a lightweight read-only scan across sibling vehicle keys
(`peekOtherActives`) to display **Other active Tours** when additional vehicles have Tours in
progress, without writing anything or mutating per-vehicle status flags.

A saved Tour carries everything about itself: its seed and code, the lineup, every posted score,
the results so far, the restarts left, the round the Joker was played in (`jokerRound`) and its
rules id (`tour-1`). A saved Tour never changes, even if the game's Tour code later does.

- **Reading the save.** Opening the menu never writes. An empty key starts clean. A read error
  leaves the save untouched. Newer formats and incompatible rules are kept and cannot be
  resumed in this version. Malformed JSON or damaged version-1 data is explained before Start
  Tour can replace it. Every write checks the full envelope, including round summaries and
  lifetime counters. Deliberate replacement keeps intact history and bests groups. If a bests
  group is missing or inconsistent with its retained completions, replacement leaves that
  group and its completed history out. Capped history cannot recover lifetime totals. If
  the bytes change after a warning, the next action refreshes the menu before any replacement.
- **Attempt identity.** A saved Tour has an opaque attempt ID. Rematch keeps the public Tour
  code, circuits and posted scores while creating a fresh attempt. The ID is optional in the
  version-1 save. An active v0.9.0 Tour resumes without an ID, and v0.9.0 carries the ID when
  it reads and continues a Tour from this version.
- **Other tabs.** Round results, restarts, leaving, retirement and driving marks are checked
  against the expected attempt, code, round and restarts. Menu actions also check what the
  menu displayed before writing. New Tour and Rematch require the exact bytes shown to
  the player or saved by the final sheet. If storage moved on, the menu first shows the
  now-current Tour, even when the seed matches. When an unsaved window Tour is still open,
  the menu labels both Tours and shows the saved Tour's code and round.
- **After a write failure.** Continue and the exit actions can retry pending progress. A failed
  New Tour or Rematch retry keeps that progress in the window. If the progress is saved but
  creating the replacement fails, retrying creates the replacement without folding the old
  results or bests again. The final sheet shows the recovered bests even if the next start fails.
  A Tour begun with unavailable storage can be played in the window and can recover to a
  readable empty key. Retiring a never-saved Tour ends it locally. If a readable save prevents
  a window-only final from being saved, the final explains what returning to the menu will do.
  A durable Tour is reported in history after the retirement write succeeds.
- **Reload.** The menu describes a currently readable checkpoint and the effect of its driving
  marker. If the checkpoint is missing, damaged or inaccessible, the notice says so. The next Continue charges an interrupted round once or counts it as a DNF when no
  restarts remain. A failed driving-marker write leaves that charge to in-window actions.

- **Research saves.** The v0.9.0 R2 research build used `mini-drifters-r2-tour`. Production never
  reads, writes or migrates that key, so research Tours stay where they were and don't appear here.
- No other key is read or written.

## Continue and Retire

Continue shows the active Tour's length, field, handling and current round. When a pending window Tour and a separate saved Tour coexist, the menu labels both.

Retire reports a successful history entry after the save succeeds. A failed attempt describes whether the key was removed, damaged, incompatible, unreadable or unwritable. If the current Tour remains available, focus stays on Retire for a retry. Otherwise, focus returns to an available Tour action. The menu still preserves pending window progress and the storage contract under the original v1 key.

## Architecture

| File | Role |
|---|---|
| `src/tour.js` | Pure rules: the lineup, rivals, what a round is worth, standings, stakes, the Joker (`jokerState`, `pointsBreakdown`) and the double final, restarts and leaving, the outcome, and validation of saved Tours (`isTour`). It uses no browser APIs, storage, clock or `Math.random`: a Tour is decided by its seed. It imports only `track.js`. |
| `src/tour-store.js` | The Tour's storage (above). Imports only `tour.js`. |
| `src/tour-ui.js` | Draws the Tour sheet, round sheet and Joker panel, round result, final sheet and HUD panel, and nothing else. |
| `src/main.js` | The wiring. A round is started with `startRun` like any circuit run, with the round sheet over the paused grid, and the run's `finish` event hands `game.results.score` to `recordRound`. |
| `index.html`, `style.css` | The title button, the HUD panel and the four Tour sections. |

The Tour leaves the physics, tuning, handling, scoring, laps, tracks, records, ghost store,
Gymkhana, Getaway, practice pad and lesson unchanged.

## Calibration

`PAR` in `src/tour.js` is the scripted median counted score for **Muscle** on each circuit and
handling mode, from the v0.9.0 R2 research sweep of 3,584 scripted three-lap runs (4 skill tiers ×
16 drivers × 4 runs per slot, plain v0.9.0 tier parameters). In v0.11.0, `VEHICLE_PAR.muscle`
references `PAR` directly and stays unchanged.

For **Roadster**, **Street**, and **Sport**, `VEHICLE_PAR` was measured across `10,752` scripted
three-lap runs (`n = 256` per slot, same 4-tier × 16-driver × 4-run sample structure) using
**vehicle-adapted scripted drivers** (`adapted: true` in
`research/v0.11.0-r4-gameplay/harness/calibrate-tour-worker.mjs`) that adjust planned corner-entry
lateral acceleration and handbrake tap duration to each car's handling envelope:

- **Roadster:** `+2.2 m/s²` lateral cornering bonus, `+0.10 s` tap bonus (lifts medians by `+24.8%`
  mean across slots vs plain v0.9.0 tiers).
- **Street:** `+0.6 m/s²` lateral bonus (`+4.8%` mean vs plain tiers).
- **Sport:** `+0.6 m/s²` lateral bonus, `-0.02 s` tap bonus (`+6.6%` mean vs plain tiers).

These adaptations were introduced because driving higher-grip or faster-transitioning cars with
Muscle's slower scripted corner-entry parameters under-utilizes their grip. Independent R4-V
verification reproduced all **14 / 14** Muscle `PAR` targets (plain tiers) and all **42 / 42**
non-Muscle `VEHICLE_PAR` targets (adapted tiers) exactly, and highlighted that automated scripted
driver win rates depend strongly on this modelling choice for Roadster (Skilled Club Sprint wins:
`54–55%` with adapted drivers vs `10–15%` with plain v0.9.0 tiers, against Muscle's `60–64%` plain
baseline). Scripted drivers are calibration tools, not direct predictors of human skill; see
`research/v0.11.0-r4-gameplay/CIRCUIT_TOUR_CALIBRATION.md` and
`research/v0.11.0-r5a-release/CALIBRATION_DOCUMENTATION_REVIEW.md` for full tables and limits.

Each rival posts `VEHICLE_PAR[vehicle][circuit][handling] × field scale × their level`, with their
own run-to-run spread, an occasional blunder and favourite circuits. The field scales remain Club
`0.95`, National `1.30`, and Pro `1.70`. Rival marks are frozen into each Tour at creation so future
table changes cannot alter an active Tour.

### Why finishing places, not drift totals

From the research sweep:

| | Raw drift total | Normalised (score ÷ PAR) | Finishing places |
|---|---|---|---|
| Share of a Grand Tour decided by each circuit (ideal 14%) | 6–27% (Runway 27 and Original dominate, Dockyard and Redline Mesa barely count) | 10–20% | 12–16% |
| Same player, Power ÷ Classic | ×1.34 | ×1.06 | even at mid skill |
| One 3× round + three 0.6× rounds vs 1.2× every round | tie | tie | 0% vs 74% titles |
| Ranks players by true skill (single run: 0.52–0.64) | 0.75–0.89 | 0.76–0.89 | 0.70–0.85 |

A finishing place carries a little less skill signal than a normalised total. In return, it treats
every circuit and both handling modes alike, rewards driving well everywhere, and gives the
standings that the rest of the design is built on. In Sprint Tours, the double final raised the
share of Tours whose title is still undecided in the last round from 41–47% to 71–75%.

## History

- **v0.9.0 R2 (research build).** Built behind `?research=tour` on `research/v0.9.0-r2-circuit-tour`
  (`e5a5a33`), with two formats: the Championship and a Targets alternative (fixed Gold, Silver and
  Bronze scores, no rivals). The research report recommended the Championship.
- **v0.9.0 R3 (production).** The owner accepted the Championship after human testing and asked only
  for a clearer explanation of the Joker. R3:
  - made the Tour a title-menu mode
  - removed the Targets format and the research comparison line
  - added the Joker rules card, the round panel and the points breakdown
  - moved storage to `mini-drifters-tour-v1`

  The championship rules are R2's, unchanged. A unit test pins a fingerprint of 20,400 lineups,
  posted scores, stakes, standings and outcomes taken from the R2 build.

## Tests

- `test/tour.test.mjs` covers the rules:
  - the R2 fingerprint, and that no research format survives
  - the tables, purity, lineup variety and rival scaling
  - points, standings, stakes and the double final
  - the Joker's states, breakdown and persistence (only a recorded round spends it)
  - restarts and leaving, and that skill decides a Tour
  - the storage contract, including research-key isolation
  - that a Tour round is a normal run that sets the ordinary records
- `test/tour-browser.mjs` (`npm run test:tour:browser`) runs in Chromium and Firefox and covers:
  - the title button, with no URL switch
  - the Tour sheet and its Joker rules card
  - whole rounds driven by the scripted driver
  - every Joker state, and the Joker by mouse, keyboard and controller
  - paid and free restarts, leaving, a reload while driving and running out of restarts
  - the double final, Rematch and Retire
  - damaged data, research-save isolation and denied storage
  - fit at 1024×600, 1280×720, 1366×768 and 1920×1080
  - persistence (v0.10.0 R2A), with the Tour key's reads or writes failing inside real browser
    storage, and two tabs: a retirement that can't be written, a restart and a round result kept
    through the Tour sheet and saved on Continue, reload after a failed write, unreadable storage
    never written over, a v0.9.0 save resumed with its history and bests, damaged data reported, a
    stale tab against a same-seed Rematch, and a finished Tour saved once. R2A-C checks failed
    replacement retries, renewed damaged-save warnings and stale actions from both sheets.
- `test/tour-persistence.test.mjs` covers the store against storage that fails to read or write or
  holds damaged, v0.9.0 or later data, shared by two windows, and which Tour a window keeps when
  it reads storage again (`reconcileTour`).
- `test/gameplay-r4.test.mjs`, `test/v010-provenance.test.mjs`, and `test/gameplay-r4-browser.mjs`
  (`npm run test:gameplay-r4:browser`) cover multi-vehicle `VEHICLE_PAR`, downgrade-safe per-vehicle
  Tour keys, cryptographic provenance of bundled portable v0.10.0 downgrade modules (R4-V F-1),
  stale-snapshot and Muscle-key envelope save-safety regressions (R4-V F-5), and live Chromium /
  Firefox multi-vehicle Tour flows.
- `test/analytics-browser.mjs` drives a Tour round on the published address and checks that it is
  counted once as a `tracks` run, with nothing about the Tour sent.

The Tour, R4 gameplay, and analytics browser suites are registered in `scripts/ci/test-plan.config.mjs`. The unit files run with `npm test` and the supported qualification runner.

## Known limitations

- The rivals are posted scores, not cars on the track.
- Muscle's `PAR` comes from plain v0.9.0 scripted drivers and non-Muscle `VEHICLE_PAR` comes from
  vehicle-adapted scripted drivers. Automated driver win rates are not exact predictors of human
  gameplay, and Roadster's lower score variance narrows its scripted ceiling in National and Pro.
- **Calibration versioning (deferred, R4-V F-4):** `TOUR_RULES_ID` stays `'tour-1'` and Tour bests
  do not tag which `VEHICLE_PAR` revision produced them. Before any future `VEHICLE_PAR` retune, a
  compatibility and record-versioning review is required (leaving Muscle's `tour-1` intact).
- No `storage` event listener is attached, so a second open tab's *Other active Tours* line updates
  when that tab next renders the Tour menu; stale writes are still refused on action.
- Lap counts are fixed at the game's three, and lineups are drawn, not chosen.
- A player can keep starting new Tours until round 1's posted scores look easy. Later rounds'
  posted scores aren't shown until those rounds are reached.
- The Tour menu shows the Tour in progress and the bests. History is kept but not yet shown.
- Tours are saved in this browser only, like every other record.
- Tabs are guarded, not locked. `localStorage` has no compare-and-swap: every write re-reads the
  key first, but two tabs writing in the same instant are not ordered by that check, and the later
  write wins. The check also cannot distinguish a byte-identical rewrite. A tab still running
  v0.9.0's code after an update checks only code, round and restarts until it is reloaded.
- Reload can recover a still-readable durable checkpoint. Progress held only in a window ends
  when the window reloads or closes.
- History is capped at 12 and is not deduplicated by code: two finished Tours of the same seed are
  two entries. Each Tour is written to history once.
