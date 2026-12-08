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

is_empty_dir() {
  _d="$1"
  [ -d "$_d" ] && [ ! -L "$_d" ] && [ -z "$(ls -A "$_d" 2>/dev/null)" ]
}

read_txn_field() {
  _file="$1"
  _key="$2"
  [ -f "$_file" ] && [ ! -L "$_file" ] || return 1
  awk -v k="$_key" '
    index($0, k "=") == 1 {
      print substr($0, length(k) + 2)
      found = 1
      exit 0
    }
    END { if (!found) exit 1 }
  ' "$_file"
}

is_binary_running() {
  _needle="$1"
  if command -v ps >/dev/null 2>&1; then
    ps -eo pid=,ppid=,args= 2>/dev/null | MD_PROC_NEEDLE="$_needle" awk -v self="$$" '
      BEGIN { needle = ENVIRON["MD_PROC_NEEDLE"]; found = 0; }
      {
        pid = $1; ppid = $2;
        if (pid == self || ppid == self) next;
        if (index($0, needle) > 0) { found = 1; exit 0; }
      }
      END { exit(found ? 0 : 1); }
    '
    return $?
  fi
  if command -v pgrep >/dev/null 2>&1; then
    _escaped="$(printf '%s' "$_needle" | sed 's/\\/\\\\/g; s/[].^$*+?(){}|[]/\\&/g')"
    [ -n "$_escaped" ] && pgrep -f "$_escaped" >/dev/null 2>&1
    return $?
  fi
  return 1
}

validate_install_dir() {
  _vdir="$1"
  _vinv="$_vdir/resources/app/install-inventory.sha256"
  if [ ! -d "$_vdir" ] || [ -L "$_vdir" ]; then
    printf 'Error: refusing to remove %s — target is not a real directory.\n' "$_vdir" >&2
    return 1
  fi
  for _req in "mini-drifters" "mini-drifters-bin" "resources/app/manifest.json" "resources/app/package.json" "resources/app/install-inventory.sha256"; do
    if [ ! -f "$_vdir/$_req" ] || [ -L "$_vdir/$_req" ]; then
      printf 'Error: refusing to remove %s — it does not contain a valid Mini Drifters installation ownership inventory (missing %s).\n' "$_vdir" "$_req" >&2
      return 1
    fi
  done
  if [ -L "$_vdir/resources" ] || [ -L "$_vdir/resources/app" ]; then
    printf 'Error: refusing to remove %s — internal resources path is a symbolic link.\n' "$_vdir" >&2
    return 1
  fi
  if ! grep -q '"name"[[:space:]]*:[[:space:]]*"mini-drifters"' "$_vdir/resources/app/package.json" 2>/dev/null \
    || ! grep -q '"main"[[:space:]]*:[[:space:]]*"main.cjs"' "$_vdir/resources/app/package.json" 2>/dev/null \
    || ! grep -q '"edition"[[:space:]]*:[[:space:]]*"standalone-linux-x64"' "$_vdir/resources/app/manifest.json" 2>/dev/null; then
    printf 'Error: refusing to remove %s — installation metadata does not match Mini Drifters.\n' "$_vdir" >&2
    return 1
  fi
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
  ' "$_vinv"; then
    printf 'Error: refusing to remove %s — ownership inventory is malformed or unsafe.\n' "$_vdir" >&2
    return 1
  fi
  _expected_manifest_hash="$(awk 'substr($0, 67) == "resources/app/manifest.json" { print substr($0, 1, 64); exit }' "$_vinv")"
  _actual_manifest_hash="$(sha256sum "$_vdir/resources/app/manifest.json" | awk '{print $1}')"
  if [ -z "$_expected_manifest_hash" ] || [ "$_expected_manifest_hash" != "$_actual_manifest_hash" ]; then
    printf 'Error: refusing to remove %s — installed manifest.json does not match ownership inventory.\n' "$_vdir" >&2
    return 1
  fi
  # Pre-verify no existing inventory-owned file or managed parent directory was replaced by a symlink.
  if command -v python3 >/dev/null 2>&1; then
    if ! python3 - "$_vdir" <<'PY'
import errno, os, stat, sys

target = sys.argv[1]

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
    inv_parent_fd = open_rel_parent_nofollow(root_fd, ['resources', 'app'])
    try:
        inv_fd = os.open('install-inventory.sha256', os.O_RDONLY | os.O_NOFOLLOW, dir_fd=inv_parent_fd)
        with os.fdopen(inv_fd, 'r', encoding='utf-8') as f:
            inv_lines = [line.rstrip('\n') for line in f if line.strip()]
    finally:
        os.close(inv_parent_fd)

    for line in inv_lines:
        rel = line[66:]
        parts = rel.split('/')
        parent_parts, leaf = parts[:-1], parts[-1]
        try:
            pfd = open_rel_parent_nofollow(root_fd, parent_parts)
        except OSError as exc:
            if exc.errno == errno.ENOENT:
                continue
            print(f'Error: refusing unsafe directory component for {rel}: {exc}', file=sys.stderr)
            sys.exit(1)
        try:
            try:
                lst = os.lstat(leaf, dir_fd=pfd)
            except FileNotFoundError:
                continue
            if stat.S_ISLNK(lst.st_mode) or not stat.S_ISREG(lst.st_mode):
                print(f'Error: refusing to delete non-regular or symlinked owned path: {rel}', file=sys.stderr)
                sys.exit(1)
        finally:
            os.close(pfd)
finally:
    os.close(root_fd)
PY
    then
      return 1
    fi
  else
    _vlist="$(mktemp)"
    sed 's/^[0-9a-f]\{64\}  //' "$_vinv" > "$_vlist"
    _vok=1
    while IFS= read -r _rel; do
      [ -n "$_rel" ] || continue
      _full="$_vdir/$_rel"
      if ! check_no_symlinks_in_path "$_full"; then
        _vok=0
        break
      fi
      if [ -e "$_full" ] && [ ! -f "$_full" ]; then
        printf 'Error: refusing to delete non-regular owned path: %s\n' "$_rel" >&2
        _vok=0
        break
      fi
    done < "$_vlist"
    rm -f "$_vlist"
    [ "$_vok" -eq 1 ] || return 1
  fi
  return 0
}

