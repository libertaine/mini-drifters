"""Verify the Linux sandbox of the exact packaged Electron renderer under Xvfb."""

import json
import os
from pathlib import Path
import subprocess
import sys
import time


def read_status(pid):
    lines = Path(f"/proc/{pid}/status").read_text(encoding="utf-8").splitlines()
    return dict(
        (key, value.strip())
        for key, value in (line.split(":", 1) for line in lines if ":" in line)
    )


def read_attr_current(pid):
    try:
        return Path(f"/proc/{pid}/attr/current").read_text(encoding="utf-8").strip()
    except OSError as exc:
        return f"<unreadable: {exc.strerror or exc}>"


def read_link_or_note(path):
    try:
        return os.readlink(path)
    except PermissionError:
        return "<restricted: PR_SET_DUMPABLE=0>"
    except FileNotFoundError:
        return "<exited>"


def check_renderer(app, launcher, expected_profile):
    uid = os.getuid()
    gid = os.getgid()
    assert uid != 0, "renderer verification must never run as root"
    main = read_status(app.pid)
    assert main["Uid"].split() == [str(uid)] * 4, main
    assert main["Gid"].split() == [str(gid)] * 4, main
    assert main["CapEff"] == "0000000000000000", main
    assert main["CapPrm"] == "0000000000000000", main

    main_attr = read_attr_current(app.pid)
    main_user_ns = read_link_or_note(f"/proc/{app.pid}/ns/user")
    main_pid_ns = read_link_or_note(f"/proc/{app.pid}/ns/pid")
    main_net_ns = read_link_or_note(f"/proc/{app.pid}/ns/net")
    if expected_profile:
        assert expected_profile in main_attr, (
            f"main process AppArmor label {main_attr!r} does not match expected profile {expected_profile!r}"
        )

    children = {}
    for line in subprocess.check_output(["ps", "-e", "-o", "pid=,ppid="], text=True).splitlines():
        pid, parent = map(int, line.split())
        children.setdefault(parent, []).append(pid)

    expected_bin = launcher.with_name("mini-drifters-bin")
    expected_bin_bytes = os.fsencode(expected_bin)
    pending = children.get(app.pid, []).copy()
    found = False
    while pending:
        pid = pending.pop()
        pending.extend(children.get(pid, ()))
        try:
            # Chromium's zygote can write the full command into a single argv field.
            command = Path(f"/proc/{pid}/cmdline").read_bytes().replace(b"\0", b" ")
            args = command.split()
            if b"--type=renderer" not in args:
                continue
            renderer = read_status(pid)
        except (FileNotFoundError, ProcessLookupError):
            continue

        assert command.startswith(expected_bin_bytes + b" "), command
        assert b"--no-sandbox" not in args, args
        assert b"--disable-seccomp-filter-sandbox" not in args, args
        assert b"--disable-namespace-sandbox" not in args, args

        fields = ("Uid", "Gid", "NSpid", "NoNewPrivs", "Seccomp", "Seccomp_filters", "CapEff", "CapPrm")
        observed = {field: renderer[field] for field in fields}
        renderer_user_ns = read_link_or_note(f"/proc/{pid}/ns/user")
        renderer_pid_ns = read_link_or_note(f"/proc/{pid}/ns/pid")
        renderer_exe = read_link_or_note(f"/proc/{pid}/exe")
        print(
            f"Main {app.pid}: attr={main_attr!r} user_ns={main_user_ns} pid_ns={main_pid_ns} net_ns={main_net_ns}",
            flush=True,
        )
        print(
            f"Renderer {pid}: {observed} user_ns={renderer_user_ns} pid_ns={renderer_pid_ns} exe={renderer_exe}",
            flush=True,
        )

        assert renderer["Uid"].split() == [str(uid)] * 4, observed
        assert renderer["Gid"].split() == [str(gid)] * 4, observed
        assert renderer["NoNewPrivs"] == "1", observed
        assert renderer["Seccomp"] == "2", observed
        assert int(renderer["Seccomp_filters"]) > int(main["Seccomp_filters"]), observed
        assert renderer["CapEff"] == "0000000000000000", observed
        assert renderer["CapPrm"] == "0000000000000000", observed
        assert len(renderer["NSpid"].split()) > len(main["NSpid"].split()), observed
        if renderer_pid_ns.startswith("pid:[") and main_pid_ns.startswith("pid:["):
            assert renderer_pid_ns != main_pid_ns, (renderer_pid_ns, main_pid_ns)
        if renderer_user_ns.startswith("user:[") and main_user_ns.startswith("user:["):
            assert renderer_user_ns != main_user_ns, (renderer_user_ns, main_user_ns)
        if renderer_exe.startswith("/"):
            assert renderer_exe == str(expected_bin), (renderer_exe, str(expected_bin))
        found = True
    return found


