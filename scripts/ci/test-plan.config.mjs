// What CI runs for a change, written out by hand. See docs/CI-TESTING.md.
//
// The selector (select-tests.mjs) only reads this file: every decision it makes comes from a
// rule here, and anything no rule covers gets the full regression. Keep it explicit. A rule
// that is too broad costs minutes; a rule that is too narrow lets a regression through, so
// when in doubt, put the path in a tier 3 rule.

// Every browser suite, by its npm script. `group` is the parallel CI job it runs in, and
// `seconds` is what it took on GitHub's hosted ubuntu-latest runners in production v0.9.0
// run 45535149476 (commit 04851843), used only to keep the parallel CI groups balanced.
// `isolated: true` marks timing- or real-time-audio-sensitive suites that local qualification
// (`npm run test:qualify`) executes strictly one at a time (concurrency = 1) by default.
// A suite that package.json defines but this list doesn't still runs in a full regression
// (in an "unassigned" group), and a unit test fails until it is added here.
export const SUITES = Object.freeze({
  'test:browser': { file: 'test/browser-check.mjs', group: 'menus-input', seconds: 32, about: 'The game served as on Pages, driven with real keys (the smoke test)' },
  'test:audio:browser': { file: 'test/audio-lab-browser.mjs', group: 'audio-lessons', seconds: 13, about: 'The development audio lab' },
  'test:coyote:browser': { file: 'test/coyote-browser.mjs', group: 'audio-lessons', seconds: 14, about: 'The Coyote voice in the audio lab' },
  'test:gameplay-audio:browser': { file: 'test/gameplay-audio-browser.mjs', group: 'audio-lessons', seconds: 125, isolated: true, about: 'Gameplay audio on the published files, and the fallback' },
  'test:ghost:browser': { file: 'test/ghost-browser.mjs', group: 'circuits', seconds: 53, about: 'The previous-lap ghost' },
  'test:reference-ghost:browser': { file: 'test/reference-ghost-browser.mjs', group: 'circuits', seconds: 53, about: 'The saved reference ghost, its storage and Options' },
  'test:radio:browser': { file: 'test/radio-browser.mjs', group: 'audio-lessons', seconds: 56, isolated: true, about: 'The radio' },
  'test:menus:browser': { file: 'test/menus-browser.mjs', group: 'menus-input', seconds: 23, about: 'The title screen and menus' },
  'test:tutorial:browser': { file: 'test/tutorial-browser.mjs', group: 'audio-lessons', seconds: 168, isolated: true, about: 'The driving lesson and Return to Title' },
  'test:tracks:browser': { file: 'test/tracks-browser.mjs', group: 'circuits', seconds: 216, about: 'Track choice and Switchback' },
  'test:scoring:browser': { file: 'test/scoring-browser.mjs', group: 'circuits', seconds: 5, about: 'Voided-lap warnings and results' },
  'test:controller:browser': { file: 'test/controller-browser.mjs', group: 'menus-input', seconds: 53, about: 'Mocked controllers' },
  'test:records:browser': { file: 'test/records-browser.mjs', group: 'circuits', seconds: 199, about: 'Local personal records' },
  'test:handling:browser': { file: 'test/handling-browser.mjs', group: 'menus-input', seconds: 326, about: 'Handling modes and the practice pad' },
  'test:gymkhana:browser': { file: 'test/gymkhana-browser.mjs', group: 'gymkhana-getaway', seconds: 68, about: 'Gymkhana challenges and their records' },
  'test:medals:browser': { file: 'test/medals-browser.mjs', group: 'gymkhana-getaway', seconds: 30, about: 'Gymkhana medals' },
  'test:categories:browser': { file: 'test/categories-browser.mjs', group: 'gymkhana-getaway', seconds: 43, about: 'Gameplay categories' },
  'test:getaway:browser': { file: 'test/getaway-urban-browser.mjs', group: 'gymkhana-getaway', seconds: 83, about: 'The Getaway mission' },
  'test:showmanship:browser': { file: 'test/getaway-showmanship-browser.mjs', group: 'gymkhana-getaway', seconds: 154, isolated: true, about: 'Getaway Showmanship and impact audio' },
  'test:getaway-records:browser': { file: 'test/getaway-records-browser.mjs', group: 'gymkhana-getaway', seconds: 245, about: 'Getaway personal bests, reloads and storage failures' },
  // Moved from `gymkhana-getaway` to `menus-input` using run 45535149476 measurements so the
  // four parallel CI jobs stay balanced (max/min drops from 1.47x to 1.16x; critical path -107 s).
  'test:dockyard-slalom:browser': { file: 'test/dockyard-slalom-browser.mjs', group: 'menus-input', seconds: 136, about: 'Dockyard and Slalom Sprint' },
  'test:wheelspin:browser': { file: 'test/wheelspin-browser.mjs', group: 'audio-lessons', seconds: 67, isolated: true, about: 'Wheelspin smoke, rubber and engine note' },
  'test:environment:browser': { file: 'test/environment-browser.mjs', group: 'circuits', seconds: 13, about: 'Functional environments and collision messages' },
  'test:analytics:browser': { file: 'test/analytics-browser.mjs', group: 'menus-input', seconds: 82, about: 'Analytics gate, events and disclosure' },
  // v0.8.0 R1. Placed in `audio-lessons` to keep parallel CI balanced.
  'test:getaway-driver:browser': { file: 'test/getaway-driver-browser.mjs', group: 'audio-lessons', seconds: 97, about: 'Getaway Driver: the sheet, outcomes, completion counts and storage' },
  // v0.8.0 R2 polish + v0.10.0 R2B collision lifecycle checks. 18 s is the v0.9.0 hosted
  // run 45535149476 baseline (pre-R2B); refresh from the next hosted v0.10.0 CI run.
  'test:r2-polish:browser': { file: 'test/r2-polish-browser.mjs', group: 'circuits', seconds: 18, isolated: true, about: 'v0.8.0 R2 presentation, HUD polish, procedural SFX/siren lifecycle, collision lifecycle and reduced motion' },
  // v0.9.0 R1 four-circuit production integration checks, placed in `circuits`.
  'test:circuits-r1:browser': { file: 'test/circuits-r1-browser.mjs', group: 'circuits', seconds: 65, about: 'v0.9.0 R1 seven-circuit Tracks UI, four new circuits gameplay, records, reference ghosts and layouts' },
  // v0.9.0 Circuit Tour, measured at 24 s in hosted run 45535149476 (pre-R2A persistence additions).
  'test:tour:browser': { file: 'test/tour-browser.mjs', group: 'audio-lessons', seconds: 24, about: 'v0.9.0 Circuit Tour: title button, sheets, the Joker, rounds, restarts, resume, rematch, records and storage' },
  // v0.11.0 R2B four-vehicle integration, S2 scoping, multi-vehicle rendering/audio and persistence safety.
  // Placed in `audio-lessons` to keep the four parallel CI jobs balanced.
  'test:vehicles-r2b:browser': { file: 'test/vehicles-r2b-browser.mjs', group: 'audio-lessons', seconds: 45, about: 'v0.11.0 R2B four-vehicle production integration, S2 policy scoping, rendering, audio, controller and persistence safety' },
  // v0.11.0 R2C production Garage vehicle selector, persistent preference, title refresh and cross-input navigation.
  // Placed in `gymkhana-getaway` to keep the four parallel CI jobs balanced.
  'test:garage-r2c:browser': { file: 'test/garage-r2c-browser.mjs', group: 'gymkhana-getaway', seconds: 35, about: 'v0.11.0 R2C production Garage UI, vehicle previews, persistence, keyboard/mouse/controller navigation and title refresh' },
  // v0.11.0 R3 vehicle-partitioned persistence, legacy v0.10.0 preservation, ghost silhouettes, multi-tab and failure injection.
  // Placed in `audio-lessons` to keep the four parallel CI jobs balanced.
  'test:persistence-r3:browser': { file: 'test/persistence-r3-browser.mjs', group: 'audio-lessons', seconds: 40, about: 'v0.11.0 R3 vehicle-partitioned records, reference ghosts, legacy preservation, multi-tab and storage failures' },
  // v0.11.0 R3A end-to-end vehicle identity regression across all 8 vehicle/handling combos, restricted modes, keyboard and controller.
  // Placed in `circuits` to keep the four parallel CI jobs balanced.
  'test:vehicle-identity-r3a:browser': { file: 'test/vehicle-identity-r3a-browser.mjs', group: 'circuits', seconds: 60, about: 'v0.11.0 R3A end-to-end vehicle identity across all 8 vehicle/handling combos, restricted modes, keyboard and controller' },
  // v0.11.0 R4 multi-vehicle Circuit Tour, downgrade-safe Tour namespaces, calibrated Gymkhana/Getaway medals, and expanded ghost silhouettes.
  // Placed in `menus-input` to keep the four parallel CI jobs balanced.
  'test:gameplay-r4:browser': { file: 'test/gameplay-r4-browser.mjs', group: 'menus-input', seconds: 55, about: 'v0.11.0 R4 multi-vehicle Circuit Tour, calibrated Gymkhana/Getaway medals, controller flow and expanded ghost silhouettes' },
  // v0.13.0 CTRL-R2 presentation settings. Not yet measured on hosted runners: `seconds` is a local
  // Windows estimate, and the suite sits in `audio-lessons`, the lightest of the four jobs.
  'test:ctrl-r2:browser': { file: 'test/ctrl-r2-browser.mjs', group: 'audio-lessons', seconds: 90, about: 'v0.13.0 CTRL-R2 gameplay camera, presentation profile and controller presentation: defaults, Options, persistence, modality, simulation parity and fit' },
});