remove_verified_install_dir() {
  _rdir="$1"
  _rinv="$_rdir/resources/app/install-inventory.sha256"
  if command -v python3 >/dev/null 2>&1; then
    python3 - "$_rdir" <<'PY'
import errno, os, stat, sys

target = sys.argv[1]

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
    _inv_list="$(mktemp)"
    {
      sed 's/^[0-9a-f]\{64\}  //' "$_rinv"
      printf '%s\n' "resources/app/install-inventory.sha256"
    } > "$_inv_list"
    while IFS= read -r _rel; do
      [ -n "$_rel" ] || continue
      _full="$_rdir/$_rel"
      check_no_symlinks_in_path "$_full"
      if [ -f "$_full" ] && [ ! -L "$_full" ]; then
        rm -f -- "$_full"
      fi
    done < "$_inv_list"
    _dir_list="$(mktemp)"
    awk -F/ '{ p=""; for (i=1; i<NF; i++) { p = (p=="" ? $i : p "/" $i); print i "\t" p } }' "$_inv_list" \
      | sort -rn -k1,1 | awk -F'\t' '!seen[$2]++ { print $2 }' > "$_dir_list"
    while IFS= read -r _drel; do
      [ -n "$_drel" ] || continue
      _dfull="$_rdir/$_drel"
      if [ -d "$_dfull" ] && [ ! -L "$_dfull" ]; then
        rmdir -- "$_dfull" 2>/dev/null || true
      fi
    done < "$_dir_list"
    rm -f "$_inv_list" "$_dir_list"
    if rmdir -- "$_rdir" 2>/dev/null; then
      printf 'Removed application directory: %s\n' "$_rdir"
    else
      printf 'Removed Mini Drifters application files from %s, but preserved unowned user files inside it.\n' "$_rdir"
    fi
  fi
}

