// The evaluation distribution reuses the production launcher and its transactional
// installer. Only the profile metadata, fixed paths and evaluation guardrails differ.
export const EVALUATION_PROFILE = Object.freeze({
  id: 'mini-drifters-ctrl-r2',
  name: 'Mini Drifters CTRL-R2 Evaluation',
  version: 'v0.13.0-ctrl-r3',
  installLeaf: 'MiniDrifters-CTRL-R2',
});

export function replaceOnce(text, original, replacement) {
  const first = text.indexOf(original);
  if (first < 0 || text.indexOf(original, first + original.length) >= 0) {
    throw new Error('Evaluation packaging expected exactly one match for ' + original);
  }
  return text.replace(original, () => replacement);
}

export function evaluationManifest() {
  const profile = EVALUATION_PROFILE;
  return {
    ...profile,
    installDirectory: '~/Applications/' + profile.installLeaf,
    userDataDirectory: '~/.config/' + profile.id,
    sessionDataDirectory: '~/.config/' + profile.id + '/session',
    transferDirectory: '~/.config/' + profile.id + '/transfers',
    transferJournal: '~/.config/' + profile.id + '/save-import-journal.json',
    origin: 'app://' + profile.id,
    launcher: profile.id,
    desktopEntry: profile.id + '.desktop',
    transformations: [
      'Canonical game inventory remains byte-identical after the usual packager LF normalization.',
      'policy.cjs embeds the selected evaluation distribution and derives the app origin from its id.',
      'The shared main process uses that identity for runtime paths and displays the build label and source commit.',
      'Application package metadata uses the evaluation name and prerelease version.',
      'The four Linux scripts use evaluation names and fixed install, config and desktop targets. The launcher and runtime reject Linux profile overrides.',
      'The evaluation desktop helper refuses a foreign entry, links and orphan icons. Installer and uninstaller retain production inventory and transaction checks.',
      'Quick-start and artwork instructions use the evaluation identity.',
    ],
  };
}

