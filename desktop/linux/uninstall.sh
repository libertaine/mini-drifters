#!/usr/bin/env sh
# Mini Drifters — Symlink-safe, ownership-verified user-local uninstaller for Linux / Steam Deck.
#
# Safety guarantees:
#   - Validates ALL paths (target, parents, desktop entry, icons, and save directory
#     when --purge-saves is requested) BEFORE removing anything.
#   - Refuses symbolic links anywhere in the target path, parent chain, desktop paths,
#     or save path (when purging).
#   - Verifies installation ownership via resources/app/install-inventory.sha256 and
#     manifest/package identity before any destructive operation.
#   - Never runs recursive rm -rf on the application directory: removes ONLY verified
#     inventory-owned regular files (using kernel O_NOFOLLOW/dir_fd via python3 when
#     available, or per-component non-symlink checks in POSIX sh) and rmdir on empty
#     managed directories. Any user-added unowned files inside the folder are preserved.
#   - Only removes desktop entry and icons if validation succeeds AND the desktop entry
#     is associated with the uninstalled installation (or when --desktop-only is passed).
#   - NEVER deletes saved gameplay data (~/.config/mini-drifters) unless --purge-saves
#     is explicitly supplied.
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

resolve_physical_for_overlap() {
  _lex="$1"
  _probe="$_lex"
  _tail=""
  while [ "$_probe" != "/" ] && [ ! -e "$_probe" ] && [ ! -L "$_probe" ]; do
    _b="$(basename -- "$_probe")"
    if [ -n "$_tail" ]; then
      _tail="$_b/$_tail"
    else
      _tail="$_b"
    fi
    _probe="$(dirname -- "$_probe")"
  done
  if [ -d "$_probe" ]; then
    _phys="$(CDPATH= cd -P -- "$_probe" 2>/dev/null && pwd -P || printf '%s' "$_probe")"
  elif [ -L "$_probe" ] && command -v readlink >/dev/null 2>&1; then
    _phys="$(readlink -f "$_probe" 2>/dev/null || printf '%s' "$_probe")"
  else
    _par="$(dirname -- "$_probe")"
    _leaf="$(basename -- "$_probe")"
    _par_phys="$(CDPATH= cd -P -- "$_par" 2>/dev/null && pwd -P || printf '%s' "$_par")"
    if [ "$_par_phys" = "/" ]; then
      _phys="/$_leaf"
    else
      _phys="$_par_phys/$_leaf"
    fi
  fi
  if [ -n "$_tail" ]; then
    if [ "$_phys" = "/" ]; then
      printf '/%s\n' "$_tail"
    else
      printf '%s/%s\n' "$_phys" "$_tail"
    fi
  else
    printf '%s\n' "$_phys"
  fi
}