remove_verified_staging_dir() {
  _sdir="$1"
  [ -d "$_sdir" ] && [ ! -L "$_sdir" ] || return 0
  _sphys="$(resolve_physical_for_overlap "$_sdir")"
  if paths_overlap "$_sdir" "$SAVE_DIR" || paths_overlap "$_sphys" "$PHYS_SAVE" \
    || paths_overlap "$_sdir" "$LEX_CONFIG" || paths_overlap "$_sphys" "$PHYS_CONFIG"; then
    printf 'Error: refusing to remove staging directory overlapping saves: %s\n' "$_sdir" >&2
    return 1
  fi
  if command -v python3 >/dev/null 2>&1; then
    python3 - "$_sdir" <<'PY'
import os, stat, sys

stage_dir = sys.argv[1]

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
        if stat.S_ISLNK(st.st_mode):
            raise RuntimeError(f'refusing symlink inside staging directory: {name}')
        if stat.S_ISDIR(st.st_mode):
            sub_fd = os.open(name, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=dir_fd)
            try:
                purge_dir_fd(sub_fd)
            finally:
                os.close(sub_fd)
            os.rmdir(name, dir_fd=dir_fd)
        elif stat.S_ISREG(st.st_mode):
            os.unlink(name, dir_fd=dir_fd)
        else:
            raise RuntimeError(f'refusing special file inside staging directory: {name}')

sfd = open_dir_chain_nofollow(stage_dir)
try:
    purge_dir_fd(sfd)
finally:
    os.close(sfd)
parent_fd = open_dir_chain_nofollow(os.path.dirname(stage_dir))
try:
    os.rmdir(os.path.basename(stage_dir), dir_fd=parent_fd)
finally:
    os.close(parent_fd)
PY
  else
    _st_bad="$(find "$_sdir" \( -type l -o \( ! -type f ! -type d \) \) -print 2>/dev/null | sed -n '1,3p' || true)"
    if [ -n "$_st_bad" ]; then
      printf 'Error: refusing unsafe symlink or special file inside staging directory: %s\n' "$_sdir" >&2
      return 1
    fi
    rm -rf -- "$_sdir"
  fi
  printf 'Removed interrupted installation staging directory: %s\n' "$_sdir"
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

# --- PHASE 1: COMPLETE PATH VALIDATION, SIBLING LOCKING & TARGET INSPECTION BEFORE ANY MUTATION ---

PHYS_HOME="$(resolve_physical_for_overlap "$LEX_HOME")"
PHYS_TARGET="$(resolve_physical_for_overlap "$LEX_TARGET")"
PHYS_CONFIG="$(resolve_physical_for_overlap "$LEX_CONFIG")"
PHYS_SAVE="$(resolve_physical_for_overlap "$SAVE_DIR")"

TARGET_PARENT="$(dirname -- "$LEX_TARGET")"
TARGET_BASE="$(basename -- "$LEX_TARGET")"
LOCK_DIR="$TARGET_PARENT/.${TARGET_BASE}.lock"
TXN_FILE="$TARGET_PARENT/.${TARGET_BASE}.txn"
LOCK_HELD=0
TARGET_ABSENT=0
FOUND_BACKUP=""
BACKUP_KIND="none"
HAS_STAGING=0

is_recoverable_empty_backup() {
  _dir="$1"
  is_empty_dir "$_dir" || return 1
  [ -f "$TXN_FILE" ] && [ ! -L "$TXN_FILE" ] || return 1
  _txn_target="$(read_txn_field "$TXN_FILE" "target" 2>/dev/null || true)"
  _txn_backup="$(read_txn_field "$TXN_FILE" "backup" 2>/dev/null || true)"
  _txn_prev_kind="$(read_txn_field "$TXN_FILE" "previous_kind" 2>/dev/null || true)"
  [ "$_txn_target" = "$LEX_TARGET" ] || return 1
  [ "$_txn_backup" = "$_dir" ] || return 1
  [ "$_txn_prev_kind" = "empty" ] || return 1
  return 0
}

is_safe_managed_staging() {
  _st="$1"
  [ -d "$_st" ] && [ ! -L "$_st" ] || return 1
  _st_bad="$(find "$_st" \( -type l -o \( ! -type f ! -type d \) \) -print 2>/dev/null | sed -n '1,3p' || true)"
  [ -z "$_st_bad" ] || return 1
  if [ -f "$TXN_FILE" ] && [ ! -L "$TXN_FILE" ]; then
    _txn_target="$(read_txn_field "$TXN_FILE" "target" 2>/dev/null || true)"
    _txn_staging="$(read_txn_field "$TXN_FILE" "staging" 2>/dev/null || true)"
    if [ "$_txn_target" = "$LEX_TARGET" ] && [ "$_txn_staging" = "$_st" ]; then
      return 0
    fi
  fi
  if is_empty_dir "$_st" || validate_install_dir "$_st" >/dev/null 2>&1; then
    return 0
  fi
  return 1
}

cleanup_lock() {
  if [ "$LOCK_HELD" -eq 1 ]; then
    rm -f "$LOCK_DIR/pid" 2>/dev/null || true
    rmdir "$LOCK_DIR" 2>/dev/null || true
    LOCK_HELD=0
  fi
}

acquire_lock() {
  if [ -L "$LOCK_DIR" ]; then
    printf 'Error: refusing symlinked lock path: %s\n' "$LOCK_DIR" >&2
    exit 1
  fi
  if [ -e "$LOCK_DIR" ] && [ ! -d "$LOCK_DIR" ]; then
    printf 'Error: refusing non-directory lock path: %s\n' "$LOCK_DIR" >&2
    exit 1
  fi
  if mkdir "$LOCK_DIR" 2>/dev/null; then
    printf '%s\n' "$$" > "$LOCK_DIR/pid"
    LOCK_HELD=1
    return 0
  fi
  # Recover stale lock only when recorded PID is confirmed dead.
  if [ -d "$LOCK_DIR" ] && [ ! -L "$LOCK_DIR" ] && [ -f "$LOCK_DIR/pid" ] && [ ! -L "$LOCK_DIR/pid" ]; then
    _lock_pid="$(cat "$LOCK_DIR/pid" 2>/dev/null || true)"
    case "$_lock_pid" in
      ''|0|*[!0-9]*) _lock_pid="" ;;
    esac
    if [ -n "$_lock_pid" ] && [ ! -d "/proc/$_lock_pid" ] && ! kill -0 "$_lock_pid" 2>/dev/null; then
      rm -f "$LOCK_DIR/pid" 2>/dev/null || true
      rmdir "$LOCK_DIR" 2>/dev/null || true
      if mkdir "$LOCK_DIR" 2>/dev/null; then
        printf '%s\n' "$$" > "$LOCK_DIR/pid"
        LOCK_HELD=1
        return 0
      fi
    fi
  fi
  printf 'Error: another Mini Drifters installation or removal is currently in progress (%s).\n' "$LOCK_DIR" >&2
  exit 1
}

