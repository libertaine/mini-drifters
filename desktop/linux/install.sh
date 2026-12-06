#!/usr/bin/env sh
# Mini Drifters — User-local installer and safe in-place upgrader for Linux / Steam Deck.
#
# Installs or upgrades Mini Drifters into a stable user-accessible directory
# (default: ~/Applications/MiniDrifters) and creates/updates the user desktop entry
# and application icons.
#
# Keeping the target directory stable across releases preserves:
#   - Saved gameplay data in ~/.config/mini-drifters (never touched by install/upgrade)
#   - Your existing Steam Non-Steam shortcut target
#   - Your Steam Input controller layout and custom Steam library artwork
#
# Requires no root privileges, no internet access, and never edits Steam config files.
set -eu

usage() {
  cat <<EOF
Mini Drifters — User-Local Installer / Upgrader

Usage:
  ./install.sh [--dir <install-directory>] [--help]

Options:
  --dir <path>   Install or upgrade into a custom user-writable directory
                 (default: \$HOME/Applications/MiniDrifters)
  --help, -h     Show this help message
EOF
}

SCRIPT_PATH="$0"
if command -v readlink >/dev/null 2>&1; then
  RESOLVED="$(readlink -f "$SCRIPT_PATH" 2>/dev/null || printf '%s' "$SCRIPT_PATH")"
  SRC_DIR="$(dirname -- "$RESOLVED")"
else
  SRC_DIR="$(CDPATH= cd -- "$(dirname -- "$SCRIPT_PATH")" && pwd)"
fi

TARGET_DIR="${HOME}/Applications/MiniDrifters"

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
    --help|-h)
      usage
      exit 0
      ;;
    *)
      printf 'Error: unknown option: %s\n' "$1" >&2
      usage >&2
      exit 2
      ;;
  esac
done

# Validate source bundle before modifying anything.
for req in "mini-drifters" "mini-drifters-bin" "install-desktop-entry.sh" "uninstall.sh" "resources/app/manifest.json"; do
  if [ ! -e "$SRC_DIR/$req" ]; then
    printf 'Error: extracted Mini Drifters package appears incomplete (missing %s in %s).\n' "$req" "$SRC_DIR" >&2
    printf 'Please re-download and extract the archive cleanly before running install.sh.\n' >&2
    exit 1
  fi
done

if [ ! -x "$SRC_DIR/mini-drifters" ] || [ ! -x "$SRC_DIR/mini-drifters-bin" ]; then
  printf 'Error: package files are missing executable permissions in %s.\n' "$SRC_DIR" >&2
  printf 'Make sure the archive was extracted onto a Linux filesystem (such as your home folder), not a FAT32/exFAT drive.\n' >&2
  exit 1
fi

# Canonicalize parent/target paths safely (handles paths with spaces).
TARGET_PARENT="$(dirname -- "$TARGET_DIR")"
TARGET_BASE="$(basename -- "$TARGET_DIR")"
mkdir -p "$TARGET_PARENT"
if [ ! -w "$TARGET_PARENT" ]; then
  printf 'Error: destination parent directory is not writable: %s\n' "$TARGET_PARENT" >&2
  exit 1
fi

if command -v readlink >/dev/null 2>&1; then
  CANON_PARENT="$(readlink -f "$TARGET_PARENT" 2>/dev/null || printf '%s' "$TARGET_PARENT")"
  CANON_SRC="$(readlink -f "$SRC_DIR" 2>/dev/null || printf '%s' "$SRC_DIR")"
  CANON_HOME="$(readlink -f "$HOME" 2>/dev/null || printf '%s' "$HOME")"
else
  CANON_PARENT="$(CDPATH= cd -- "$TARGET_PARENT" && pwd)"
  CANON_SRC="$SRC_DIR"
  CANON_HOME="$HOME"
fi

CANON_TARGET="$CANON_PARENT/$TARGET_BASE"
XDG_CONFIG_HOME="${XDG_CONFIG_HOME:-$HOME/.config}"
SAVE_DIR="$XDG_CONFIG_HOME/mini-drifters"

# Refuse dangerous target directories.
case "$CANON_TARGET" in
  /|"$CANON_HOME"|"$CANON_HOME/Applications"|"$CANON_HOME/Downloads"|"$CANON_HOME/Desktop"|/tmp)
    printf 'Error: refusing to install directly into %s. Choose a dedicated subfolder such as %s/Applications/MiniDrifters.\n' "$CANON_TARGET" "$HOME" >&2
    exit 1
    ;;
esac

