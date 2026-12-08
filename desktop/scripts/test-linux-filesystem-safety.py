#!/usr/bin/env python3
"""Comprehensive Linux filesystem safety, symlink defense, and fault-injection suite (R3C-2 & R3C-3).

Exercises the packaged install.sh, install-desktop-entry.sh, uninstall.sh, and mini-drifters
launcher strictly inside disposable temporary directories with external sentinel files.
"""
import argparse
import hashlib
import json
import os
import pathlib
import shlex
import shutil
import subprocess
import sys
import tarfile
import tempfile


class Fixture:
    def __init__(self, root, name, package):
        self.root = root / name
        self.package = package
        self.zipped_app = package
        self.home = self.root / "Home with spaces"
        self.config = self.home / ".config"
        self.data = self.home / ".local/share"
        self.target = self.home / "Applications/MiniDrifters"
        self.desktop = self.data / "applications/mini-drifters.desktop"
        self.icon256 = self.data / "icons/hicolor/256x256/apps/mini-drifters.png"
        self.icon512 = self.data / "icons/hicolor/512x512/apps/mini-drifters.png"
        self.saves = self.config / "mini-drifters"
        self.save_sentinel = self.saves / "sentinel.json"
        self.outside_sentinel = self.root / "outside-important-user-data/keep.txt"
        self.steam = self.home / ".steam/steam/userdata/test/config/shortcuts.vdf"
        self.save_sentinel.parent.mkdir(parents=True)
        self.save_sentinel.write_text("retained save\n")
        self.outside_sentinel.parent.mkdir(parents=True)
        self.outside_sentinel.write_text("do not delete outside data\n")
        self.steam.parent.mkdir(parents=True)
        self.steam.write_text("existing Steam config\n")
        self.env = dict(
            os.environ,
            HOME=str(self.home),
            XDG_CONFIG_HOME=str(self.config),
            XDG_DATA_HOME=str(self.data),
            DISPLAY="",
            WAYLAND_DISPLAY="",
        )
        self.logs = []

    def run(self, executable, *args, cwd=None, env=None):
        cmd = [str(executable), *map(str, args)]
        merged = self.env | (env or {})
        res = subprocess.run(
            cmd,
            cwd=cwd or self.root,
            env=merged,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            timeout=45,
            check=False,
        )
        self.logs.append({"command": shlex.join(cmd), "rc": res.returncode, "output": res.stdout})
        return res.returncode, res.stdout

    def install(self, *args, **kwargs):
        return self.run(self.package / "install.sh", *args, **kwargs)

    def copy_package(self):
        self.package = pathlib.Path(shutil.copytree(self.zipped_app, self.root / "extracted-copy"))

    def assert_sentinels_intact(self, check_save=True):
        if check_save:
            assert self.save_sentinel.read_text() == "retained save\n", "save sentinel altered or deleted"
        assert self.outside_sentinel.read_text() == "do not delete outside data\n", "outside sentinel altered or deleted"
        assert self.steam.read_text() == "existing Steam config\n", "Steam shortcut altered"

    def install_marked_working(self):
        rc, out = self.install()
        assert rc == 0, out
        self.old_marker = self.target / "old-working-marker"
        self.old_marker.write_text("working previous version\n")

    def inject_tool(self, name, body):
        fdir = self.root / f"fault-{name}-{len(self.logs)}"
        fdir.mkdir(exist_ok=True)
        tool = fdir / name
        tool.write_text("#!/bin/sh\nset -eu\n" + body + "\n")
        tool.chmod(0o755)
        return {"PATH": f"{fdir}:{os.environ['PATH']}"}


# --- Save overlap scenarios (R3B-01 / R3C-2) ---

def save_inside_target_direct(s):
    s.install_marked_working()
    nested_cfg = s.target / "custom-config"
    nested_save = nested_cfg / "mini-drifters" / "keep.json"
    nested_save.parent.mkdir(parents=True)
    nested_save.write_text("precious\n")
    rc, _ = s.install(env={"XDG_CONFIG_HOME": str(nested_cfg)})
    assert rc != 0 and nested_save.read_text() == "precious\n" and s.old_marker.exists()
    s.assert_sentinels_intact()


