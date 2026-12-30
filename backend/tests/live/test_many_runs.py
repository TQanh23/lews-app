"""A node stays on the pages however many rounds the looping presets have made; `prune` deletes only old rounds."""
import pytest
from fastapi.testclient import TestClient
from lews.api.app import create_app
from lews.live import __main__ as cli
from lews.live.store import LIVE_RAIN, LIVE_RUN, Store, now
from sqlalchemy import insert, select


def run(node_id, preset, status, **params):
    done = status == "FINISHED"
    return {"created_wall": now(), "status": status, "preset": preset, "params": params, "speed_h_per_s": 1.0,
            "backfill_days": 0.0, "send_requested": False, "stop_requested": False, "provenance": "SIMULATED_SENSOR",
            "last_bin_emitted": -1, "last_bin_written": -1, "worker_done": done, "node_id": node_id,
            "spatial_class": "High", "rain_provenance": "WEATHER_MODEL", "n_bins": 8640, "backfill_bins": 0,
            "t0_utc": now(), "anchor_wall": now(), "anchor_bin": -1.0, "started_wall": now()}


@pytest.fixture
def db(tmp_path):
    url = f"sqlite:///{(tmp_path / 'live.sqlite').as_posix()}"
    st = Store(url).ensure_schema()
    rows = [run("YB_NOW_I6", "NOW_OPENMETEO", "RUNNING", mode="now")] + [run("DEMO", "DEMO_I6", "FINISHED")] * 505
    with st.engine.begin() as c:
        c.execute(insert(LIVE_RUN), rows)
    yield url, st
    st.close()


def test_the_current_time_node_is_still_there_after_505_rounds(db):
    c = TestClient(create_app(db[0]))
    assert {(n["node_id"], n["run_id"]) for n in c.get("/api/nodes").json()} == {("YB_NOW_I6", 1), ("DEMO", 506)}
    assert c.get("/api/nodes/YB_NOW_I6/states").status_code == 200
    assert c.get("/api/nodes/DEMO/states").json()["run_id"] == 506
    assert c.get("/api/nodes/NONE/states").status_code == 404


def test_prune_keeps_running_and_newest_rounds_and_needs_yes(db, capsys):
    url, st = db
    cli.main(["--db", url, "prune"])
    assert len(st.runs()) == 506 and "503 finished" in capsys.readouterr().out
    cli.main(["--db", url, "prune", "--yes"])
    assert [r["run_id"] for r in st.runs()] == [506, 505, 1]
    assert st.prunable() == []


def test_delete_runs_takes_the_rows_of_the_round_on_sqlite_too(db):
    """The SQLite tables have no foreign keys: without an explicit delete the packets and states would stay."""
    st = db[1]
    with st.engine.begin() as c:
        c.execute(insert(LIVE_RAIN), [{"run_id": r, "bin": 0, "ts_utc": now(), "rain_mm": 1.0} for r in (1, 2, 506)])
    assert st.delete_runs(st.prunable()) == 503
    with st.engine.connect() as c:
        assert c.execute(select(LIVE_RAIN.c.run_id).order_by(LIVE_RAIN.c.run_id)).scalars().all() == [1, 506]