# Check if installing in-place (already extracted directly into target directory).
if [ "$CANON_SRC" = "$CANON_TARGET" ]; then
  printf 'Mini Drifters is already located at %s.\n' "$CANON_TARGET"
  "$CANON_TARGET/install-desktop-entry.sh"
  printf 'User save data location: %s\n' "$SAVE_DIR"
  exit 0
fi

# Guard against overwriting an unrelated existing directory or file.
IS_UPGRADE=0
if [ -e "$CANON_TARGET" ]; then
  if [ ! -d "$CANON_TARGET" ]; then
    printf 'Error: destination exists and is not a directory: %s\n' "$CANON_TARGET" >&2
    exit 1
  fi
  if [ -n "$(ls -A "$CANON_TARGET" 2>/dev/null)" ]; then
    if [ -f "$CANON_TARGET/resources/app/manifest.json" ] && [ -e "$CANON_TARGET/mini-drifters" ]; then
      IS_UPGRADE=1
    else
      printf 'Error: destination directory is not empty and does not look like an existing Mini Drifters installation: %s\n' "$CANON_TARGET" >&2
      printf 'Choose an empty or dedicated folder with --dir.\n' >&2
      exit 1
    fi
  fi
fi

# Refuse upgrading while this Mini Drifters binary is actively running.
if [ "$IS_UPGRADE" -eq 1 ] && command -v pgrep >/dev/null 2>&1; then
  if pgrep -f "$CANON_TARGET/mini-drifters-bin" >/dev/null 2>&1; then
    printf 'Error: Mini Drifters appears to be running from %s.\n' "$CANON_TARGET" >&2
    printf 'Close Mini Drifters first, then re-run ./install.sh to upgrade cleanly.\n' >&2
    exit 1
  fi
fi

# Stage into a sibling temporary directory first so an interrupted copy cannot
# damage an existing installation.
STAGING_DIR="$CANON_PARENT/.${TARGET_BASE}.staging.$$"
BACKUP_DIR="$CANON_PARENT/.${TARGET_BASE}.previous.$$"

cleanup_staging() {
  rm -rf "$STAGING_DIR" 2>/dev/null || true
}
trap cleanup_staging EXIT

rm -rf "$STAGING_DIR" "$BACKUP_DIR"
mkdir -p "$STAGING_DIR"

# Copy preserving permissions, timestamps and symlinks cleanly across paths with spaces.
cp -a "$CANON_SRC/." "$STAGING_DIR/"

# Verify staged payload before swapping.
if [ ! -x "$STAGING_DIR/mini-drifters" ] || [ ! -x "$STAGING_DIR/mini-drifters-bin" ] || [ ! -f "$STAGING_DIR/resources/app/manifest.json" ]; then
  printf 'Error: staged installation verification failed in %s; existing installation untouched.\n' "$STAGING_DIR" >&2
  exit 1
fi

if [ -d "$CANON_TARGET" ]; then
  mv "$CANON_TARGET" "$BACKUP_DIR"
fi

if mv "$STAGING_DIR" "$CANON_TARGET"; then
  rm -rf "$BACKUP_DIR"
else
  printf 'Error: failed to move staged installation into %s; restoring previous version.\n' "$CANON_TARGET" >&2
  if [ -d "$BACKUP_DIR" ] && [ ! -e "$CANON_TARGET" ]; then
    mv "$BACKUP_DIR" "$CANON_TARGET" || true
  fi
  exit 1
fi

# Register / refresh the user-local desktop entry and icons pointing to the installed copy.
"$CANON_TARGET/install-desktop-entry.sh"

printf '\n'
if [ "$IS_UPGRADE" -eq 1 ]; then
  printf 'Mini Drifters upgraded successfully at: %s\n' "$CANON_TARGET"
  printf 'Your existing saves (%s), Steam shortcut, controller layout, and Steam artwork are preserved.\n' "$SAVE_DIR"
else
  printf 'Mini Drifters installed successfully at: %s\n' "$CANON_TARGET"
  printf 'User save data will be stored separately in: %s\n' "$SAVE_DIR"
  printf 'Ready-to-use Steam library artwork is in: %s/artwork\n' "$CANON_TARGET"
  printf '\nNext steps on Steam Deck:\n'
  printf '  1. Open Steam (Desktop Mode) -> Games -> Add a Non-Steam Game -> select Mini Drifters.\n'
  printf '     (Leave Compatibility / Proton unchecked — native Linux build.)\n'
  printf '  2. Optional: assign the artwork in %s/artwork (see artwork/README.txt).\n' "$CANON_TARGET"
  printf '  3. Return to Gaming Mode, set controller layout to "Gamepad with Joystick Trackpad", and play.\n'
fi
