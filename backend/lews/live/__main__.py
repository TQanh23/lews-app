"""CLI of the m16_12 live loop (run from the repo root): python -m lews.live <command>

  up         the whole system on this machine: simulator (autostart HYD_AI_2025, DEMO_I6) + worker + operator app on --port
             (8501); Ctrl+C stops everything (the dev app stays in lews-system, sys_split2)
  simulator  the simulated node + gateway service alone (Docker Compose runs it as its own container)
  worker     the processing + notification service alone
  start      request a run (the same as the Bắt đầu button of the Trực tiếp page)
  speed      change the clock of a run (simulated hours per second; 0 pauses)
  stop       stop a run
  status     recent runs and service heartbeats
  rainfeed   m16_16: fetch near-real-time rain for the current-time runs (openmeteo, no key; imerg_ee / gsmap_ee need
             an Earth Engine login on this machine) into results/m16_16/rain_feed_<source>.parquet
Database: LEWS_LIVE_DB_URL, else LEWS_DB_URL (PostgreSQL of m16_4), else results/m16_12/live.sqlite.
Real sending needs LEWS_NOTIFY_SEND=1 (.env), --send on the worker and the run's "send" box; channel from --channel or
LEWS_LIVE_CHANNEL (dry_run, sms, zalo). Simulated data; test notifications to the operator only.
"""
import argparse
import os
import signal
import subprocess
import sys
import time
from pathlib import Path

import pandas as pd

from lews.live import core
from lews.live.store import Store, now

FRONTEND = Path(__file__).resolve().parents[3] / "frontend"  # sys_split2


def _store(args) -> Store:
    return Store(args.db).ensure_schema()


def cmd_up(args):
    st = _store(args)
    env = {**os.environ, "LEWS_LIVE_DB_URL": st.url, "PYTHONUNBUFFERED": "1"}
    py = sys.executable
    procs = {"simulator": [py, "-m", "lews.live", "simulator"]
             + (["--autostart", args.autostart] + (["--autostart-loop"] if args.autostart_loop else [])
                if args.autostart else []),
             "worker": [py, "-m", "lews.live", "worker"] + (["--send"] if args.send else [])
             + (["--channel", args.channel] if args.channel else [])}
    for src_ in [x for x in (args.rainfeed or "").split(",") if x]:  # m16_16
        procs[f"rainfeed_{src_}"] = [py, "-m", "lews.live", "rainfeed", "--source", src_, "--every", "900"]
    if not args.no_dashboard:  # m16_13: the operator app (sys_split2: the dev app stays in lews-system)
        procs["ops"] = [py, "-m", "streamlit", "run", str(FRONTEND / "lews_ui" / "ops_app.py"),
                        "--server.port", str(args.port)]
    running = {k: subprocess.Popen(v, env=env) for k, v in procs.items()}

    def _term(*_):
        raise KeyboardInterrupt
    if hasattr(signal, "SIGTERM"):
        signal.signal(signal.SIGTERM, _term)  # a terminated `up` stops its three services too
    print(f"LEWS live: {', '.join(running)} started on {st.engine.url.render_as_string(hide_password=True)}")
    if not args.no_dashboard:
        print(f"Operator app: http://127.0.0.1:{args.port}   (Ctrl+C stops everything)")
    try:
        while all(p.poll() is None for p in running.values()):
            time.sleep(1)
        dead = [k for k, p in running.items() if p.poll() is not None]
        print(f"stopped: {dead}", file=sys.stderr)
    except KeyboardInterrupt:
        pass
    finally:
        for p in running.values():
            if p.poll() is None:
                p.terminate()
        for p in running.values():
            try:
                p.wait(timeout=10)
            except subprocess.TimeoutExpired:
                p.kill()
    return 0


def cmd_simulator(args):
    from lews.live.simulator import Simulator
    presets = [p for p in (args.autostart or "").split(",") if p]
    send = os.environ.get("LEWS_LIVE_AUTOSTART_SEND", "") == "1"
    Simulator(_store(args), autostart=presets, autostart_loop=args.autostart_loop, autostart_send=send).serve(args.tick)


def cmd_worker(args):
    from lews.live.worker import Worker
    Worker(_store(args), channel=args.channel, send_flag=args.send).serve(args.tick)


def cmd_start(args):
    pre = core.PRESETS[args.preset]
    rid = _store(args).request_run(pre["params"], args.speed if args.speed is not None else pre["speed_h_per_s"],
                                   args.backfill_days if args.backfill_days is not None else pre["backfill_days"],
                                   send_requested=args.send, preset=args.preset)
    print(f"run {rid} requested ({args.preset})")


def cmd_speed(args):
    _store(args).set_speed(args.run_id, args.value)
    print(f"run {args.run_id}: {args.value} simulated h per second")


def cmd_stop(args):
    _store(args).request_stop(args.run_id)
    print(f"run {args.run_id}: stop requested")


