#!/usr/bin/env bash
# Comprehensive Linux x86-64 packaging, security, installation, spaces-in-path,
# upgrade, save-preservation, uninstall, reinstall, and native runtime check for
# the Mini Drifters standalone .tar.gz release candidate.
set -euo pipefail

EXPECTED_SHA=""
TAR_PATH=""

while [ "$#" -gt 0 ]; do
  case "$1" in
    --expected-sha256)
      EXPECTED_SHA="${2:?--expected-sha256 requires a 64-char hex digest}"
      shift 2
      ;;
    --expected-sha256=*)
      EXPECTED_SHA="${1#--expected-sha256=}"
      shift
      ;;
    -*)
      echo "Usage: verify-linux-package.sh [--expected-sha256 <sha256>] <path-to-tar.gz>" >&2
      exit 2
      ;;
    *)
      if [ -n "$TAR_PATH" ]; then
        echo "Usage: verify-linux-package.sh [--expected-sha256 <sha256>] <path-to-tar.gz>" >&2
        exit 2
      fi
      TAR_PATH="$1"
      shift
      ;;
  esac
done

if [ -z "$TAR_PATH" ]; then
  echo "Usage: verify-linux-package.sh [--expected-sha256 <sha256>] <path-to-tar.gz>" >&2
  exit 2
fi

SHA_PATH="${TAR_PATH}.sha256"

WORKDIR="$(mktemp -d /tmp/md-standalone-verify-XXXXXX)"
trap 'rm -rf "$WORKDIR"' EXIT

echo "=== 1. Checksum verification ==="
ACTUAL_SHA="$(sha256sum "$TAR_PATH" | awk '{print $1}')"
if [ -n "$EXPECTED_SHA" ]; then
  if [ "$ACTUAL_SHA" != "$EXPECTED_SHA" ]; then
    echo "FAIL: archive SHA-256 mismatch: expected $EXPECTED_SHA, got $ACTUAL_SHA" >&2
    exit 1
  fi
  echo "Pinned SHA-256 matched: $ACTUAL_SHA"
fi
(cd "$(dirname "$TAR_PATH")" && sha256sum -c "$(basename "$SHA_PATH")")

echo "=== 2. Archive security & structure audit ==="
python3 - "$TAR_PATH" <<'PY'
import sys, tarfile

tar_path = sys.argv[1]
with tarfile.open(tar_path, 'r:gz') as tf:
    members = tf.getmembers()
    assert len(members) > 0, 'archive is empty'
    roots = set()
    seen = set()
    for m in members:
        assert '\x00' not in m.name, f'NUL byte in {m.name}'
        assert not m.name.startswith('/'), f'absolute path in tar: {m.name}'
        assert '\\' not in m.name, f'backslash in tar: {m.name}'
        parts = m.name.rstrip('/').split('/')
        assert all(p not in ('', '.', '..') for p in parts), f'unsafe path segment in tar: {m.name}'
        clean = '/'.join(parts)
        assert clean not in seen, f'duplicate tar member: {clean}'
        seen.add(clean)
        roots.add(parts[0])
        assert not m.issym(), f'unexpected symlink in archive: {m.name} -> {m.linkname}'
        assert not m.islnk(), f'unexpected hardlink in archive: {m.name} -> {m.linkname}'
        assert m.isreg() or m.isdir(), f'unsupported special tar member type ({m.type}): {m.name}'
        assert not m.mode & 0o7022, f'privileged or group/world-writable mode: {m.name} ({m.mode:o})'
    assert len(roots) == 1, f'expected 1 top-level root dir, got {roots}'
    print(f'Archive security audit passed: {len(members)} unique regular/dir entries under single root "{next(iter(roots))}"')
PY

echo "=== 3. Clean extraction into path containing spaces & POSIX layout ==="
EXTRACT_DIR="$WORKDIR/My Downloads/Extracted Archive"
mkdir -p "$EXTRACT_DIR"
tar -xzf "$TAR_PATH" -C "$EXTRACT_DIR"
APP_DIR="$(find "$EXTRACT_DIR" -mindepth 1 -maxdepth 1 -type d | head -n 1)"
echo "Extracted: $APP_DIR"