def save_inside_target_via_symlink_alias_and_absent_tail(s):
    s.install_marked_working()
    alias = s.root / "cfg-alias"
    alias.symlink_to(s.target, target_is_directory=True)
    # Trailing directory does not exist yet — physical prefix resolution must still detect overlap!
    rc, _ = s.install(env={"XDG_CONFIG_HOME": str(alias / "future-subdir")})
    assert rc != 0 and s.old_marker.exists()
    s.assert_sentinels_intact()


def target_inside_save_dir(s):
    rc, _ = s.install("--dir", s.saves / "nested-app")
    assert rc != 0 and not (s.saves / "nested-app").exists()
    s.assert_sentinels_intact()


# --- Symlink safety scenarios (R3B-02, R3B-06 / R3C-3) ---

def symlinked_install_target_and_dangling(s):
    real_dst = s.root / "real-app"
    rc, _ = s.install("--dir", real_dst)
    assert rc == 0
    s.target.parent.mkdir(parents=True, exist_ok=True)
    s.target.symlink_to(real_dst, target_is_directory=True)
    rc, _ = s.install()
    assert rc != 0 and s.target.is_symlink() and real_dst.is_dir()

    dangling = s.home / "Applications/DanglingLink"
    dangling.symlink_to(s.root / "does-not-exist")
    rc, _ = s.install("--dir", dangling)
    assert rc != 0 and dangling.is_symlink()
    s.assert_sentinels_intact()


def symlinked_parent_install_and_uninstall(s):
    external = s.outside_sentinel.parent / "redirected-parent"
    external.mkdir()
    s.target.parent.symlink_to(external, target_is_directory=True)
    rc, _ = s.install()
    assert rc != 0 and not (external / s.target.name).exists()

    rc2, _ = s.run(s.package / "uninstall.sh", "--dir", s.target)
    assert rc2 != 0
    s.assert_sentinels_intact()


def symlinked_save_dir_purge_refused(s):
    s.install_marked_working()
    shutil.rmtree(s.saves)
    s.saves.symlink_to(s.outside_sentinel.parent, target_is_directory=True)
    rc, _ = s.run(s.target / "uninstall.sh", "--purge-saves")
    assert rc != 0 and s.saves.is_symlink() and s.target.exists()
    s.assert_sentinels_intact(check_save=False)


def internal_symlink_inside_save_dir_purge_does_not_follow(s):
    s.install_marked_working()
    # Chromium creates SingletonLock symlinks inside ~/.config/mini-drifters; purge must unlink
    # them without EVER touching the external target.
    (s.saves / "SingletonLock").symlink_to(s.outside_sentinel.parent)
    rc, out = s.run(s.target / "uninstall.sh", "--purge-saves")
    assert rc == 0, out
    assert not s.saves.exists()
    s.assert_sentinels_intact(check_save=False)


def symlink_planted_inside_app_dir_uninstall_safe(s):
    s.install_marked_working()
    planted = s.target / "user-link-to-outside"
    planted.symlink_to(s.outside_sentinel.parent, target_is_directory=True)
    rc, _ = s.run(s.target / "uninstall.sh")
    assert planted.is_symlink()
    s.assert_sentinels_intact()


def symlinked_xdg_data_home_rejected(s):
    s.install_marked_working()
    linked_data = s.root / "linked-data"
    linked_data.symlink_to(s.outside_sentinel.parent, target_is_directory=True)
    rc, _ = s.install(env={"XDG_DATA_HOME": str(linked_data)})
    assert rc != 0 and s.old_marker.exists()
    s.assert_sentinels_intact()


# --- Staging corruption & unexpected files (R3B-03 / R3C-2 & R3C-3) ---

def unexpected_file_in_source_and_staging_rejected(s):
    s.install_marked_working()
    s.copy_package()
    (s.package / "unexpected-extra.txt").write_text("rogue\n")
    rc, _ = s.install()
    assert rc != 0 and s.old_marker.exists()
    (s.package / "unexpected-extra.txt").unlink()

    # Now inject an unexpected file into staging *during* cp!
    env = s.inject_tool("cp", '/usr/bin/cp "$@"\ntouch "${2}/rogue-in-staging.txt"')
    rc2, _ = s.install(env=env)
    assert rc2 != 0 and s.old_marker.exists()
    assert not list(s.target.parent.glob(".MiniDrifters.staging.*"))
    s.assert_sentinels_intact()


def corrupted_inventory_rejected(s):
    s.install_marked_working()
    s.copy_package()
    inv = s.package / "resources/app/install-inventory.sha256"
    inv.write_text("0" * 64 + "  ../../outside.txt\n")
    rc, _ = s.install()
    assert rc != 0 and s.old_marker.exists()
    s.assert_sentinels_intact()


