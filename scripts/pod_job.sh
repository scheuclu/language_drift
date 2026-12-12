#!/usr/bin/env bash
# Run a long job on a pod so that it survives a dropped SSH session and the
# pod ends itself afterwards.
#
#   bash scripts/pod_job.sh <name> [--then-shutdown] -- <command...>
#   bash scripts/pod_job.sh --status <name>
#   bash scripts/pod_job.sh --touch          # "someone is here": resets the idle clock
#
# While the command runs, /tmp/pod_heartbeat is touched every 30 s, which is
# what keeps the pod's guard (PID 1, see scripts/pod.py) from ending the pod as
# idle. When the command exits the heartbeat stops. With --then-shutdown the
# pod is asked to end at once; without it, the guard ends it after the idle
# limit unless someone starts another job or touches the heartbeat.
#
# Log and exit status go to /workspace/jobs/, on the network volume, so they
# are still there after the pod is gone.
set -euo pipefail
JOBS=/workspace/jobs
mkdir -p "$JOBS"

if [ "${1:-}" = "--touch" ]; then touch /tmp/pod_heartbeat; exit 0; fi

if [ "${1:-}" = "--status" ]; then
  n=$2
  if [ -f "$JOBS/$n.status" ]; then echo "finished: $(cat "$JOBS/$n.status")"
  elif [ -f "$JOBS/$n.pid" ] && kill -0 "$(cat "$JOBS/$n.pid")" 2>/dev/null; then echo "running (pid $(cat "$JOBS/$n.pid"))"
  else echo "not running, no status (killed, or the pod was replaced)"; fi
  tail -n "${3:-15}" "$JOBS/$n.log" 2>/dev/null || true
  exit 0
fi

name=$1; shift
shutdown=0
if [ "${1:-}" = "--then-shutdown" ]; then shutdown=1; shift; fi
[ "${1:-}" = "--" ] && shift
[ $# -gt 0 ] || { echo "no command given" >&2; exit 2; }

rm -f "$JOBS/$name.status"
touch /tmp/pod_heartbeat
# setsid + nohup: the job belongs to no terminal and outlives the SSH session.
SHUTDOWN=$shutdown NAME=$name nohup setsid bash -c '
  ( while true; do touch /tmp/pod_heartbeat; sleep 30; done ) &
  beat=$!
  echo "[job $NAME] start $(date -u +%FT%TZ): $*"
  set +e
  "$@"
  code=$?
  kill $beat 2>/dev/null
  echo "[job $NAME] exit $code at $(date -u +%FT%TZ)"
  echo "exit $code at $(date -u +%FT%TZ)" > "/workspace/jobs/$NAME.status"
  sync
  if [ "$SHUTDOWN" = 1 ]; then touch /tmp/pod_shutdown; fi
' _ "$@" >> "$JOBS/$name.log" 2>&1 < /dev/null &
echo $! > "$JOBS/$name.pid"
echo "started '$name' (pid $!), log $JOBS/$name.log"
