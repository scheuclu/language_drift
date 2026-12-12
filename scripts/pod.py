#!/usr/bin/env python3
"""RunPod control for the retrain, built so a pod cannot outlive its work.

    python3 scripts/pod.py status                       # balance, pods, volumes
    python3 scripts/pod.py volume --name ld-data --size 150 --datacenter CA-MTL-1 --yes
    python3 scripts/pod.py create --alias ld --gpu "NVIDIA A40" --hours 6 --volume <id> --yes
    python3 scripts/pod.py create --alias ldcpu --cpu cpu5c --vcpus 32 --hours 3 --volume <id> --yes
    python3 scripts/pod.py extend <pod-id> --hours 4    # push the provider-side deadline
    python3 scripts/pod.py terminate <pod-id> --yes

Reads RUNPOD_API_KEY from the environment or the repo's gitignored .env and
never prints it. Anything that costs money needs --yes.

Three independent shutdown layers (see POD_GUARD below and scripts/pod_job.sh):

1. Guard as PID 1. The container's main process is a loop that exits when a
   job asks for shutdown, when nothing has sent a heartbeat for --idle-minutes,
   or when --hours has passed. The pod is created with restarts.policy=NEVER
   and terminateOnExit=true, so the container exiting terminates the pod. No
   API key is stored on the pod.
2. Provider deadline. `stopAt` is set to --hours from creation. RunPod stops
   the pod then, whatever the pod itself is doing.
3. The account balance. RunPod stops everything at $0, so only top up what
   the next phase needs and keep auto-pay off.

Work lives on a network volume mounted at /workspace, which outlives the pod.
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

API = "https://api.runpod.io/v2"
ROOT = Path(__file__).resolve().parent.parent
SSH_CONFIG = Path.home() / ".ssh" / "config"
KNOWN_HOSTS = Path.home() / ".ssh" / "known_hosts_runpod"
SSH_KEY = "~/.ssh/runpod_ed25519"
GPU_TEMPLATE = "vm936006d3"  # runpod/pytorch 3.1.0, CUDA 13.2, torch 2.15, Ubuntu 24.04
CPU_TEMPLATE = "7yblk168i5"  # runpod/base 3.1.0, Ubuntu 24.04
NAME_PREFIX = "ld-"          # this project's pods; terminate refuses anything else

# PID 1 on every pod. /start.sh is the image's own start script (sshd etc).
# Heartbeats and the shutdown request live in /tmp: container-local, so a new
# pod never inherits a stale one from the shared volume.
POD_GUARD = r"""
/start.sh >/tmp/start.log 2>&1 &
BOOT=$(date +%s)
echo "guard: max ${LD_MAX_SECONDS}s, idle ${LD_IDLE_SECONDS}s" >/tmp/guard.log
while true; do
  sleep 20
  NOW=$(date +%s)
  if [ -f /tmp/pod_shutdown ]; then echo "guard: shutdown requested" >>/tmp/guard.log; break; fi
  MAX=$(cat /tmp/pod_max_seconds 2>/dev/null || echo "$LD_MAX_SECONDS")
  if [ $((NOW - BOOT)) -gt "$MAX" ]; then echo "guard: lifetime reached" >>/tmp/guard.log; break; fi
  HB=$(stat -c %Y /tmp/pod_heartbeat 2>/dev/null || echo "$BOOT")
  if [ $((NOW - HB)) -gt "$LD_IDLE_SECONDS" ]; then echo "guard: idle" >>/tmp/guard.log; break; fi