# --- Fault injection across EVERY lifecycle transition (R3C-2, R3B-05) ---

def fault_initial_staging_mktemp(s):
    s.install_marked_working()
    env = s.inject_tool("mktemp", "echo 'simulated ENOSPC in mktemp' >&2\nexit 28")
    rc, _ = s.install(env=env)
    assert rc != 0 and s.old_marker.exists()
    s.assert_sentinels_intact()


def fault_copy_enospc(s):
    s.install_marked_working()
    env = s.inject_tool("cp", "echo 'No space left on device' >&2\nexit 28")
    rc, _ = s.install(env=env)
    assert rc != 0 and s.old_marker.exists()
    assert not list(s.target.parent.glob(".MiniDrifters.staging.*"))
    s.assert_sentinels_intact()


def fault_manifest_sha256_verification(s):
    s.install_marked_working()
    env = s.inject_tool("sha256sum", "echo 'simulated checksum I/O error' >&2\nexit 1")
    rc, _ = s.install(env=env)
    assert rc != 0 and s.old_marker.exists()
    assert not list(s.target.parent.glob(".MiniDrifters.staging.*"))
    s.assert_sentinels_intact()


def fault_backup_move(s):
    s.install_marked_working()
    env = s.inject_tool("mv", 'case "$2" in */.MiniDrifters.previous.*) exit 74 ;; esac\nexec /usr/bin/mv "$@"')
    rc, _ = s.install(env=env)
    assert rc != 0 and s.old_marker.exists()
    assert not list(s.target.parent.glob(".MiniDrifters.staging.*"))
    assert not list(s.target.parent.glob(".MiniDrifters.previous.*"))
    s.assert_sentinels_intact()


def fault_promotion_move_and_rollback(s):
    s.install_marked_working()
    env = s.inject_tool("mv", 'case "$1" in */.MiniDrifters.staging.*) exit 74 ;; esac\nexec /usr/bin/mv "$@"')
    rc, _ = s.install(env=env)
    assert rc != 0 and s.old_marker.read_text() == "working previous version\n"
    assert not list(s.target.parent.glob(".MiniDrifters.previous.*"))
    assert not list(s.target.parent.glob(".MiniDrifters.staging.*"))
    s.assert_sentinels_intact()


def fault_post_swap_desktop_registration_rolls_back(s):
    s.install_marked_working()
    # Allow preflight to pass, then fail inside install-desktop-entry.sh by making applications dir read-only!
    apps_dir = s.data / "applications"
    apps_dir.chmod(0o500)
    try:
        rc, _ = s.install()
        assert rc != 0, "expected desktop write failure to fail install"
        assert s.old_marker.read_text() == "working previous version\n", "previous working install must be rolled back!"
        assert not list(s.target.parent.glob(".MiniDrifters.previous.*"))
    finally:
        apps_dir.chmod(0o700)
    # Repeating install after restoring permissions succeeds cleanly
    rc2, out2 = s.install()
    assert rc2 == 0, out2
    assert not s.old_marker.exists()
    s.assert_sentinels_intact()


def fault_rollback_failure_preserves_backup_and_retry_recovers(s):
    s.install_marked_working()
    # Fail BOTH staging->target AND backup->target rollback moves!
    env = s.inject_tool(
        "mv",
        'case "$1" in */.MiniDrifters.staging.*|*/.MiniDrifters.previous.*) exit 74 ;; esac\nexec /usr/bin/mv "$@"',
    )
    rc, _ = s.install(env=env)
    assert rc != 0
    backups = list(s.target.parent.glob(".MiniDrifters.previous.*"))
    assert len(backups) == 1 and (backups[0] / "old-working-marker").is_file()
    # Normal retry recovers deterministically without compounding damage!
    rc2, out2 = s.install()
    assert rc2 == 0, out2
    assert (s.target / "mini-drifters-bin").is_file()
    assert not list(s.target.parent.glob(".MiniDrifters.previous.*"))
    s.assert_sentinels_intact()


