"""Read-only queries and static metadata for the m17_1 operator API (plan section 5).

Reads live_run, live_state and live_alert via Store read methods and SQLAlchemy Core, plus the static YAML configs
and map packs via lews.packs.data. Never writes to the database, never calls ensure_schema, and computes no detector
or level.
"""
import base64
import json
from datetime import datetime
from functools import lru_cache

import pandas as pd
import yaml
from sqlalchemy import and_, func, or_, select, tuple_

from lews.live.store import LIVE_ALERT, LIVE_RUN, LIVE_STATE, Store, now, utc
from lews.packs import data

WINDOW_DAYS = (3, 7, 14, 60)
BIN = pd.Timedelta(minutes=10)
STATE_COLS = ["ts_utc", "value_60", "rain_10min", "rain_72h", "value_tilt", "wsr_alarm", "level"]
FLOAT_COLS = ("value_60", "rain_10min", "rain_72h", "value_tilt")
NOTIFY_KEYS = ("min_level", "cooldown_h", "notify_degraded", "max_messages_per_run")


def encode_cursor(ts_utc, run_id: int, event_id: str) -> str:
    raw = json.dumps([utc(ts_utc).isoformat(), int(run_id), str(event_id)], separators=(",", ":")).encode("utf-8")
    return base64.urlsafe_b64encode(raw).decode("ascii")


def decode_cursor(cursor: str) -> tuple[datetime, int, str]:
    try:
        raw = base64.b64decode(cursor.encode("ascii"), altchars=b"-_", validate=True)
        items = json.loads(raw.decode("utf-8"))
    except Exception as e:
        raise ValueError("invalid cursor") from e
    if not isinstance(items, list) or len(items) != 3:
        raise ValueError("invalid cursor")
    ts_s, run_id, event_id = items
    if not isinstance(ts_s, str) or isinstance(run_id, bool) or not isinstance(run_id, int) or not isinstance(event_id, str):
        raise ValueError("invalid cursor")  # noqa: TRY004  app.py maps ValueError to 422
    try:
        t = utc(ts_s)
    except Exception as e:
        raise ValueError("invalid cursor") from e
    if t is None or pd.isna(t):
        raise ValueError("invalid cursor")
    return t.to_pydatetime(), run_id, event_id


def states(st: Store, node_id: str, days: int = 7) -> dict | None:
    """Chart columns of the newest run of node_id over the last `days` days (NaN -> None), or None if unknown."""
    run = next((r for r in st.runs(limit=500) if r["node_id"] == node_id), None)
    if run is None:
        return None
    rid = int(run["run_id"])
    since = max(int(run["last_bin_written"]) - days * 144 + 1, 0)
    df = st.states(rid, since_bin=since, columns=STATE_COLS)
    out = {"node_id": node_id, "run_id": rid, "rain_provenance": run["rain_provenance"], "days": days,
           "ts_utc": [t.to_pydatetime() for t in df["ts_utc"]],
           "wsr_alarm": [bool(v) for v in df["wsr_alarm"]],
           "level": df["level"].tolist()}
    for k in FLOAT_COLS:
        out[k] = [None if pd.isna(v) else float(v) for v in df[k]]
    return out


def _temporal_classes(conn, rows: list) -> dict:
    """{(run_id, bin): temporal class} of the bins the alerts were raised at, by the primary key of live_state."""
    keys = sorted({(r["run_id"], r["bin"]) for r in rows if r["bin"] is not None})
    if not keys:
        return {}
    s = LIVE_STATE.c
    q = select(s.run_id, s.bin, s.temporal_class).where(tuple_(s.run_id, s.bin).in_(keys))
    return {(int(r), int(b)): c for r, b, c in conn.execute(q)}


