# Preference Persistence

CTRL-R2 adds two small localStorage records. Both are new production keys. The research key `mini-drifters-ctrl-r0-state-v1` is never read or written, and the `ctrl-r2-browser` suite checks this.

## `mini-drifters-presentation-v1`: the player's presentation choices

```
{"version":1,"profile":"auto"|"desktop"|"handheld","camera":<camera id>|null,"controllerStyle":<style id>|null}
```

- Camera ids: `classic`, `moderate`, `close`, `dynamic`, `look-ahead`. Style ids: `minimalist`, `native-console`, `adaptive-arcade`.
- `null`, and `"auto"` for the profile, mean **no choice**: follow the profile's defaults.

| Rule | Behaviour | Evidence |
| --- | --- | --- |
| No startup writes | Reading never writes. Defaults are never stored as choices, so a player who never opens Options never has the key. | browser §1, §6; unit "preferences read/write" |
| Write on choice only | Each choice in Options writes the whole record once, applies immediately and is reported as `saved`. | browser §4, §5 |
| Explicit choices survive profile changes | Changing the profile changes only the defaults. A saved camera or style stays. | browser §5; unit precedence matrix |
| Restore presentation defaults | Removes the key outright. Nothing else changes: audio, radio, ghost, vehicle, handling, records, ghosts and Tour data are untouched. | browser §7 (every other key compared byte-for-byte) |
| Automatic with no choices | Removes the key (`cleared`). | browser §8 |
| Invalid record (bad JSON, wrong version, unknown ids) | Read as "no choice" (status `invalid`). Left untouched until the player's next choice replaces it. Unknown ids inside a valid record fall back field by field. | browser §15; unit |
| Storage missing or denied | Status `unavailable`. Choices still apply for the visit, and Options says "Not saved: storage is unavailable, so this lasts until the game closes." | browser §15 |
| Storage full (`QuotaExceededError`) or a failing `setItem` | Write returns `unsaved`. The choice applies for the visit with the same Options notice. | unit (failing storage stub) |

## `mini-drifters-guidance-v1`: what controller guidance has already taught

```
{"version":1,"runsStarted":0..4,"totalLostCombos":0..3,"skills":{<8 mastery flags>}}
```

- Every counter stops at the highest value any guidance rule reads: 4 run starts, 3 lost combos and 8 skills. Over a player's whole history the record is written at most about 15 times, then never again.
- It is written only when a value changes. Nothing is written at startup.
- A storage failure only means guidance is shown as if to a new player.
- It holds no scores, times or identifiers.

## What is not affected

- **Existing v0.12.0 saves** (records, ghosts, Tours, sound, radio, handling, vehicle, analytics and every legacy Muscle key) are never read for presentation and never rewritten. 66 of 68 `src/` modules are byte-identical to `5680bba`, including every persistence module (see [RESEARCH_PROVENANCE.md](RESEARCH_PROVENANCE.md)).
- **Standalone save bundles** (`--export-saves` and `--import-saves`) are unchanged. The two new keys are deliberately **not** in `SAVE_KEY_ALLOWLIST`. The v0.12.0 bundle parser rejects any unknown key (`Disallowed save key`), so adding them would make v0.13.0 bundles unreadable by v0.12.0. Trade-off: presentation choices and guidance progress do not travel in a save bundle. They are cheap to set again.
- **Save-preserving uninstall** is unchanged. Both keys live in the same `~/.config/mini-drifters` profile as every other save.

## Survives

| Event | Result |
| --- | --- |
| Restart or reload | Choices restored byte-for-byte, with no write on load (browser §6) |
| Upgrade v0.12.0 → v0.13.0 | No presentation key exists yet, so Automatic applies: Desktop (Dynamic + Native Console), or Handheld (Look-Ahead + Native Console) when the standalone app detects a Steam Deck. All v0.12.0 saves stay as they are. |
| Redetection (each standalone page load) | Changes only what Automatic means. Saved choices and a manual profile win. |
| Controller disconnect or reconnect | No effect on preferences. The input modality changes only on deliberate input. |
| Docking, resolution change, window resize | No effect (no display signal is read) |

## Downgrade (v0.13.0 → v0.12.0)

- v0.12.0 does not know either key and ignores them. It runs with its own camera (identical to **Classic**) and its own controller prompts. Every other save is shared and compatible, because none of them changed format.
- The two keys stay in storage. Upgrading again restores the choices.
- A v0.13.0 save bundle imports into v0.12.0, because it contains no new keys.