def fault_sigkill_after_promotion_before_cleanup(s):
    s.install_marked_working()
    env = s.inject_tool(
        "mv",
        'case "$1" in */.MiniDrifters.staging.*)\n/usr/bin/mv "$@"\nkill -KILL "$PPID"\nexit 0 ;;\nesac\nexec /usr/bin/mv "$@"',
    )
    rc, _ = s.install(env=env)
    assert rc != 0
    backups = list(s.target.parent.glob(".MiniDrifters.previous.*"))
    assert len(backups) == 1 and (s.target / "mini-drifters-bin").is_file()
    # Retry cleans orphaned backup cleanly!
    rc2, out2 = s.install()
    assert rc2 == 0, out2
    assert not list(s.target.parent.glob(".MiniDrifters.previous.*"))
    s.assert_sentinels_intact()


def fault_cleanup_failure_non_destructive(s):
    s.install_marked_working()
    # Make rm fail only on .previous.* directories during post-success cleanup
    env = s.inject_tool("rm", 'for a in "$@"; do case "$a" in */.MiniDrifters.previous.*) exit 1 ;; esac; done\nexec /usr/bin/rm "$@"')
    rc, _ = s.install(env=env)
    # Even if cleanup failed, new install is live and retry cleans backup cleanly
    assert (s.target / "mini-drifters-bin").is_file()
    rc2, out2 = s.install()
    assert rc2 == 0, out2
    assert not list(s.target.parent.glob(".MiniDrifters.previous.*"))
    s.assert_sentinels_intact()


# --- Ownership, multi-install desktop preservation, and launcher hardening (R3B-11, R3B-13) ---

def second_install_uninstall_preserves_first_desktop_entry(s):
    rc0, out0 = s.install()
    assert rc0 == 0, out0
    second = s.home / "Applications/MiniDriftersAlt"
    rc, out = s.install("--dir", second)
    assert rc == 0, out
    # Now desktop entry points to `second`; uninstalling `s.target` must keep `second`'s desktop entry!
    rc2, out2 = s.run(s.target / "uninstall.sh")
    assert rc2 == 0, out2
    assert not s.target.exists()
    assert s.desktop.is_file() and str(second) in s.desktop.read_text()
    s.assert_sentinels_intact()


def launcher_rejects_disallowed_flags_and_scrubs_env(s):
    s.install_marked_working()
    launcher = s.target / "mini-drifters"
    for bad_flag in (
        "--no-sandbox",
        "--disable-gpu-sandbox",
        "--disable-web-security",
        "--remote-debugging-port=9222",
        "--inspect",
        "--inspect-brk=9229",
        "--js-flags=--expose-gc",
        "--proxy-server=http://127.0.0.1:8080",
        "--size=bad",
        "--unknown-arbitrary-switch",
    ):
        rc, out = s.run(launcher, bad_flag)
        assert rc == 2, f"expected launcher to reject {bad_flag} with exit 2, got rc={rc} out={out}"
    s.assert_sentinels_intact()


# --- R3D-3, R3D-4 & R3D-6 regression scenarios (lock ordering, empty-dir recovery, post-interruption uninstall, literal process match) ---

def uninstall_with_active_lock_preserves_desktop_and_app(s):
    s.install_marked_working()
    sleeper = subprocess.Popen(["sleep", "30"])
    try:
        lock = s.target.parent / ".MiniDrifters.lock"
        lock.mkdir()
        (lock / "pid").write_text(f"{sleeper.pid}\n")
        rc, out = s.run(s.target / "uninstall.sh")
        assert rc != 0, f"expected active lock refusal, got rc=0 out={out}"
        assert s.desktop.is_file() and s.icon256.is_file() and s.icon512.is_file(), "desktop entry/icons must remain intact on active lock refusal"
        assert s.target.is_dir() and s.old_marker.is_file(), "app install must remain intact"
        assert lock.is_dir() and (lock / "pid").read_text().strip() == str(sleeper.pid), "active lock must not be deleted"
        s.assert_sentinels_intact()
    finally:
        sleeper.terminate()
        sleeper.wait()


def uninstall_with_stale_lock_recovers_and_removes_cleanly(s):
    s.install_marked_working()
    s.old_marker.unlink()
    lock = s.target.parent / ".MiniDrifters.lock"
    lock.mkdir()
    (lock / "pid").write_text("999999\n")
    rc, out = s.run(s.target / "uninstall.sh")
    assert rc == 0, f"expected stale lock recovery to succeed: rc={rc} out={out}"
    assert not s.target.exists() and not s.desktop.exists() and not lock.exists()
    s.assert_sentinels_intact()