// The parallel jobs, in the order they are listed in the run. Hosted run 45535149476 totals (s):
// circuits 622, menus-input 652 (516 + 136 dockyard-slalom), gymkhana-getaway 623 (759 - 136),
// audio-lessons 564.
export const GROUPS = Object.freeze(['circuits', 'menus-input', 'gymkhana-getaway', 'audio-lessons']);

// Run in every tier 2 change, and in tier 1 when a published file changes: the whole game
// loads, every module imports, a run is driven with real keys, and no request leaves the page.
export const SMOKE = 'test:browser';

// What GitHub Pages publishes (the copy lines of the deploy job, checked by a unit test).
export const DEPLOYED = Object.freeze([
  'index.html', 'style.css', 'src/**', 'radio/**',
  'audio-lab/assets/tire-foley.mp3', 'audio-lab/assets/busted-voice.wav', 'audio-lab/assets/ATTRIBUTION.md', 'audio-lab/assets/coyote-local/idle.wav',
  'audio-lab/assets/coyote-local/mid.wav', 'audio-lab/assets/coyote-local/load.wav', 'audio-lab/assets/coyote-local/high.wav',
]);

// Suites whose checks involve the sound engine's state (gameplay audio, radio, the sound
// toggle, or audio() snapshots), for changes to the engine itself.
const AUDIO_SUITES = ['test:gameplay-audio:browser', 'test:radio:browser', 'test:wheelspin:browser', 'test:showmanship:browser',
  'test:tutorial:browser', 'test:menus:browser', 'test:controller:browser', 'test:tracks:browser', 'test:handling:browser',
  'test:reference-ghost:browser', 'test:r2-polish:browser', 'test:vehicles-r2b:browser', 'test:garage-r2c:browser',
  'test:vehicle-identity-r3a:browser', 'test:gameplay-r4:browser'];
