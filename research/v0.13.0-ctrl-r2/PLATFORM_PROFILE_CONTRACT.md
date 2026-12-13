# Platform Profile Contract

The **presentation profile** chooses which presentation defaults apply when the player has not made a choice: the gameplay camera and the controller presentation. It never affects the simulation, input mappings, saves or timing.

Code: `src/presentation-profile.js` (pure), `src/presentation.js` (coordinator), `desktop/policy.cjs` (`classifyDmiIdentity`, `readDmiIdentity`, `platformHintScript`), and `desktop/main.cjs` (sends the hint).

## Profiles and defaults

| Profile | Gameplay camera | Controller presentation | Keyboard/controller guidance |
| --- | --- | --- | --- |
| Desktop | Dynamic | Native Console | Automatic (input modality) |
| Handheld | Look-Ahead | Native Console | Automatic (input modality) |

The player sees three choices in Options: **Automatic** (default), **Desktop** and **Handheld**.

## Signals and precedence

For each setting (camera, controller presentation), the first matching rule wins:

1. **Saved explicit choice** for that setting, in the `mini-drifters-presentation-v1` record.
2. **Manual profile** (Desktop or Handheld chosen in Options): that profile's default.
3. **Reliably detected profile**: the standalone app's DMI identification of a Steam Deck gives Handheld.
4. **Deterministic fallback**: Desktop.

`resolvePresentation()` reports the source of each value (`saved`, `manual`, `detected` or `fallback`). The Options notes show the same thing in words, for example "Automatic: Steam Deck detected, so Handheld defaults." or "Your choice."

## The only detection signal: standalone DMI identity

| Step | Behaviour |
| --- | --- |
| Read | The standalone main process reads four world-readable files: `/sys/class/dmi/id/{sys_vendor,product_name,board_vendor,board_name}`. It reads them on Linux only, each value capped at 64 characters. A missing or unreadable file reads as an empty string. Nothing else under `/sys` is touched. It needs no privileges, no helper and no network. |
| Classify | A Steam Deck is recognised only when the vendor is `Valve` (system or board vendor), and the product or board is `Jupiter` (LCD) or `Galileo` (OLED). Matching is case-insensitive. Anything else is `unknown`. |
| Send | After each `did-finish-load` of a page whose URL starts with `app://mini-drifters/`, the main process runs one of **two constant scripts**. The script sets a frozen `window.__miniDriftersPlatform = { v: 1, basis: 'dmi', formFactor: 'handheld'|'unknown', device: 'steam-deck'|null }` and dispatches `mini-drifters:platform`. No DMI text is ever placed into the script. |
| Accept | The page reads the hint only when `location.protocol === 'app:'` and `location.host === 'mini-drifters'`. It accepts only the exact shape above (`validatePlatformHint`). Anything else counts as no hint. A browser page, including a hostile one, therefore cannot switch itself to Handheld. The `ctrl-r2-browser` suite checks this. |
| Effect | The hint only changes what **Automatic** means. Saved choices and a manual profile are never overridden. Nothing is written to storage. |

The standalone app's security boundaries are unchanged: no preload, `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`, the same CSP and the same default-deny network policy. The hint uses the main process's existing `executeJavaScript` channel, which already sends the focus and blur notifications.

## Signals deliberately not used

Screen resolution or size (1280×800), window size, Linux, fullscreen, touch support, a connected controller, the user agent, Steam environment variables and Gamepad IDs. Each one misclassifies a common setup: a docked Deck, a desktop with a controller, a small laptop window, Linux desktops, or a Deck browser. None of them is read.

## Cases

| Situation | Automatic resolves to | Notes |
| --- | --- | --- |
| Standalone on Steam Deck (Gaming or Desktop Mode) | **Handheld** (detected) | Look-Ahead + Native Console |
| Standalone on Steam Deck, docked to a TV | **Handheld** (detected) | Docking changes nothing. A docked player can choose Desktop, or individual settings, in Options. |
| Standalone on a Linux desktop or laptop | **Desktop** (`standalone-unknown`) | Dynamic + Native Console |
| Standalone on a non-Valve Linux handheld | **Desktop** (`standalone-unknown`) | Not identified. The player can choose Handheld. |
| Browser on Steam Deck | **Desktop** (fallback) | Browsers get no hint. The game works fully, and the player can choose Handheld. |
| Browser on any desktop, with or without a controller | **Desktop** (fallback) | A controller never changes the profile. |
| DMI unreadable (sandboxed `/sys`) | **Desktop** (`standalone-unknown`) | Deterministic fallback |

## Stability guarantees

- **Docking and display changes:** the profile never reads the display, so docking, resolution changes and window resizing change nothing.
- **Controller connect or disconnect:** the profile does not change. The input modality changes only on deliberate input (see [CONTROLLER_INTEGRATION.md](CONTROLLER_INTEGRATION.md)).
- **Redetection:** the hint is re-sent on each page load and re-resolved. Saved choices are untouched, and resolved defaults are never written back.
- **Reload and restart:** the same inputs give the same result. The hint is constant for a given machine.

## Limitations

- Only Steam Deck LCD (`Jupiter`) and OLED (`Galileo`) are identified. Future Valve boards need their names added.
- A docked Deck still gets the Handheld defaults under Automatic. This is deliberate: docking must not change preferences. The Desktop profile is one choice away.
- Browser play can never be detected as handheld. That is the price of not guessing from screen or user agent.
- The DMI classifier is covered by unit tests with fixtures (`test/ctrl-r2.test.mjs`). It has **not** been run on physical Steam Deck hardware in CTRL-R2. That check is focus item 1 in [OWNER_EVALUATION.md](OWNER_EVALUATION.md).