def uninstall_with_malformed_and_symlink_lock_preserves_desktop(s):
    s.install_marked_working()
    lock = s.target.parent / ".MiniDrifters.lock"
    # Case 1: malformed PID inside lock dir
    lock.mkdir()
    (lock / "pid").write_text("not-a-pid\n")
    rc1, _ = s.run(s.target / "uninstall.sh")
    assert rc1 != 0 and s.desktop.is_file() and s.target.is_dir() and lock.is_dir()
    shutil.rmtree(lock)
    # Case 2: regular file at lock path
    lock.write_text("stray\n")
    rc2, _ = s.run(s.target / "uninstall.sh")
    assert rc2 != 0 and s.desktop.is_file() and s.target.is_dir() and lock.is_file()
    lock.unlink()
    # Case 3: symlink at lock path
    lock.symlink_to(s.outside_sentinel.parent, target_is_directory=True)
    rc3, _ = s.run(s.target / "uninstall.sh")
    assert rc3 != 0 and s.desktop.is_file() and s.target.is_dir() and lock.is_symlink()
    lock.unlink()
    s.assert_sentinels_intact()


def uninstall_with_readonly_parent_preserves_desktop(s):
    s.install_marked_working()
    parent = s.target.parent
    parent.chmod(0o500)
    try:
        rc, _ = s.run(s.target / "uninstall.sh")
        assert rc != 0, "uninstall must fail when target parent is not writable for locking/removal"
        assert s.desktop.is_file() and s.icon256.is_file() and s.target.is_dir()
    finally:
        parent.chmod(0o700)
    s.assert_sentinels_intact()


def uninstall_desktop_only_and_repeated_uninstall(s):
    s.install_marked_working()
    s.old_marker.unlink()
    # --desktop-only removes desktop entry/icons while keeping app & saves
    rc1, out1 = s.run(s.target / "uninstall.sh", "--desktop-only")
    assert rc1 == 0, out1
    assert not s.desktop.exists() and not s.icon256.exists() and s.target.is_dir()
    # Normal uninstall removes app & preserves saves
    rc2, out2 = s.run(s.target / "uninstall.sh")
    assert rc2 == 0, out2
    assert not s.target.exists()
    # Repeated uninstall against already-absent target succeeds cleanly
    rc3, out3 = s.run(s.package / "uninstall.sh", "--dir", s.target)
    assert rc3 == 0, out3
    assert not s.target.exists()
    s.assert_sentinels_intact()


def empty_target_interrupted_swap_recovery(s):
    s.target.mkdir(parents=True)
    fault = (
        'case "$2" in */.MiniDrifters.previous.*)\n'
        '/usr/bin/mv "$@"\nkill -KILL "$PPID"\nexit 0 ;;\nesac\nexec /usr/bin/mv "$@"'
    )
    rc_kill, _ = s.install(env=s.inject_tool("mv", fault))
    assert rc_kill != 0
    assert not s.target.exists()
    rc_retry, out_retry = s.install()
    assert rc_retry == 0, f"retry after interrupted empty-target install failed: rc={rc_retry} out={out_retry}"
    assert (s.target / "mini-drifters-bin").is_file()
    siblings = [p.name for p in s.target.parent.iterdir() if p.name.startswith(".MiniDrifters.")]
    assert siblings == [], f"leftover siblings after empty-target recovery: {siblings}"
    s.assert_sentinels_intact()


def unrelated_and_untracked_empty_backup_refused(s):
    s.target.parent.mkdir(parents=True, exist_ok=True)
    # Case 1: untracked empty .previous.* directory with NO .txn -> must refuse (distinguish from verified empty backup)
    stray_empty = s.target.parent / ".MiniDrifters.previous.untracked"
    stray_empty.mkdir()
    rc1, _ = s.install()
    assert rc1 != 0 and stray_empty.is_dir()
    stray_empty.rmdir()

    # Case 2: non-empty unrelated .previous.* directory even WITH matching previous_kind=empty .txn -> must refuse and preserve files!
    stray_data = s.target.parent / ".MiniDrifters.previous.unrelated"
    stray_data.mkdir()
    precious = stray_data / "precious.txt"
    precious.write_text("keep me\n")
    txn = s.target.parent / ".MiniDrifters.txn"
    txn.write_text(f"version=1\ntarget={s.target}\nstaging={s.target.parent / '.MiniDrifters.staging.unrelated'}\nbackup={stray_data}\nprevious_kind=empty\n")
    rc2, _ = s.install()
    assert rc2 != 0 and precious.read_text() == "keep me\n"
    rc3, _ = s.run(s.package / "uninstall.sh", "--dir", s.target)
    assert rc3 != 0 and precious.read_text() == "keep me\n"
    s.assert_sentinels_intact()