# Validate target path safety before acquiring sibling locks or inspecting contents.
if [ "$DESKTOP_ONLY" -eq 0 ]; then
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

# Acquire sibling lock BEFORE deleting desktop entries, icons, or application files
# so lock contention or lock failures leave the existing installation intact and usable.
trap cleanup_lock EXIT
if [ "$DESKTOP_ONLY" -eq 0 ]; then
  if [ -d "$TARGET_PARENT" ] && [ ! -L "$TARGET_PARENT" ]; then
    if [ ! -w "$TARGET_PARENT" ]; then
      _needs_parent_write=0
      if [ -e "$LEX_TARGET" ] || [ -L "$LEX_TARGET" ] || [ -e "$LOCK_DIR" ] || [ -L "$LOCK_DIR" ] || [ -e "$TXN_FILE" ] || [ -L "$TXN_FILE" ]; then
        _needs_parent_write=1
      else
        for _probe_sib in "$TARGET_PARENT/.${TARGET_BASE}.previous."* "$TARGET_PARENT/.${TARGET_BASE}.staging."*; do
          if [ -e "$_probe_sib" ] || [ -L "$_probe_sib" ]; then
            _needs_parent_write=1
            break
          fi
        done
      fi
      if [ "$_needs_parent_write" -eq 1 ]; then
        printf 'Error: destination parent directory is not writable for locking/removal: %s\n' "$TARGET_PARENT" >&2
        exit 1
      fi
    else
      acquire_lock
    fi
  fi
