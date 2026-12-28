"""What the operator pages show, computed from the live tables (m17_1 plan section 5, "giữ nguyên ngữ nghĩa").

Ported from frontend/lews_ui/ops.py (m16_13, A1, m16_16) without change of meaning, because the backend may not import
lews_ui: run_mode, lag_h, live_status, nodes and the node positions of province_map. G1 checks the two give the same
values on the same database (frontend/tests/test_g1_api_parity.py). Reads only; computes no detector or level.
"""
from functools import lru_cache

import pandas as pd
from sqlalchemy import select

from lews.live.store import LIVE_ALERT, Store, now, utc
from lews.packs.repository import ParquetRepository

FRESH_S = 10  # a service whose heartbeat is older is shown as stopped (ops.FRESH_S)
LIVE_S = 10  # a packet received less than this ago = data still arriving (ops.LIVE_S)
LAG_WAIT_H = 72.0  # = lews.live.now.LAG_WAIT_H (not imported: it pulls in the simulator; tests/api checks it)
SERVICES = ("simulator", "worker")
SITE_SCENARIO = "MCC_S1"
SAME_CLASS_SHIFT_DEG = 0.02  # m16_16: a second node of the same class sits 0.02° east


def is_now(run: dict) -> bool:
    return (run.get("params") or {}).get("mode") == "now"


def run_mode(runs: list) -> str:
    """"now" when every active run is a current-time run, "mixed" when both kinds run, else "replay"."""
    act = [r for r in runs if r["status"] in ("REQUESTED", "RUNNING")]
    k = {is_now(r) for r in act}
    return "mixed" if k == {True, False} else ("now" if k == {True} else "replay")


def lag_h(ts_utc, now_) -> float:
    """Hours between real time and the end of the last bin with data."""
    return (pd.Timestamp(now_) - (pd.Timestamp(ts_utc) + pd.Timedelta(minutes=10))).total_seconds() / 3600.0


def live_status(services: pd.DataFrame, runs: list, last_packet_wall, now_, now_lags=None) -> str:
    """LIVE, PAUSED or DOWN, exactly as ops.live_status (A1 plan section 1.1, m16_16)."""
    t = pd.Timestamp(now_)

    def age(name):
        r = services[services["service"] == name]
        return (t - pd.Timestamp(r["updated_wall"].iloc[0])).total_seconds() if len(r) else float("inf")
    if max(age("simulator"), age("worker")) >= FRESH_S:
        return "DOWN"
    if any(x is not None and x <= LAG_WAIT_H for x in (now_lags or [])):
        return "LIVE"
    if not any(r["status"] == "RUNNING" for r in runs) or last_packet_wall is None:
        return "PAUSED"
    return "LIVE" if (t - pd.Timestamp(last_packet_wall)).total_seconds() < LIVE_S else "PAUSED"


def _age_s(t, now_):
    return None if t is None or pd.isna(t) else (pd.Timestamp(now_) - pd.Timestamp(t)).total_seconds()


def status(st: Store) -> dict:
    """The status bar of every page (ops.banner + ops.status_bar), read at one instant."""
    t = now()
    active = st.runs(["REQUESTED", "RUNNING"])
    running = [r for r in active if r["status"] == "RUNNING"]
    last = st.last_packet_wall()
    svc = st.services()
    fast = [r for r in running if not is_now(r)]
    nows = [(r, st.last_state(r["run_id"])) for r in running if is_now(r)]
    lags = [lag_h(s["ts_utc"], t) if s else None for _, s in nows]
    latest = [s["ts_utc"] for s in (st.last_state(r["run_id"]) for r in fast) if s]
    services = []
    for name in SERVICES:
        r = svc[svc["service"] == name]
        w = r["updated_wall"].iloc[0] if len(r) else None
        a = _age_s(w, t)
        services.append({"service": name, "updated_wall": w, "age_s": a, "ok": a is not None and a < FRESH_S})
    return {"state": live_status(svc, running, last, t, lags), "server_now_utc": t, "db": st.engine.dialect.name,
            "mode": run_mode(active),
            "replay_now": any((r.get("params") or {}).get("rain_feed") == "replay_gpm2017" for r in active),
            "services": services, "last_packet_age_s": _age_s(last, t),
            "replay_data_until_utc": max(latest) if latest else None,
            "speeds_h_per_s": sorted({float(r["speed_h_per_s"]) for r in fast}),
            "now_runs": [{"node_id": r["node_id"], "data_until_utc": s["ts_utc"] if s else None, "lag_h": lg,
                          "waiting_rain": bool(s) and lg > LAG_WAIT_H} for (r, s), lg in zip(nows, lags)]}


def last_alert(st: Store, run_id: int):
    """The newest non-BACKFILL alert of a run, in the order of Store.all_alerts (ts_utc desc, then event_id)."""
    q = (select(LIVE_ALERT.c.level, LIVE_ALERT.c.ts_utc)
         .where(LIVE_ALERT.c.run_id == int(run_id), LIVE_ALERT.c.status != "BACKFILL")
         .order_by(LIVE_ALERT.c.ts_utc.desc(), LIVE_ALERT.c.event_id).limit(1))
    with st.engine.connect() as c:
        r = c.execute(q).mappings().first()
    return {"level": r["level"], "ts_utc": utc(r["ts_utc"])} if r else None


@lru_cache(maxsize=1)
def site_points() -> dict:
    """{spatial class: (lat, lon)}: the m16_1 MCC_S1 site of that class. Always the static pack: data.sites would read
    table `site` when LEWS_DB_URL is set, and /api/nodes would answer 503 on a database without the pack tables."""
    return {f["properties"]["spatial_class"]: (f["geometry"]["coordinates"][1], f["geometry"]["coordinates"][0])
            for f in ParquetRepository().sites(SITE_SCENARIO)}


STATE_KEYS = ("ts_utc", "level", "value_60", "rain_72h", "value_tilt", "wsr_alarm", "w3_alarm", "health_ok",
              "health_60", "health_tilt", "ai_p", "ai_alarm", "forecast_source")


def nodes(st: Store) -> list:
    """One row per node_id (its newest run), as ops.nodes, plus the map position of ops.province_map."""
    latest = {}
    for r in st.runs(limit=500):  # newest run first
        if r["node_id"]:
            latest.setdefault(r["node_id"], r)
    out = []
    for nid, r in latest.items():
        s = st.last_state(r["run_id"])
        n_pk, last_pk = st.packet_stats(r["run_id"])
        em = int(r["last_bin_emitted"])
        out.append({"node_id": nid, "run_id": int(r["run_id"]), "run_status": r["status"],
                    "spatial_class": r["spatial_class"], "rain_provenance": r["rain_provenance"],
                    "qc": (r["params"] or {}).get("qc"), "mode": "now" if is_now(r) else "replay",
                    "speed_h_per_s": float(r["speed_h_per_s"]),
                    "state": {k: s[k] for k in STATE_KEYS} if s else None,
                    "packets": n_pk, "lost": max(em + 1 - n_pk, 0),
                    "silent_min": (em - last_pk) * 10 if last_pk >= 0 else None,
                    "last_alert": last_alert(st, r["run_id"]), "site": None})
    out.sort(key=lambda x: (x["run_status"] != "RUNNING", x["node_id"]))
    pts, used = site_points(), {}
    for n in out:  # same order as the dots drawn by ops.province_map
        cls = n["spatial_class"]
        if cls in pts:
            k = used[cls] = used.get(cls, -1) + 1
            n["site"] = {"lat": pts[cls][0], "lon": pts[cls][1] + SAME_CLASS_SHIFT_DEG * k}
    return out