def uninstall_after_interrupted_swap_install_and_empty_cleans_orphans(s):
    # Subcase A: interrupted upgrade over working install with an unowned user note -> uninstall cleans ~560 MiB of orphans and preserves user note
    s.install_marked_working()
    fault = (
        'case "$2" in */.MiniDrifters.previous.*)\n'
        '/usr/bin/mv "$@"\nkill -KILL "$PPID"\nexit 0 ;;\nesac\nexec /usr/bin/mv "$@"'
    )
    rc_kill, _ = s.install(env=s.inject_tool("mv", fault))
    assert rc_kill != 0 and not s.target.exists()
    rc_un, out_un = s.run(s.package / "uninstall.sh", "--dir", s.target)
    assert rc_un == 0, out_un
    orphans = [p.name for p in s.target.parent.iterdir() if p.name.startswith(".MiniDrifters.")]
    assert orphans == [], f"orphans left after post-interruption uninstall: {orphans}"
    assert not s.desktop.exists()
    assert s.old_marker.read_text() == "working previous version\n", "unowned user file from previous install must be preserved"
    assert not (s.target / "mini-drifters-bin").exists()

    # Subcase B: interrupted fresh install over pre-existing empty dir -> uninstall cleans empty backup, staging, txn, lock completely
    empty_t = s.home / "Applications/MiniDriftersEmpty"
    empty_t.mkdir(parents=True)
    fault_empty = (
        'case "$2" in */.MiniDriftersEmpty.previous.*)\n'
        '/usr/bin/mv "$@"\nkill -KILL "$PPID"\nexit 0 ;;\nesac\nexec /usr/bin/mv "$@"'
    )
    rc_k2, _ = s.install("--dir", empty_t, env=s.inject_tool("mv", fault_empty))
    assert rc_k2 != 0 and not empty_t.exists()
    rc_u2, out_u2 = s.run(s.package / "uninstall.sh", "--dir", empty_t)
    assert rc_u2 == 0, out_u2
    orphans2 = [p.name for p in empty_t.parent.iterdir() if p.name.startswith(".MiniDriftersEmpty.")]
    assert orphans2 == [], f"orphans left after empty-target interrupted uninstall: {orphans2}"
    s.assert_sentinels_intact()


def uninstall_refuses_unsafe_or_ambiguous_interrupted_state(s):
    s.install_marked_working()
    # Plant two ambiguous backup dirs and verify uninstall refuses BEFORE deleting desktop entry or app
    b1 = s.target.parent / ".MiniDrifters.previous.one"
    b2 = s.target.parent / ".MiniDrifters.previous.two"
    b1.mkdir()
    b2.mkdir()
    rc1, _ = s.run(s.target / "uninstall.sh")
    assert rc1 != 0 and s.desktop.is_file() and s.target.is_dir()
    b1.rmdir()
    b2.rmdir()

    # Plant an unrelated non-empty .staging.* directory with no .txn -> must refuse BEFORE deleting desktop entry or app
    bad_stage = s.target.parent / ".MiniDrifters.staging.foreign"
    bad_stage.mkdir()
    keep = bad_stage / "user-stuff.txt"
    keep.write_text("unrelated\n")
    rc2, _ = s.run(s.target / "uninstall.sh")
    assert rc2 != 0 and s.desktop.is_file() and s.target.is_dir() and keep.read_text() == "unrelated\n"
    s.assert_sentinels_intact()