// Suites that drive a mocked Gamepad (navigator.getGamepads).
const CONTROLLER_SUITES = ['test:controller:browser', 'test:categories:browser', 'test:dockyard-slalom:browser', 'test:getaway:browser',
  'test:gymkhana:browser', 'test:handling:browser', 'test:medals:browser', 'test:records:browser', 'test:reference-ghost:browser',
  'test:getaway-driver:browser', 'test:circuits-r1:browser', 'test:tour:browser', 'test:vehicles-r2b:browser', 'test:garage-r2c:browser',
  'test:vehicle-identity-r3a:browser', 'test:gameplay-r4:browser', 'test:ctrl-r2:browser'];
// Everything that opens the Gymkhana or Getaway sheets, HUD or results.
const CHALLENGE_SUITES = ['test:gymkhana:browser', 'test:medals:browser', 'test:categories:browser', 'test:getaway:browser',
  'test:showmanship:browser', 'test:getaway-records:browser', 'test:dockyard-slalom:browser', 'test:getaway-driver:browser',
  'test:r2-polish:browser', 'test:gameplay-r4:browser'];
const GETAWAY_SUITES = ['test:getaway:browser', 'test:showmanship:browser', 'test:getaway-records:browser', 'test:categories:browser',
  'test:getaway-driver:browser', 'test:r2-polish:browser', 'test:gameplay-r4:browser'];

