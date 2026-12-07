"""Check the Linux sandbox of the exact packaged Electron renderer under Xvfb."""

import json
import os
from pathlib import Path
import subprocess
import sys
import time


def status(pid):
    return dict(
        (key, value.strip())
        for key, value in (
            line.split(":", 1) for line in Path(f"/proc/{pid}/status").read_text().splitlines()
        )
    )


def children(pid):
    return Path(f"/proc/{pid}/task/{pid}/children").read_text().split()


def check_renderer(app, launcher):
    main = status(app.pid)
    assert main["Uid"].split() == [str(os.getuid())] * 4 and os.getuid() != 0, main
    pending = children(app.pid)
    renderers = []
    while pending:
        pid = pending.pop()
        try:
            pending.extend(children(pid))
            args = Path(f"/proc/{pid}/cmdline").read_bytes().split(b"\0")
            if b"--type=renderer" not in args or args[0] != os.fsencode(launcher.with_name("mini-drifters-bin")):
                continue
            renderer = status(pid)
        except (FileNotFoundError, ProcessLookupError):
            continue
        fields = ("Uid", "NSpid", "NoNewPrivs", "Seccomp", "Seccomp_filters", "CapEff")
        observed = {field: renderer[field] for field in fields}
        print(f"Renderer {pid}: {observed}", flush=True)
        assert b"--no-sandbox" not in args, args
        assert renderer["NoNewPrivs"] == "1", observed
        assert renderer["Seccomp"] == "2", observed
        assert int(renderer["Seccomp_filters"]) > int(main["Seccomp_filters"]), observed
        assert renderer["CapEff"] == "0000000000000000", observed
        assert len(renderer["NSpid"].split()) > len(main["NSpid"].split()), observed
        renderers.append(pid)
    return renderers


def main():
    launcher, profile = map(Path, sys.argv[1:])
    manifest = launcher.parent / "resources/app/manifest.json"
    version = json.loads(manifest.read_text(encoding="utf-8"))["gameVersion"]
    with subprocess.Popen(
        [str(launcher), "--windowed", "--ozone-platform=x11", f"--user-data-dir={profile}"]
    ) as app:
        try:
            deadline = time.monotonic() + 30
            while time.monotonic() < deadline:
                if app.poll() is not None:
                    raise SystemExit(f"Packaged Electron exited before renderer verification: {app.returncode}")
                # Wait for the packaged game window to map so startup reaches its UI.
                window = subprocess.run(
                    ["xwininfo", "-name", f"Mini Drifters v{version}"],
                    stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, check=False,
                )
                if window.returncode == 0 and "Map State: IsViewable" in window.stdout:
                    if check_renderer(app, launcher):
                        print("HOSTED_RENDERER_SANDBOX_PASS")
                        return
                time.sleep(0.25)
            raise SystemExit("Timed out waiting for the packaged game window and sandboxed renderer")
        finally:
            if app.poll() is None:
                app.terminate()
                try:
                    app.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    app.kill()


if __name__ == "__main__":
    main()
