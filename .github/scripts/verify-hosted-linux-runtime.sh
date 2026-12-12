#!/usr/bin/env bash
# Narrowly scoped GitHub-hosted Ubuntu 24.04 runtime verifier shared by
# `.github/workflows/standalone-linux.yml` (qualification) and
# `.github/workflows/stage-standalone-release.yml` (draft-release staging).
#
# Security contract:
#   - Runs ONLY on disposable GitHub-hosted Linux runners as an unprivileged user.
#   - Never weakens the production archive, never passes `--no-sandbox` (except
#     as a negative refusal assertion expecting exit code 2), never sets setuid
#     on `chrome-sandbox`, never disables AppArmor globally, and never modifies
#     `kernel.apparmor_restrict_unprivileged_userns`.
#   - On Ubuntu 24.04+ where `kernel.apparmor_restrict_unprivileged_userns=1`,
#     stages a digest-verified, byte-identical runtime copy into a root-owned
#     `0755` temporary directory (unmodifiable by the unprivileged runner user)
#     and loads a single-executable AppArmor 4.0 `userns,` profile for that path
#     only, removing the profile and temporary directory unconditionally on EXIT.
set -euo pipefail

app_dir="${1:?missing audited extraction path}"
work_dir="${2:?missing verifier work directory}"
scripts_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
runner_uid="$(id -u)"
runner_gid="$(id -g)"

if [[ "${GITHUB_ACTIONS:-}" != true || "${RUNNER_ENVIRONMENT:-}" != github-hosted || "$runner_uid" == 0 ]]; then
  echo "FAIL: hosted sandbox verification requires an unprivileged GitHub-hosted Linux runner." >&2
  exit 1
fi

started="$(date -u '+%Y-%m-%d %H:%M:%S UTC')"
runtime_dir=""
profile_loaded=false
profile_name=""
profile_file="$work_dir/mini-drifters-ci.apparmor"

cleanup() {
  local rc=$?
  echo "=== AppArmor and kernel sandbox messages since $started ==="
  if sudo -n journalctl -k --since "$started" --no-pager > "$work_dir/kernel.log" 2>&1; then
    grep -E 'apparmor=|audit:|mini-drifters-b|seccomp|traps:' "$work_dir/kernel.log" || echo "(no matching kernel messages)"
  else
    echo "Kernel journal unavailable"
  fi
  if "$profile_loaded"; then
    if sudo -n apparmor_parser --remove "$profile_file"; then
      echo "Removed temporary scoped AppArmor profile: $profile_name"
    else
      echo "WARN: failed to unload temporary AppArmor profile $profile_name" >&2
      rc=1
    fi
  fi
  if [[ -n "$runtime_dir" ]]; then
    sudo -n rm -rf -- "$runtime_dir" || rc=1
  fi
  exit "$rc"
}
trap cleanup EXIT

ulimit -c 0
echo "=== Hosted namespace, AppArmor and Electron prerequisites (read-only) ==="
cat /etc/os-release
uname -a
printf 'ImageOS=%s ImageVersion=%s\n' "${ImageOS:-unknown}" "${ImageVersion:-unknown}"
id
printf 'Current AppArmor label: %s\n' "$(cat /proc/self/attr/current 2>/dev/null || echo unavailable)"
sudo -n aa-status || true
if [[ -r "/boot/config-$(uname -r)" ]]; then
  grep -E '^CONFIG_(USER_NS|PID_NS|NET_NS|SECURITY_APPARMOR|SECCOMP_FILTER)=' "/boot/config-$(uname -r)" || true
fi
for key in kernel.apparmor_restrict_unprivileged_userns kernel.unprivileged_userns_clone \
    user.max_user_namespaces user.max_pid_namespaces user.max_net_namespaces; do
  sysctl "$key" || true
done
grep -E '^(NoNewPrivs|Seccomp|CapEff|CapPrm):' /proc/self/status
findmnt -T "$app_dir" -no TARGET,FSTYPE,OPTIONS
stat -c '%U:%G %a %n' "$app_dir/mini-drifters-bin" "$app_dir/chrome-sandbox"
test "$(stat -c '%a' "$app_dir/chrome-sandbox")" = 755

