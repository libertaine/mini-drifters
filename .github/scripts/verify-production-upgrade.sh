#!/usr/bin/env bash
# Manual, read-only standalone qualification only. All installations live in a fresh test HOME.
set -euo pipefail
[[ $RUNNER_ENVIRONMENT == github-hosted && $GITHUB_EVENT_NAME == workflow_dispatch && $EUID != 0 ]]
scripts="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
new="${1:?audited candidate}"
root="$(mktemp -d "${2:?verification directory}/upgrade.XXXXXXXX")"
old=mini-drifters-v0.12.0-linux-x64
sha=f559924c37addda2598d4fe6d9c5304f0c6b26e2dd3a845a1b6dfb8292eb3bd3
curl --fail --silent --show-error --location --proto '=https' --max-time 120 \
  "https://github.com/libertaine/mini-drifters/releases/download/v0.12.0/$old.tar.gz" -o "$root/old.tar.gz"
printf '%s  %s\n' "$sha" "$root/old.tar.gz" | sha256sum -c -
echo "Published v0.12.0 SHA-256 $sha"
tar -xzf "$root/old.tar.gz" -C "$root"
export HOME="$root/Runtime Home"
export XDG_CONFIG_HOME="$HOME/.config" XDG_DATA_HOME="$HOME/.local/share" XDG_CACHE_HOME="$HOME/.cache"
dest="$HOME/Applications/MiniDrifters"
profile="$XDG_CONFIG_HOME/mini-drifters"
desktop="$XDG_DATA_HOME/applications/mini-drifters.desktop"
mkdir -p "$HOME" "$root/tools"
mkdir -p "$XDG_DATA_HOME/applications" "$HOME/.steam/steam/userdata/test/config"
for edition in 0 2; do
  name="mini-drifters-ctrl-r$edition"
  app="$HOME/Applications/MiniDrifters-CTRL-R$edition"
  mkdir -p "$XDG_CONFIG_HOME/$name" "$app"
  echo "settings-$name" > "$XDG_CONFIG_HOME/$name/sentinel"
  echo "install-$name" > "$app/sentinel"
  echo "desktop-$name" > "$XDG_DATA_HOME/applications/$name.desktop"
done
shortcut="$HOME/.steam/steam/userdata/test/config/shortcuts.vdf"
echo "$dest/mini-drifters" > "$shortcut"
sha256sum "$shortcut" "$XDG_CONFIG_HOME"/*/sentinel "$HOME"/Applications/*/sentinel \
  "$XDG_DATA_HOME"/applications/mini-drifters-ctrl-*.desktop | tee "$root/sentinels"
verify_install() {
  cmp "$dest/resources/app/install-inventory.sha256" "$1/resources/app/install-inventory.sha256"
  (cd "$dest" && sha256sum --check --status resources/app/install-inventory.sha256)
  grep -F "$dest/mini-drifters" "$desktop"
  test -x "$(cat "$shortcut")"
  sha256sum -c "$root/sentinels"
}
"$root/$old/install.sh"
verify_install "$root/$old"
sha256sum "$desktop" > "$root/registration"
bash "$scripts/verify-hosted-linux-runtime.sh" "$dest" "$root" old
find "$XDG_CONFIG_HOME" -maxdepth 2 -type d
test -d "$profile/Local Storage"
find "$profile" -type f -print0 | sort -z | xargs -0 -r sha256sum > "$root/profile"
test -s "$root/profile"

# Same fault points as the standalone filesystem safety suite, with actual previous-version bytes.
cat > "$root/tools/mv" <<'SH'
#!/bin/sh
case "$1" in
  */.MiniDrifters.staging.*) exit 74 ;;
  */.MiniDrifters.previous.*) if [ "$INTERRUPTED" = yes ]; then exit 75; fi ;;
esac
exec /usr/bin/mv "$@"
SH
chmod +x "$root/tools/mv"
for interrupted in no yes; do
  if PATH="$root/tools:$PATH" INTERRUPTED="$interrupted" "$new/install.sh"; then
    echo 'Expected swap fault' >&2
    exit 1
  fi
  if [[ $interrupted == no ]]; then
    verify_install "$root/$old"
    echo ROLLBACK_PASS
  else
    test ! -e "$dest"
    cmp "$HOME"/Applications/.MiniDrifters.previous.*/resources/app/manifest.json "$root/$old/resources/app/manifest.json"
  fi
  sha256sum --check --status "$root/profile"
  sha256sum -c "$root/registration" "$root/sentinels"
done
"$new/install.sh"
verify_install "$new"
sha256sum -c "$root/registration"
sha256sum --check --status "$root/profile"
echo INSTALL_RECOVERY_AND_PROFILE_PASS
bash "$scripts/verify-hosted-linux-runtime.sh" "$dest" "$root" new
"$dest/uninstall.sh"
test ! -e "$dest" && test ! -e "$desktop" || exit 1
test -d "$profile/Local Storage"
"$new/install.sh"
verify_install "$new"
"$dest/uninstall.sh" --purge-saves
test ! -e "$profile"
sha256sum -c "$root/sentinels"
echo PRODUCTION_UPGRADE_PASS
