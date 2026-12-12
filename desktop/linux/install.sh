#!/usr/bin/env sh
# Mini Drifters — User-local installer and recoverable in-place upgrader for Linux / Steam Deck.
#
# Installs or upgrades Mini Drifters into a stable user-accessible directory
# (default: ~/Applications/MiniDrifters) and creates/updates the user desktop entry
# and application icons.
#
# Safety & recovery guarantees (non-atomic POSIX directory replacement with
# deterministic crash recovery — see FILESYSTEM_SAFETY.md):
#   - Rejects symbolic links in source, target, destination parents, and XDG paths.
#   - Refuses any overlap between the application target and saved game data
#     ($XDG_CONFIG_HOME/mini-drifters) across lexical, physical, and absent paths.
#   - Validates the complete source AND staged package inventory by SHA-256,
#     exact file list (no unexpected or missing files), executable modes, and
#     manifest.json schema before modifying any existing installation.
#   - Serializes concurrent runs via an exclusive sibling lock directory.
#   - Detects and deterministically recovers from an interrupted prior upgrade
#     (e.g. SIGKILL between backup and promotion) on retry.
#   - Retains the backup of the previous working installation until promotion,
#     post-install verification, AND desktop registration all succeed; rolls back
#     automatically if any post-swap step fails.
#   - Requires no root privileges, no internet access, and never edits Steam config files.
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

# Require core POSIX/GNU utilities before touching anything.
for _cmd in dirname basename mkdir rmdir rm cp mv chmod mktemp find sort sed awk grep cmp sha256sum; do
  if ! command -v "$_cmd" >/dev/null 2>&1; then
    printf 'Error: required system utility not found in PATH: %s\n' "$_cmd" >&2
    exit 1
  fi
done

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

# Resolve deepest existing ancestor physically (following symlinks for alias detection)
# and append any non-existent trailing path components. Used strictly for overlap detection.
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