def check_netlog(netlog_path):
    if not netlog_path.is_file():
        raise SystemExit(f"Expected Chromium NetLog file was not created: {netlog_path}")
    raw = netlog_path.read_text(encoding="utf-8", errors="replace").strip()
    if not raw:
        raise SystemExit(f"Chromium NetLog file is empty: {netlog_path}")
    try:
        data = json.loads(raw)
    except json.JSONDecodeError:
        data = json.loads(raw.rstrip().rstrip(",") + "]}")
    external_urls = []
    for event in data.get("events", ()):
        params = event.get("params")
        if not isinstance(params, dict):
            continue
        for key in ("url", "url_request", "origin"):
            val = params.get(key)
            if isinstance(val, str) and (val.startswith("http://") or val.startswith("https://")):
                external_urls.append(val)
    assert not external_urls, f"Unexpected external URLs in Chromium NetLog: {sorted(set(external_urls))}"
    print(f"NetLog verified ({len(data.get('events', ()))} events, 0 external HTTP/HTTPS URLs)", flush=True)


def main():
    if len(sys.argv) != 5:
        raise SystemExit(
            "Usage: verify-hosted-linux-renderer.py <launcher> <profile-dir> <expected-apparmor-profile> <netlog-path>"
        )
    launcher = Path(sys.argv[1])
    profile = Path(sys.argv[2])
    expected_profile = sys.argv[3]
    netlog_path = Path(sys.argv[4])

    with subprocess.Popen(
        [
            str(launcher),
            "--windowed",
            "--ozone-platform=x11",
            f"--user-data-dir={profile}",
            f"--log-net-log={netlog_path}",
        ]
    ) as app:
        try:
            # Allow Electron main process and sandboxed renderer to complete initialization.
            time.sleep(2)
            deadline = time.monotonic() + 30
            verified = False
            while time.monotonic() < deadline:
                if app.poll() is not None:
                    raise SystemExit(
                        f"Packaged Electron exited before renderer verification: rc={app.returncode}"
                    )
                if check_renderer(app, launcher, expected_profile):
                    verified = True
                    break
                time.sleep(0.25)
            if not verified:
                raise SystemExit("Timed out waiting for the packaged graphical renderer")
            # Allow initial app://mini-drifters/index.html loadURL() and software-GL startup
            # to settle cleanly before graceful SIGTERM so shutdown exits with code 0.
            settle_deadline = time.monotonic() + 6
            while time.monotonic() < settle_deadline:
                if app.poll() is not None:
                    raise SystemExit(
                        f"Packaged Electron exited unexpectedly after renderer verification: rc={app.returncode}"
                    )
                time.sleep(0.25)
            assert check_renderer(app, launcher, expected_profile), "sandboxed renderer vanished during settle window"
        finally:
            if app.poll() is None:
                app.terminate()
                try:
                    app.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    app.kill()
                    app.wait(timeout=5)
        if app.returncode != 0:
            raise SystemExit(f"Packaged Electron did not shut down cleanly on SIGTERM: rc={app.returncode}")

    check_netlog(netlog_path)
    print("HOSTED_RENDERER_SANDBOX_PASS", flush=True)


if __name__ == "__main__":
    main()
