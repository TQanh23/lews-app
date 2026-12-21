"""m17_1 G1 (a): on the same live database the API gives what the Streamlit operator app (8501) shows.

/api/nodes against lews_ui.ops.nodes (every field of the node table and the node page), the dot positions of
ops.province_map, and /api/status against ops.live_status / run_mode / lag_h at the API's own instant. Floats are
compared NaN-aware (invariant 6). /api/alerts against the Thông báo table (with and without the historical part) and
the 5 latest messages of Tổng quan. Lives with lews_ui and goes with it (plan step 11); the result is recorded in
lews-system artifacts/gates/m17_1_gate_result.json.
"""
import math

import folium
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from lews.api import views
from lews.api.app import create_app
from lews.live import check, core, now_check
from lews.live.store import Store
from lews_ui import ops

STATE_KEYS = views.STATE_KEYS


def _url(d) -> str:
    return f"sqlite:///{(d / 'live.sqlite').as_posix()}"


@pytest.fixture(scope="module", params=["filled", "mixed"])
def db(request, tmp_path_factory):
    d = tmp_path_factory.mktemp(f"g1_{request.param}")
    st = Store(_url(d)).ensure_schema()
    presets = (core.DEMO, "FAULTS_I20") if request.param == "filled" else ("FAULTS_I20",)
    for p in presets:
        check.drive(st, core.PRESETS[p]["params"], worker_kw={"log_path": d / "log.jsonl", "env": {}})
    if request.param == "mixed":
        now_check.start_running(st, d, ("NOW_OPENMETEO", "NOW_REPLAY2017"))
    yield _url(d), st
    st.close()


def same(a, b) -> bool:
    if isinstance(a, float) or isinstance(b, float):
        if a is None or b is None:
            return a is None and b is None
        return (math.isnan(a) and math.isnan(b)) or a == b
    return a == b


def ts(x):
    return None if x is None else pd.Timestamp(x)


def test_constants_equal_ops():
    assert (views.FRESH_S, views.LIVE_S, views.LAG_WAIT_H) == (ops.FRESH_S, ops.LIVE_S, ops.LAG_WAIT_H)


def test_nodes_equal_ops(db):
    url, st = db
    api = TestClient(create_app(url)).get("/api/nodes").json()
    want = ops.nodes(st)
    assert [n["node_id"] for n in api] == [n["node_id"] for n in want]
    diff = []
    for a, w in zip(api, want):
        s = w["state"] or {}
        a_s = a["state"] or {}
        pairs = {"run_id": (a["run_id"], w["run"]["run_id"]), "run_status": (a["run_status"], w["run"]["status"]),
                 "spatial_class": (a["spatial_class"], w["run"]["spatial_class"]),
                 "qc": (a["qc"], w["run"]["params"].get("qc")), "packets": (a["packets"], w["packets"]),
                 "lost": (a["lost"], w["lost"]), "silent_min": (a["silent_min"], w["silent_min"]),
                 "has_state": (a["state"] is None, w["state"] is None),
                 "alert_level": ((a["last_alert"] or {}).get("level"), (w["last_alert"] or {}).get("level")),
                 "alert_ts": (ts((a["last_alert"] or {}).get("ts_utc")), ts((w["last_alert"] or {}).get("ts_utc")))}
        for k in STATE_KEYS:
            pairs[k] = (ts(a_s.get(k)), ts(s.get(k))) if k == "ts_utc" else (a_s.get(k), s.get(k))
        diff += [f"{a['node_id']}.{k}: api {x!r} != ops {y!r}" for k, (x, y) in pairs.items() if not same(x, y)]
    assert not diff, "\n".join(diff)


def _dots(m: folium.Map) -> list:
    out, todo = [], [m]
    while todo:
        el = todo.pop(0)
        if isinstance(el, folium.CircleMarker):
            out.append([float(v) for v in el.location])
        todo += list(el._children.values())
    return out


def test_map_positions_equal_province_map(db):
    url, st = db
    api = TestClient(create_app(url)).get("/api/nodes").json()
    assert [[n["site"]["lat"], n["site"]["lon"]] for n in api if n["site"]] == _dots(ops.province_map(ops.nodes(st)))


def test_status_equal_ops(db):
    url, st = db
    s = TestClient(create_app(url)).get("/api/status").json()
    t = pd.Timestamp(s["server_now_utc"])
    running = st.runs(["RUNNING"])
    nows = [(r, st.last_state(r["run_id"])) for r in running if ops.is_now(r)]
    lags = [ops.lag_h(x["ts_utc"], t) if x else None for _, x in nows]
    assert s["state"] == ops.live_status(st.services(), running, st.last_packet_wall(), t, lags)
    assert s["mode"] == ops.run_mode(st.runs(["REQUESTED", "RUNNING"]))
    assert [x["node_id"] for x in s["now_runs"]] == [r["node_id"] for r, _ in nows]
    assert all(same(x["lag_h"], y) for x, y in zip(s["now_runs"], lags))
    fast = [r for r in running if not ops.is_now(r)]
    latest = [x["ts_utc"] for x in (st.last_state(r["run_id"]) for r in fast) if x]
    assert ts(s["replay_data_until_utc"]) == (max(latest) if latest else None)


def _all_pages(c, **params) -> list:
    """Every alert of /api/alerts, following next_cursor (limit 7 so the paging itself is exercised)."""
    out, cur = [], None
    while True:
        page = c.get("/api/alerts", params={**params, "limit": 7, **({"cursor": cur} if cur else {})}).json()
        out += page["items"]
        cur = page["next_cursor"]
        if not cur:
            return out


def _rows(items) -> list:
    return [(a["run_id"], a["event_id"], pd.Timestamp(a["ts_utc"]), a["node_id"] or "–", a["level"], a["prev_level"],
             a["kind"], a["status"], a["channel"], a["text"]) for a in items]


@pytest.mark.parametrize("backfill", [False, True])
def test_alerts_page_equal_ops(db, backfill):
    """The Thông báo panel: all_alerts, node from runs(limit=500), BACKFILL hidden unless the box is ticked."""
    url, st = db
    c = TestClient(create_app(url))
    al = st.all_alerts()
    node_of = {r["run_id"]: r["node_id"] for r in st.runs(limit=500)}
    if not backfill:
        al = al[al["status"] != "BACKFILL"]
    na = lambda v: None if v is None or (isinstance(v, float) and math.isnan(v)) else v  # noqa: E731  NaN-aware
    want = [(int(r["run_id"]), r["event_id"], pd.Timestamp(r["ts_utc"]), node_of.get(r["run_id"]) or "–", na(r["level"]),
             na(r["prev_level"]), r["kind"], r["status"], na(r["channel"]), na(r["text"])) for r in al.to_dict("records")]
    got = _rows(_all_pages(c, include_backfill=str(backfill).lower()))
    assert len(got) == len(want) and got == want
    first = c.get("/api/alerts", params={"include_backfill": str(backfill).lower()}).json()
    assert first["total"] == len(want)


def test_latest_five_equal_overview(db):
    """Tổng quan "Thông báo gần nhất": all_alerts(limit=50) without BACKFILL, first 5."""
    url, st = db
    al = st.all_alerts(limit=50)
    al = al[al["status"] != "BACKFILL"].head(5)
    got = TestClient(create_app(url)).get("/api/alerts", params={"limit": 5}).json()["items"]
    assert [(a["run_id"], a["event_id"]) for a in got] == [(int(r["run_id"]), r["event_id"])
                                                          for r in al.to_dict("records")]
