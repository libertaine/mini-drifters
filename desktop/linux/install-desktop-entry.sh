#!/usr/bin/env sh
# Registers a user-local desktop entry and hicolor icons for Mini Drifters
# pointing to the directory containing this script.
#
# Safety guarantees:
#   - Rejects symbolic links in the application path, XDG_DATA_HOME, parent
#     directories, and destination files before creating or writing anything.
#   - Stages all three files (desktop entry + 256px/512px icons) to private
#     sibling temporary files before replacing destinations, and rolls back
#     staged temporaries on error.
#   - Requires no root privileges and never modifies Steam configuration files.
set -eu

make_abs_lexical_path() {
  _raw="$1"
  case "$_raw" in
    "") return 1 ;;
    *"
"*) return 1 ;;
  esac
  case "$_raw" in
    /*) _abs="$_raw" ;;
    *) _abs="$(pwd -P)/$_raw" ;;
  esac
  while [ "$_abs" != "/" ]; do
    case "$_abs" in
      */) _abs="${_abs%/}" ;;
      *) break ;;
    esac
  done
  _rem="${_abs#/}"
  _out=""
  while [ -n "$_rem" ]; do
    case "$_rem" in
      */*)
        _seg="${_rem%%/*}"
        _rem="${_rem#*/}"
        ;;
      *)
        _seg="$_rem"
        _rem=""
        ;;
    esac
    [ -z "$_seg" ] && continue
    [ "$_seg" = "." ] && continue
    if [ "$_seg" = ".." ]; then
      return 1
    fi
    _out="$_out/$_seg"
  done
  [ -n "$_out" ] || _out="/"
  printf '%s\n' "$_out"
}

check_no_symlinks_in_path() {
  _target="$1"
  _rem="${_target#/}"
  _cur=""
  while [ -n "$_rem" ]; do
    case "$_rem" in
      */*)
        _seg="${_rem%%/*}"
        _rem="${_rem#*/}"
        _is_leaf=0
        ;;
      *)
        _seg="$_rem"
        _rem=""
        _is_leaf=1
        ;;
    esac
    [ -z "$_seg" ] && continue
    _cur="$_cur/$_seg"
    if [ -L "$_cur" ]; then
      printf 'Error: refusing path containing symbolic link component: %s (in %s)\n' "$_cur" "$_target" >&2
      return 1
    fi
    if [ "$_is_leaf" -eq 0 ] && [ -e "$_cur" ] && [ ! -d "$_cur" ]; then
      printf 'Error: path component is not a directory: %s (in %s)\n' "$_cur" "$_target" >&2
      return 1
    fi
  done
  return 0
}

SCRIPT_PATH="$0"
SCRIPT_ABS="$(make_abs_lexical_path "$SCRIPT_PATH")" || {
  printf 'Error: refusing ambiguous script path: %s\n' "$SCRIPT_PATH" >&2
  exit 1
}
check_no_symlinks_in_path "$SCRIPT_ABS"
APP_DIR="$(dirname -- "$SCRIPT_ABS")"

LAUNCHER="$APP_DIR/mini-drifters"
ICON_256_SRC="$APP_DIR/resources/app/assets/icon-256.png"
ICON_512_SRC="$APP_DIR/resources/app/assets/icon-512.png"

if [ -L "$LAUNCHER" ] || [ ! -f "$LAUNCHER" ] || [ ! -x "$LAUNCHER" ]; then
  printf 'Error: launcher not found, is a symlink, or is not executable: %s\n' "$LAUNCHER" >&2
  exit 1
fi
if [ -L "$ICON_256_SRC" ] || [ ! -f "$ICON_256_SRC" ] || [ -L "$ICON_512_SRC" ] || [ ! -f "$ICON_512_SRC" ]; then
  printf 'Error: required application icons missing or symlinked in %s\n' "$APP_DIR/resources/app/assets" >&2
  exit 1