def cmd_rainfeed(args):
    from lews.live import rainfeed
    if args.once:
        m = rainfeed.update(args.source, args.days)
        print(f"{args.source}: {m['n_slots']} slots ({m['n_nan']} NaN), front {m['front_utc']}, "
              f"lag {m['lag_h_at_write']} h, +{m['added_rows']} -> {rainfeed.paths(args.source)[0]}")
        return 0
    rainfeed.serve(args.source, args.every, args.days)


def cmd_prune(args):
    st = _store(args)
    ids = st.prunable(args.keep)
    print(f"{len(ids)} finished autostart replays beyond the {args.keep} newest of each node: {ids[-1:]}..{ids[:1]}")
    if ids and args.yes:
        print(f"deleted {st.delete_runs(ids)} runs")
    elif ids:
        print("nothing deleted; add --yes to delete them")


def cmd_status(args):
    st = _store(args)
    sv = st.services()
    t = now()
    for r in sv.to_dict("records"):
        age = (pd.Timestamp(t) - r["updated_wall"]).total_seconds()
        print(f"{r['service']:<10} heartbeat {age:6.1f} s ago  {r['detail']}")
    for r in st.runs(limit=args.n):
        print(f"run {r['run_id']:>3} {r['status']:<9} {r['preset'] or '':<11} node {r['node_id'] or '-':<12} "
              f"emitted {r['last_bin_emitted']:>5} written {r['last_bin_written']:>5}/{r['n_bins'] or '-'} "
              f"{r['detail'] or ''}")


def main(argv=None):
    p = argparse.ArgumentParser(prog="python -m lews.live", description=__doc__,
                                formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--db", help="database URL (default: LEWS_LIVE_DB_URL, LEWS_DB_URL, SQLite)")
    sub = p.add_subparsers(dest="cmd", required=True)
    u = sub.add_parser("up")
    u.add_argument("--port", type=int, default=8501)
    u.add_argument("--no-dashboard", action="store_true")
    u.add_argument("--rainfeed", default=os.environ.get("LEWS_RAIN_FEEDS", "openmeteo"),
                   help="m16_16: comma-separated rain sources to fetch alongside (e.g. openmeteo,imerg_ee)")
    s = sub.add_parser("simulator")
    s.add_argument("--tick", type=float, default=0.5)
    for q, default in ((u, os.environ.get("LEWS_LIVE_AUTOSTART", f"HYD_AI_2025,{core.DEMO},NOW_OPENMETEO")),  # m16_16 D1
                       (s, os.environ.get("LEWS_LIVE_AUTOSTART"))):
        q.add_argument("--autostart", default=default,
                       help="comma-separated presets kept running for the operator app ('' = none); "
                            "real send only with LEWS_LIVE_AUTOSTART_SEND=1 (and the other two keys)")
        q.add_argument("--autostart-loop", action="store_true", default=q is u,
                       help="start a new run of a preset whose last run FINISHED")
    w = sub.add_parser("worker")
    w.add_argument("--tick", type=float, default=1.0)
    for q in (u, w):
        q.add_argument("--channel", choices=["dry_run", "sms", "zalo"], help="default LEWS_LIVE_CHANNEL or dry_run")
        q.add_argument("--send", action="store_true", help="allow real sends (also needs LEWS_NOTIFY_SEND=1)")
    a = sub.add_parser("start")
    a.add_argument("--preset", default=core.DEMO, choices=list(core.PRESETS))
    a.add_argument("--speed", type=float)
    a.add_argument("--backfill-days", type=float)
    a.add_argument("--send", action="store_true", help="tick the run's 'send for real' box")
    for name in ("speed", "stop"):
        q = sub.add_parser(name)
        q.add_argument("run_id", type=int)
        if name == "speed":
            q.add_argument("value", type=float)
    t = sub.add_parser("status")
    t.add_argument("-n", type=int, default=5)
    pr = sub.add_parser("prune", help="delete old finished rounds of the looping presets (about 4 MB each in PostgreSQL)")
    pr.add_argument("--keep", type=int, default=2, help="finished rounds kept per node")
    pr.add_argument("--yes", action="store_true", help="really delete; without it only the list is printed")
    rf = sub.add_parser("rainfeed")
    rf.add_argument("--source", default="openmeteo", choices=["openmeteo", "imerg_ee", "gsmap_ee"])
    rf.add_argument("--once", action="store_true", help="fetch once and exit")
    rf.add_argument("--every", type=float, default=900.0, help="seconds between fetches")
    rf.add_argument("--days", type=float, default=35.0, help="window fetched the first time (days)")
    args = p.parse_args(argv)
    return {"up": cmd_up, "simulator": cmd_simulator, "worker": cmd_worker, "start": cmd_start, "speed": cmd_speed,
            "stop": cmd_stop, "status": cmd_status, "prune": cmd_prune, "rainfeed": cmd_rainfeed}[args.cmd](args) or 0


if __name__ == "__main__":
    sys.exit(main())