# Validate identity of an existing installation eligible for upgrade or recovery.
is_valid_existing_install() {
  _dir="$1"
  [ -d "$_dir" ] && [ ! -L "$_dir" ] || return 1
  for _f in "mini-drifters" "mini-drifters-bin" "resources/app/manifest.json" "resources/app/package.json"; do
    [ -f "$_dir/$_f" ] && [ ! -L "$_dir/$_f" ] || return 1
  done
  [ ! -L "$_dir/resources" ] && [ -d "$_dir/resources" ] || return 1
  [ ! -L "$_dir/resources/app" ] && [ -d "$_dir/resources/app" ] || return 1
  grep -q '"name"[[:space:]]*:[[:space:]]*"mini-drifters"' "$_dir/resources/app/package.json" 2>/dev/null || return 1
  grep -q '"main"[[:space:]]*:[[:space:]]*"main.cjs"' "$_dir/resources/app/package.json" 2>/dev/null || return 1
  grep -q '"edition"[[:space:]]*:[[:space:]]*"standalone-linux-x64"' "$_dir/resources/app/manifest.json" 2>/dev/null || return 1
  return 0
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

# Strict full-tree verification of a source or staged Mini Drifters package:
#   - Zero symlinks or special files anywhere in tree
#   - Valid resources/app/install-inventory.sha256 format, no traversal/duplicates, core files present
#   - Exact set of regular files matches inventory + install-inventory.sha256 (zero missing, zero extra)
#   - Every regular file's SHA-256 matches install-inventory.sha256
#   - Required executables have +x permissions
#   - resources/app/manifest.json parses as valid schema matching game hashes & index.html version
verify_package_tree() {
  _tree="$1"
  _label="$2"
  if [ -L "$_tree" ] || [ ! -d "$_tree" ]; then
    printf 'Error: %s directory is missing or is a symbolic link: %s\n' "$_label" "$_tree" >&2
    return 1
  fi

  _bad_entries="$(find "$_tree" \( -type l -o \( ! -type f ! -type d \) \) -print 2>/dev/null | sed -n '1,5p' || true)"
  if [ -n "$_bad_entries" ]; then
    printf 'Error: %s contains unsupported symbolic links or special files in %s\n' "$_label" "$_tree" >&2
    return 1
  fi

  for _req_exec in \
    "mini-drifters" \
    "mini-drifters-bin" \
    "install.sh" \
    "install-desktop-entry.sh" \
    "uninstall.sh" \
    "chrome-sandbox" \
    "chrome_crashpad_handler"; do
    if [ ! -f "$_tree/$_req_exec" ] || [ -L "$_tree/$_req_exec" ]; then
      printf 'Error: %s package appears incomplete (missing %s in %s).\n' "$_label" "$_req_exec" "$_tree" >&2
      printf 'Please re-download and extract the archive cleanly before running install.sh.\n' >&2
      return 1
    fi
    if [ ! -x "$_tree/$_req_exec" ]; then
      printf 'Error: %s package file is missing executable permissions (%s in %s).\n' "$_label" "$_req_exec" "$_tree" >&2
      printf 'Make sure the archive was extracted onto a Linux filesystem (such as your home folder), not a FAT32/exFAT drive.\n' >&2
      return 1
    fi
  done

  _inv="$_tree/resources/app/install-inventory.sha256"
  if [ ! -f "$_inv" ] || [ -L "$_inv" ] || [ ! -s "$_inv" ]; then
    printf 'Error: %s is missing a valid package inventory (%s).\n' "$_label" "$_inv" >&2
    return 1
  fi

  # Validate inventory line syntax, path safety, uniqueness, and presence of required core files.
  if ! awk '
    BEGIN {
      bad = 0;
      count = 0;
      req["mini-drifters"] = 1;
      req["mini-drifters-bin"] = 1;
      req["install.sh"] = 1;
      req["install-desktop-entry.sh"] = 1;
      req["uninstall.sh"] = 1;
      req["chrome-sandbox"] = 1;
      req["chrome_crashpad_handler"] = 1;
      req["LICENSE"] = 1;
      req["LICENSES.chromium.html"] = 1;
      req["resources/app/package.json"] = 1;
      req["resources/app/main.cjs"] = 1;
      req["resources/app/policy.cjs"] = 1;
      req["resources/app/preload.cjs"] = 1;
      req["resources/app/manifest.json"] = 1;
      req["resources/app/game/index.html"] = 1;
    }
    {
      if ($0 !~ /^[0-9a-f]{64}  [^\/].*$/) { bad = 1; exit 1; }
      rel = substr($0, 67);
      if (index(rel, "\\") > 0 || rel == "resources/app/install-inventory.sha256") { bad = 1; exit 1; }
      if (rel ~ /(^|\/)\.\.?(\/|$)/ || rel ~ /\/\//) { bad = 1; exit 1; }
      if (seen[rel]++) { bad = 1; exit 1; }
      count++;
    }
    END {
      if (bad || count < 20) exit 1;
      for (k in req) {
        if (!(k in seen)) exit 1;
      }
    }
  ' "$_inv"; then
    printf 'Error: %s package inventory format or core member list is invalid: %s\n' "$_label" "$_inv" >&2
    return 1
  fi

  # Compare exact set of regular files in tree against install-inventory.sha256 + itself.
  _tmp_disk="$(mktemp)"
  _tmp_expect="$(mktemp)"
  _cmp_ok=1
  (
    cd "$_tree" && find . -type f | sed 's|^\./||' | LC_ALL=C sort > "$_tmp_disk"
  ) || _cmp_ok=0
  if [ "$_cmp_ok" -eq 1 ]; then
    {
      sed 's/^[0-9a-f]\{64\}  //' "$_inv"
      printf '%s\n' "resources/app/install-inventory.sha256"
    } | LC_ALL=C sort > "$_tmp_expect" || _cmp_ok=0
  fi
  if [ "$_cmp_ok" -eq 1 ] && ! cmp -s "$_tmp_disk" "$_tmp_expect"; then
    _cmp_ok=0
  fi
  rm -f "$_tmp_disk" "$_tmp_expect"
  if [ "$_cmp_ok" -ne 1 ]; then
    printf 'Error: %s contains missing or unexpected files compared to install-inventory.sha256 (%s).\n' "$_label" "$_tree" >&2
    return 1
  fi

  # Verify cryptographic SHA-256 digest of every file in the package (including manifest.json & all 81 game files).
  if ! (cd "$_tree" && sha256sum -c resources/app/install-inventory.sha256 >/dev/null 2>&1); then
    printf 'Error: %s SHA-256 integrity verification failed in %s.\n' "$_label" "$_tree" >&2
    return 1
  fi

  # Validate manifest.json JSON syntax, schema, and cross-consistency with install-inventory.sha256.
  if command -v python3 >/dev/null 2>&1; then
    if ! python3 - "$_tree" <<'PY'
import json, os, re, sys

tree = sys.argv[1]
inv_path = os.path.join(tree, 'resources', 'app', 'install-inventory.sha256')
manifest_path = os.path.join(tree, 'resources', 'app', 'manifest.json')
index_path = os.path.join(tree, 'resources', 'app', 'game', 'index.html')

inv = {}
with open(inv_path, 'r', encoding='utf-8') as f:
    for line in f:
        line = line.rstrip('\n')
        digest, rel = line[:64], line[66:]
        inv[rel] = digest

def no_dupes(pairs):
    out = {}
    for k, v in pairs:
        if k in out:
            raise ValueError(f'duplicate JSON key: {k}')
        out[k] = v
    return out

with open(manifest_path, 'r', encoding='utf-8') as f:
    manifest = json.load(f, object_pairs_hook=no_dupes)

if not isinstance(manifest, dict):
    sys.exit(1)
if manifest.get('manifestSchemaVersion') != 1:
    sys.exit(1)
if manifest.get('edition') != 'standalone-linux-x64':
    sys.exit(1)
ver = manifest.get('gameVersion')
if not isinstance(ver, str) or not re.fullmatch(r'\d+\.\d+\.\d+', ver):
    sys.exit(1)
files = manifest.get('files')
if not isinstance(files, list) or len(files) == 0 or manifest.get('fileCount') != len(files):
    sys.exit(1)
total = 0
seen = set()
for entry in files:
    if not isinstance(entry, dict):
        sys.exit(1)
    rel = entry.get('path')
    b = entry.get('bytes')
    h = entry.get('sha256')
    if not isinstance(rel, str) or rel in seen or not isinstance(b, int) or b < 0:
        sys.exit(1)
    if not isinstance(h, str) or not re.fullmatch(r'[0-9a-f]{64}', h):
        sys.exit(1)
    if inv.get(f'resources/app/game/{rel}') != h:
        sys.exit(1)
    seen.add(rel)
    total += b
if manifest.get('totalBytes') != total:
    sys.exit(1)
with open(index_path, 'r', encoding='utf-8') as f:
    html = f.read()
if f'<title>Mini Drifters v{ver}</title>' not in html or f'<span class="release-version">v{ver}</span>' not in html:
    sys.exit(1)
PY
    then
      printf 'Error: %s manifest.json schema or version verification failed in %s.\n' "$_label" "$_tree" >&2
      return 1
    fi
  else
    if ! grep -q '"manifestSchemaVersion"[[:space:]]*:[[:space:]]*1' "$_tree/resources/app/manifest.json" 2>/dev/null \
      || ! grep -q '"edition"[[:space:]]*:[[:space:]]*"standalone-linux-x64"' "$_tree/resources/app/manifest.json" 2>/dev/null; then
      printf 'Error: %s manifest.json metadata check failed in %s.\n' "$_label" "$_tree" >&2
      return 1
    fi
  fi

  return 0
}

SCRIPT_PATH="$0"
SCRIPT_ABS="$(make_abs_lexical_path "$SCRIPT_PATH")" || {
  printf 'Error: refusing ambiguous installer path: %s\n' "$SCRIPT_PATH" >&2
  exit 1
}
check_no_symlinks_in_path "$SCRIPT_ABS"
SRC_DIR="$(dirname -- "$SCRIPT_ABS")"

RAW_HOME="${HOME:-}"
if [ -z "$RAW_HOME" ]; then
  printf 'Error: HOME environment variable is not set.\n' >&2
  exit 1
fi
LEX_HOME="$(make_abs_lexical_path "$RAW_HOME")" || {
  printf 'Error: invalid HOME path: %s\n' "$RAW_HOME" >&2
  exit 1
}
TARGET_RAW="$LEX_HOME/Applications/MiniDrifters"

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

# Validate source package integrity BEFORE touching any destination directory.
verify_package_tree "$SRC_DIR" "extracted source"

# Normalize target, save, and desktop paths without following symlinks.
LEX_TARGET="$(make_abs_lexical_path "$TARGET_RAW")" || {
  printf 'Error: refusing unsafe or ambiguous destination path: %s\n' "$TARGET_RAW" >&2
  exit 1
}
check_no_symlinks_in_path "$LEX_TARGET"

RAW_XDG_CONFIG_HOME="${XDG_CONFIG_HOME:-$LEX_HOME/.config}"
LEX_CONFIG="$(make_abs_lexical_path "$RAW_XDG_CONFIG_HOME")" || {
  printf 'Error: invalid XDG_CONFIG_HOME path: %s\n' "$RAW_XDG_CONFIG_HOME" >&2
  exit 1
}
LEX_SAVE="$LEX_CONFIG/mini-drifters"

RAW_XDG_DATA_HOME="${XDG_DATA_HOME:-$LEX_HOME/.local/share}"
LEX_DATA="$(make_abs_lexical_path "$RAW_XDG_DATA_HOME")" || {
  printf 'Error: invalid XDG_DATA_HOME path: %s\n' "$RAW_XDG_DATA_HOME" >&2
  exit 1
}

# Preflight desktop registration paths so broken/symlinked XDG_DATA_HOME fails BEFORE replacement.
check_no_symlinks_in_path "$LEX_DATA/applications/mini-drifters.desktop"
check_no_symlinks_in_path "$LEX_DATA/icons/hicolor/256x256/apps/mini-drifters.png"
check_no_symlinks_in_path "$LEX_DATA/icons/hicolor/512x512/apps/mini-drifters.png"

# Resolve physical paths (including aliases and absent trailing components) for overlap checks.
PHYS_HOME="$(resolve_physical_for_overlap "$LEX_HOME")"
PHYS_TARGET="$(resolve_physical_for_overlap "$LEX_TARGET")"
PHYS_SRC="$(resolve_physical_for_overlap "$SRC_DIR")"
PHYS_CONFIG="$(resolve_physical_for_overlap "$LEX_CONFIG")"
PHYS_SAVE="$(resolve_physical_for_overlap "$LEX_SAVE")"
PHYS_DATA="$(resolve_physical_for_overlap "$LEX_DATA")"

# Refuse protected system or shared user directories.
if is_protected_path "$LEX_TARGET" "$LEX_HOME" || is_protected_path "$PHYS_TARGET" "$PHYS_HOME"; then
  printf 'Error: refusing to install directly into %s. Choose a dedicated subfolder such as %s/Applications/MiniDrifters.\n' "$LEX_TARGET" "$LEX_HOME" >&2
  exit 1
fi

# Refuse ANY overlap between application target and save/config/data directories
# (covers direct nesting, parent nesting, symlink aliases, and absent path components).
if paths_overlap "$LEX_TARGET" "$LEX_SAVE" || paths_overlap "$PHYS_TARGET" "$PHYS_SAVE" \
  || paths_overlap "$LEX_TARGET" "$LEX_CONFIG" || paths_overlap "$PHYS_TARGET" "$PHYS_CONFIG"; then
  printf 'Error: refusing to install into %s because it overlaps with save directory %s.\n' "$LEX_TARGET" "$LEX_SAVE" >&2
  printf 'Application files and persistent saves must remain in separate directories.\n' >&2
  exit 1
fi
if paths_overlap "$LEX_TARGET" "$LEX_DATA" || paths_overlap "$PHYS_TARGET" "$PHYS_DATA"; then
  printf 'Error: refusing to install into %s because it overlaps with XDG_DATA_HOME (%s).\n' "$LEX_TARGET" "$LEX_DATA" >&2
  exit 1
fi

# Handle in-place installation (already extracted directly into target directory).
if [ "$LEX_TARGET" = "$SRC_DIR" ] || [ "$PHYS_TARGET" = "$PHYS_SRC" ]; then
  printf 'Mini Drifters is already located at %s.\n' "$LEX_TARGET"
  "$LEX_TARGET/install-desktop-entry.sh"
  printf 'User save data location: %s\n' "$LEX_SAVE"
  exit 0
fi

# Refuse installing inside or enclosing the source package directory.
if paths_overlap "$LEX_TARGET" "$SRC_DIR" || paths_overlap "$PHYS_TARGET" "$PHYS_SRC"; then
  printf 'Error: refusing destination %s that overlaps with source directory %s.\n' "$LEX_TARGET" "$SRC_DIR" >&2
  exit 1
fi

TARGET_PARENT="$(dirname -- "$LEX_TARGET")"
TARGET_BASE="$(basename -- "$LEX_TARGET")"

# Ensure parent exists (already validated free of symlinks and non-directory components).
mkdir -p "$TARGET_PARENT"
if [ -L "$TARGET_PARENT" ] || [ ! -d "$TARGET_PARENT" ] || [ ! -w "$TARGET_PARENT" ]; then
  printf 'Error: destination parent directory is unsafe or not writable: %s\n' "$TARGET_PARENT" >&2
  exit 1
fi

# Acquire exclusive sibling lock directory to serialize concurrent install/upgrade/uninstall runs.
LOCK_DIR="$TARGET_PARENT/.${TARGET_BASE}.lock"
LOCK_HELD=0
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
  # Check for stale lock from a confirmed-dead process.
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

STAGING_DIR=""
BACKUP_DIR=""
TXN_FILE="$TARGET_PARENT/.${TARGET_BASE}.txn"
SWAPPED=0
PREVIOUS_KIND="none"

safe_remove_managed_sibling() {
  _sib="$1"
  [ -n "$_sib" ] || return 0
  [ ! -L "$_sib" ] || return 0
  [ -d "$_sib" ] || return 0
  _sib_phys="$(resolve_physical_for_overlap "$_sib")"
  if paths_overlap "$_sib" "$LEX_SAVE" || paths_overlap "$_sib_phys" "$PHYS_SAVE"; then
    return 1
  fi
  rm -rf -- "$_sib"
}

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
  if is_empty_dir "$_st" || is_valid_existing_install "$_st"; then
    return 0
  fi
  return 1
}

cleanup_on_exit() {
  _rc=$?
  if [ -n "$STAGING_DIR" ] && [ -d "$STAGING_DIR" ] && [ ! -L "$STAGING_DIR" ]; then
    safe_remove_managed_sibling "$STAGING_DIR" 2>/dev/null || true
  fi
  if [ -f "$TXN_FILE" ] && [ ! -L "$TXN_FILE" ]; then
    if [ "$_rc" -eq 0 ]; then
      rm -f "$TXN_FILE" 2>/dev/null || true
    elif [ "$SWAPPED" -eq 0 ] && { [ -z "$BACKUP_DIR" ] || { [ ! -e "$BACKUP_DIR" ] && [ ! -L "$BACKUP_DIR" ]; }; }; then
      rm -f "$TXN_FILE" 2>/dev/null || true
    fi
  fi
  if [ "$LOCK_HELD" -eq 1 ]; then
    rm -f "$LOCK_DIR/pid" 2>/dev/null || true
    rmdir "$LOCK_DIR" 2>/dev/null || true
  fi
}
trap cleanup_on_exit EXIT

acquire_lock

# Deterministic recovery from any prior interrupted upgrade or install (e.g. SIGKILL mid-swap).
recover_interrupted_upgrade() {
  if [ -L "$TXN_FILE" ] || { [ -e "$TXN_FILE" ] && [ ! -f "$TXN_FILE" ]; }; then
    printf 'Error: refusing unsafe or symlinked transaction file: %s\n' "$TXN_FILE" >&2
    exit 1
  fi
  if [ -f "$TXN_FILE" ]; then
    _txn_target_check="$(read_txn_field "$TXN_FILE" "target" 2>/dev/null || true)"
    if [ "$_txn_target_check" != "$LEX_TARGET" ]; then
      printf 'Error: transaction file %s is malformed or targets a different installation; refusing automatic recovery.\n' "$TXN_FILE" >&2
      exit 1
    fi
  fi

  _backup_count=0
  _only_backup=""
  for _cand in "$TARGET_PARENT/.${TARGET_BASE}.previous."*; do
    [ -e "$_cand" ] || [ -L "$_cand" ] || continue
    if [ -L "$_cand" ] || [ ! -d "$_cand" ]; then
      printf 'Error: unexpected non-directory backup artifact found: %s\n' "$_cand" >&2
      exit 1
    fi
    _backup_count=$((_backup_count + 1))
    _only_backup="$_cand"
  done

  if [ "$_backup_count" -gt 1 ]; then
    printf 'Error: multiple prior backup directories found in %s; refusing to guess. Inspect and resolve manually.\n' "$TARGET_PARENT" >&2
    exit 1
  fi

  # Validate any leftover staging directories before deleting them so unrelated files are never removed.
  for _old_stage in "$TARGET_PARENT/.${TARGET_BASE}.staging."*; do
    [ -e "$_old_stage" ] || [ -L "$_old_stage" ] || continue
    if [ -L "$_old_stage" ] || [ ! -d "$_old_stage" ]; then
      printf 'Error: unexpected symlink or file at staging path: %s\n' "$_old_stage" >&2
      exit 1
    fi
    if ! is_safe_managed_staging "$_old_stage"; then
      printf 'Error: unexpected or unsafe staging directory found at %s; refusing automatic removal.\n' "$_old_stage" >&2
      exit 1
    fi
  done

  if [ "$_backup_count" -eq 1 ]; then
    if [ ! -e "$LEX_TARGET" ] && [ ! -L "$LEX_TARGET" ]; then
      # Interrupted between moving target->backup and moving staging->target: restore backup deterministically.
      if is_valid_existing_install "$_only_backup"; then
        printf 'Recovering interrupted prior upgrade from %s...\n' "$_only_backup"
        mv "$_only_backup" "$LEX_TARGET"
      elif is_recoverable_empty_backup "$_only_backup"; then
        printf 'Recovering interrupted prior installation over empty target from %s...\n' "$_only_backup"
        mv "$_only_backup" "$LEX_TARGET"
      else
        printf 'Error: interrupted upgrade backup at %s is neither a valid Mini Drifters installation nor a verified empty-directory backup; refusing automatic recovery.\n' "$_only_backup" >&2
        exit 1
      fi
    elif is_valid_existing_install "$LEX_TARGET"; then
      # Interrupted after promotion before backup cleanup: verify target is intact before discarding old backup.
      if is_valid_existing_install "$_only_backup"; then
        safe_remove_managed_sibling "$_only_backup"
      elif is_recoverable_empty_backup "$_only_backup"; then
        rmdir -- "$_only_backup"
      else
        printf 'Error: orphaned backup %s is neither a valid Mini Drifters installation nor a verified empty-directory backup; refusing to delete it.\n' "$_only_backup" >&2
        exit 1
      fi
    else
      printf 'Error: both an incomplete target (%s) and a backup (%s) exist; refusing to overwrite automatically.\n' "$LEX_TARGET" "$_only_backup" >&2
      exit 1
    fi
  fi

  # Now remove verified leftover staging directories and clear the recovered transaction marker.
  for _old_stage in "$TARGET_PARENT/.${TARGET_BASE}.staging."*; do
    [ -e "$_old_stage" ] || [ -L "$_old_stage" ] || continue
    safe_remove_managed_sibling "$_old_stage"
  done

  if [ -f "$TXN_FILE" ] && [ ! -L "$TXN_FILE" ]; then
    rm -f "$TXN_FILE"
  fi
}

recover_interrupted_upgrade

# Re-check target after recovery and guard against overwriting unrelated or partial directories.
IS_UPGRADE=0
PREVIOUS_KIND="none"
if [ -L "$LEX_TARGET" ]; then
  printf 'Error: destination is a symbolic link: %s\n' "$LEX_TARGET" >&2
  exit 1
fi
if [ -e "$LEX_TARGET" ]; then
  if [ ! -d "$LEX_TARGET" ]; then
    printf 'Error: destination exists and is not a directory: %s\n' "$LEX_TARGET" >&2
    exit 1
  fi
  if [ -n "$(ls -A "$LEX_TARGET" 2>/dev/null)" ]; then
    if is_valid_existing_install "$LEX_TARGET"; then
      IS_UPGRADE=1
      PREVIOUS_KIND="install"
    else
      printf 'Error: destination directory is not empty and does not look like an existing Mini Drifters installation: %s\n' "$LEX_TARGET" >&2
      printf 'Choose an empty or dedicated folder with --dir.\n' >&2
      exit 1
    fi
  else
    PREVIOUS_KIND="empty"
  fi
fi

# Refuse upgrading while this Mini Drifters binary is actively running (literal fixed-string match).
if [ "$IS_UPGRADE" -eq 1 ]; then
  if is_binary_running "$LEX_TARGET/mini-drifters-bin"; then
    printf 'Error: Mini Drifters appears to be running from %s.\n' "$LEX_TARGET" >&2
    printf 'Close Mini Drifters first, then re-run ./install.sh to upgrade cleanly.\n' >&2
    exit 1
  fi
fi

# Create unique private (0700) staging directory on the same filesystem as target.
STAGING_DIR="$(mktemp -d "$TARGET_PARENT/.${TARGET_BASE}.staging.XXXXXXXX")"
STAGE_TOKEN="${STAGING_DIR##*.}"
BACKUP_DIR="$TARGET_PARENT/.${TARGET_BASE}.previous.${STAGE_TOKEN}"
if [ -e "$BACKUP_DIR" ] || [ -L "$BACKUP_DIR" ]; then
  printf 'Error: backup path unexpectedly exists: %s\n' "$BACKUP_DIR" >&2
  exit 1
fi

# Record transaction metadata before staging copy and directory transitions so even
# SIGKILL during copy or swap leaves verifiable recovery metadata on disk.
if [ -L "$TXN_FILE" ] || { [ -e "$TXN_FILE" ] && [ ! -f "$TXN_FILE" ]; }; then
  printf 'Error: refusing unsafe or symlinked transaction file path: %s\n' "$TXN_FILE" >&2
  exit 1
fi
printf 'version=1\ntarget=%s\nstaging=%s\nbackup=%s\nprevious_kind=%s\n' \
  "$LEX_TARGET" "$STAGING_DIR" "$BACKUP_DIR" "$PREVIOUS_KIND" > "$TXN_FILE"

# Copy payload into staging preserving permissions and timestamps.
cp -a "$SRC_DIR/." "$STAGING_DIR/"

# Full cryptographic and structural verification of the staged tree BEFORE touching live target.
if ! verify_package_tree "$STAGING_DIR" "staged installation"; then
  printf 'Error: staged installation verification failed in %s; existing installation untouched.\n' "$STAGING_DIR" >&2
  exit 1
fi

# Ensure staged directory itself has standard 0755 permissions (mktemp creates 0700).
chmod 0755 "$STAGING_DIR"

rollback_to_backup() {
  _reason="$1"
  printf 'Error: %s; rolling back.\n' "$_reason" >&2
  if [ "$SWAPPED" -eq 1 ] && [ -d "$LEX_TARGET" ] && [ ! -L "$LEX_TARGET" ]; then
    _failed_stage="$TARGET_PARENT/.${TARGET_BASE}.staging.rollback.${STAGE_TOKEN}"
    if mv "$LEX_TARGET" "$_failed_stage" 2>/dev/null; then
      safe_remove_managed_sibling "$_failed_stage" 2>/dev/null || true
    fi
  fi
  if [ -d "$BACKUP_DIR" ] && [ ! -L "$BACKUP_DIR" ] && [ ! -e "$LEX_TARGET" ] && [ ! -L "$LEX_TARGET" ]; then
    if ! mv "$BACKUP_DIR" "$LEX_TARGET"; then
      printf 'CRITICAL: rollback failed; previous installation remains preserved at: %s\n' "$BACKUP_DIR" >&2
    fi
  fi
}

# Step 1: Move existing target (if present) aside to BACKUP_DIR.
if [ -d "$LEX_TARGET" ]; then
  mv "$LEX_TARGET" "$BACKUP_DIR"
fi

# Step 2: Promote validated staging directory into LEX_TARGET.
if ! mv "$STAGING_DIR" "$LEX_TARGET"; then
  rollback_to_backup "failed to move staged installation into $LEX_TARGET"
  exit 1
fi
STAGING_DIR=""
SWAPPED=1

# Step 3: Post-promotion sanity check + user desktop entry & icon registration.
# Backup stays preserved until BOTH succeed!
if [ ! -x "$LEX_TARGET/mini-drifters" ] || [ ! -x "$LEX_TARGET/mini-drifters-bin" ] || [ ! -x "$LEX_TARGET/install-desktop-entry.sh" ]; then
  rollback_to_backup "promoted installation failed post-move executable check"
  exit 1
fi

if ! "$LEX_TARGET/install-desktop-entry.sh"; then
  rollback_to_backup "desktop entry registration failed"
  exit 1
fi

# Step 4: Full success — safely discard backup and transaction marker.
if [ -d "$BACKUP_DIR" ] && [ ! -L "$BACKUP_DIR" ]; then
  if [ "$PREVIOUS_KIND" = "empty" ] && is_empty_dir "$BACKUP_DIR"; then
    if ! rmdir -- "$BACKUP_DIR"; then
      printf 'Warning: installation succeeded at %s, but empty backup directory cleanup failed (%s). Re-run ./install.sh to finish cleanup.\n' "$LEX_TARGET" "$BACKUP_DIR" >&2
      exit 1
    fi
  else
    if ! safe_remove_managed_sibling "$BACKUP_DIR"; then
      printf 'Warning: installation succeeded at %s, but previous backup cleanup failed (%s). Re-run ./install.sh to finish cleanup.\n' "$LEX_TARGET" "$BACKUP_DIR" >&2
      exit 1
    fi
  fi
fi
rm -f "$TXN_FILE"
SWAPPED=0

printf '\n'
if [ "$IS_UPGRADE" -eq 1 ]; then
  printf 'Mini Drifters upgraded successfully at: %s\n' "$LEX_TARGET"
  printf 'Your existing saves (%s), Steam shortcut, controller layout, and Steam artwork are preserved.\n' "$LEX_SAVE"
else
  printf 'Mini Drifters installed successfully at: %s\n' "$LEX_TARGET"
  printf 'User save data will be stored separately in: %s\n' "$LEX_SAVE"
  printf 'Ready-to-use Steam library artwork is in: %s/artwork\n' "$LEX_TARGET"
  printf '\nNext steps on Steam Deck:\n'
  printf '  1. Open Steam (Desktop Mode) -> Games -> Add a Non-Steam Game -> select Mini Drifters.\n'
  printf '     (Leave Compatibility / Proton unchecked — native Linux build.)\n'
  printf '  2. Optional: assign the artwork in %s/artwork (see artwork/README.txt).\n' "$LEX_TARGET"
  printf '  3. Return to Gaming Mode, set controller layout to "Gamepad with Joystick Trackpad", and play.\n'
fi