else
  # On --desktop-only, still serialize against an active installer lock when parent is writable.
  if [ -d "$TARGET_PARENT" ] && [ ! -L "$TARGET_PARENT" ] && [ -w "$TARGET_PARENT" ]; then
    acquire_lock
  fi
fi

# Under the lock, validate target installation AND any interrupted-swap sibling artifacts
# BEFORE modifying desktop entries, icons, application files, or saves.
if [ "$DESKTOP_ONLY" -eq 0 ]; then
  if [ -d "$TARGET_PARENT" ] && [ ! -L "$TARGET_PARENT" ]; then
    if [ -L "$TXN_FILE" ] || { [ -e "$TXN_FILE" ] && [ ! -f "$TXN_FILE" ]; }; then
      printf 'Error: refusing unsafe or symlinked transaction file: %s\n' "$TXN_FILE" >&2
      exit 1
    fi
    if [ -f "$TXN_FILE" ]; then
      _txn_target_check="$(read_txn_field "$TXN_FILE" "target" 2>/dev/null || true)"
      if [ "$_txn_target_check" != "$LEX_TARGET" ]; then
        printf 'Error: transaction file %s is malformed or targets a different installation; refusing automatic cleanup.\n' "$TXN_FILE" >&2
        exit 1
      fi
    fi

    _backup_count=0
    for _cand in "$TARGET_PARENT/.${TARGET_BASE}.previous."*; do
      [ -e "$_cand" ] || [ -L "$_cand" ] || continue
      if [ -L "$_cand" ] || [ ! -d "$_cand" ]; then
        printf 'Error: unexpected symlink or non-directory backup artifact found: %s\n' "$_cand" >&2
        exit 1
      fi
      _backup_count=$((_backup_count + 1))
      FOUND_BACKUP="$_cand"
    done
    if [ "$_backup_count" -gt 1 ]; then
      printf 'Error: multiple interrupted installation backups found in %s; refusing ambiguous cleanup.\n' "$TARGET_PARENT" >&2
      exit 1
    fi
    if [ "$_backup_count" -eq 1 ]; then
      if validate_install_dir "$FOUND_BACKUP" >/dev/null 2>&1; then
        BACKUP_KIND="install"
      elif is_recoverable_empty_backup "$FOUND_BACKUP"; then
        BACKUP_KIND="empty"
      else
        printf 'Error: interrupted installation backup at %s is neither a valid Mini Drifters installation nor a verified empty-directory backup; refusing automatic cleanup.\n' "$FOUND_BACKUP" >&2
        exit 1
      fi
    fi

    for _st in "$TARGET_PARENT/.${TARGET_BASE}.staging."*; do
      [ -e "$_st" ] || [ -L "$_st" ] || continue
      if [ -L "$_st" ] || [ ! -d "$_st" ]; then
        printf 'Error: unexpected symlink or non-directory staging artifact found: %s\n' "$_st" >&2
        exit 1
      fi
      if ! is_safe_managed_staging "$_st"; then
        printf 'Error: unexpected or unsafe staging directory found at %s; refusing automatic cleanup.\n' "$_st" >&2
        exit 1
      fi
      HAS_STAGING=1
    done
  fi

  if [ ! -e "$LEX_TARGET" ] && [ ! -L "$LEX_TARGET" ]; then
    TARGET_ABSENT=1
  else
    validate_install_dir "$LEX_TARGET"
  fi

  # Refuse uninstalling while this Mini Drifters binary is actively running (literal fixed-string match).
  if [ "$TARGET_ABSENT" -eq 0 ] || [ "$BACKUP_KIND" = "install" ]; then
    if is_binary_running "$LEX_TARGET/mini-drifters-bin"; then
      printf 'Error: Mini Drifters appears to be running from %s. Close it before uninstalling.\n' "$LEX_TARGET" >&2
      exit 1
    fi
    if [ "$BACKUP_KIND" = "install" ] && is_binary_running "$FOUND_BACKUP/mini-drifters-bin"; then
      printf 'Error: Mini Drifters appears to be running from %s. Close it before uninstalling.\n' "$FOUND_BACKUP" >&2
      exit 1
    fi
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