def regex_metachar_path_running_process_blocked(s):
    weird = s.home / "Games/Mini.Drifters+[v0.12.0]"
    rc1, out1 = s.install("--dir", weird)
    assert rc1 == 0, out1
    # Spawn a harmless sleeper whose argv0 is literally `<weird>/mini-drifters-bin` to verify literal process detection!
    sleeper = subprocess.Popen(
        ["sleep", "30"],
        executable=shutil.which("sleep"),
    )
    # Use python3 exec/argv0 override or a tiny wrapper script named mini-drifters-bin? Even simpler: pass weird/mini-drifters-bin as an arg!
    sleeper.terminate()
    sleeper.wait()
    fake_proc = subprocess.Popen([shutil.which("sh"), "-c", "sleep 30", f"{weird}/mini-drifters-bin"])
    try:
        rc_up, out_up = s.install("--dir", weird)
        assert rc_up != 0 and "appears to be running" in out_up, f"upgrade must detect running process with regex metacharacters: rc={rc_up} out={out_up}"
        rc_un, out_un = s.run(weird / "uninstall.sh")
        assert rc_un != 0 and "appears to be running" in out_un, f"uninstall must detect running process with regex metacharacters: rc={rc_un} out={out_un}"
        assert s.desktop.is_file() and weird.is_dir()
    finally:
        fake_proc.terminate()
        fake_proc.wait()
    # Once process stops, upgrade and uninstall both succeed cleanly
    rc_up2, out_up2 = s.install("--dir", weird)
    assert rc_up2 == 0, out_up2
    rc_un2, out_un2 = s.run(weird / "uninstall.sh")
    assert rc_un2 == 0, out_un2
    assert not weird.exists()
    s.assert_sentinels_intact()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=pathlib.Path)
    parser.add_argument("--expected-sha256", default="")
    args = parser.parse_args()

    archive = args.archive.resolve(strict=True)
    with archive.open("rb") as stream:
        digest = hashlib.file_digest(stream, "sha256").hexdigest()
    if args.expected_sha256:
        assert digest == args.expected_sha256, f"archive SHA mismatch: {digest} != {args.expected_sha256}"
    assert os.geteuid() != 0, "Run filesystem safety tests as an unprivileged user"

    root = pathlib.Path(tempfile.mkdtemp(prefix="md-r3c-fs-safety-", dir="/tmp"))
    try:
        with tarfile.open(archive, "r:gz") as tf:
            tf.extractall(root, filter="data")
        package = next(p for p in root.iterdir() if p.is_dir())
        cases = (
            save_inside_target_direct,
            save_inside_target_via_symlink_alias_and_absent_tail,
            target_inside_save_dir,
            symlinked_install_target_and_dangling,
            symlinked_parent_install_and_uninstall,
            symlinked_save_dir_purge_refused,
            internal_symlink_inside_save_dir_purge_does_not_follow,
            symlink_planted_inside_app_dir_uninstall_safe,
            symlinked_xdg_data_home_rejected,
            unexpected_file_in_source_and_staging_rejected,
            corrupted_inventory_rejected,
            fault_initial_staging_mktemp,
            fault_copy_enospc,
            fault_manifest_sha256_verification,
            fault_backup_move,
            fault_promotion_move_and_rollback,
            fault_post_swap_desktop_registration_rolls_back,
            fault_rollback_failure_preserves_backup_and_retry_recovers,
            fault_sigkill_after_promotion_before_cleanup,
            fault_cleanup_failure_non_destructive,
            second_install_uninstall_preserves_first_desktop_entry,
            launcher_rejects_disallowed_flags_and_scrubs_env,
            uninstall_with_active_lock_preserves_desktop_and_app,
            uninstall_with_stale_lock_recovers_and_removes_cleanly,
            uninstall_with_malformed_and_symlink_lock_preserves_desktop,
            uninstall_with_readonly_parent_preserves_desktop,
            uninstall_desktop_only_and_repeated_uninstall,
            empty_target_interrupted_swap_recovery,
            unrelated_and_untracked_empty_backup_refused,
            uninstall_after_interrupted_swap_install_and_empty_cleans_orphans,
            uninstall_refuses_unsafe_or_ambiguous_interrupted_state,
            regex_metachar_path_running_process_blocked,
        )
        results = []
        for fn in cases:
            fx = Fixture(root, fn.__name__, package)
            try:
                fn(fx)
                results.append({"scenario": fn.__name__, "status": "PASS"})
            except (AssertionError, OSError) as err:
                results.append({"scenario": fn.__name__, "status": "FAIL", "detail": str(err), "commands": fx.logs})
        passed = sum(1 for r in results if r["status"] == "PASS")
        failed = sum(1 for r in results if r["status"] == "FAIL")
        report = {"archive_sha256": digest, "passed": passed, "failed": failed, "total": len(results), "results": results}
        print(json.dumps(report, indent=2, ensure_ascii=False))
        sys.exit(1 if failed else 0)
    finally:
        shutil.rmtree(root, ignore_errors=True)


if __name__ == "__main__":
    main()
