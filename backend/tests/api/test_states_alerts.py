"""m17_1 tests for /api/nodes/{node_id}/states and /api/alerts (states window, pagination, filters, facets, errors)."""
import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient
from lews.api.app import create_app
from lews.fusion.spatial_temporal.matrix_fusion import DECISION_TABLE

STATE_COLS = ["ts_utc", "value_60", "rain_10min", "rain_72h", "value_tilt", "wsr_alarm", "level"]
FLOAT_COLS = ("value_60", "rain_10min", "rain_72h", "value_tilt")
FORBIDDEN_ALERT_KEYS = {"deliveries", "mode", "decision"}


def client(url: str) -> TestClient:
    return TestClient(create_app(url))


def _newest_runs(st) -> dict:
    latest = {}
    for r in st.runs(limit=500):
        if r["node_id"]:
            latest.setdefault(r["node_id"], r)
    return latest


def test_states_default_and_60d(filled):
    url, st = filled
    c = client(url)
    latest = _newest_runs(st)
    assert latest
    for nid, run in latest.items():
        r = c.get(f"/api/nodes/{nid}/states")
        assert r.status_code == 200 and r.headers["cache-control"] == "no-store"
        body = r.json()
        since = max(int(run["last_bin_written"]) - 7 * 144 + 1, 0)
        df = st.states(run["run_id"], since_bin=since, columns=STATE_COLS)
        assert body["node_id"] == nid and body["run_id"] == int(run["run_id"])
        assert body["rain_provenance"] == run["rain_provenance"] and body["days"] == 7
        assert len(body["ts_utc"]) == len(df)
        assert [t.replace("Z", "+00:00") for t in body["ts_utc"]] == [t.isoformat() for t in df["ts_utc"]]
        assert body["wsr_alarm"] == [bool(v) for v in df["wsr_alarm"]]
        assert body["level"] == df["level"].tolist()
        for col in FLOAT_COLS:
            assert len(body[col]) == len(df)
            assert all((v is None) == bool(pd.isna(w)) for v, w in zip(body[col], df[col]))
            got = np.array([np.nan if v is None else v for v in body[col]], dtype=float)
            want = df[col].to_numpy(dtype=float)
            assert np.allclose(got, want, rtol=0, atol=1e-12, equal_nan=True)

        r60 = c.get(f"/api/nodes/{nid}/states", params={"days": 60})
        assert r60.status_code == 200 and r60.json()["days"] == 60
        assert len(r60.json()["ts_utc"]) >= len(body["ts_utc"])


def test_states_validation_and_unknown(filled):
    url, st = filled
    c = client(url)
    nid = next(iter(_newest_runs(st)))
    assert c.get(f"/api/nodes/{nid}/states", params={"days": 5}).status_code == 422
    r = c.get("/api/nodes/NO_SUCH_NODE/states")
    assert r.status_code == 404 and r.json() == {"detail": "unknown node"}


def _walk_alerts(c: TestClient, **params) -> tuple[list[dict], list[tuple[int, str]]]:
    pages, keys, cur = [], [], None
    while True:
        q = {**params}
        if cur is not None:
            q["cursor"] = cur
        r = c.get("/api/alerts", params=q)
        assert r.status_code == 200 and r.headers["cache-control"] == "no-store"
        page = r.json()
        pages.append(page)
        for item in page["items"]:
            assert not (FORBIDDEN_ALERT_KEYS & item.keys())
            keys.append((item["run_id"], item["event_id"]))
        cur = page["next_cursor"]
        if cur is None:
            break
    return pages, keys


def test_alerts_paging_and_facets(filled):
    url, st = filled
    c = client(url)
    all_df = st.all_alerts()
    non_bf = all_df[all_df["status"] != "BACKFILL"]
    node_of = {int(r["run_id"]): r["node_id"] for r in st.runs(limit=500)}

    pages, keys = _walk_alerts(c, limit=7)
    want = list(zip(non_bf["run_id"].astype(int), non_bf["event_id"]))
    assert pages[0]["total"] == len(non_bf)
    assert keys == want and len(keys) == len(set(keys))
    assert pages[0]["facets"] == {
        "nodes": sorted({node_of[int(r)] for r in non_bf["run_id"] if node_of.get(int(r))}),
        "statuses": sorted(set(non_bf["status"])),
    }
    for p in pages[1:]:
        assert p["facets"] is None

    # include_backfill=true: total matches len(all_alerts()), and limit=1 guarantees multi-page facet check
    pages_all, keys_all = _walk_alerts(c, include_backfill="true", limit=7)
    assert pages_all[0]["total"] == len(all_df)
    assert keys_all == list(zip(all_df["run_id"].astype(int), all_df["event_id"]))
    if len(all_df) >= 2:
        p1 = c.get("/api/alerts", params={"include_backfill": "true", "limit": 1}).json()
        assert p1["facets"] is not None and p1["next_cursor"] is not None
        p2 = c.get("/api/alerts", params={"include_backfill": "true", "limit": 1, "cursor": p1["next_cursor"]}).json()
        assert p2["facets"] is None


