"""m17_1 G2: the read-only API answers /api/health, /api/status and /api/nodes on a filled, a mixed, an empty and a
missing live database, with the schema of lews.api.schemas (plan section 5)."""
import pytest
from fastapi.testclient import TestClient
from lews.api import views
from lews.api.app import create_app
from lews.live import core
from lews.live import now as live_now

LEVELS = {"NORMAL", "ADVISORY", "WATCH", "WARNING", "DANGER", "NODE_DEGRADED", "SPATIAL_UNKNOWN"}


def client(url: str) -> TestClient:
    return TestClient(create_app(url))


def test_lag_wait_equals_live_now():
    assert views.LAG_WAIT_H == live_now.LAG_WAIT_H


def test_health_ok(filled):
    r = client(filled[0]).get("/api/health")
    assert r.status_code == 200
    assert r.json() == {"status": "OK", "db": "sqlite", "version": "m17_1"}


def test_nodes_filled(filled):
    url, st = filled
    r = client(url).get("/api/nodes")
    assert r.status_code == 200 and r.headers["cache-control"] == "no-store"
    ns = r.json()
    want = {x["node_id"] for x in st.runs() if x["node_id"]}
    assert {n["node_id"] for n in ns} == want and len(ns) == len(want)
    for n in ns:
        run = st.run(n["run_id"])
        assert n["run_status"] == run["status"] and n["spatial_class"] == run["spatial_class"]
        assert n["state"]["level"] in LEVELS
        assert n["packets"] + n["lost"] == run["last_bin_emitted"] + 1  # no bin is counted twice or missed
        assert n["mode"] == "replay" and n["site"] is not None
        last = st.last_state(n["run_id"])
        assert n["state"]["ts_utc"].replace("Z", "+00:00") == last["ts_utc"].isoformat()


def test_nodes_do_not_need_the_pack_tables(filled, monkeypatch):
    """Dot positions come from the static pack, also when LEWS_DB_URL is set but its database has no pack tables."""
    monkeypatch.setenv("LEWS_DB_URL", "postgresql+psycopg://x:x@127.0.0.1:1/none")
    views.site_points.cache_clear()
    r = client(filled[0]).get("/api/nodes")
    assert r.status_code == 200 and all(n["site"] for n in r.json())


def test_status_filled(filled):
    s = client(filled[0]).get("/api/status").json()
    assert s["state"] in ("LIVE", "PAUSED", "DOWN") and s["db"] == "sqlite"
    assert s["mode"] == "replay" and s["now_runs"] == [] and s["replay_now"] is False
    assert [x["service"] for x in s["services"]] == ["simulator", "worker"]


def test_status_mixed(mixed):
    url, _ = mixed
    s = client(url).get("/api/status").json()
    assert s["mode"] == "now"  # the replay run has finished: only the two current-time runs are active
    feeds = {core.PRESETS[p]["params"].get("rain_feed") for p in ("NOW_OPENMETEO", "NOW_REPLAY2017")}
    assert s["replay_now"] is ("replay_gpm2017" in feeds)
    assert len(s["now_runs"]) == 2
    for x in s["now_runs"]:
        assert x["data_until_utc"] is not None and 0 < x["lag_h"] < views.LAG_WAIT_H and x["waiting_rain"] is False
    ns = client(url).get("/api/nodes").json()
    assert {n["mode"] for n in ns} == {"now", "replay"}
    assert [n["run_status"] for n in ns][:2] == ["RUNNING", "RUNNING"]  # running nodes first, as on the 8501 table


def test_empty_database(empty):
    c = client(empty[0])
    assert c.get("/api/nodes").json() == []
    s = c.get("/api/status").json()
    assert s["state"] == "DOWN" and s["last_packet_age_s"] is None and s["services"][0]["ok"] is False


@pytest.mark.parametrize("path", ["/api/health", "/api/status", "/api/nodes"])
def test_missing_database_is_503(tmp_path, path):
    r = client(f"sqlite:///{(tmp_path / 'none.sqlite').as_posix()}").get(path)
    assert r.status_code == 503 and r.json()["detail"]["status"] == "DB_DOWN"
    assert not (tmp_path / "none.sqlite").exists()  # read only: the API never creates the database


def test_cors_dev_origin_only(filled):
    c = client(filled[0])
    pre = {"Access-Control-Request-Method": "GET"}
    ok = c.options("/api/nodes", headers={"Origin": "http://localhost:5173", **pre})
    assert ok.headers.get("access-control-allow-origin") == "http://localhost:5173"
    bad = c.options("/api/nodes", headers={"Origin": "https://example.org", **pre})
    assert "access-control-allow-origin" not in bad.headers
    assert c.post("/api/nodes").status_code == 405