# --- PHASE 3: INVENTORY-SCOPED, SYMLINK-SAFE APPLICATION & INTERRUPTED-SWAP REMOVAL ---

if [ "$DESKTOP_ONLY" -eq 0 ]; then
  # Leave the target directory before deleting its contents.
  cd "$LEX_HOME" 2>/dev/null || cd /tmp

  if [ "$TARGET_ABSENT" -eq 1 ]; then
    _cleaned_interrupted=0
    if [ -n "$FOUND_BACKUP" ]; then
      if [ "$BACKUP_KIND" = "install" ]; then
        printf 'Recovering interrupted installation backup %s for ownership-verified removal...\n' "$FOUND_BACKUP"
        mv "$FOUND_BACKUP" "$LEX_TARGET"
        remove_verified_install_dir "$LEX_TARGET"
        _cleaned_interrupted=1
      elif [ "$BACKUP_KIND" = "empty" ]; then
        rmdir -- "$FOUND_BACKUP"
        printf 'Removed interrupted empty-directory backup: %s\n' "$FOUND_BACKUP"
        _cleaned_interrupted=1
      fi
    fi
    if [ "$HAS_STAGING" -eq 1 ]; then
      for _st in "$TARGET_PARENT/.${TARGET_BASE}.staging."*; do
        [ -e "$_st" ] || [ -L "$_st" ] || continue
        remove_verified_staging_dir "$_st"
        _cleaned_interrupted=1
      done
    fi
    if [ -f "$TXN_FILE" ] && [ ! -L "$TXN_FILE" ]; then
      rm -f -- "$TXN_FILE"
      _cleaned_interrupted=1
    fi
    if [ "$_cleaned_interrupted" -eq 0 ]; then
      printf 'Application directory was already absent: %s\n' "$LEX_TARGET"
    fi
  else
    remove_verified_install_dir "$LEX_TARGET"
    if [ -n "$FOUND_BACKUP" ]; then
      if [ "$BACKUP_KIND" = "install" ]; then
        remove_verified_install_dir "$FOUND_BACKUP"
      elif [ "$BACKUP_KIND" = "empty" ]; then
        rmdir -- "$FOUND_BACKUP"
      fi
    fi
    if [ "$HAS_STAGING" -eq 1 ]; then
      for _st in "$TARGET_PARENT/.${TARGET_BASE}.staging."*; do
        [ -e "$_st" ] || [ -L "$_st" ] || continue
        remove_verified_staging_dir "$_st"
      done
    fi
    if [ -f "$TXN_FILE" ] && [ ! -L "$TXN_FILE" ]; then
      rm -f -- "$TXN_FILE"
    fi
  fi
else
  printf 'Kept application directory (--desktop-only): %s\n' "$LEX_TARGET"
fi

cleanup_lock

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