fi

RAW_XDG_DATA_HOME="${XDG_DATA_HOME:-$HOME/.local/share}"
XDG_DATA_HOME="$(make_abs_lexical_path "$RAW_XDG_DATA_HOME")" || {
  printf 'Error: invalid XDG_DATA_HOME path: %s\n' "$RAW_XDG_DATA_HOME" >&2
  exit 1
}

APPS_DIR="$XDG_DATA_HOME/applications"
ICON_256_DIR="$XDG_DATA_HOME/icons/hicolor/256x256/apps"
ICON_512_DIR="$XDG_DATA_HOME/icons/hicolor/512x512/apps"
DESKTOP_FILE="$APPS_DIR/mini-drifters.desktop"
ICON_256_DEST="$ICON_256_DIR/mini-drifters.png"
ICON_512_DEST="$ICON_512_DIR/mini-drifters.png"

# Preflight all desktop/icon paths before creating directories or writing files.
check_no_symlinks_in_path "$DESKTOP_FILE"
check_no_symlinks_in_path "$ICON_256_DEST"
check_no_symlinks_in_path "$ICON_512_DEST"

for _dest in "$DESKTOP_FILE" "$ICON_256_DEST" "$ICON_512_DEST"; do
  if [ -e "$_dest" ] && [ ! -f "$_dest" ]; then
    printf 'Error: desktop registration destination exists and is not a regular file: %s\n' "$_dest" >&2
    exit 1
  fi
done

mkdir -p "$APPS_DIR" "$ICON_256_DIR" "$ICON_512_DIR"

# Re-verify created directories are not symlinks and are writable.
for _dir in "$APPS_DIR" "$ICON_256_DIR" "$ICON_512_DIR"; do
  if [ -L "$_dir" ] || [ ! -d "$_dir" ] || [ ! -w "$_dir" ]; then
    printf 'Error: desktop registration directory is unsafe or not writable: %s\n' "$_dir" >&2
    exit 1
  fi
done

TMP_ICON_256=""
TMP_ICON_512=""
TMP_DESKTOP=""
BAK_ICON_256=""
BAK_ICON_512=""
BAK_DESKTOP=""
PROMOTED=0

cleanup_temps() {
  _rc=$?
  [ -n "$TMP_ICON_256" ] && [ ! -L "$TMP_ICON_256" ] && rm -f "$TMP_ICON_256" 2>/dev/null || true
  [ -n "$TMP_ICON_512" ] && [ ! -L "$TMP_ICON_512" ] && rm -f "$TMP_ICON_512" 2>/dev/null || true
  [ -n "$TMP_DESKTOP" ] && [ ! -L "$TMP_DESKTOP" ] && rm -f "$TMP_DESKTOP" 2>/dev/null || true
  if [ "$_rc" -ne 0 ] && [ "$PROMOTED" -eq 1 ]; then
    if [ -n "$BAK_ICON_256" ] && [ -f "$BAK_ICON_256" ]; then
      mv "$BAK_ICON_256" "$ICON_256_DEST" 2>/dev/null || true
    fi
    if [ -n "$BAK_ICON_512" ] && [ -f "$BAK_ICON_512" ]; then
      mv "$BAK_ICON_512" "$ICON_512_DEST" 2>/dev/null || true
    fi
    if [ -n "$BAK_DESKTOP" ] && [ -f "$BAK_DESKTOP" ]; then
      mv "$BAK_DESKTOP" "$DESKTOP_FILE" 2>/dev/null || true
    fi
  fi
  [ -n "$BAK_ICON_256" ] && [ ! -L "$BAK_ICON_256" ] && rm -f "$BAK_ICON_256" 2>/dev/null || true
  [ -n "$BAK_ICON_512" ] && [ ! -L "$BAK_ICON_512" ] && rm -f "$BAK_ICON_512" 2>/dev/null || true
  [ -n "$BAK_DESKTOP" ] && [ ! -L "$BAK_DESKTOP" ] && rm -f "$BAK_DESKTOP" 2>/dev/null || true
}
trap cleanup_temps EXIT

