#!/usr/bin/env sh
# Mini Drifters — Clean user-local uninstaller for Linux / Steam Deck.
#
# By default, removes:
#   - User-local desktop entry (~/.local/share/applications/mini-drifters.desktop)
#   - Installed desktop application icons (~/.local/share/icons/hicolor/*/apps/mini-drifters.png)
#   - The installed Mini Drifters application directory
#
# NEVER deletes saved gameplay data (~/.config/mini-drifters) by default.
# Complete save-data removal requires passing --purge-saves explicitly.
set -eu

usage() {
  cat <<EOF
Mini Drifters — Uninstaller

Usage:
  ./uninstall.sh [--dir <install-directory>] [--desktop-only] [--purge-saves] [--help]

Options:
  --dir <path>    Uninstall a specific Mini Drifters directory
                  (default: the directory containing this script)
  --desktop-only  Remove only the desktop entry and icons; keep application files
  --purge-saves   Also permanently delete saved scores, ghosts, Tour progress
                  and settings in \$XDG_CONFIG_HOME/mini-drifters (~/.config/mini-drifters)
  --help, -h      Show this help message
EOF
}

SCRIPT_PATH="$0"
if command -v readlink >/dev/null 2>&1; then
  RESOLVED="$(readlink -f "$SCRIPT_PATH" 2>/dev/null || printf '%s' "$SCRIPT_PATH")"
  TARGET_DIR="$(dirname -- "$RESOLVED")"
else
  TARGET_DIR="$(CDPATH= cd -- "$(dirname -- "$SCRIPT_PATH")" && pwd)"
fi

DESKTOP_ONLY=0
PURGE_SAVES=0

while [ "$#" -gt 0 ]; do
  case "$1" in
    --dir)
      if [ "$#" -lt 2 ] || [ -z "$2" ]; then
        printf 'Error: --dir requires a non-empty directory path.\n' >&2
        exit 2
      fi
      TARGET_DIR="$2"
      shift 2
      ;;
    --dir=*)
      TARGET_DIR="${1#--dir=}"
      if [ -z "$TARGET_DIR" ]; then
        printf 'Error: --dir requires a non-empty directory path.\n' >&2
        exit 2
      fi
      shift
      ;;
    --desktop-only)
      DESKTOP_ONLY=1
      shift
      ;;
    --purge-saves)
      PURGE_SAVES=1
      shift
      ;;
    --help|-h)
      usage
      exit 0
      ;;
    *)
      printf 'Unknown option: %s\n' "$1" >&2
      usage >&2
      exit 2
      ;;
  esac
done

XDG_DATA_HOME="${XDG_DATA_HOME:-$HOME/.local/share}"
XDG_CONFIG_HOME="${XDG_CONFIG_HOME:-$HOME/.config}"
DESKTOP_FILE="$XDG_DATA_HOME/applications/mini-drifters.desktop"
ICON_256_FILE="$XDG_DATA_HOME/icons/hicolor/256x256/apps/mini-drifters.png"
ICON_512_FILE="$XDG_DATA_HOME/icons/hicolor/512x512/apps/mini-drifters.png"
SAVE_DIR="$XDG_CONFIG_HOME/mini-drifters"

rm -f "$DESKTOP_FILE" "$ICON_256_FILE" "$ICON_512_FILE"
if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "$XDG_DATA_HOME/applications" >/dev/null 2>&1 || true
fi
if command -v gtk-update-icon-cache >/dev/null 2>&1; then
  gtk-update-icon-cache -q -t "$XDG_DATA_HOME/icons/hicolor" >/dev/null 2>&1 || true
fi
printf 'Removed desktop entry and icons (if present).\n'

if [ "$DESKTOP_ONLY" -eq 0 ]; then
  if command -v readlink >/dev/null 2>&1; then
    CANON_TARGET="$(readlink -f "$TARGET_DIR" 2>/dev/null || printf '%s' "$TARGET_DIR")"
    CANON_HOME="$(readlink -f "$HOME" 2>/dev/null || printf '%s' "$HOME")"
    CANON_SAVE="$(readlink -f "$SAVE_DIR" 2>/dev/null || printf '%s' "$SAVE_DIR")"
  else
    CANON_TARGET="$TARGET_DIR"
    CANON_HOME="$HOME"
    CANON_SAVE="$SAVE_DIR"
  fi

  # Strict safety guards before deleting application files.
  case "$CANON_TARGET" in
    /|"$CANON_HOME"|"$CANON_HOME/Applications"|"$CANON_HOME/Downloads"|"$CANON_HOME/Desktop"|/tmp)
      printf 'Error: refusing to remove protected directory: %s\n' "$CANON_TARGET" >&2
      exit 1
      ;;
  esac

  case "$CANON_SAVE" in
    "$CANON_TARGET"|"$CANON_TARGET"/*)
      printf 'Error: refusing to remove %s because save data (%s) resides inside it.\n' "$CANON_TARGET" "$CANON_SAVE" >&2
      exit 1
      ;;
  esac

  if [ -d "$CANON_TARGET" ]; then
    if [ -f "$CANON_TARGET/resources/app/manifest.json" ] && [ -x "$CANON_TARGET/mini-drifters" ] && [ -f "$CANON_TARGET/mini-drifters-bin" ]; then
      cd "$HOME" 2>/dev/null || cd /tmp
      rm -rf "$CANON_TARGET"
      printf 'Removed application directory: %s\n' "$CANON_TARGET"
    else
      printf 'Error: refusing to remove %s — it does not look like a Mini Drifters installation.\n' "$CANON_TARGET" >&2
      exit 1
    fi
  else
    printf 'Application directory was already absent: %s\n' "$CANON_TARGET"
  fi
else
  printf 'Kept application directory (--desktop-only): %s\n' "$TARGET_DIR"
fi

if [ "$PURGE_SAVES" -eq 1 ]; then
  if [ -d "$SAVE_DIR" ]; then
    rm -rf "$SAVE_DIR"
    printf 'Removed save data directory (--purge-saves): %s\n' "$SAVE_DIR"
  else
    printf 'Save data directory was already absent: %s\n' "$SAVE_DIR"
  fi
else
  printf 'Saved gameplay data preserved at: %s\n' "$SAVE_DIR"
  printf '(Pass --purge-saves or delete %s manually only if you want to erase scores, ghosts and settings.)\n' "$SAVE_DIR"
fi

printf 'If you added Mini Drifters to Steam, remove the Non-Steam shortcut manually inside Steam.\n'
