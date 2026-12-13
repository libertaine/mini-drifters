# Controller Presentation Integration

## Choices

| Player name | Id | Research | Status | What it changes |
| --- | --- | --- | --- | --- |
| Minimalist | `minimalist` | A (3/5) | Kept | Compact in-place prompts, a light focus ring, a two-line start-line reminder for the first runs (until banking is learned), and a compact footer chip |
| **Native Console** | `native-console` | B (5/5) | **Default, every profile** | A full-width prompt bar, bold console focus, a quick-control card on the start line, HUD quick chips with a controller, a confirm dialog before retiring a Tour, and larger handheld typography |
| Adaptive Arcade | `adaptive-arcade` | C (5/5) | Kept | Live prompts, a risk-versus-bank label, a live stick diagram in the reference, and coaching that recedes as the eight skills are learned |
| (Legacy) | `legacy` | Baseline (2/5) | **Retired as a choice** | The v0.12.0 controller look. Every keyboard, mouse and controller control remains; only the presentation is retired. |

**Why Minimalist stays:** it adds no logic of its own. It is one row in each style table (`controller-prompts.js`, `controller-guidance.js`) and a CSS block, served by exactly the same footer, guidance and reference code as B and C. The "disproportionately complex" stop condition therefore did not apply.

## Shared infrastructure (no duplicated input or menu logic)

| Concern | One implementation | Notes |
| --- | --- | --- |
| Driving input | `controller.js`, the arbiter, `CODE_TO_KEY` | **Unchanged** (byte-identical to `5680bba`). Styles never touch mappings. |
| Which device is active (modality) | `input-modality.js` `InputDeviceTracker` | Reads the same `navigator.getGamepads()` snapshot as `controller.js`, once per frame, for labels only. It feeds no driving input. |
| Menu navigation | Existing `controllerMenu()` / `menuControls()` | The left stick (0.62 engage / 0.35 release, 420/175 ms repeat) is merged into the existing D-pad path, not a second navigator. Modal dialogs delegate to `controller-ui.js` first. |
| Prompts, glyphs, footer, reference, confirm, toasts, guidance | `controller-prompts.js`, `controller-ui.js`, `controller-guidance.js` | Each style is data plus CSS on `body[data-controller-style]` |
| Device-aware copy | `refreshDeviceAwareCopy()` | Ghost and radio notes say X/Y with a controller, as in v0.12.0's own device wording |

## Input modality rules (research thresholds, unchanged)

| Event | Switches to | Guard |
| --- | --- | --- |
| Any face button, shoulder or D-pad press | controller | explicit: 110 ms guard |
| Left stick ≥ 0.58 | controller | analog: 350 ms hysteresis |
| Left stick 0.38–0.58 held ≥ 50 ms | controller | analog: 350 ms hysteresis |
| Trigger ≥ 0.25 held ≥ 45 ms | controller | analog: 350 ms hysteresis |
| Intentional key (not modifiers or system keys) | keyboard | explicit: 110 ms guard |
| Pointer down or wheel | mouse | explicit |
| Mouse travel ≥ 28 px within 300 ms | mouse | jitter and trackpad brushes ignored |
| Controller connected, stick drift < 0.38, resting triggers < 0.25, right stick, synthetic or passive polling | **no change** | browser §13, unit modality tests |

A single monotonic clock (`modalityNow`) drives every tracker call, so hysteresis behaves the same for keys, pointer and pads. The research used two clocks, which could misorder events under mocked or throttled frames.

A change of device only rewords what is on screen. It reads no storage: the Tour menu is reworded from what it last showed, and the challenge sheet skips its record refresh. The research re-rendered the Tour menu through its storage path, which could settle a Tour removed in another tab before the player acted (finding R2-17). `ctrl-r2-browser` §18 counts zero storage reads across device changes.

## Behaviour changes from v0.12.0 (all from the accepted treatment B, the new default)

| Change | Applies to | Source |
| --- | --- | --- |
| A prompt bar (footer) on menus and sheets shows the active device's keys or buttons | all devices | Research B |
| The start-line quick-control card replaces the v0.12.0 "Press ↑/RT to go" line while it shows | all devices | Research B (the research hides `#prompt` in the same cases) |
| HUD quick chips (X Ghost · Y Radio · ≡ Pause) while driving with a controller | controller | Research B |
| Pause gains a **Controls** button that opens the controls and scoring reference | all | Research A/B/C reference, reachable without a research selector |
| Help opens with focus on **Try a lesson** | all | Research A/B/C |
| A sheet that appears by itself (Pause, Results, a Tour sheet) lands a controller on its first action (Resume, Try again, Drive). Keyboard and mouse keep v0.12.0: nothing focused, and Tab starts at the top of the sheet. The research focused the first action for every device, which let Tab leave the Pause sheet (finding R2-16). | controller | Research A/B/C, narrowed |
| Tracks, Tour and Gymkhana pickers start with the vehicle pill as a focus stop | all | Research A/B/C |
| A challenge brief names the controller's buttons as the rest of the UI does: "R2 to go. X retry · ≡ pause" | controller | Research A/B/C |
| Retire Tour asks for confirmation, with focus on **Keep Tour** (Minimalist retires at once, as v0.12.0 did) | all | Research B/C |
| Options moves **one stop per radio group** with a controller; Left and Right change the choice | controller | Research A/B/C |
| Vehicle pills on the title are focus stops, and Enter or Space opens the Garage | all | Research A/B/C |
| "Press R2 to go" wording replaces "Press RT to go" where the line still shows with a controller | controller | Research A/B/C (Steam Deck labels) |
| A disconnect or reconnect toast ("Controller disconnected. Keyboard & mouse ready.") | controller | Research A/B/C |

Every existing test assertion that these changes touched is listed, with its reason, in the test ledger in [QUALIFICATION.md](QUALIFICATION.md). No assertion was weakened: each one now checks the new, intended state.

## What controller styles never do

- Change any mapping, dead zone or binding. The browser suite (§14) drives A, RT throttle (0.5 → 0.5) and stick steer identically under all three styles.
- Inject input: no synthetic key or gamepad events.
- Remap buttons, vibrate, or show a research selector, a View/F2 toggle, or onboarding reset.
- Write to storage, apart from the bounded guidance record (see [PREFERENCE_PERSISTENCE.md](PREFERENCE_PERSISTENCE.md)).

## Truthful prompts

`resolveScreenActions()` lists only inputs `main.js` handles on that screen, in that mode, for that device. The unit test "prompt inventory only advertises inputs the game handles" walks every screen × device × style and checks each glyph exists and each action is real. The research's title-screen Exit prompt was removed, because Exit belongs to CTRL-R3.