export function formatEvaluationLinuxScript(name, source) {
  const { id, installLeaf, name: title, version } = EVALUATION_PROFILE;
  let script = source.replace(/\bMiniDrifters\b/g, installLeaf)
    .replace(/\bmini-drifters\b/g, id)
    .replaceAll('Mini Drifters', title);

  const fixedTarget = 'if [ "$TARGET_RAW" != "$LEX_HOME/Applications/' + installLeaf + '" ]; then\n'
    + "  printf 'Error: evaluation operations require the dedicated installation directory.\\n' >&2\n"
    + '  exit 2\nfi\n';
  // Use the same fixed home paths in the runtime, installer and uninstaller. Existing
  // path checks reject symlinks before the transactional scripts touch the target.
  if (name === 'install.sh' || name === 'uninstall.sh') {
    script = replaceOnce(script, 'RAW_XDG_CONFIG_HOME="${XDG_CONFIG_HOME:-$LEX_HOME/.config}"', 'RAW_XDG_CONFIG_HOME="$LEX_HOME/.config"');
    script = replaceOnce(script, 'RAW_XDG_DATA_HOME="${XDG_DATA_HOME:-$LEX_HOME/.local/share}"', 'RAW_XDG_DATA_HOME="$LEX_HOME/.local/share"');
  }
  if (name === 'install.sh') {
    // The installer verifies canonically packaged HTML. Electron adds the evaluation
    // badge at runtime, so the canonical title check still expects the base title.
    script = replaceOnce(script, '<title>' + title + ' v{ver}</title>', '<title>Mini Drifters v{ver}</title>');
    const manifestGuard = 'if manifest.get("evaluation", {}).get("id") != "' + id + '" or manifest.get("evaluation", {}).get("version") != "' + version + '":\n'
      + '    sys.exit(1)\n';
    script = replaceOnce(script, "with open(index_path, 'r', encoding='utf-8') as f:", manifestGuard + "with open(index_path, 'r', encoding='utf-8') as f:");
    script = replaceOnce(script, '# Validate source package integrity BEFORE', fixedTarget + '\n# Validate source package integrity BEFORE');
  } else if (name === 'uninstall.sh') {
    script = replaceOnce(script, 'RAW_XDG_DATA_HOME="$LEX_HOME/.local/share"', fixedTarget + '\nRAW_XDG_DATA_HOME="$LEX_HOME/.local/share"');
    const desktopOwner = 'grep -Fqx "X-MiniDriftersEvaluation=' + id + '" "$DESKTOP_FILE" 2>/dev/null';
    script = replaceOnce(script, "if grep -Fqx ", "if " + desktopOwner + " && grep -Fqx ");
  } else if (name === 'install-desktop-entry.sh') {
    script = replaceOnce(script, 'RAW_XDG_DATA_HOME="${XDG_DATA_HOME:-$HOME/.local/share}"', 'RAW_XDG_DATA_HOME="$HOME/.local/share"');
    const scope = 'LEX_HOME="$(make_abs_lexical_path "${HOME:?HOME is required}")"\n'
      + 'if [ "$APP_DIR" != "$LEX_HOME/Applications/' + installLeaf + '" ]; then\n'
      + "  printf 'Error: evaluation registration requires the dedicated installation directory.\\n' >&2\n"
      + '  exit 2\nfi\n\n';
    script = replaceOnce(script, 'LAUNCHER="$APP_DIR/' + id + '"', scope + 'LAUNCHER="$APP_DIR/' + id + '"');
    const preflight = 'if [ -e "$DESKTOP_FILE" ]; then\n'
      + '  if ! grep -Fqx "X-MiniDriftersEvaluation=' + id + '" "$DESKTOP_FILE" || ! grep -Fqx "Exec=\\"$ESCAPED_EXEC\\"" "$DESKTOP_FILE"; then\n'
      + "    printf 'Error: conflicting evaluation desktop entry.\\n' >&2\n"
      + '    exit 1\n  fi\n'
      + 'elif [ -e "$ICON_256_DEST" ] || [ -e "$ICON_512_DEST" ]; then\n'
      + "  printf 'Error: evaluation icons exist without an owned desktop entry.\\n' >&2\n"
      + '  exit 1\nfi\n\n';
    script = replaceOnce(script, 'ESCAPED_PATH=', preflight + 'ESCAPED_PATH=');
    script = replaceOnce(script, 'Name=' + title + '\n', 'Name=' + title + ' ' + version + '\nX-MiniDriftersEvaluation=' + id + '\n');
  } else {
    script = replaceOnce(script, '--user-data-dir=?*|--log-net-log=?*)\n      set -- "$@" "$_arg"\n      ;;\n    ', '');
    script = replaceOnce(script, 'exec "$BIN"', 'if [ "${HOME:-}" = "" ]; then\n'
      + "  printf 'Error: HOME is required for the evaluation profile.\\n' >&2\n"
      + '  exit 1\nfi\nexec "$BIN"');
  }
  return script;
}

export function evaluationReadme(sourceCommit) {
  const { id, name, version, installLeaf } = EVALUATION_PROFILE;
  return [
    name + ' ' + version,
    'Candidate commit ' + sourceCommit,
    'This build is for CTRL-R3 physical owner acceptance.',
    '',
    'Before extraction, obtain the verified SHA-256 and run sha256sum -c for this exact archive.',
    'After verification extract under Downloads and run ./install.sh inside the extracted directory.',
    'Upgrade with the same procedure using the new evaluation archive and its verified checksum.',
    'Installed launcher ~/Applications/' + installLeaf + '/' + id,
    'Save and settings directory ~/.config/' + id,
    'Add the evaluation launcher as a distinct Non-Steam Game. Leave Proton disabled.',
    'Keep the existing evaluation shortcut and its Gamepad with Joystick Trackpad layout.',
    'Use Exit Game on the title or Pause menu, or close the game through the Steam overlay.',
    '',
    'Run the installed uninstall.sh to remove the app and its desktop entry while retaining saves.',
    'Pass --purge-saves only to erase the evaluation profile. Remove the evaluation shortcut in Steam.',
    'This installer does not edit Steam shortcuts.',
    'For portable saves, place a copied bundle in ~/.config/' + id + '/transfers.',
    'Run the launcher with --import-saves=PATH or --export-saves=PATH inside that transfers folder.',
    'Game, runtime and audio licensing information is in licenses/.',
    '',
  ].join('\n');
}