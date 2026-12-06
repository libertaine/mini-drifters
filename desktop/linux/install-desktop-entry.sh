#!/usr/bin/env sh
# Registers a user-local desktop entry and hicolor icons for Mini Drifters
# pointing to the directory containing this script.
# Requires no root privileges and never modifies Steam configuration files.
set -eu

SCRIPT_PATH="$0"
if command -v readlink >/dev/null 2>&1; then
  RESOLVED="$(readlink -f "$SCRIPT_PATH" 2>/dev/null || printf '%s' "$SCRIPT_PATH")"
  APP_DIR="$(dirname -- "$RESOLVED")"
else
  APP_DIR="$(CDPATH= cd -- "$(dirname -- "$SCRIPT_PATH")" && pwd)"
fi

LAUNCHER="$APP_DIR/mini-drifters"
ICON_256_SRC="$APP_DIR/resources/app/assets/icon-256.png"
ICON_512_SRC="$APP_DIR/resources/app/assets/icon-512.png"

if [ ! -x "$LAUNCHER" ]; then
  printf 'Error: launcher not found or not executable: %s\n' "$LAUNCHER" >&2
  exit 1
fi

XDG_DATA_HOME="${XDG_DATA_HOME:-$HOME/.local/share}"
APPS_DIR="$XDG_DATA_HOME/applications"
ICON_256_DIR="$XDG_DATA_HOME/icons/hicolor/256x256/apps"
ICON_512_DIR="$XDG_DATA_HOME/icons/hicolor/512x512/apps"
DESKTOP_FILE="$APPS_DIR/mini-drifters.desktop"
ICON_256_DEST="$ICON_256_DIR/mini-drifters.png"
ICON_512_DEST="$ICON_512_DIR/mini-drifters.png"

mkdir -p "$APPS_DIR" "$ICON_256_DIR" "$ICON_512_DIR"

if [ -f "$ICON_256_SRC" ]; then
  cp "$ICON_256_SRC" "$ICON_256_DEST"
  chmod 0644 "$ICON_256_DEST"
fi
if [ -f "$ICON_512_SRC" ]; then
  cp "$ICON_512_SRC" "$ICON_512_DEST"
  chmod 0644 "$ICON_512_DEST"
fi

# Escape Exec argument per the XDG Desktop Entry Specification (handles spaces,
# quotes, backslashes, dollar signs, backticks and percent characters).
ESCAPED_EXEC="$(printf '%s' "$LAUNCHER" | sed 's/\\/\\\\/g; s/"/\\"/g; s/\$/\\$/g; s/`/\\`/g; s/%/%%/g')"
ESCAPED_PATH="$(printf '%s' "$APP_DIR" | sed 's/\\/\\\\/g')"

cat > "$DESKTOP_FILE" <<EOF
[Desktop Entry]
Type=Application
Version=1.0
Name=Mini Drifters
GenericName=Arcade Drifting Game
Comment=Four drift cars. Zero good ideas.
Exec="$ESCAPED_EXEC"
Path=$ESCAPED_PATH
Icon=mini-drifters
Terminal=false
Categories=Game;ArcadeGame;
StartupWMClass=mini-drifters
EOF

chmod 0644 "$DESKTOP_FILE"

if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "$APPS_DIR" >/dev/null 2>&1 || true
fi
if command -v gtk-update-icon-cache >/dev/null 2>&1; then
  gtk-update-icon-cache -q -t "$XDG_DATA_HOME/icons/hicolor" >/dev/null 2>&1 || true
fi

printf 'Installed user desktop entry: %s\n' "$DESKTOP_FILE"
printf 'Installed application icons: %s, %s\n' "$ICON_256_DEST" "$ICON_512_DEST"
printf 'Next step: in Steam (Desktop Mode), choose Games -> Add a Non-Steam Game -> Mini Drifters.\n'
