#!/usr/bin/env bash
# Development only: /predict served on the LAN for a look from another machine (never public, never deployed).
# One command brings up the tunnel to the gate's loopback port, the logging proxy and `next start`, and one takes
# them down; the proxy's log and the up-time are kept under $RUN (owner, 2026-12-15: the log is on whenever the
# site is up).
#   LAN=<this machine's LAN address> GATE_SSH=<user>@<the gate's machine> scripts/predict-lan.sh up | down | status
# The site must have been built with NEXT_PUBLIC_PREDICT_GATE=http://$LAN:18751.
set -euo pipefail
LAN=${LAN:?the LAN address to bind}; GATE_SSH=${GATE_SSH:?user@host of the gate}
RUN=${RUN:-$HOME/.local/state/predict-lan}; mkdir -p "$RUN"
here=$(cd "$(dirname "$0")/.." && pwd)
alive() { [ -f "$RUN/$1.pid" ] && kill -0 "$(cat "$RUN/$1.pid")" 2>/dev/null; }
case ${1:-status} in
  up)
    for n in tunnel proxy site; do if alive $n; then echo "$n is already up"; exit 1; fi; done
    stamp=$(date -u +%Y%m%dT%H%M%SZ); log="$RUN/proxy-$stamp.log"
    ssh -N -o BatchMode=yes -o ExitOnForwardFailure=yes -L 18750:127.0.0.1:8750 "$GATE_SSH" & echo $! > "$RUN/tunnel.pid"
    sleep 2
    LOG="$log" setsid node "$here/scripts/predict-dev-proxy.mjs" 18751 http://127.0.0.1:18750 "$LAN" > /dev/null 2>&1 & echo $! > "$RUN/proxy.pid"
    (cd "$here" && exec setsid node node_modules/next/dist/bin/next start -p 3020 -H "$LAN") > "$RUN/site-$stamp.log" 2>&1 & echo $! > "$RUN/site.pid"
    date -u +%s > "$RUN/up.at"; echo "$log" > "$RUN/log.path"
    echo "up $(date -u '+%Y-%m-%d %H:%M:%S UTC'): http://$LAN:3020/predict ; proxy log $log"
    echo "$(date -u '+%Y-%m-%d %H:%M:%S UTC') up" >> "$RUN/uptime.log" ;;
  down)
    for n in site proxy tunnel; do if alive $n; then kill "$(cat "$RUN/$n.pid")"; fi; rm -f "$RUN/$n.pid"; done
    if [ -f "$RUN/up.at" ]; then s=$(( $(date -u +%s) - $(cat "$RUN/up.at") )); rm -f "$RUN/up.at"
      echo "$(date -u '+%Y-%m-%d %H:%M:%S UTC') down after $((s/60)) min $((s%60)) s; proxy log $(cat "$RUN/log.path")" | tee -a "$RUN/uptime.log"
    else echo "was not up"; fi ;;
  status)
    for n in tunnel proxy site; do if alive $n; then echo "$n up (PID $(cat "$RUN/$n.pid"))"; else echo "$n down"; fi; done
    [ -f "$RUN/log.path" ] && echo "last proxy log: $(cat "$RUN/log.path")"; tail -4 "$RUN/uptime.log" 2>/dev/null || true ;;
  *) echo "up | down | status"; exit 2 ;;
esac