// Path rules. `paths` are globs: `*` stays within a folder, `**` crosses folders. A file can
// match several rules: the highest tier wins and the suites add up. A changed file no rule
// matches is unknown, and unknown means tier 3. Browser test files get a rule of their own
// from SUITES (a change to one runs that suite), so they are not listed here.
//
// Tier 1: nothing that runs in the browser changes. The unit suite (which includes the
//   publishing checks) always runs; the smoke suite runs too if a published file changed.
// Tier 2: one well-bounded area. Unit suite + smoke suite + the area's suites.
// Tier 3: everything.
export const RULES = Object.freeze([
  // --- Tier 3: the simulation, rules, persistence, shared glue and the CI itself -------------
  { id: 'ci', tier: 3, paths: ['.github/**', 'scripts/ci/**'], why: 'The CI workflow or the test selection itself changed' },
  { id: 'package', tier: 3, paths: ['package.json', 'package-lock.json', '.gitattributes'], why: 'Scripts, versions or checkout settings shared by every test' },
  { id: 'test-shared', tier: 3, paths: ['test/support/**', 'test/fixtures/**'], why: 'Drivers, baselines and fixtures shared by many suites' },
  { id: 'page', tier: 3, paths: ['index.html', 'style.css'], why: 'The page and stylesheet every screen and every layout check depends on' },
  { id: 'glue', tier: 3, paths: ['src/main.js', 'src/render.js', 'src/vehicle-render.js'], why: 'Browser glue and drawing for every mode: too broad to bound by file' },
  { id: 'simulation', tier: 3, why: 'Driving physics, vehicle registry, spinout policy, handling, tuning, session lifecycle, input commands or scoring',
    paths: ['src/physics.js', 'src/tuning.js', 'src/handling.js', 'src/game.js', 'src/controls.js', 'src/scoring.js', 'src/laps.js',
      'src/vehicles.js', 'src/vehicle-physics.js', 'src/spinout-policy.js', 'src/session-config.js'] },
  { id: 'circuits', tier: 3, why: 'Circuit, pad or scenery geometry, which the simulation collides with',
    paths: ['src/track.js', 'src/practice-pad.js', 'src/obstacles.js', 'src/scenery.js', 'src/scenery-original.js', 'src/scenery-switchback.js',
      'src/scenery-helpers.js', 'src/scenery-runway.js', 'src/scenery-mesa.js', 'src/scenery-headland.js', 'src/scenery-nightshift.js', 'src/dockyard-scenery.js'] },
  // `src/getaway-driver-ui.js` stays explicitly Tier 3 (rather than a wildcard) because it
  // mutates shared `#bust` and `#gymkhana-results` DOM nodes; `src/getaway-driver-records.js`
  // is classified solely under `persistence` below.
  { id: 'challenges', tier: 3, why: 'Gymkhana and Getaway rules, missions, police, city, shared Driver HUD and medals',
    paths: ['src/gymkhana.js', 'src/getaway-urban.js', 'src/getaway-city.js', 'src/getaway-nav.js', 'src/getaway-pursuer.js', 'src/getaway-missions.js',
      'src/getaway-driver.js', 'src/getaway-driver-ui.js', 'src/medals.js'] },
  { id: 'persistence', tier: 3, why: 'Saved records, ghosts or preferences, and their storage formats',
    paths: ['src/records.js', 'src/gymkhana-records.js', 'src/getaway-records.js', 'src/getaway-driver-records.js', 'src/ghost.js', 'src/ghost-store.js', 'src/reference-ghost.js',
      'src/ghost-preferences.js', 'src/handling-preferences.js', 'src/vehicle-preferences.js', 'src/audio-preferences.js',
      'src/presentation-preferences.js', 'src/controller-guidance.js'] },
  { id: 'radio-catalogue', tier: 3, paths: ['src/radio-stations.js'], why: 'The radio file list, which most browser suites serve files from' },
  { id: 'tour', tier: 3, paths: ['src/tour.js', 'src/tour-store.js'], why: 'Circuit Tour: what a round is worth, the Joker, and its saved Tours' },
  // v0.13.0 CTRL-R2: the gameplay camera frames every mode, and the controller presentation adds
  // a prompt footer, focus treatment and modal dialogs to every screen and layout check.
  { id: 'presentation', tier: 3, why: 'Gameplay camera, presentation profile, input modality and the controller presentation shown on every screen',
    paths: ['src/camera.js', 'src/presentation.js', 'src/presentation-profile.js', 'src/presentation-options-ui.js',
      'src/input-modality.js', 'src/controller-prompts.js', 'src/controller-ui.js'] },

  // --- Tier 2: bounded areas -------------------------------------------------------------------
  { id: 'tutorial', tier: 2, paths: ['src/tutorial.js'], suites: ['test:tutorial:browser'], why: 'The driving lesson: only main.js reads it, only while a lesson runs' },
  { id: 'analytics', tier: 2, paths: ['src/analytics.js', 'src/analytics-tracker.js'], suites: ['test:analytics:browser'], why: 'The optional analytics observer, which changes nothing in the game' },
  { id: 'radio', tier: 2, paths: ['src/radio.js', 'radio/*/**'], suites: ['test:radio:browser', 'test:gameplay-audio:browser'], why: 'Radio playback and its music files' },
  { id: 'audio-voices', tier: 2, why: 'Engine, tyre and impact voices inside the sound engine',
    paths: ['src/audio-voices.js', 'src/audio-telemetry.js', 'src/vehicle-audio.js', 'src/coyote.js', 'src/coyote-model.js', 'src/getaway-sfx.js'],
    suites: ['test:gameplay-audio:browser', 'test:wheelspin:browser', 'test:showmanship:browser', 'test:radio:browser', 'test:r2-polish:browser', 'test:vehicles-r2b:browser', 'test:vehicle-identity-r3a:browser', 'test:gameplay-r4:browser'] },
  { id: 'audio-engine', tier: 2, paths: ['src/audio.js'], suites: AUDIO_SUITES, why: 'The sound engine, which several suites check the state of' },
  { id: 'audio-assets', tier: 2, why: 'Published engine, tyre and busted voice recordings',
    paths: ['audio-lab/assets/tire-foley.mp3', 'audio-lab/assets/busted-voice.wav', 'audio-lab/assets/coyote-local/**'],
    suites: ['test:gameplay-audio:browser', 'test:coyote:browser', 'test:audio:browser', 'test:wheelspin:browser', 'test:r2-polish:browser', 'test:getaway-driver:browser'] },
  { id: 'audio-lab', tier: 2, why: 'The development audio lab, which is not published',
    paths: ['audio-lab/*.js', 'audio-lab/*.html', 'audio-lab/*.css', 'audio-lab/assets/engine-*.wav'], suites: ['test:audio:browser', 'test:coyote:browser'] },
  { id: 'local-server', tier: 2, paths: ['server.mjs'], suites: ['test:audio:browser', 'test:coyote:browser', 'test:gameplay-audio:browser', 'test:vehicles-r2b:browser'], why: 'The local server, which these suites start' },
  { id: 'garage-ui', tier: 2, paths: ['src/garage-ui.js'], suites: ['test:garage-r2c:browser', 'test:vehicles-r2b:browser', 'test:vehicle-identity-r3a:browser', 'test:gameplay-r4:browser'], why: 'Production Garage vehicle selector UI and paddock showcase' },
  { id: 'controller', tier: 2, paths: ['src/controller.js'], suites: CONTROLLER_SUITES, why: 'Gamepad reading, used by the suites that mock a controller' },
  { id: 'tyre-effects', tier: 2, paths: ['src/tyre-effects.js'], suites: ['test:wheelspin:browser'], why: 'Smoke and rubber drawing, measured by the wheelspin suite' },
  { id: 'scenery-draw', tier: 2, paths: ['src/scenery-draw.js'], suites: ['test:environment:browser', 'test:tracks:browser', 'test:dockyard-slalom:browser', 'test:r2-polish:browser', 'test:circuits-r1:browser'], why: 'Drawing of circuit scenery (not its collision shapes)' },
  { id: 'challenge-ui', tier: 2, paths: ['src/gymkhana-ui.js', 'src/gymkhana-draw.js'], suites: [...CHALLENGE_SUITES, 'test:menus:browser', 'test:controller:browser'],
    why: 'The Gymkhana and Getaway sheets, HUD, results and drawing' },
  { id: 'getaway-draw', tier: 2, paths: ['src/getaway-urban-draw.js'], suites: GETAWAY_SUITES, why: 'Drawing of the Getaway city' },
  { id: 'tour-ui', tier: 2, paths: ['src/tour-ui.js'], suites: ['test:tour:browser', 'test:analytics:browser', 'test:vehicle-identity-r3a:browser', 'test:gameplay-r4:browser'], why: 'The Circuit Tour sheets, Joker panel and HUD panel (the analytics suite drives a Tour round)' },

  // --- Tier 1: nothing the browser runs changes --------------------------------------------------
  { id: 'docs', tier: 1, paths: ['README.md', 'CHANGELOG.md', 'docs/**', 'research/**', 'LICENSE', 'LICENSE-AUDIO.md'], why: 'Documentation, changelog, research reports, README media and licences (the publishing checks read some of them)' },
  { id: 'attribution', tier: 1, paths: ['radio/ATTRIBUTION.md', 'audio-lab/assets/ATTRIBUTION.md'], why: 'Published attribution text, checked against the files by the unit suite' },
  { id: 'repo-meta', tier: 1, paths: ['.gitignore', 'Start Game.cmd'], why: 'Repository metadata and the local launcher' },
  { id: 'unit-tests', tier: 1, paths: ['test/*.test.mjs'], why: 'A unit test: the unit suite runs it' },
  { id: 'local-checks', tier: 1, paths: ['test/scenery-browser.mjs', 'test/scenery-r2-browser.mjs', 'test/standalone-electron-qualify.mjs', 'test/standalone-lifecycle.mjs'], why: 'Local comparison and standalone qualification harnesses, never run by hosted browser CI' },
  { id: 'desktop-packaging', tier: 1, paths: ['desktop/**'], why: 'Standalone desktop wrapper, artwork, licenses and Linux packaging (tested by npm test and the standalone packaging workflow; does not modify browser gameplay)' },
  { id: 'asset-tools', tier: 1, paths: ['scripts/coyote-*.mjs', 'scripts/radio-test-tracks.mjs'], why: 'Offline tools that generate committed assets; the assets themselves have their own rules' },
]);