for bin in mini-drifters mini-drifters-bin install.sh install-desktop-entry.sh uninstall.sh chrome-sandbox chrome_crashpad_handler; do
  if [ ! -x "$APP_DIR/$bin" ]; then
    echo "FAIL: expected executable missing or not +x: $bin" >&2
    exit 1
  fi
done

for shfile in mini-drifters install.sh install-desktop-entry.sh uninstall.sh; do
  if grep -q $'\r' "$APP_DIR/$shfile"; then
    echo "FAIL: CR byte found in $shfile" >&2
    exit 1
  fi
  if grep -Eq 'exec[[:space:]].*--no-sandbox' "$APP_DIR/$shfile"; then
    echo "FAIL: --no-sandbox found in $shfile" >&2
    exit 1
  fi
done

if [ -e "$APP_DIR/resources/default_app.asar" ]; then
  echo "FAIL: default_app.asar should have been removed" >&2
  exit 1
fi

for req in \
  LICENSE \
  LICENSES.chromium.html \
  README-STEAMDECK.txt \
  licenses/THIRD-PARTY-LICENSES.md \
  licenses/LICENSE-MINI-DRIFTERS.txt \
  licenses/LICENSE-AUDIO.md \
  licenses/AUDIO-ATTRIBUTION.md \
  licenses/RADIO-ATTRIBUTION.md \
  artwork/icon-256x256.png \
  artwork/cover-portrait-600x900.png \
  artwork/cover-landscape-920x430.png \
  artwork/hero-3840x1240.png \
  artwork/logo-1280x720.png \
  artwork/README.txt \
  resources/app/manifest.json \
  resources/app/install-inventory.sha256 \
  resources/app/assets/icon-512.png \
  resources/app/assets/icon-256.png; do
  if [ ! -f "$APP_DIR/$req" ]; then
    echo "FAIL: required file missing: $req" >&2
    exit 1
  fi
done

echo "=== 4. Complete package inventory & 81-file canonical gameplay SHA-256 verification ==="
(cd "$APP_DIR" && sha256sum -c resources/app/install-inventory.sha256 >/dev/null)
python3 - "$APP_DIR/resources/app" <<'PY'
import hashlib, json, os, sys

app_root = sys.argv[1]
manifest = json.load(open(os.path.join(app_root, 'manifest.json'), 'r', encoding='utf-8'))
game_root = os.path.join(app_root, 'game')
files = manifest['files']
assert len(files) == manifest['fileCount'] == 81, f'unexpected file count: {len(files)}'
total = 0
for entry in files:
    p = os.path.join(game_root, entry['path'])
    assert os.path.isfile(p) and not os.path.islink(p), f'missing or symlink: {entry["path"]}'
    data = open(p, 'rb').read()
    assert len(data) == entry['bytes'], f'size mismatch: {entry["path"]}'
    digest = hashlib.sha256(data).hexdigest()
    assert digest == entry['sha256'], f'sha256 mismatch: {entry["path"]}'
    total += len(data)
assert total == manifest['totalBytes'], f'totalBytes mismatch: {total} != {manifest["totalBytes"]}'
html = open(os.path.join(game_root, 'index.html'), 'r', encoding='utf-8').read()
ver = manifest['gameVersion']
assert f'<title>Mini Drifters v{ver}</title>' in html
assert f'<span class="release-version">v{ver}</span>' in html
print(f'Verified {len(files)}/{len(files)} packaged game assets by SHA-256 ({total} bytes, v{ver})')
PY

echo "=== 5. ELF binary & shared library inventory (ldd) ==="
file "$APP_DIR/mini-drifters-bin" || true
LDD_OUT="$(ldd "$APP_DIR/mini-drifters-bin" 2>&1 || true)"
echo "$LDD_OUT"
MISSING_LIBS="$(printf '%s\n' "$LDD_OUT" | grep 'not found' || true)"

echo "=== 6. Install, spaces-in-path, repeated install, upgrade, uninstall, reinstall & purge ==="
FAKE_HOME="$WORKDIR/User Home"
mkdir -p "$FAKE_HOME/.config/mini-drifters"
printf '{"sentinel":"prototype-save-preserved"}\n' > "$FAKE_HOME/.config/mini-drifters/sentinel.json"

run_env() {
  HOME="$FAKE_HOME" XDG_DATA_HOME="$FAKE_HOME/.local/share" XDG_CONFIG_HOME="$FAKE_HOME/.config" "$@"
}