def test_alerts_filters(filled):
    url, st = filled
    c = client(url)
    all_df = st.all_alerts()
    non_bf = all_df[all_df["status"] != "BACKFILL"]
    node_of = {int(r["run_id"]): r["node_id"] for r in st.runs(limit=500)}
    non_bf_nodes = [node_of.get(int(r)) for r in non_bf["run_id"]]

    target_node = next(n for n in non_bf_nodes if n is not None)
    want_node = non_bf[[n == target_node for n in non_bf_nodes]]
    pages, keys = _walk_alerts(c, node_id=target_node, limit=50)
    assert pages[0]["total"] == len(want_node)
    assert keys == list(zip(want_node["run_id"].astype(int), want_node["event_id"]))
    assert all(item["node_id"] == target_node for p in pages for item in p["items"])

    # m17_1 step 7: several nodes, comma-separated (the Thông báo page's multiselect)
    two = sorted({n for n in non_bf_nodes if n is not None})[:2]
    want_two = non_bf[[n in two for n in non_bf_nodes]]
    pages2, keys2 = _walk_alerts(c, node_id=",".join(two), limit=50)
    assert pages2[0]["total"] == len(want_two)
    assert keys2 == list(zip(want_two["run_id"].astype(int), want_two["event_id"]))

    statuses = sorted(set(all_df["status"]))
    pick = statuses[:2]
    want_st = all_df[all_df["status"].isin(pick)]
    pages_st, keys_st = _walk_alerts(c, include_backfill="true", status=",".join(pick), limit=50)
    assert pages_st[0]["total"] == len(want_st)
    assert keys_st == list(zip(want_st["run_id"].astype(int), want_st["event_id"]))
    assert all(item["status"] in pick for p in pages_st for item in p["items"])


def test_alerts_validation(filled):
    c = client(filled[0])
    assert c.get("/api/alerts", params={"limit": 0}).status_code == 422
    assert c.get("/api/alerts", params={"limit": 201}).status_code == 422
    assert c.get("/api/alerts", params={"cursor": "x"}).status_code == 422


def test_states_and_alerts_empty_and_mixed(empty, mixed):
    ce = client(empty[0])
    assert ce.get("/api/nodes/ANY/states").status_code == 404
    ae = ce.get("/api/alerts").json()
    assert ae["items"] == [] and ae["total"] == 0 and ae["next_cursor"] is None
    assert ae["facets"] == {"nodes": [], "statuses": []}

    url, st = mixed
    cm = client(url)
    for nid, run in _newest_runs(st).items():
        r = cm.get(f"/api/nodes/{nid}/states")
        assert r.status_code == 200 and r.json()["run_id"] == int(run["run_id"])


@pytest.mark.parametrize("path", ["/api/nodes/ANY/states", "/api/alerts"])
def test_missing_database_is_503(tmp_path, path):
    r = client(f"sqlite:///{(tmp_path / 'none.sqlite').as_posix()}").get(path)
    assert r.status_code == 503 and r.json()["detail"]["status"] == "DB_DOWN"


def test_alerts_of_one_run(filled):
    """run_id: exactly the messages of that run, as Store.alerts (the "Thông báo của nút" table of the node page)."""
    url, st = filled
    c = TestClient(create_app(url))
    for run in st.runs():
        rid = int(run["run_id"])
        al = st.alerts(rid)
        want = set(al[al["status"] != "BACKFILL"]["event_id"])
        body = c.get("/api/alerts", params={"run_id": rid, "limit": 200}).json()
        assert {a["event_id"] for a in body["items"]} == want and body["total"] == len(want)
        assert all(a["run_id"] == rid for a in body["items"])


def test_two_layers_give_the_level(filled):
    """m17_4 T1: the LSA class and the sensor class of an alert, put through the m15_1 table, are its level."""
    url, _ = filled
    pages, keys = _walk_alerts(client(url), include_backfill="true", limit=50)
    items = [i for p in pages for i in p["items"] if i["kind"] in ("RAISE", "ESCALATE")]
    assert len({i["run_id"] for i in items}) == 2 and len(keys) >= len(items)
    for i in items:
        w3 = i["temporal_class"] == "High"
        assert DECISION_TABLE[(i["spatial_class"], i["temporal_class"], w3, True)] == i["level"], i


def test_alert_without_a_state_row_has_no_sensor_class(empty):
    url, st = empty
    rid = st.request_run({"rule": "wsr"}, speed_h_per_s=1.0, backfill_days=0.0)
    st.update_run(rid, node_id="N", spatial_class="High", t0_utc=pd.Timestamp("2017-06-15", tz="UTC").to_pydatetime())
    t = pd.Timestamp("2017-06-16", tz="UTC").to_pydatetime()
    st.insert_alerts([{"run_id": rid, "event_id": "e", "ts_utc": t, "level": "WARNING", "prev_level": None, "kind": "RAISE",
                       "decision": "NOTIFY", "status": "DRY_RUN", "detected_wall": t, "state_written_wall": None}])
    a = client(url).get("/api/alerts").json()["items"][0]
    assert a["spatial_class"] == "High" and a["temporal_class"] is None