# Stage all three files before replacing any live destination.
TMP_ICON_256="$(mktemp "$ICON_256_DIR/.mini-drifters.png.tmp.XXXXXXXX")"
TMP_ICON_512="$(mktemp "$ICON_512_DIR/.mini-drifters.png.tmp.XXXXXXXX")"
TMP_DESKTOP="$(mktemp "$APPS_DIR/.mini-drifters.desktop.tmp.XXXXXXXX")"

cp "$ICON_256_SRC" "$TMP_ICON_256"
chmod 0644 "$TMP_ICON_256"

cp "$ICON_512_SRC" "$TMP_ICON_512"
chmod 0644 "$TMP_ICON_512"

# Escape Exec argument per the XDG Desktop Entry Specification (handles spaces,
# quotes, backslashes, dollar signs, backticks and percent characters).
ESCAPED_EXEC="$(printf '%s' "$LAUNCHER" | sed 's/\\/\\\\/g; s/"/\\"/g; s/\$/\\$/g; s/`/\\`/g; s/%/%%/g')"
ESCAPED_PATH="$(printf '%s' "$APP_DIR" | sed 's/\\/\\\\/g')"

cat > "$TMP_DESKTOP" <<EOF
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
chmod 0644 "$TMP_DESKTOP"

# Back up existing regular files so partial promotion can roll back cleanly.
if [ -f "$ICON_256_DEST" ] && [ ! -L "$ICON_256_DEST" ]; then
  BAK_ICON_256="$(mktemp "$ICON_256_DIR/.mini-drifters.png.bak.XXXXXXXX")"
  cp "$ICON_256_DEST" "$BAK_ICON_256"
fi
if [ -f "$ICON_512_DEST" ] && [ ! -L "$ICON_512_DEST" ]; then
  BAK_ICON_512="$(mktemp "$ICON_512_DIR/.mini-drifters.png.bak.XXXXXXXX")"
  cp "$ICON_512_DEST" "$BAK_ICON_512"
fi
if [ -f "$DESKTOP_FILE" ] && [ ! -L "$DESKTOP_FILE" ]; then
  BAK_DESKTOP="$(mktemp "$APPS_DIR/.mini-drifters.desktop.bak.XXXXXXXX")"
  cp "$DESKTOP_FILE" "$BAK_DESKTOP"
fi

PROMOTED=1
mv "$TMP_ICON_256" "$ICON_256_DEST"
TMP_ICON_256=""
mv "$TMP_ICON_512" "$ICON_512_DEST"
TMP_ICON_512=""
mv "$TMP_DESKTOP" "$DESKTOP_FILE"
TMP_DESKTOP=""

# All three files promoted cleanly; remove temporary backups.
[ -n "$BAK_ICON_256" ] && rm -f "$BAK_ICON_256" && BAK_ICON_256=""
[ -n "$BAK_ICON_512" ] && rm -f "$BAK_ICON_512" && BAK_ICON_512=""
[ -n "$BAK_DESKTOP" ] && rm -f "$BAK_DESKTOP" && BAK_DESKTOP=""
PROMOTED=0

if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "$APPS_DIR" >/dev/null 2>&1 || true
fi
if command -v gtk-update-icon-cache >/dev/null 2>&1; then
  gtk-update-icon-cache -q -t "$XDG_DATA_HOME/icons/hicolor" >/dev/null 2>&1 || true
fi

printf 'Installed user desktop entry: %s\n' "$DESKTOP_FILE"
printf 'Installed application icons: %s, %s\n' "$ICON_256_DEST" "$ICON_512_DEST"
printf 'Next step: in Steam (Desktop Mode), choose Games -> Add a Non-Steam Game -> Mini Drifters.\n'