done
mkdir -p /workspace/logs 2>/dev/null && cp /tmp/guard.log "/workspace/logs/guard-$(date +%Y%m%dT%H%M%S).log" 2>/dev/null
exit 0
"""


def api_key() -> str:
    key = os.environ.get("RUNPOD_API_KEY", "")
    env_file = ROOT / ".env"
    if not key and env_file.exists():
        for line in env_file.read_text().splitlines():
            if line.startswith("RUNPOD_API_KEY="):
                key = line.split("=", 1)[1].strip()
    if not key:
        sys.exit("No RUNPOD_API_KEY (looked in the environment and in .env).")
    return key


def api(method: str, path: str, body: dict | None = None, *, ok_fail: bool = False) -> dict:
    req = urllib.request.Request(
        API + path, method=method,
        data=json.dumps(body).encode() if body is not None else None,
        headers={"Authorization": f"Bearer {api_key()}", "Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            raw = resp.read()
            return json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        detail = e.read().decode(errors="replace")[:600]
        if ok_fail:
            return {"error": f"{e.code}: {detail}"}
        sys.exit(f"RunPod API error {e.code} on {method} {path}: {detail}")


def rows(d: dict | list) -> list:
    return d if isinstance(d, list) else next((v for v in d.values() if isinstance(v, list)), [])


def deadline(hours: float) -> str:
    t = dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=hours)
    return t.strftime("%Y-%m-%dT%H:%M:%SZ")


def pod_ssh(p: dict) -> tuple[str, int] | None:
    direct = (p.get("ssh") or {}).get("direct")
    return (direct["host"], int(direct["port"])) if direct else None


def describe(p: dict) -> str:
    hw = p.get("gpu") or p.get("cpu") or {}
    kind = f"{hw.get('count', '')}x {hw.get('id')}" if p.get("gpu") else f"{hw.get('vcpuCount')} vCPU {hw.get('id')}"
    ssh = pod_ssh(p)
    return (f"{p['id']}  {p.get('name')}  {p.get('status')}  {kind}  ${p.get('cost')}/hr  "
            f"{p.get('dataCenterId')}  stopAt {p.get('stopAt')}  ssh {f'{ssh[0]}:{ssh[1]}' if ssh else '-'}")


# --- commands ---------------------------------------------------------------


def cmd_status(_a) -> None:
    pods = rows(api("GET", "/pods"))
    print("Pods:" if pods else "No pods.")
    for p in pods:
        print("  " + describe(p))
    for v in rows(api("GET", "/network-volumes")):
        print(f"Volume {v['id']}  {v.get('name')}  {v.get('size')} GB  {v.get('dataCenter')}")
    print(f"Balance: ${api('GET', '/billing/balance').get('balanceAmount', 0):.2f}")


def cmd_volume(a) -> None:
    dc = api("GET", f"/catalog/datacenters/{a.datacenter}")
    price = next(iter((dc.get("networkVolumePrice") or {}).values()), None)
    monthly = f"${price * a.size:.2f}/month (${price * a.size / 30:.2f}/day)" if price else "price unknown"
    print(f"Plan: network volume '{a.name}', {a.size} GB in {a.datacenter}, {monthly}, billed until deleted.")
    if not a.yes:
        print("Not created: add --yes.")
        return
    v = api("POST", "/network-volumes", {"name": a.name, "size": a.size, "dataCenter": a.datacenter})
    print(f"Created volume {v.get('id')} in {v.get('dataCenter')}.")


def cmd_create(a) -> None:
    if not re.fullmatch(r"[A-Za-z0-9_-]+", a.alias):
        sys.exit("alias may only contain letters, digits, '_' and '-'")
    if a.hours <= 0 or a.hours > 48:
        sys.exit("--hours must be between 0 and 48: every pod gets a deadline.")
    body: dict = {
        "name": f"{NAME_PREFIX}{a.alias}",
        "templateId": CPU_TEMPLATE if a.cpu else GPU_TEMPLATE,
        "cloud": "SECURE",
        "disk": a.disk,
        "startSsh": True,
        "entrypoint": ["bash", "-c", POD_GUARD],
        "env": {"LD_MAX_SECONDS": str(int(a.hours * 3600)), "LD_IDLE_SECONDS": str(int(a.idle_minutes * 60))},
        "stopAt": deadline(a.hours + 0.25),  # provider backstop, just after the guard's own limit
        "restarts": {"policy": "NEVER", "terminateOnExit": True},
    }
    if a.cpu:
        body["cpu"] = {"id": a.cpu, "vcpuCount": a.vcpus}
        unit = next((c for c in rows(api("GET", "/catalog/cpus")) if c["id"] == a.cpu), None)
        rate = unit["price"]["securePerVcpu"] * a.vcpus if unit else None
    else:
        body["gpu"] = {"id": a.gpu, "count": 1}
        g = next((g for g in rows(api("GET", "/catalog/gpus")) if g.get("id") == a.gpu), None)
        rate = (g or {}).get("price", {}).get("secure")
    datacenter = a.datacenter
    if a.volume:
        vol = api("GET", f"/network-volumes/{a.volume}")
        datacenter = vol.get("dataCenter")
        body["mounts"] = {"network": [{"volumeId": a.volume, "path": "/workspace"}]}
    if datacenter:
        body["dataCenterIds"] = [datacenter]
    worst = f"at most ${rate * (a.hours + 0.25):.2f}" if rate else "cost unknown"
    print(f"Plan: {body['name']}: {a.cpu or a.gpu}{f' x{a.vcpus} vCPU' if a.cpu else ''} in "
          f"{datacenter or 'any data center'}, "
          f"{'volume ' + a.volume if a.volume else 'NO volume (files die with the pod)'}, "
          f"${rate}/hr, deadline {a.hours}h, idle limit {a.idle_minutes} min: {worst}.")
    if not a.yes:
        print("Not started: add --yes (this costs money).")
        return
    pod = api("POST", "/pods", body)
    pid = pod["id"]
    print(f"Created pod {pid} (${pod.get('cost')}/hr) in {pod.get('dataCenterId')}, stopAt {pod.get('stopAt')}. "
          f"Waiting for SSH...", flush=True)
    for _ in range(60):
        p = api("GET", f"/pods/{pid}", ok_fail=True)
        ssh = pod_ssh(p) if "error" not in p else None
        if ssh and p.get("status") == "RUNNING":
            break
        time.sleep(10)
    else:
        sys.exit(f"Pod {pid} not reachable after 10 minutes. Its guard and stopAt still apply; "
                 f"terminate it with: python3 scripts/pod.py terminate {pid} --yes")
    write_alias(a.alias, *ssh)
    print(f"Ready: ssh {a.alias}   (pod {pid})")


def cmd_extend(a) -> None:
    p = api("PATCH", f"/pods/{a.pod_id}", {"stopAt": deadline(a.hours)})
    print(f"Pod {a.pod_id}: provider deadline now {p.get('stopAt')}.\n"
          f"The guard's own lifetime counts from boot and is separate. To move it, on the pod:\n"
          f"  echo <seconds-since-boot> > /tmp/pod_max_seconds")


def cmd_terminate(a) -> None:
    p = api("GET", f"/pods/{a.pod_id}")
    print(describe(p))
    if not str(p.get("name", "")).startswith(NAME_PREFIX):
        sys.exit(f"Refusing: '{p.get('name')}' is not one of this project's pods ({NAME_PREFIX}*).")
    if not a.yes:
        print("Not terminated: add --yes. Files on the network volume are kept; everything else is lost.")
        return
    api("POST", f"/pods/{a.pod_id}/action", {"action": "terminate"})
    print("Terminated.")


def cmd_ssh_alias(a) -> None:
    ssh = pod_ssh(api("GET", f"/pods/{a.pod_id}"))
    if not ssh:
        sys.exit("That pod has no direct SSH address (yet).")
    write_alias(a.alias, *ssh)


def write_alias(alias: str, host: str, port: int) -> None:
    SSH_CONFIG.parent.mkdir(mode=0o700, exist_ok=True)
    text = SSH_CONFIG.read_text() if SSH_CONFIG.exists() else ""
    begin, end = f"# >>> runpod:{alias} >>>", f"# <<< runpod:{alias} <<<"
    text = re.sub(rf"\n?{re.escape(begin)}.*?{re.escape(end)}\n?", "\n", text, flags=re.S)
    block = "\n".join([
        begin, f"Host {alias}", f"    HostName {host}", f"    Port {port}", "    User root",
        f"    IdentityFile {SSH_KEY}", "    IdentitiesOnly yes", "    StrictHostKeyChecking accept-new",
        f"    UserKnownHostsFile {KNOWN_HOSTS}", "    ServerAliveInterval 30", end,
    ])
    SSH_CONFIG.write_text(text.rstrip("\n") + ("\n\n" if text.strip() else "") + block + "\n")
    SSH_CONFIG.chmod(0o600)
    if KNOWN_HOSTS.exists():  # a new pod may reuse an address with a different host key
        subprocess.run(["ssh-keygen", "-R", f"[{host}]:{port}", "-f", str(KNOWN_HOSTS)],
                       capture_output=True, check=False)
    print(f"~/.ssh/config: '{alias}' -> root@{host}:{port}")


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("status")
    s = sub.add_parser("volume")
    s.add_argument("--name", required=True)
    s.add_argument("--size", type=int, required=True, help="GB")
    s.add_argument("--datacenter", required=True)
    s.add_argument("--yes", action="store_true")
    s = sub.add_parser("create")
    s.add_argument("--alias", required=True)
    s.add_argument("--gpu", default="NVIDIA A40")
    s.add_argument("--cpu", help="CPU flavor id (e.g. cpu5c) for a CPU-only pod")
    s.add_argument("--vcpus", type=int, default=32)
    s.add_argument("--hours", type=float, required=True, help="hard lifetime; the pod is gone after this")
    s.add_argument("--idle-minutes", type=float, default=20, help="terminate after this long without a heartbeat")
    s.add_argument("--volume", help="network volume id, mounted at /workspace")
    s.add_argument("--datacenter", help="only without --volume")
    s.add_argument("--disk", type=int, default=30, help="container disk GB (ephemeral)")
    s.add_argument("--yes", action="store_true")
    s = sub.add_parser("extend")
    s.add_argument("pod_id")
    s.add_argument("--hours", type=float, required=True)
    s = sub.add_parser("terminate")
    s.add_argument("pod_id")
    s.add_argument("--yes", action="store_true")
    s = sub.add_parser("ssh-alias")
    s.add_argument("pod_id")
    s.add_argument("alias")
    a = p.parse_args()
    {"status": cmd_status, "volume": cmd_volume, "create": cmd_create, "extend": cmd_extend,
     "terminate": cmd_terminate, "ssh-alias": cmd_ssh_alias}[a.cmd](a)


if __name__ == "__main__":
    main()