for ns_flag in --user --pid --net; do
  probe_rc=0
  unshare --map-current-user "$ns_flag" --fork -- /usr/bin/true || probe_rc=$?
  printf 'Unprofiled unprivileged namespace probe %s exit=%s\n' "$ns_flag" "$probe_rc"
done

export HOME="$work_dir/Runtime Home"
mkdir -p "$HOME" "$HOME/xdg-runtime"
chmod 0700 "$HOME/xdg-runtime"
export XDG_CONFIG_HOME="$HOME/.config"
export XDG_DATA_HOME="$HOME/.local/share"
export XDG_CACHE_HOME="$HOME/.cache"
export XDG_RUNTIME_DIR="$HOME/xdg-runtime"
export LIBGL_ALWAYS_SOFTWARE=1

restrict_userns="$(sysctl -n kernel.apparmor_restrict_unprivileged_userns 2>/dev/null || echo 0)"
launcher_path="$app_dir/mini-drifters"

if [[ "$restrict_userns" == 1 ]]; then
  echo "=== Staging audited root-owned copy for single-executable AppArmor profile ==="
  # Stage a byte-identical copy under a root-owned 0755 directory so no unprivileged
  # process can replace the binary covered by the temporary AppArmor `userns,` rule.
  runtime_dir="$(sudo -n mktemp -d /tmp/md-ci-linux.XXXXXXXX)"
  sudo -n chmod 0755 "$runtime_dir"
  runtime_app="$runtime_dir/Mini Drifters"
  sudo -n cp -R --preserve=mode --no-preserve=ownership -- "$app_dir" "$runtime_app"
  cmp "$app_dir/mini-drifters-bin" "$runtime_app/mini-drifters-bin"
  (cd "$runtime_app" && sha256sum --check --status resources/app/install-inventory.sha256)
  stat -c '%U:%G %a %n' "$runtime_dir" "$runtime_app/mini-drifters-bin" "$runtime_app/chrome-sandbox"
  test "$(stat -c '%u:%g:%a' "$runtime_dir")" = 0:0:755
  test "$(stat -c '%u:%g:%a' "$runtime_app/mini-drifters-bin")" = 0:0:755
  test "$(stat -c '%u:%g:%a' "$runtime_app/chrome-sandbox")" = 0:0:755

  suffix="${runtime_dir##*.}"
  suffix="${suffix//[^A-Za-z0-9]/}"
  profile_name="mini-drifters-ci-${suffix}"
  cat > "$profile_file" <<EOF
abi <abi/4.0>,
profile $profile_name "$runtime_app/mini-drifters-bin" flags=(unconfined) {
  userns,
}
EOF
  cat "$profile_file"
  sudo -n apparmor_parser --skip-cache --replace "$profile_file"
  profile_loaded=true

  # Verify the host restriction remains active globally and still blocks unprofiled processes.
  test "$(sysctl -n kernel.apparmor_restrict_unprivileged_userns)" = 1
  if unshare --map-current-user --user --fork -- /usr/bin/true 2>/dev/null; then
    echo "FAIL: expected unprofiled unprivileged userns to remain restricted by host AppArmor policy." >&2
    exit 1
  fi
  echo "Confirmed host AppArmor policy remains enforcing globally (unprofiled userns still denied)."
  launcher_path="$runtime_app/mini-drifters"
fi

echo "=== Sandboxed Electron CLI and graphical renderer (normal host network namespace) ==="
no_sandbox_rc=0
"$launcher_path" --no-sandbox >/dev/null 2>&1 || no_sandbox_rc=$?
if [[ "$no_sandbox_rc" -ne 2 ]]; then
  echo "FAIL: expected launcher to refuse --no-sandbox with exit 2, got $no_sandbox_rc" >&2
  exit 1
fi
echo "Launcher refused --no-sandbox with exit 2."