# 6a. Default install into "$FAKE_HOME/Applications/MiniDrifters"
run_env "$APP_DIR/install.sh"
INSTALLED="$FAKE_HOME/Applications/MiniDrifters"
DESKTOP_FILE="$FAKE_HOME/.local/share/applications/mini-drifters.desktop"
ICON_256="$FAKE_HOME/.local/share/icons/hicolor/256x256/apps/mini-drifters.png"
ICON_512="$FAKE_HOME/.local/share/icons/hicolor/512x512/apps/mini-drifters.png"

test -x "$INSTALLED/mini-drifters"
test -x "$INSTALLED/mini-drifters-bin"
test -f "$DESKTOP_FILE"
test -f "$ICON_256"
test -f "$ICON_512"
grep -q '^Name=Mini Drifters$' "$DESKTOP_FILE"
grep -q '^StartupWMClass=mini-drifters$' "$DESKTOP_FILE"
grep -q 'Applications/MiniDrifters/mini-drifters"' "$DESKTOP_FILE"
test -f "$FAKE_HOME/.config/mini-drifters/sentinel.json"

# 6b. Repeated install / safe upgrade (preserving target path, desktop entry, and saves)
printf 'old-marker\n' > "$INSTALLED/.previous-version-marker"
run_env "$APP_DIR/install.sh"
test ! -e "$INSTALLED/.previous-version-marker"
test -x "$INSTALLED/mini-drifters"
test -f "$DESKTOP_FILE"
test -f "$FAKE_HOME/.config/mini-drifters/sentinel.json"
echo "Upgrade cleanly replaced app files while preserving shortcut target and saves."

# 6c. Default uninstall removes app files + desktop entry + icons, preserves saves
run_env "$INSTALLED/uninstall.sh"
test ! -e "$INSTALLED"
test ! -e "$DESKTOP_FILE"
test ! -e "$ICON_256"
test ! -e "$ICON_512"
test -f "$FAKE_HOME/.config/mini-drifters/sentinel.json"
echo "Default uninstall removed app + desktop entry while preserving saves."

# 6d. Reinstall into a custom path containing spaces
SPACE_TARGET="$FAKE_HOME/My Games/Mini Drifters (Deck)"
run_env "$APP_DIR/install.sh" --dir "$SPACE_TARGET"
test -x "$SPACE_TARGET/mini-drifters"
test -f "$DESKTOP_FILE"
grep -q 'My Games/Mini Drifters (Deck)/mini-drifters"' "$DESKTOP_FILE"
test -f "$FAKE_HOME/.config/mini-drifters/sentinel.json"
echo "Custom space-containing install path verified."

# 6e. Safety check: install.sh refuses non-empty unrelated directory
UNRELATED="$FAKE_HOME/Unrelated Folder"
mkdir -p "$UNRELATED"
printf 'keep\n' > "$UNRELATED/important.txt"
if run_env "$APP_DIR/install.sh" --dir "$UNRELATED" 2>/dev/null; then
  echo "FAIL: install.sh should refuse installing over unrelated non-empty directory" >&2
  exit 1
fi
test -f "$UNRELATED/important.txt"

# 6f. Uninstall with --desktop-only keeps app files and saves
run_env "$SPACE_TARGET/uninstall.sh" --desktop-only
test -x "$SPACE_TARGET/mini-drifters"
test ! -e "$DESKTOP_FILE"
test -f "$FAKE_HOME/.config/mini-drifters/sentinel.json"

# 6g. Explicit --purge-saves removes app + saves when explicitly requested
run_env "$SPACE_TARGET/uninstall.sh" --purge-saves
test ! -e "$SPACE_TARGET"
test ! -e "$FAKE_HOME/.config/mini-drifters"
echo "Explicit --purge-saves removed app and save data cleanly."