def alerts(st: Store, node_ids: list[str] | None = None, run_id: int | None = None, statuses: list[str] | None = None,
           include_backfill: bool = False, limit: int = 50,
           cur: tuple[datetime, int, str] | None = None) -> dict:
    """Paged alert feed joined with live_run, ordered as Store.all_alerts (ts_utc DESC, run_id DESC, event_id ASC)."""
    a, r = LIVE_ALERT, LIVE_RUN
    src = a.outerjoin(r, a.c.run_id == r.c.run_id)
    base = [] if include_backfill else [a.c.status != "BACKFILL"]
    filt = list(base)
    if node_ids:
        filt.append(r.c.node_id.in_(node_ids))
    if run_id is not None:
        filt.append(a.c.run_id == run_id)
    if statuses:
        filt.append(a.c.status.in_(statuses))

    cols = [a.c.run_id, a.c.event_id, r.c.node_id, a.c.ts_utc, a.c.level, a.c.prev_level,
            a.c.kind, a.c.status, a.c.channel, a.c.text, a.c.detected_wall, r.c.spatial_class, r.c.t0_utc]
    q = select(*cols).select_from(src).where(*filt)
    if cur is not None:
        t, rid, eid = cur
        q = q.where(or_(a.c.ts_utc < t, and_(a.c.ts_utc == t, a.c.run_id < rid),
                        and_(a.c.ts_utc == t, a.c.run_id == rid, a.c.event_id > eid)))
    q = q.order_by(a.c.ts_utc.desc(), a.c.run_id.desc(), a.c.event_id).limit(limit + 1)
    total_q = select(func.count()).select_from(src).where(*filt)

    with st.engine.connect() as c:
        rows = [dict(x) for x in c.execute(q).mappings()]
        total = int(c.execute(total_q).scalar_one())
        if cur is None:
            nq = select(r.c.node_id).select_from(src).where(*base, r.c.node_id.is_not(None)).distinct()
            sq = select(a.c.status).select_from(src).where(*base).distinct()
            facets = {"nodes": sorted(c.execute(nq).scalars().all()),
                      "statuses": sorted(c.execute(sq).scalars().all())}
        else:
            facets = None

        has_more = len(rows) > limit
        rows = rows[:limit]
        for row in rows:
            row["run_id"] = int(row["run_id"])
            row["ts_utc"] = utc(row["ts_utc"])
            row["detected_wall"] = utc(row["detected_wall"])
            t0 = row.pop("t0_utc")
            row["bin"] = None if t0 is None else int((row["ts_utc"] - utc(t0)) // BIN)
        classes = _temporal_classes(c, rows)
    for row in rows:
        row["temporal_class"] = classes.get((row["run_id"], row.pop("bin")))
    next_cursor = encode_cursor(rows[-1]["ts_utc"], rows[-1]["run_id"], rows[-1]["event_id"]) if has_more else None
    return {"items": rows, "total": total, "next_cursor": next_cursor, "server_now_utc": now(), "facets": facets}


@lru_cache(maxsize=1)
def meta() -> dict:
    """Static levels, 3x3 fusion matrix, WSR parameters and notification rules, read once via yaml.safe_load."""
    wc = yaml.safe_load((data.REPO / "config" / "warning_config.yaml").read_text(encoding="utf-8"))
    nc = yaml.safe_load((data.REPO / "config" / "notify_config.yaml").read_text(encoding="utf-8"))["notify"]
    wsr = wc.get("temporal_detectors", {}).get("WSR", {})
    return {
        "levels": [{"code": k, **v} for k, v in data.levels().items()],
        "matrix": dict(wc["warning_engine"]["fusion_rules"]["matrix"]),
        "wsr": {"kappa": wsr.get("kappa"), "r_mm": wsr.get("r_mm")},
        "notify": {k: nc[k] for k in NOTIFY_KEYS},
    }


def map_info() -> dict:
    """Base map bounds, class palette, downscale factor and optional 30 m high-resolution overlay descriptor."""
    b = data.map_bounds()
    hi = data.map_30m_bounds()
    return {
        "bounds": b["bounds_folium"],
        "class_colors": b["class_colors"],
        "downscale_factor": int(b["downscale_factor"]),
        "base_png": "/api/map/base.png",
        "hi": {"url": "/api/map/30m.png", "bounds": hi["bounds_folium"], "zoom_min": int(hi["zoom_min"])} if hi else None,
    }


@lru_cache(maxsize=8)
def file_etag(path: str) -> str:
    """Quoted SHA256 ETag for a static file, computed once per path."""
    return f'"{data.sha256(path)}"'