paths_overlap() {
  _a="$1"
  _b="$2"
  if [ "$_a" = "$_b" ]; then
    return 0
  fi
  case "$_a" in
    "$_b"/*) return 0 ;;
  esac
  case "$_b" in
    "$_a"/*) return 0 ;;
  esac
  return 1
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

is_protected_path() {
  _cand="$1"
  _home_p="$2"
  case "$_cand" in
    /|/bin|/boot|/dev|/etc|/home|/lib|/lib64|/media|/mnt|/opt|/proc|/root|/run|/sbin|/srv|/sys|/tmp|/usr|/var| \
    "$_home_p"|"$_home_p/Applications"|"$_home_p/Downloads"|"$_home_p/Desktop"|"$_home_p/Documents"|"$_home_p/.config"|"$_home_p/.local"|"$_home_p/.local/share"|"$_home_p/.steam")
      return 0
      ;;
  esac
  return 1
}

SCRIPT_PATH="$0"
SCRIPT_ABS="$(make_abs_lexical_path "$SCRIPT_PATH")" || {
  printf 'Error: refusing ambiguous uninstaller path: %s\n' "$SCRIPT_PATH" >&2
  exit 1
}
check_no_symlinks_in_path "$SCRIPT_ABS"
DEFAULT_TARGET_DIR="$(dirname -- "$SCRIPT_ABS")"
TARGET_RAW="$DEFAULT_TARGET_DIR"

DESKTOP_ONLY=0
PURGE_SAVES=0

while [ "$#" -gt 0 ]; do
  case "$1" in
    --dir)
      if [ "$#" -lt 2 ] || [ -z "$2" ]; then
        printf 'Error: --dir requires a non-empty directory path.\n' >&2
        exit 2
      fi
      TARGET_RAW="$2"
      shift 2
      ;;
    --dir=*)
      TARGET_RAW="${1#--dir=}"
      if [ -z "$TARGET_RAW" ]; then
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

RAW_HOME="${HOME:-}"
if [ -z "$RAW_HOME" ]; then
  printf 'Error: HOME environment variable is not set.\n' >&2
  exit 1
fi
LEX_HOME="$(make_abs_lexical_path "$RAW_HOME")" || {
  printf 'Error: invalid HOME path: %s\n' "$RAW_HOME" >&2
  exit 1
}

RAW_XDG_DATA_HOME="${XDG_DATA_HOME:-$LEX_HOME/.local/share}"
RAW_XDG_CONFIG_HOME="${XDG_CONFIG_HOME:-$LEX_HOME/.config}"
LEX_DATA="$(make_abs_lexical_path "$RAW_XDG_DATA_HOME")" || {
  printf 'Error: invalid XDG_DATA_HOME path: %s\n' "$RAW_XDG_DATA_HOME" >&2
  exit 1
}
LEX_CONFIG="$(make_abs_lexical_path "$RAW_XDG_CONFIG_HOME")" || {
  printf 'Error: invalid XDG_CONFIG_HOME path: %s\n' "$RAW_XDG_CONFIG_HOME" >&2
  exit 1
}

DESKTOP_FILE="$LEX_DATA/applications/mini-drifters.desktop"
ICON_256_FILE="$LEX_DATA/icons/hicolor/256x256/apps/mini-drifters.png"
ICON_512_FILE="$LEX_DATA/icons/hicolor/512x512/apps/mini-drifters.png"
SAVE_DIR="$LEX_CONFIG/mini-drifters"

LEX_TARGET="$(make_abs_lexical_path "$TARGET_RAW")" || {
  printf 'Error: refusing unsafe or ambiguous target directory: %s\n' "$TARGET_RAW" >&2
  exit 1
}

# --- PHASE 1: COMPLETE VALIDATION BEFORE ANY FILESYSTEM MUTATION ---

PHYS_HOME="$(resolve_physical_for_overlap "$LEX_HOME")"
PHYS_TARGET="$(resolve_physical_for_overlap "$LEX_TARGET")"
PHYS_CONFIG="$(resolve_physical_for_overlap "$LEX_CONFIG")"
PHYS_SAVE="$(resolve_physical_for_overlap "$SAVE_DIR")"

TARGET_ABSENT=0
INV_FILE="$LEX_TARGET/resources/app/install-inventory.sha256"

if [ "$DESKTOP_ONLY" -eq 0 ]; then
  # Reject any symlink on target or any ancestor component before inspecting contents.
  check_no_symlinks_in_path "$LEX_TARGET"

  if is_protected_path "$LEX_TARGET" "$LEX_HOME" || is_protected_path "$PHYS_TARGET" "$PHYS_HOME"; then
    printf 'Error: refusing to remove protected directory: %s\n' "$LEX_TARGET" >&2
    exit 1
  fi

  if paths_overlap "$LEX_TARGET" "$SAVE_DIR" || paths_overlap "$PHYS_TARGET" "$PHYS_SAVE" \
    || paths_overlap "$LEX_TARGET" "$LEX_CONFIG" || paths_overlap "$PHYS_TARGET" "$PHYS_CONFIG"; then
    printf 'Error: refusing to remove %s because save/config data (%s) overlaps with it.\n' "$LEX_TARGET" "$SAVE_DIR" >&2
    exit 1
  fi

  if [ ! -e "$LEX_TARGET" ] && [ ! -L "$LEX_TARGET" ]; then
    TARGET_ABSENT=1
  else
    if [ ! -d "$LEX_TARGET" ] || [ -L "$LEX_TARGET" ]; then
      printf 'Error: refusing to remove %s — target is not a real directory.\n' "$LEX_TARGET" >&2
      exit 1
    fi
    # Verify genuine Mini Drifters installation identity and ownership inventory.
    for _req in "mini-drifters" "mini-drifters-bin" "resources/app/manifest.json" "resources/app/package.json" "resources/app/install-inventory.sha256"; do
      if [ ! -f "$LEX_TARGET/$_req" ] || [ -L "$LEX_TARGET/$_req" ]; then
        printf 'Error: refusing to remove %s — it does not contain a valid Mini Drifters installation ownership inventory (missing %s).\n' "$LEX_TARGET" "$_req" >&2
        exit 1
      fi
    done
    if [ -L "$LEX_TARGET/resources" ] || [ -L "$LEX_TARGET/resources/app" ]; then
      printf 'Error: refusing to remove %s — internal resources path is a symbolic link.\n' "$LEX_TARGET" >&2
      exit 1
    fi
    if ! grep -q '"name"[[:space:]]*:[[:space:]]*"mini-drifters"' "$LEX_TARGET/resources/app/package.json" 2>/dev/null \
      || ! grep -q '"main"[[:space:]]*:[[:space:]]*"main.cjs"' "$LEX_TARGET/resources/app/package.json" 2>/dev/null \
      || ! grep -q '"edition"[[:space:]]*:[[:space:]]*"standalone-linux-x64"' "$LEX_TARGET/resources/app/manifest.json" 2>/dev/null; then
      printf 'Error: refusing to remove %s — installation metadata does not match Mini Drifters.\n' "$LEX_TARGET" >&2
      exit 1
    fi
    # Validate ownership inventory syntax, relative path confinement, and manifest hash binding.
    if ! awk '
      BEGIN { bad = 0; count = 0; has_manifest = 0; has_bin = 0; has_launcher = 0; }
      {
        if ($0 !~ /^[0-9a-f]{64}  [^\/].*$/) { bad = 1; exit 1; }
        rel = substr($0, 67);
        if (index(rel, "\\") > 0 || rel == "resources/app/install-inventory.sha256") { bad = 1; exit 1; }
        if (rel ~ /(^|\/)\.\.?(\/|$)/ || rel ~ /\/\//) { bad = 1; exit 1; }
        if (seen[rel]++) { bad = 1; exit 1; }
        if (rel == "resources/app/manifest.json") has_manifest = 1;
        if (rel == "mini-drifters-bin") has_bin = 1;
        if (rel == "mini-drifters") has_launcher = 1;
        count++;
      }
      END {
        if (bad || count < 20 || !has_manifest || !has_bin || !has_launcher) exit 1;
      }
    ' "$INV_FILE"; then
      printf 'Error: refusing to remove %s — ownership inventory is malformed or unsafe.\n' "$LEX_TARGET" >&2
      exit 1
    fi
    # Verify manifest.json hash matches the ownership inventory so a forged inventory cannot hijack removal.
    _expected_manifest_hash="$(awk 'substr($0, 67) == "resources/app/manifest.json" { print substr($0, 1, 64); exit }' "$INV_FILE")"
    _actual_manifest_hash="$(sha256sum "$LEX_TARGET/resources/app/manifest.json" | awk '{print $1}')"
    if [ -z "$_expected_manifest_hash" ] || [ "$_expected_manifest_hash" != "$_actual_manifest_hash" ]; then
      printf 'Error: refusing to remove %s — installed manifest.json does not match ownership inventory.\n' "$LEX_TARGET" >&2
      exit 1
    fi
  fi
fi

# Validate desktop entry & icon paths have no symlinks before removing them.
check_no_symlinks_in_path "$DESKTOP_FILE"
check_no_symlinks_in_path "$ICON_256_FILE"
check_no_symlinks_in_path "$ICON_512_FILE"

# Validate save directory path before modifying ANYTHING if --purge-saves was requested.
if [ "$PURGE_SAVES" -eq 1 ]; then
  check_no_symlinks_in_path "$SAVE_DIR"
  if is_protected_path "$SAVE_DIR" "$LEX_HOME" || is_protected_path "$PHYS_SAVE" "$PHYS_HOME" \
    || [ "$(basename -- "$SAVE_DIR")" != "mini-drifters" ] || [ "$SAVE_DIR" = "$LEX_CONFIG" ]; then
    printf 'Error: refusing to purge unsafe save path: %s\n' "$SAVE_DIR" >&2
    exit 1
  fi
  if [ -e "$SAVE_DIR" ] && [ ! -d "$SAVE_DIR" ]; then
    printf 'Error: save path exists and is not a directory: %s\n' "$SAVE_DIR" >&2
    exit 1
  fi
fi

# Refuse uninstalling while this Mini Drifters binary is actively running.
if [ "$DESKTOP_ONLY" -eq 0 ] && [ "$TARGET_ABSENT" -eq 0 ] && command -v pgrep >/dev/null 2>&1; then
  if pgrep -f "$LEX_TARGET/mini-drifters-bin" >/dev/null 2>&1; then
    printf 'Error: Mini Drifters appears to be running from %s. Close it before uninstalling.\n' "$LEX_TARGET" >&2
    exit 1
  fi
fi

# --- PHASE 2: DESKTOP REGISTRATION CLEANUP (SCOPED TO THIS INSTALLATION) ---

REMOVE_DESKTOP=0
if [ "$DESKTOP_ONLY" -eq 1 ]; then
  REMOVE_DESKTOP=1
elif [ -f "$DESKTOP_FILE" ] && [ ! -L "$DESKTOP_FILE" ]; then
  ESCAPED_EXEC="$(printf '%s' "$LEX_TARGET/mini-drifters" | sed 's/\\/\\\\/g; s/"/\\"/g; s/\$/\\$/g; s/`/\\`/g; s/%/%%/g')"
  if grep -Fqx "Exec=\"$ESCAPED_EXEC\"" "$DESKTOP_FILE" 2>/dev/null; then
    REMOVE_DESKTOP=1
  else
    printf 'Preserved desktop entry %s because it points to a different installation.\n' "$DESKTOP_FILE"
  fi
else
  # Desktop file already absent; still clean stray icon files if present and regular.
  REMOVE_DESKTOP=1
fi

if [ "$REMOVE_DESKTOP" -eq 1 ]; then
  for _f in "$DESKTOP_FILE" "$ICON_256_FILE" "$ICON_512_FILE"; do
    if [ -f "$_f" ] && [ ! -L "$_f" ]; then
      rm -f -- "$_f"
    fi
  done
  if command -v update-desktop-database >/dev/null 2>&1 && [ -d "$LEX_DATA/applications" ] && [ ! -L "$LEX_DATA/applications" ]; then
    update-desktop-database "$LEX_DATA/applications" >/dev/null 2>&1 || true
  fi
  if command -v gtk-update-icon-cache >/dev/null 2>&1 && [ -d "$LEX_DATA/icons/hicolor" ] && [ ! -L "$LEX_DATA/icons/hicolor" ]; then
    gtk-update-icon-cache -q -t "$LEX_DATA/icons/hicolor" >/dev/null 2>&1 || true
  fi
  printf 'Removed desktop entry and icons (if present).\n'
fi

# --- PHASE 3: INVENTORY-SCOPED, SYMLINK-SAFE APPLICATION REMOVAL ---

if [ "$DESKTOP_ONLY" -eq 0 ]; then
  if [ "$TARGET_ABSENT" -eq 1 ]; then
    printf 'Application directory was already absent: %s\n' "$LEX_TARGET"
  else
    # Leave the target directory before deleting its contents.
    cd "$LEX_HOME" 2>/dev/null || cd /tmp

    # Acquire sibling lock when writable to serialize against concurrent install.sh.
    TARGET_PARENT="$(dirname -- "$LEX_TARGET")"
    TARGET_BASE="$(basename -- "$LEX_TARGET")"
    LOCK_DIR="$TARGET_PARENT/.${TARGET_BASE}.lock"
    LOCK_HELD=0
    if [ -d "$TARGET_PARENT" ] && [ ! -L "$TARGET_PARENT" ] && [ -w "$TARGET_PARENT" ]; then
      if [ -L "$LOCK_DIR" ]; then
        printf 'Error: refusing symlinked lock path: %s\n' "$LOCK_DIR" >&2
        exit 1
      fi
      if mkdir "$LOCK_DIR" 2>/dev/null; then
        printf '%s\n' "$$" > "$LOCK_DIR/pid"
        LOCK_HELD=1
      else
        printf 'Error: another Mini Drifters installation or removal is currently in progress (%s).\n' "$LOCK_DIR" >&2
        exit 1
      fi
    fi

    cleanup_lock() {
      if [ "$LOCK_HELD" -eq 1 ]; then
        rm -f "$LOCK_DIR/pid" 2>/dev/null || true
        rmdir "$LOCK_DIR" 2>/dev/null || true
      fi
    }
    trap cleanup_lock EXIT

    if command -v python3 >/dev/null 2>&1; then
      # Kernel-enforced O_NOFOLLOW + dir_fd removal: eliminates parent-swap symlink TOCTOU
      # and never deletes any file outside the validated ownership inventory.
      python3 - "$LEX_TARGET" <<'PY'
import errno, os, stat, sys

target = sys.argv[1]
inv_rel = 'resources/app/install-inventory.sha256'

def open_dir_chain_nofollow(abs_path):
    parts = [p for p in abs_path.split('/') if p]
    fd = os.open('/', os.O_RDONLY | os.O_DIRECTORY)
    try:
        for seg in parts:
            nxt = os.open(seg, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=fd)
            os.close(fd)
            fd = nxt
        return fd
    except Exception:
        os.close(fd)
        raise

def open_rel_parent_nofollow(root_fd, segments):
    fd = os.dup(root_fd)
    try:
        for seg in segments:
            nxt = os.open(seg, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=fd)
            os.close(fd)
            fd = nxt
        return fd
    except Exception:
        os.close(fd)
        raise

root_fd = open_dir_chain_nofollow(target)
try:
    # Read inventory via dir_fd + O_NOFOLLOW before deleting any files.
    inv_parent_fd = open_rel_parent_nofollow(root_fd, ['resources', 'app'])
    try:
        inv_fd = os.open('install-inventory.sha256', os.O_RDONLY | os.O_NOFOLLOW, dir_fd=inv_parent_fd)
        try:
            st = os.fstat(inv_fd)
            if not stat.S_ISREG(st.st_mode):
                raise RuntimeError('inventory is not a regular file')
            with os.fdopen(inv_fd, 'r', encoding='utf-8') as f:
                inv_lines = [line.rstrip('\n') for line in f if line.strip()]
        except Exception:
            try:
                os.close(inv_fd)
            except OSError:
                pass
            raise
    finally:
        os.close(inv_parent_fd)

    owned_files = []
    managed_dirs = set()
    for line in inv_lines:
        rel = line[66:]
        parts = rel.split('/')
        if not parts or any(p in ('', '.', '..') or '\\' in p for p in parts):
            raise RuntimeError(f'unsafe inventory path: {rel}')
        owned_files.append(parts)
        for depth in range(1, len(parts)):
            managed_dirs.add(tuple(parts[:depth]))
    owned_files.append(['resources', 'app', 'install-inventory.sha256'])
    managed_dirs.add(('resources',))
    managed_dirs.add(('resources', 'app'))

    # Remove ONLY verified regular non-symlink owned files.
    for parts in owned_files:
        parent_parts, leaf = parts[:-1], parts[-1]
        try:
            pfd = open_rel_parent_nofollow(root_fd, parent_parts)
        except OSError as exc:
            if exc.errno == errno.ENOENT:
                continue
            raise RuntimeError(f'refusing unsafe directory component for {"/".join(parts)}: {exc}')
        try:
            try:
                lst = os.lstat(leaf, dir_fd=pfd)
            except FileNotFoundError:
                continue
            if stat.S_ISLNK(lst.st_mode) or not stat.S_ISREG(lst.st_mode):
                raise RuntimeError(f'refusing to delete non-regular or symlinked path: {"/".join(parts)}')
            os.unlink(leaf, dir_fd=pfd)
        finally:
            os.close(pfd)

    # Remove empty managed subdirectories deepest-first using rmdir (never deletes unowned files).
    for dparts in sorted(managed_dirs, key=len, reverse=True):
        parent_parts, leaf = dparts[:-1], dparts[-1]
        try:
            pfd = open_rel_parent_nofollow(root_fd, parent_parts)
        except OSError:
            continue
        try:
            try:
                os.rmdir(leaf, dir_fd=pfd)
            except OSError as exc:
                if exc.errno not in (errno.ENOENT, errno.ENOTEMPTY, errno.EEXIST):
                    raise
        finally:
            os.close(pfd)
finally:
    os.close(root_fd)

# Attempt rmdir on target itself via its parent fd. Preserves target if unowned user files remain.
parent_path = os.path.dirname(target)
base_name = os.path.basename(target)
parent_fd = open_dir_chain_nofollow(parent_path)
try:
    try:
        os.rmdir(base_name, dir_fd=parent_fd)
        print(f'Removed application directory: {target}')
    except OSError as exc:
        if exc.errno in (errno.ENOTEMPTY, errno.EEXIST):
            leftovers = sorted(os.listdir(target))
            print(f'Removed Mini Drifters application files from {target}, but preserved unowned user file(s): {", ".join(leftovers[:8])}')
        else:
            raise
finally:
    os.close(parent_fd)
PY
    else
      # Pure POSIX fallback when python3 is absent: delete only verified non-symlink inventory files + rmdir.
      _inv_list="$(mktemp)"
      {
        sed 's/^[0-9a-f]\{64\}  //' "$INV_FILE"
        printf '%s\n' "resources/app/install-inventory.sha256"
      } > "$_inv_list"
      while IFS= read -r _rel; do
        [ -n "$_rel" ] || continue
        _full="$LEX_TARGET/$_rel"
        check_no_symlinks_in_path "$_full"
        if [ -f "$_full" ] && [ ! -L "$_full" ]; then
          rm -f -- "$_full"
        fi
      done < "$_inv_list"
      # Remove empty managed directories deepest-first.
      _dir_list="$(mktemp)"
      awk -F/ '{ p=""; for (i=1; i<NF; i++) { p = (p=="" ? $i : p "/" $i); print i "\t" p } }' "$_inv_list" \
        | sort -rn -k1,1 | awk -F'\t' '!seen[$2]++ { print $2 }' > "$_dir_list"
      while IFS= read -r _drel; do
        [ -n "$_drel" ] || continue
        _dfull="$LEX_TARGET/$_drel"
        if [ -d "$_dfull" ] && [ ! -L "$_dfull" ]; then
          rmdir -- "$_dfull" 2>/dev/null || true
        fi
      done < "$_dir_list"
      rm -f "$_inv_list" "$_dir_list"
      if rmdir -- "$LEX_TARGET" 2>/dev/null; then
        printf 'Removed application directory: %s\n' "$LEX_TARGET"
      else
        printf 'Removed Mini Drifters application files from %s, but preserved unowned user files inside it.\n' "$LEX_TARGET"
      fi
    fi

    cleanup_lock
    LOCK_HELD=0
  fi
else
  printf 'Kept application directory (--desktop-only): %s\n' "$LEX_TARGET"
fi

# --- PHASE 4: EXPLICIT SAVE PURGE (ONLY WITH --purge-saves) ---

if [ "$PURGE_SAVES" -eq 1 ]; then
  if [ ! -e "$SAVE_DIR" ] && [ ! -L "$SAVE_DIR" ]; then
    printf 'Save data directory was already absent: %s\n' "$SAVE_DIR"
  else
    # Re-verify no symlinks in SAVE_DIR path right before removal.
    check_no_symlinks_in_path "$SAVE_DIR"
    if [ -d "$SAVE_DIR" ] && [ ! -L "$SAVE_DIR" ]; then
      if command -v python3 >/dev/null 2>&1; then
        # Kernel-enforced O_NOFOLLOW traversal: unlinks internal symlinks (e.g. Chromium
        # SingletonLock) without EVER following any symlink target outside SAVE_DIR.
        python3 - "$SAVE_DIR" <<'PY'
import errno, os, stat, sys

save_dir = sys.argv[1]

def open_dir_chain_nofollow(abs_path):
    parts = [p for p in abs_path.split('/') if p]
    fd = os.open('/', os.O_RDONLY | os.O_DIRECTORY)
    try:
        for seg in parts:
            nxt = os.open(seg, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=fd)
            os.close(fd)
            fd = nxt
        return fd
    except Exception:
        os.close(fd)
        raise

def purge_dir_fd(dir_fd):
    dup_fd = os.dup(dir_fd)
    try:
        names = os.listdir(dup_fd)
    finally:
        os.close(dup_fd)
    for name in names:
        st = os.lstat(name, dir_fd=dir_fd)
        if stat.S_ISDIR(st.st_mode) and not stat.S_ISLNK(st.st_mode):
            sub_fd = os.open(name, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=dir_fd)
            try:
                purge_dir_fd(sub_fd)
            finally:
                os.close(sub_fd)
            os.rmdir(name, dir_fd=dir_fd)
        else:
            # Unlinks regular files and internal symlinks (like Chromium SingletonLock) without following.
            os.unlink(name, dir_fd=dir_fd)

sfd = open_dir_chain_nofollow(save_dir)
try:
    purge_dir_fd(sfd)
finally:
    os.close(sfd)
parent_fd = open_dir_chain_nofollow(os.path.dirname(save_dir))
try:
    os.rmdir(os.path.basename(save_dir), dir_fd=parent_fd)
finally:
    os.close(parent_fd)
PY
      else
        rm -rf -- "$SAVE_DIR"
      fi
      printf 'Removed save data directory (--purge-saves): %s\n' "$SAVE_DIR"
    fi
  fi
else
  printf 'Saved gameplay data preserved at: %s\n' "$SAVE_DIR"
  printf '(Pass --purge-saves or delete %s manually only if you want to erase scores, ghosts and settings.)\n' "$SAVE_DIR"
fi

printf 'If you added Mini Drifters to Steam, remove the Non-Steam shortcut manually inside Steam.\n'
