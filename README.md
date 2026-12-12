# Mini Drifters

![Mini Drifters title screen from v0.11.0](docs/media/title_screen.png)

**Four drift cars. Zero good ideas.**

A small top-down arcade drifting game for the browser and Linux / Steam Deck. Pick one of four distinct drift cars in the Garage, throw it sideways with the handbrake or throttle, keep the slide alive, and earn points for the trouble.

![Earlier multi-vehicle gameplay preview](docs/media/mini_drifter1.gif)

## Play or Download

Choose whichever edition fits your device — both run the exact same gameplay codebase:

- **[▶ Play in Browser](https://libertaine.github.io/mini-drifters/)** — Desktop **Chromium** or **Firefox** with a keyboard or standard-mapped controller. Nothing to install and no account to create. *(Requires an internet connection; see [Steam Deck browser setup](docs/STEAM_DECK.md#part-2--browser-edition-on-steam-deck) if playing in Chrome on Steam Deck.)*
- **[⬇ Download Standalone Linux Edition (Steam Deck & Linux x64)](https://github.com/libertaine/mini-drifters/releases)** — Self-contained offline `.tar.gz` edition (`mini-drifters-v0.13.0-linux-x64.tar.gz`) for **Steam Deck (SteamOS 3.x)**, the primary supported standalone platform. Other Linux x64 desktops can use the same package if their security policy allows it. Ubuntu 24.04 and later may restrict the namespace access Electron needs, and the standalone edition did not start on the project owner's stock Ubuntu 26.04.1 laptop (see [Known limitations](#known-limitations)). Launches directly in Steam Gaming Mode as a Non-Steam Game with native built-in controller support, offline Airplane Mode play, dedicated save storage, and supplied Steam library artwork. See [docs/STEAM_DECK.md](docs/STEAM_DECK.md) for installation, Steam artwork assignment, upgrades and troubleshooting.

*(Steam Deck compatibility is documented and owner-tested by the project. The standalone edition is a manually installed non-Steam game: it is not listed on the Steam Store, not Valve Steam Deck Verified, and implies no Valve endorsement. Standalone packaging is Linux x64 only — Windows and macOS players use the browser edition.)*

**Current version: v0.13.0.** Full version history is in [CHANGELOG.md](CHANGELOG.md) and under [Releases](#releases).

## What's in it

Mini Drifters is a browser-based arcade drifting game with four distinct cars across two handling modes (eight combinations in all):

- **Four playable cars in the Garage:** **Muscle** (heavy V8 torque baseline), **Roadster** (featherweight open-top grip and momentum), **Street** (nimble twin-cam hatch built for snappy flicks), and **Sport** (turbocharged coupe with boost surge and deep angles).
- **Two handling modes:** forgiving **Classic**, and **Power**, where the throttle breaks rear traction loose — plus **Extended Recovery** on Sport Power for catching deep countersteered slides.
- **Seven circuits:** Original, Switchback, Dockyard, Runway 27, Redline Mesa, Headland Run and Nightshift Viaduct, each a three-lap run scored on drifting.
- **Circuit Tour:** a short championship against five rival drifters across four or all seven circuits, playable in all four vehicles with vehicle-calibrated competition and independent championship saves per car.
- **Four Gymkhana challenges:** Precision 180, Linked Drift, One Drift and Slalom Sprint, with vehicle-calibrated Bronze, Silver and Gold medals.
- **Getaway:** **Get the Footage** (a four-camera urban chase in Downtown and Industrial with calibrated cruiser pursuit and Showmanship medals) and **Getaway Driver** (a stealth run to the safehouse).
- **Vehicle-specific records & ghosts:** separate personal bests, challenge records, Tour saves and saved reference ghosts (drawn in each car's silhouette) for every car and handling mode, while preserving existing Muscle saves from earlier releases.
- **Distinct engine audio & radio:** recorded Mustang Coyote V8 audio for Muscle, distinct synthesized I4 / ITB / Turbo I4 voices for Roadster, Street and Sport, CC0 tyre foley, and a three-station radio with provisional music.
- **An optional driving lesson** (Muscle + Classic) and an unscored **practice pad**.

## Cars & Garage

![Mini Drifters four-car Garage](docs/media/garage.png)

Open **Garage** from the title screen, or press **V** (or click the active vehicle pill) from Tracks, Circuit Tour, Gymkhana or Getaway to switch cars between runs. Your chosen car is remembered in this browser and appears live on the title screen.

| Car | Specs | Engine Audio | Character |
|---|---|---|---|
| **Muscle** (`V8 · BASELINE`) | 1,680 kg · 4.90 m · 94 mph | Recorded Coyote V8 · 4-speed | Heavy V8 torque, long wheelbase, strong straights and wide torque-driven slides (unchanged v0.10.0 baseline). |
| **Roadster** (`OPEN-TOP · GRIP`) | 960 kg · 4.02 m · 81 mph | 7,700 RPM NA I4 · 5-speed | Featherweight open-top with high mechanical grip, tight turning and smooth recovery. |
| **Street** (`HATCH · DRIFT`) | 1,020 kg · 4.24 m · 86 mph | 8,400 RPM 16V ITB · 5-speed | Nimble compact liftback built for snappy flicks, wide lock and linking corners. |
| **Sport** (`COUPE · TURBO`) | 1,240 kg · 4.52 m · 91 mph | 7,400 RPM Turbo I4 · 5-speed | Turbocharged sports coupe with boost surge, deep drift angles and throttle bite. Includes **Extended Recovery** in Power handling. |

## Getting started

1. Open [the game](https://libertaine.github.io/mini-drifters/) in a desktop browser (Chromium or Firefox). To run it from a copy of this repository instead, see [Run it locally](#run-it-locally).
2. Choose **Classic** or **Power**, open **Garage** (`V`) if you want to switch cars, then open **Tracks**, **Circuit Tour**, **Gymkhana** or **Getaway**.
3. New to it? **How to Play** has the controls and scoring, and its **Try It** button starts a short lesson.

### Keyboard

| Key | Action |
|---|---|
| Up | Accelerate |
| Down | Brake, then reverse when nearly stopped |
| Left / Right | Steer |
| Space | Handbrake |
| R | Restart |
| P | Pause |
| G | Show or hide the ghost |
| N | Next radio station |
| V | Open the Garage from the title or selection sheets |
| O | Options, from the title, selection, pause or circuit results screen |
| H | Next handling mode, on the title, Garage or selection sheets (Shift+H goes back) |
| D | Debug display |

Enter activates a menu action, starts the selected run or retries from results. In Circuit Tour, Enter drives the round, goes to the next round, or rematches at the end. Up and Down reach **Play Joker** on a round sheet. The Joker has no key of its own.

On the title screen, Up, Down and Tab move through the menu, and Enter or Space presses the selected button. Up from **Tracks** reaches the handling choice. Esc goes back one selection level.

**Return to Title** is on the pause and results screens.

### How to drift

1. Steer into a corner and pull the handbrake for about a quarter of a second, until the tail steps out.
2. Stay on the throttle and steer the other way to hold the slide.
3. Lift off the throttle to straighten up.

The longer you pull, the bigger the slide. A very short tap only unsettles the car, and holding the handbrake spins it.

### Try It and the practice pad

**Try It** starts an optional five-step lesson: accelerate, steer, start a slide, countersteer and bank the points. It's the real car, track and scoring, there's no time limit, and each step waits until you've really done it. The lesson always drives Original in **Muscle** with **Classic** handling because it teaches the baseline handbrake technique, and leaves your chosen Garage car, track and handling unchanged. Esc leaves it, R goes back to the grid and keeps your place, and P pauses. The pause screen can also skip a step. A lesson records no ghost, and nothing from it carries into your next run.

**Tracks → Practice Pad** opens a square of open asphalt with a few cones: a ring to circle, a figure-eight, a gate to turn back through and a slalom. It uses your chosen car and handling mode. There are no laps, score, ghost or records, and nothing is timed or saved. R puts the car back, P pauses, and Esc goes back to the title.

## Tracks

Open **Tracks** from the title screen. The seven circuits are laid out as a grid of cards, each with its silhouette and setting. Press Left or Right to select a circuit, or click one, then choose **Start**. The panel below the cards describes the selected circuit and shows its personal bests for your active car and handling mode.

- **Original:** long bends and a hairpin at a club-racing circuit, with paddock, garages, race control and grandstands.
- **Switchback:** linked medium corners and one tight right on a wooded hillside, with pines, boulders, retaining walls and guardrails. See [the Switchback notes](docs/SWITCHBACK.md).
- **Dockyard:** short and technical, with a right-hander that tightens, a quick chicane and one long sweeping bend back onto the quay, among warehouses and containers. See [the Dockyard notes](docs/DOCKYARD.md).
- **Runway 27:** an abandoned airfield, where wide sweeping bends and fast tarmac chutes reward high-speed slides.
- **Redline Mesa:** a desert proving ground, with three wide opposing drift hairpins and a flowing canyon-rim return.
- **Headland Run:** a seaside cliff, with a fast cliff sweeper, a deep marina cove and an opening-radius lighthouse carousel.
- **Nightshift Viaduct:** a midnight expressway, with a 205° cloverleaf on-ramp into a sweeping freight yard under sodium lamps.

The four newest circuits arrived in v0.9.0. See [the v0.9.0 circuit notes](docs/CIRCUITS-v0.9.0.md).

Reachable solid scenery has collision: Dockyard's containers and concrete barriers, Original's tyre and steel barriers, and Switchback's trees, rocks and retaining walls. Warehouses are solid but lie outside normal reachable play. Dockyard's concrete apron drives like asphalt but remains off-course for drift scoring. Original and Switchback keep their established loose-surface handling beyond the curbs. Flat markings, paths and ground details are decorative.

A new visit starts on Original, and the track choice isn't saved. Restart and Drive Again stay on the same track, and changing track starts a fresh run with no score, laps or ghost carried over.

## Circuit Tour

**Circuit Tour** on the title is a short championship playable in **all four vehicles**. Five fictional rival drifters post their scores for each round first, scaled to your chosen car and handling mode, and you drive last knowing exactly what it takes.

- **Sprint Tour** (4 circuits, about 10 minutes) or **Grand Tour** (all 7, about 20 minutes). The circuits are drawn at random, without repeats.
- **Club**, **National** or **Pro** field. Both your car and handling mode are locked for the Tour once it starts.
- **Independent saves per car:** each vehicle keeps its own active Tour, history and bests, so switching cars in the Garage never overwrites another car's championship. The Tour sheet shows **Other active Tours** when other cars have championships in progress.
- Each round is an ordinary three-lap circuit run. During it, the HUD shows your place among the posted scores, the next score to beat, and **Bank it → P2** when banking your combo would move you up.
- Finishing places score **10, 7, 5, 3, 2, 1** championship points. **The final round counts double for everyone.**
- **JOKER: double your championship points in one round. Choose wisely.** You get one per Tour. Choose **Play Joker** on a round's sheet before you drive, in any round but the final, which already counts double. It is spent only when that round's result is recorded, and every round sheet shows whether it is available, selected or used.
- **Restarts belong to the whole Tour**: 2 in a Sprint, 3 in a Grand. R on the grid, and leaving from the grid, are free. Once the car has moved, restarting or leaving uses one, and with none left, leaving is a DNF.
- The Tour is saved between rounds, and **Continue** resumes it, even after closing the browser. At the end, **Rematch** replays the same circuits against the same posted scores in the same car, and **New Tour** draws a new one.
- Tour rounds can set the ordinary circuit records and saved reference ghosts for that car, just as Tracks runs do.

See [Circuit Tour](docs/CIRCUIT-TOUR.md) for the full rules, the Joker's states, per-vehicle storage and calibration.

## Gymkhana

**Gymkhana** on the title opens four short challenges on open asphalt. Each one keeps its own personal best for every vehicle and handling mode, with vehicle-calibrated Bronze, Silver and Gold medals.

- **Precision 180** (timed): drive through the gate and down the box to the turn zone, bring the car round, and come back out through the gate nose first. Each cone you touch adds 2 seconds. Leaving the box, turning before the turn zone or coming out backwards fails the run.
- **Linked Drift** (scored): take six gates in order through three alternating bends. Drifts score as they do on a circuit, and missing a gate fails the run.
- **One Drift** (scored): the same course as a single combo. The run ends when your first combo banks, and fails if it's lost.
- **Slalom Sprint** (timed): weave through seven cones, left of the first and then alternating, and cross the finish gate. Each cone you touch adds 2 seconds. Passing a cone on the wrong side, leaving the painted lane or missing the finish gate fails the run.

On the sheet, Left and Right choose the challenge, H changes handling, V opens the Garage, Enter starts and Esc goes back. While driving, R starts again, P pauses and Esc returns to the title. When a run ends, Enter or R tries again. Bronze, Silver and Gold are derived from the saved personal best against the active car and handling targets. See [the Gymkhana notes](docs/GYMKHANA.md) for the full rules, per-vehicle targets and records.

## Getaway

**Getaway → Get the Footage → Downtown or Industrial.** Hit all four cameras in order, follow the navigation cues and get through the escape gate before time runs out. Lose the cruiser by pulling away or breaking its line of sight. Pursuit caps adjust mechanically for Roadster and Street (constant caps, no rubber-banding), while Muscle and Sport face the original cruiser tuning.

Showmanship adds 150 per fruit stand and 250 per wooden barricade to banked drift. The breakables preserve a live combo and cost speed. An escape qualifies for a medal. Busts and timeouts end the run without one. Each vehicle, environment and handling combination keeps its best Showmanship, saved in this browser, with its calibrated medal. See the mission rules, targets and records in [Getaway](docs/GETAWAY.md).

**Getaway → Getaway Driver → Downtown.** Reach the safehouse without drawing the police. Speeding, drifting and crashes raise ATTENTION, four times as fast when a patrol car can see you. If one gives chase, lose them before the safehouse opens: out of sight and 45 m clear of every pursuer for 5 seconds. A run ends as a Ghost run, Low profile or Lost them. There are no scores or medals. This browser counts how often you finish each way, for each vehicle and handling mode. See [Getaway Driver](docs/GETAWAY-DRIVER.md).

## Classic and Power handling

Use **Handling** on the title screen, Garage or selection sheets. Neither is the "right" one: they are two ways to drive each car.

- **Classic:** familiar, handbrake-focused drifting with forgiving handling. On Muscle, this is the handling of v0.2.0 and earlier, unchanged.
- **Power:** break rear traction with throttle. More control, more consequences. At lower speeds the throttle can spin the rear wheels and start a slide, and the pedal sets the angle; the handbrake still works too. On **Sport**, Power also activates **Extended Recovery** to help catch deep countersteered slides in tight corners.

In Power, spinning rear wheels give themselves away: the tyres smoke, leave rubber on the road and rev the engine. Classic has no wheelspin and shows none of this. See [the wheelspin notes](docs/WHEELSPIN.md).

Press **H** (Shift+H goes back), click one, or press Up from **Tracks** and then Left or Right. On a controller, use D-pad Up from Tracks.

- A first visit starts on Classic. After that the game remembers the handling you chose last, in this browser.
- A run keeps its car and handling through Restart and Drive Again. Use **Return to Title** to change them. A Circuit Tour keeps the car and handling it started with.
- The HUD names the handling, and the results say which vehicle, track and handling the run used.
- Scores from different vehicles and handling modes aren't comparable, so each keeps its own records.

## Scoring, ghosts and records

**Runs.** A circuit run is three counted laps. The clock starts when you first press a pedal, and the end screen shows your score, best lap, total time, highest combo and spinouts.

**Drift scoring.** Sliding at speed on the road builds unbanked points. Bigger angles and higher speeds earn more, up to a point: the best angles are 25° to 50°, and hanging on to the handbrake earns much less than sliding under power. Carry speed through the drift: a slide at the slowest drifting speed (about 23 mph) still counts and keeps your combo going, but pays almost nothing, and the pay rises to normal by about 34 mph. Only ground you haven't covered yet pays, so donuts, repeat passes and cutting back across the infield earn nothing.

**Combos.** Keep drifting, link drifts within two seconds, or flick from one side to the other to climb the multiplier from ×1 through ×1.5 and ×2 to ×3. The multiplier applies to the whole combo when it's banked.

**Spinouts and penalties.** Straighten up and the combo banks into your score. If you spin past 75° (or fail to recover within Sport Power's Extended Recovery window), hit a wall or solid obstacle hard, stay off-course for more than 1.5 seconds or stop making progress, you lose the unbanked combo. Points you've already banked are safe, unless the lap is voided.

**Lap timing.** A lap counts only if you pass every checkpoint in order. Cutting across the grass voids that lap, and timing restarts at the finish line so you never have to turn back. Your best valid lap is kept for the run. Running wide on the outside of a corner costs time but doesn't void the lap. A voided lap scores nothing: the points you banked on it come off your score at the line, and a combo still running there is lost. You're warned as soon as the missed checkpoint is detected, at the next one you cross. The run still ends after three counted laps, and the results show any laps that weren't counted.

### Ghost

Open **Options → Ghost** to choose **Previous Lap** (default), **Saved Reference** or **Off**. A saved reference is the fastest recorded valid flying lap for that vehicle, circuit and handling mode, drawn in that car's own silhouette. It survives reloads and joins from lap two. **G** or controller **X** shows or hides the selected ghost. See [the ghost notes](docs/GHOST.md).

### Personal bests

Each vehicle, track and handling combination (for example Sport on Dockyard with Power) keeps three local records: the highest final score and best banked combo from a completed three-lap run, counting only the laps that counted, and the fastest valid lap. A valid lap is saved as it finishes, even if you later restart or leave the run. Voided and incomplete laps never count, abandoned runs don't set score or combo records, and the lesson and practice pad never set any. Gymkhana and Getaway keep records of their own, partitioned by vehicle and handling mode.

The Tracks sheet shows the saved bests for the active vehicle, selected track and handling (`--` until set), and results mark saved improvements with `NEW BEST`.

- **Existing Muscle saves carry forward untouched.** Records saved from v0.2.0 through v0.10.0 remain under Muscle in their original storage keys (`mini-drifters-records-v3`, `mini-drifters-ghosts-v1`, `mini-drifters-tour-v1`, etc.).
- Scores and combos set before slow slides started paying less are shown as **legacy scoring** records under Muscle, in one small line under the current bests. Fastest laps carry forward across scoring versions.
- Non-Muscle vehicles keep their own storage keys (`mini-drifters-vehicle-records-v1`, per-vehicle reference ghost keys `mini-drifters-ghosts-{roadster,street,sport}-v1`, and per-vehicle Circuit Tour keys `mini-drifters-tour-{roadster,street,sport}-v1`).
- Circuit Tour rounds set circuit records and reference ghosts for the active car just like Tracks runs.
- Records live in this browser's `localStorage`. They survive reloads and restarts, but clearing browser storage removes them, and they don't sync between browsers or devices.
- If storage is unavailable or full, driving continues and a note explains that new improvements can't be saved. The displayed records stay at the last saved values.

See [the records notes](docs/RECORDS.md) for the full rules and storage schemas.

## Sound, radio and controllers

### Sound and radio

Muscle plays short loops recorded from the project owner's Mustang Coyote V8 (falling back to a synthesized engine if the recordings cannot load). Roadster, Street and Sport each have their own Web Audio synthesized engine profile (naturally aspirated I4, high-revving 16V ITB, and turbocharged I4 with boost/blow-off cues). All four cars share the CC0 tyre slide recording. See [the gameplay audio notes](docs/GAMEPLAY-AUDIO.md).

The **Sound** button under the score is the master switch for all sound, and remembers your choice. It works with the mouse, or with Tab and Enter.

**Options** has the radio station, music volume and sound effects volume, all remembered between visits. The radio is off by default. Its three stations, Garage Rock, Synth FM and Redline Radio, play [provisional built-in music](docs/RADIO.md) that may be replaced later. N changes station while you drive. Some browsers need one click or key press before they play any sound.

### Camera and controller options

Choose Classic, Moderate, Close, Dynamic or Look-Ahead in **Options → Camera & Display**.
Automatic uses Handheld on a recognized standalone Steam Deck (Look-Ahead) and Desktop elsewhere (Dynamic).
You can select either profile manually. Both start with Native Console prompts.
Try Adaptive Arcade for coaching that fades with practice or Minimalist for compact prompts.
Explicit choices persist locally and take priority over the profile. Existing saves stay compatible.

In standalone play, **Exit Game** on Title or Pause opens a confirmation with Cancel selected.
After suspend, release the controls and resume deliberately. See [the release notes](docs/RELEASE-v0.13.0.md)
for upgrades and Circuit Tour restart rules.

### Controller

Standard-mapped Xbox-style controllers are the initial target. PlayStation controllers can work through the browser's standard mapping. Press a button with the page focused, then release all controls before using it. Compatibility depends on the browser, operating system and controller.

| Controller | Action |
|---|---|
| Left stick | Analog steering and D-pad menu navigation |
| RT / LT | Analog accelerator / Brake, then reverse |
| A | Handbrake while driving; Confirm in menus |
| B | Back or close; resume from Pause; return to Environments from Getaway |
| Menu / Start | Pause / Resume |
| D-pad | Menu navigation; Left/Right changes the selected vehicle in Garage, circuit, challenge or environment, or adjusts the focused handling or Options control |
| X / Y | Toggle ghost / Next radio station while driving. In Gymkhana and Getaway, X retries |

Use the pause menu for Restart, Return to Title and lesson Skip. Keyboard driving keys take priority while held; release the controller to neutral before taking over. Release all controller controls between screens and before resuming. Losing the driving controller pauses, and reconnecting never resumes automatically. An unused controller's disconnection leaves keyboard driving alone.

HTTPS or localhost is recommended. If the Gamepad API is missing or denied, keyboard and mouse still work. There is no remapping or vibration, and no promise that every controller works. See [the controller notes](docs/CONTROLLERS.md) for the details and physical testing steps.

## Run it locally

On Windows, double-click **`Start Game.cmd`**. It starts a local server and opens the game; close its window to stop. Anywhere else, with [Node.js](https://nodejs.org/) 22 or newer:

```
node server.mjs
```

Then open <http://127.0.0.1:4190>. The game has no build step and no runtime dependencies. To run the unit, session and publishing tests:

```
npm test
```

[The development notes](docs/DEVELOPMENT.md) cover the browser checks (`npm run test:qualify`), the project layout, how the car models work and which tuning values matter.

## Releases

| Version | Highlights |
|---|---|
| [v0.13.0](docs/RELEASE-v0.13.0.md) | Controller navigation and guidance, five cameras, presentation profiles and standalone Exit Game |
| [v0.12.0](docs/RELEASE-v0.12.0.md) | **Standalone Linux & Steam Deck Edition:** offline Linux x64 `.tar.gz` distribution (`Electron 45.6.1`) using the single canonical gameplay codebase, Gaming Mode launch, native Steam Deck controller & audio unlock, supplied Steam library artwork, safe `./install.sh` upgrade & save-preserving `./uninstall.sh`, and documented Steam Deck browser & standalone guides |
| [v0.11.0](docs/RELEASE-v0.11.0.md) | **Four Drift Cars. Zero Good Ideas.** Four playable vehicles (Muscle, Roadster, Street, Sport), Production Garage, distinct engine audio, Sport Power Extended Recovery, vehicle-specific records and reference ghosts, multi-vehicle Circuit Tour with independent saves, and calibrated Gymkhana medals and Getaway pursuits |
| [v0.10.0](https://github.com/libertaine/mini-drifters/releases/tag/v0.10.0) | Reliability release: more dependable Circuit Tour saves, impact and result feedback, paused and reduced-motion presentation, clearer Tour menus, and a supported qualification command |
| [v0.9.0](https://github.com/libertaine/mini-drifters/releases/tag/v0.9.0) | Four new circuits (Runway 27, Redline Mesa, Headland Run, Nightshift Viaduct) for seven in all, a redesigned Tracks sheet, and Circuit Tour: a championship against five rivals with a Joker and a double-points final |
| [v0.8.0](https://github.com/libertaine/mini-drifters/releases/tag/v0.8.0) | Getaway Driver, dusk city/pursuit overhaul & Busted announcer voice, Tracks/Practice Pad/Gymkhana visual & audio polish, Umami analytics, tutorial steering hint, and risk-based CI |
| [v0.7.0](https://github.com/libertaine/mini-drifters/releases/tag/v0.7.0) | Gymkhana medals, saved reference ghosts, Getaway: Get the Footage, and Tracks, Gymkhana and Getaway menus |
| [v0.6.0](https://github.com/libertaine/mini-drifters/releases/tag/v0.6.0) | Functional environments: solid scenery on all three circuits |
| [v0.5.0](https://github.com/libertaine/mini-drifters/releases/tag/v0.5.0) | Dockyard, Slalom Sprint and Power wheelspin feedback |
| [v0.4.0](https://github.com/libertaine/mini-drifters/releases/tag/v0.4.0) | Gymkhana: Precision 180, Linked Drift and One Drift |
| [v0.3.0](https://github.com/libertaine/mini-drifters/releases/tag/v0.3.0) | Classic and Power handling, the practice pad and slower slides paying less |
| [v0.2.0](https://github.com/libertaine/mini-drifters/releases/tag/v0.2.0) | Switchback, controller support and local personal bests |
| [v0.1.0](https://github.com/libertaine/mini-drifters/releases/tag/v0.1.0) | First release: handbrake drifting, combos and the Original circuit |

Full notes for published versions are on the [Releases page](https://github.com/libertaine/mini-drifters/releases), and a summary is kept in [CHANGELOG.md](CHANGELOG.md). [The roadmap](docs/ROADMAP.md) lists what each version contained and deferred backlog items.

## Documentation

| Document | About |
|---|---|
| [CHANGELOG](CHANGELOG.md) | Concise version-by-version changelog |
| [STEAM_DECK](docs/STEAM_DECK.md) | Steam Deck & Linux guide: standalone installation, Steam library artwork, upgrades, removal, browser edition setup and troubleshooting |
| [PACKAGING](docs/PACKAGING.md) | Standalone Linux x64 architecture, build process, CI safeguards, Electron security & maintenance policy |
| [DEVELOPMENT](docs/DEVELOPMENT.md) | Running, testing, project layout, the vehicle models and tuning |
| [CI-TESTING](docs/CI-TESTING.md) | Which tests a pull request runs, the three tiers, and `npm run test:qualify` |
| [SWITCHBACK](docs/SWITCHBACK.md), [DOCKYARD](docs/DOCKYARD.md) | The second and third circuits |
| [v0.9.0 circuits](docs/CIRCUITS-v0.9.0.md) | Runway 27, Redline Mesa, Headland Run and Nightshift Viaduct, and the seven-circuit Tracks sheet |
| [CIRCUIT-TOUR](docs/CIRCUIT-TOUR.md) | Circuit Tour: rules, the Joker, restarts, per-vehicle storage and calibration |
| [GYMKHANA](docs/GYMKHANA.md) | Challenge rules, per-vehicle medals, records and known limitations |
| [WHEELSPIN](docs/WHEELSPIN.md) | Power's smoke, rubber and engine feedback |
| [RECORDS](docs/RECORDS.md) | Personal bests: qualification, Muscle & non-Muscle storage schemas |
| [GHOST](docs/GHOST.md) | Circuit ghost choices, silhouettes, playback and per-vehicle storage |
| [GETAWAY](docs/GETAWAY.md) | Get the Footage rules, pursuit calibration and Showmanship medals |
| [GETAWAY-DRIVER](docs/GETAWAY-DRIVER.md) | Getaway Driver: attention, police, losing them, outcomes and completion counts |
| [CONTROLLERS](docs/CONTROLLERS.md) | Controller mapping, input policy and physical testing |
| [GAMEPLAY-AUDIO](docs/GAMEPLAY-AUDIO.md), [AUDIO-LAB](docs/AUDIO-LAB.md) | Multi-vehicle engine audio, tire foley, and the development listening bench |
| [RADIO](docs/RADIO.md) | The radio and its provisional music |
| [ANALYTICS](docs/ANALYTICS.md) | What the published game counts, the event contract, and how to opt out |
| [ROADMAP](docs/ROADMAP.md) | Version milestones, known limitations, deferred backlog and future candidates |
| [v0.12.0 release notes](docs/RELEASE-v0.12.0.md) | Standalone Linux x64 & Steam Deck edition, Steam library artwork, install/upgrade/removal, security and known limits |
| [v0.11.0 release notes](docs/RELEASE-v0.11.0.md) | Four Drift Cars: vehicles, Garage, Circuit Tour, calibrated medals/pursuits, compatibility and known limits |
| [v0.10.0 release notes](docs/RELEASE-v0.10.0.md) | Reliability and cleanup: Tour saves, feedback timing, presentation fixes, compatibility, qualification and known limits |
| [v0.9.0 release notes](docs/RELEASE-v0.9.0.md) | Seven circuits, the Tracks redesign and Circuit Tour: compatibility, qualification and known limits |
| [v0.8.0 release notes](docs/RELEASE-v0.8.0.md) | Getaway Driver, visual/audio polish across cities, circuits, Practice Pad & Gymkhana, analytics, compatibility and known limits |
| [v0.7.0 release notes](docs/RELEASE-v0.7.0.md) | Medals, reference ghosts, Getaway and menus: compatibility and known limits |
| [v0.6.0 release notes](docs/RELEASE-v0.6.0.md) | Functional environments, compatibility and known limits |
| [R3-REVIEW](docs/R3-REVIEW.md) | The v0.5.0 scenery review and qualification record |

## Known limitations

- **Desktop browsers & Linux x64 standalone:** The browser edition targets desktop Chromium and Firefox (tested at 1024×600 through 1920×1080) with a keyboard or standard-mapped controller. The standalone offline edition's primary supported platform is Steam Deck (SteamOS 3.x); other Linux x64 desktops depend on their security policy and runtime libraries, and no Windows or macOS standalone binaries are published. There are no touch controls.
- **Ubuntu 24.04 and later (standalone):** Ubuntu's AppArmor policy may restrict the unprivileged user namespaces that Electron's sandbox needs. Where it does, the standalone app refuses to start (exit code `133`) rather than run without its sandbox; this happened on the project owner's stock Ubuntu 26.04.1 laptop. Use the browser edition on those computers. Don't pass `--no-sandbox`, and weakening system-wide security settings is not recommended. See [Steam Deck & Linux troubleshooting](docs/STEAM_DECK.md#10-troubleshooting-standalone).
- **Steam library artwork & manual updates (standalone):** Steam does not automatically import `.desktop` icons or library covers for Non-Steam games; assign the supplied artwork in `artwork/` once in Desktop Mode (preserved across `./install.sh` upgrades). There is no background auto-updater.
- **Local-only browser storage & concurrency:** Vehicle choice, records, ghosts and Circuit Tours stay in this browser's `localStorage` with no sync and no in-game reset. `localStorage` lacks cross-process atomic compare-and-swap, so simultaneous same-millisecond writes to the same key remain a browser platform limitation (sequential multi-tab conflicts and stale snapshots are guarded).
- **Shared non-Muscle record keys:** Roadster, Street and Sport share storage keys for circuit records, Gymkhana, Getaway Showmanship and Getaway Driver counts (isolated from Muscle; Circuit Tour and reference ghosts use separate per-vehicle keys).
- **Worst-case reference ghost quota:** Filling all 56 vehicle × circuit × handling ghost slots with maximum-length (5-minute) laps can exceed a typical 5 MiB browser quota; quota exhaustion fails safely without evicting or corrupting other records.
- **Roadster One Drift Classic scripted weave:** In Roadster · One Drift · Classic, a scripted straight-line weave scores `486` against the `475` Gold threshold (all 15 other Gymkhana drift slots keep scripted exploits at Silver or below). Accepted for local-only v0.11.0 and deferred for review before any competitive leaderboards.
- **Circuit Tour details:** Rivals are posted scores, not cars on the track. Non-Muscle rival targets (`VEHICLE_PAR`) were calibrated with vehicle-adapted scripted drivers (see [CIRCUIT-TOUR](docs/CIRCUIT-TOUR.md#calibration)). Tour bests (`tour-1`) do not tag calibration revisions yet, and Tour history is saved but not yet displayed in-game.
- **Dockyard chicane shortcut:** Dockyard's shortcut across the concrete remains an accepted known limitation (~1.6–1.8 seconds faster in scripted runs). Its regression test stays explicitly `TODO`.
- **Surface & physics simplifications:** Grass affects the whole car at once based on its centre (no two-wheels-off behaviour). Dockyard's loading markings and corner boards are decorative; Switchback's gravel shoulders and bare earth retain grass-surface behavior.
- **Scoring nuances:** Fishtailing down a straight still scores (it costs speed, though it isn't prevented). Drifting is slower than grip driving in scripted runs, so points and lap time pull in different directions. Scoring was tuned for Classic and uses the same rules in Power, so modes and vehicles keep separate records.
- **Driving lesson:** Try It teaches Classic handling in Muscle only; your Garage car and handling preference remain untouched.
- **Track choice:** The track choice isn't saved between visits.
- **Physical controller coverage:** Owner review covered physical controller driving and drifting; not every hardware disconnect/reconnect scenario was physically verified.

## Privacy

The published browser edition counts visits, runs started and completed, valid laps and active play time with cookie-free [Umami](https://umami.is/) analytics. No scores, times, inputs, records, ghosts or identifiers are sent, and nothing is stored in your browser for it. Local play, automated tests, and the offline standalone Linux edition are never counted (analytics is inactive and external network traffic is firewalled in the standalone app), and Do Not Track is respected. To opt out on the web, add `?analytics=off` to the address: [libertaine.github.io/mini-drifters/?analytics=off](https://libertaine.github.io/mini-drifters/?analytics=off). The details are in [ANALYTICS](docs/ANALYTICS.md).

## License

The code is [MIT](LICENSE). The audio assets aren't all MIT: see [LICENSE-AUDIO.md](LICENSE-AUDIO.md).
In particular, the Mustang engine recordings are owned by the project owner, distributed
with Mini Drifters by permission, and not licensed for other uses. The tyre sound (and the
development lab's unused engine samples) are third-party CC0 recordings. The offline Busted
announcer voice (`audio-lab/assets/busted-voice.wav`) was generated locally with Kokoro-82M
under the Apache License 2.0 (see [`audio-lab/assets/ATTRIBUTION.md`](audio-lab/assets/ATTRIBUTION.md)).
The Roadster, Street and Sport engine voices and the provisional radio music are synthesized
locally in code and covered by the repository's MIT License. The standalone Linux x64 edition
bundles Electron (`MIT`) and Chromium/Node open-source components; see [`desktop/THIRD-PARTY-LICENSES.md`](desktop/THIRD-PARTY-LICENSES.md) for the complete runtime and asset license inventory.