echo "=== 7. Native Linux binary execution check ==="
HOSTED=false
if [[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted ]]; then
  HOSTED=true
  echo "=== Hosted namespace diagnostics (read-only) ==="
  started="$(date -u '+%Y-%m-%d %H:%M:%S UTC')"
  hosted_diagnostics_cleanup() {
    local result=$?
    echo "=== AppArmor and kernel sandbox messages ==="
    if sudo -n journalctl -k --since "$started" --no-pager > "$WORKDIR/kernel.log"; then
      grep -E 'apparmor=|audit:|mini-drifters-bin|seccomp' "$WORKDIR/kernel.log" || true
    else
      echo "Kernel journal unavailable"
    fi
    rm -rf "$WORKDIR"
    exit "$result"
  }
  trap hosted_diagnostics_cleanup EXIT
  ulimit -c 0
  cat /etc/os-release
  uname -a
  printf 'ImageOS=%s ImageVersion=%s\n' "${ImageOS:-unknown}" "${ImageVersion:-unknown}"
  id
  cat /proc/self/attr/current || true
  sudo -n aa-status || true
  if [[ -r "/boot/config-$(uname -r)" ]]; then
    grep -E '^CONFIG_(USER_NS|PID_NS|NET_NS|SECURITY_APPARMOR|SECCOMP_FILTER)=' "/boot/config-$(uname -r)" || true
  fi
  for key in kernel.apparmor_restrict_unprivileged_userns kernel.unprivileged_userns_clone \
      user.max_user_namespaces user.max_pid_namespaces user.max_net_namespaces; do
    sysctl "$key" || true
  done
  findmnt -T "$APP_DIR" -no TARGET,FSTYPE,OPTIONS
  stat -c '%U:%G %a %n' "$APP_DIR/mini-drifters-bin" "$APP_DIR/chrome-sandbox"
  for namespace in --user --pid --net; do
    probe_rc=0
    unshare --map-current-user "$namespace" --fork -- /usr/bin/true || probe_rc=$?
    printf 'Unprivileged namespace probe %s exit=%s\n' "$namespace" "$probe_rc"
  done
fi
if [ -z "$MISSING_LIBS" ]; then
  if [ "$(id -u)" -eq 0 ]; then
    echo "FAIL: Electron runtime verification requires an unprivileged user." >&2
    exit 1
  fi
  echo "All Linux shared libraries satisfied — running native Linux binary checks!"
  LAUNCHER="$APP_DIR/mini-drifters"
  run_env "$LAUNCHER" --version
  run_env "$LAUNCHER" --help >/dev/null
  run_env "$LAUNCHER" --verify-assets >/dev/null
  RENDERER_CHECK="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)/verify-linux-renderer.py"
  if "$HOSTED"; then
    echo "=== Hosted renderer sandbox check ==="
    run_env dbus-run-session -- xvfb-run -a python3 "$RENDERER_CHECK" "$LAUNCHER" "$WORKDIR/connected-profile"
  fi
  echo "=== Sandboxed Electron in a rootless network-disabled namespace ==="
  # An identity mapping preserves the non-root UID seen by Electron.
  run_env unshare --map-current-user --net -- bash -euo pipefail -c '
    launcher=$1
    runner_uid=$2
    host_netns=$3
    test "$(id -u)" = "$runner_uid"
    test "$runner_uid" != 0
    netns="$(readlink /proc/self/ns/net)"
    test "$netns" != "$host_netns"
    printf "Host network namespace %s | isolated %s | UID %s\n" "$host_netns" "$netns" "$runner_uid"
    ip -brief link show
    test "$(ip -o link show | cut -d: -f2 | xargs)" = lo
    test -z "$(ip -o link show up)"
    test -z "$(ip -4 route show table all)"
    test -z "$(ip -6 route show table all)"
    "$launcher" --version
    "$launcher" --verify-assets >/dev/null
    if "$4"; then
      dbus-run-session -- xvfb-run -a python3 "$5" "$launcher" "$6"
    fi
  ' verify-offline "$LAUNCHER" "$(id -u)" "$(readlink /proc/self/ns/net)" "$HOSTED" "$RENDERER_CHECK" "$WORKDIR/offline-profile"
  echo "OFFLINE_NAMESPACE_PASS"
  echo "NATIVE_LINUX_BINARY_EXECUTED=true"
else
  if "$HOSTED"; then
    echo "FAIL: hosted qualification requires all Electron shared libraries." >&2
    exit 1
  fi
  echo "Host Linux environment lacks shared libraries required to execute Electron ELF binary directly:"
  printf '%s\n' "$MISSING_LIBS"
  echo "NATIVE_LINUX_BINARY_EXECUTED=false"
fi

echo "LINUX_PACKAGE_VERIFY_PASS"
