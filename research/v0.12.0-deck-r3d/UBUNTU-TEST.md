# Concise Native Ubuntu Desktop Verification Procedure (`R3B-14`)

**Purpose:** Collect native Linux x64 desktop qualification evidence (outside WSL2) with Chromium sandboxing enabled, using a disposable directory and profile. **No developer tools, source checkout, Node.js, or npm are required.**

> **Gate notice:** Do **not** run physical owner acceptance until **DECK-R3D-V targeted independent requalification** verifies this candidate.  
> **Candidate source commit:** `0e843479db84d787d95c1a588ea26a0da0c2506d` (`sourceDirty: false`)  
> **Candidate archive:** `mini-drifters-v0.12.0-linux-x64.tar.gz`  
> **Expected SHA-256:** `ae799ba3c9fb2990782b56a9e872757c95941643e878f9e834590b222c0c423f`

Copy `mini-drifters-v0.12.0-linux-x64.tar.gz` and `mini-drifters-v0.12.0-linux-x64.tar.gz.sha256` to `~/Downloads` on Ubuntu and open **Terminal** in your normal graphical session.

---

## Steps 1–4: Verify Checksum, Extract, Check Dependencies, and Install Safely

```bash
run_md_ubuntu_prep() {
  local NAME="mini-drifters-v0.12.0-linux-x64"
  local EXPECTED_SHA="ae799ba3c9fb2990782b56a9e872757c95941643e878f9e834590b222c0c423f"
  local ARCHIVE="$HOME/Downloads/$NAME.tar.gz"

  # 1. Verify archive checksum
  (cd "$HOME/Downloads" && sha256sum -c "$NAME.tar.gz.sha256") || return 1
  printf '%s  %s\n' "$EXPECTED_SHA" "$ARCHIVE" | sha256sum -c - || return 1

  # 2. Extract into disposable test folder
  MD_LAB="$(mktemp -d "$HOME/.mini-drifters-ubuntu-test.XXXXXXXX")" || return 1
  tar -xzf "$ARCHIVE" -C "$MD_LAB" || return 1

  # 3. Verify runtime dependencies (ldd + python3)
  {
    cat /etc/os-release
    uname -rm
    printf 'Session=%s Desktop=%s Python=%s\n' "${XDG_SESSION_TYPE:-unknown}" "${XDG_CURRENT_DESKTOP:-unknown}" "$(python3 --version 2>&1 || echo missing)"
    ldd "$MD_LAB/$NAME/mini-drifters-bin"
  } | tee "$MD_LAB/platform.txt"
  if grep -q 'not found' "$MD_LAB/platform.txt"; then
    echo "Missing shared libraries listed in $MD_LAB/platform.txt (typical Ubuntu packages: libnspr4 libnss3 libasound2t64)."
    return 1
  fi

  # 4. Install into disposable path & profile
  export XDG_CONFIG_HOME="$MD_LAB/config"
  export XDG_DATA_HOME="$MD_LAB/data"
  export XDG_CACHE_HOME="$MD_LAB/cache"
  MD_APP="$MD_LAB/Applications/MiniDrifters"
  "$MD_LAB/$NAME/install.sh" --dir "$MD_APP" || return 1

  # Verify v0.12.0, assets, and launcher hardening (no --no-sandbox)
  "$MD_APP/mini-drifters" --version | tee "$MD_LAB/version.txt"
  "$MD_APP/mini-drifters" --verify-assets > "$MD_LAB/verify-assets.json"
  "$MD_APP/mini-drifters" --no-sandbox >/dev/null 2>&1; echo "no-sandbox rc=$? (expect 2)"
  echo "Ready. Lab directory: $MD_LAB"
}
run_md_ubuntu_prep
```

*(If Ubuntu AppArmor restricts unprivileged user namespaces on launch, capture the log and do **not** pass `--no-sandbox`.)*

---

## Steps 5–6: Connected Launch, v0.12.0 Verification, Gameplay, Audio & Sandbox Check

With Wi-Fi/Ethernet **connected** (verifies zero background spellcheck/external traffic):

```bash
"$MD_APP/mini-drifters" --windowed --log-net-log="$MD_LAB/netlog-connected.json" > "$MD_LAB/launch-connected.log" 2>&1 &
MD_PID=$!
```

1. Confirm title shows **`v0.12.0`**.
2. Open **Garage**, choose a non-default car (e.g., **Roadster** or **Sport**), open **Tracks**, drive a short run (steering, throttle, brake/reverse, handbrake), and change radio with **N** to confirm audible engine + radio sound.
3. While the game is running, check the renderer kernel sandbox in Terminal:
   ```bash
   ps -eo pid,args | grep -F "$MD_APP/mini-drifters-bin" | grep -v grep | tee "$MD_LAB/procs.txt"
   while read -r pid args; do
     case "$args" in *--type=renderer*) grep -E '^(Name|Pid|NoNewPrivs|Seccomp|Seccomp_filters|CapEff):' "/proc/$pid/status" ;; esac
   done < "$MD_LAB/procs.txt" | tee "$MD_LAB/renderer-sandbox.txt"
   ```
   *(Expect `NoNewPrivs: 1`, `Seccomp: 2`, `CapEff: 0000000000000000`.)*
4. Exit cleanly with **Ctrl+Q** and verify `wait "$MD_PID"; echo "exit=$?"` (expect `0`).
5. Confirm zero external URLs in connected NetLog:
   ```bash
   grep -Eo 'https?://[^"\\ ]+' "$MD_LAB/netlog-connected.json" | sort -u || echo "ZERO external URLs"
   ```

---

## Steps 7–9: Offline Startup, Gameplay & Save Persistence Across Relaunch

**Disconnect Wi-Fi / unplug Ethernet**, then relaunch using the same disposable profile:

```bash
"$MD_APP/mini-drifters" --windowed --log-net-log="$MD_LAB/netlog-offline.json" > "$MD_LAB/launch-offline.log" 2>&1
echo "offline relaunch exit=$?"
```

- Confirm offline startup succeeds cleanly, your chosen Garage vehicle and radio station **persisted**, and driving + audio work offline. Exit with **Ctrl+Q**.

---

## Step 10: Safe Upgrade & Default Removal (Disposable Lab Only)

```bash
# Re-run upgrade, then place an unowned user note in the disposable app dir and verify default uninstall preserves both it and saves
"$MD_LAB/mini-drifters-v0.12.0-linux-x64/install.sh" --dir "$MD_APP"
printf 'keep\n' > "$MD_APP/user-note.txt"
"$MD_APP/uninstall.sh"
test -f "$MD_APP/user-note.txt" && echo "Unowned file preserved: OK"
test -d "$XDG_CONFIG_HOME/mini-drifters" && echo "Saves preserved: OK"
# Clean up disposable lab when done (optional after saving results):
# rm -rf "$MD_LAB"
```

---

## Results to Return

```text
Ubuntu version, kernel, session type & desktop =
Source commit = 0e843479db84d787d95c1a588ea26a0da0c2506d
Archive SHA-256 = ae799ba3c9fb2990782b56a9e872757c95941643e878f9e834590b222c0c423f
Missing ldd libraries (or none) =
--version output & --no-sandbox rc =
Connected NetLog external URLs (expect none) =
Renderer NoNewPrivs / Seccomp / CapEff =
Gameplay & audible engine/radio sound =
Offline relaunch & save persistence =
Upgrade & default uninstall (saves + unowned file preserved) =
Errors or AppArmor/sandbox notices =
```