timeout 30s "$launcher_path" --version
timeout 30s "$launcher_path" --help >/dev/null
timeout 30s "$launcher_path" --verify-assets >/dev/null
dbus-run-session -- xvfb-run -a python3 "$scripts_dir/verify-hosted-linux-renderer.py" \
  "$launcher_path" "$HOME/connected-profile" "$profile_name" "$work_dir/connected-netlog.json"

echo "=== Sandboxed Electron in a network-disabled namespace (zero interfaces up, zero routes) ==="
host_netns="$(readlink /proc/self/ns/net)"
offline_script='
  launcher=$1
  renderer_check=$2
  runner_uid=$3
  runner_gid=$4
  host_netns=$5
  profile_name=$6
  netlog_path=$7
  test "$(id -u)" = "$runner_uid"
  test "$(id -g)" = "$runner_gid"
  test "$runner_uid" != 0
  grep -E "^(Uid|Gid|CapEff|CapPrm|CapInh|CapAmb):" /proc/self/status
  awk "/^Cap(Eff|Prm|Inh|Amb):/ { if (\$2 != \"0000000000000000\") exit 1 }" /proc/self/status
  netns="$(readlink /proc/self/ns/net)"
  test "$netns" != "$host_netns"
  printf "Host network namespace %s | isolated %s | UID %s\n" "$host_netns" "$netns" "$runner_uid"
  ip -brief link show
  test "$(ip -o link show | cut -d: -f2 | xargs)" = lo
  test -z "$(ip -o link show up)"
  test -z "$(ip -4 route show table all)"
  test -z "$(ip -6 route show table all)"
  timeout 30s "$launcher" --version
  timeout 30s "$launcher" --verify-assets >/dev/null
  dbus-run-session -- xvfb-run -a python3 "$renderer_check" \
    "$launcher" "$HOME/offline-profile" "$profile_name" "$netlog_path"
'

if [[ "$restrict_userns" == 1 ]]; then
  # On Ubuntu 24.04+ with AppArmor userns restriction active, unprivileged `unshare`
  # is intentionally denied. Use `sudo unshare --net` ONLY to create the empty test
  # network namespace, then drop back to the unprivileged runner UID/GID with zero
  # capabilities via `setpriv` before starting bash or Electron.
  sudo -n /usr/bin/unshare --net -- /usr/bin/setpriv \
    --reuid "$runner_uid" --regid "$runner_gid" --clear-groups \
    --inh-caps=-all --ambient-caps=-all \
    /usr/bin/env -i PATH=/usr/sbin:/usr/bin:/sbin:/bin \
    HOME="$HOME" XDG_CONFIG_HOME="$XDG_CONFIG_HOME" XDG_DATA_HOME="$XDG_DATA_HOME" \
    XDG_CACHE_HOME="$XDG_CACHE_HOME" XDG_RUNTIME_DIR="$XDG_RUNTIME_DIR" \
    LIBGL_ALWAYS_SOFTWARE=1 \
    /usr/bin/bash -euo pipefail -c "$offline_script" verify-offline \
    "$launcher_path" "$scripts_dir/verify-hosted-linux-renderer.py" \
    "$runner_uid" "$runner_gid" "$host_netns" "$profile_name" "$work_dir/offline-netlog.json"
else
  unshare --map-current-user --net -- /usr/bin/bash -euo pipefail -c "$offline_script" verify-offline \
    "$launcher_path" "$scripts_dir/verify-hosted-linux-renderer.py" \
    "$runner_uid" "$runner_gid" "$host_netns" "$profile_name" "$work_dir/offline-netlog.json"
fi

echo "OFFLINE_NAMESPACE_PASS"
if [[ ${3:-} == old || ${3:-} == new ]]; then
  dbus-run-session -- xvfb-run -a timeout 120s node "$scripts_dir/verify-production-upgrade.mjs" \
    "$launcher_path" "$3" "$work_dir"
fi
echo "HOSTED_RUNTIME_SANDBOX_PASS"
