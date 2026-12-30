"""m17_1 G2: the API cannot write and does not reach the warning chain or the AI shadow scores (plan sections 5, 8).

The engine refuses writes (SQLite mode=ro; PostgreSQL default_transaction_read_only, pg marker), the source of
lews.api calls no Store write method, imports only lews.live.store from lews.live, never names ai_score, and every
route is GET."""
import ast
import os
import threading
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pytest
from lews.api.app import create_app, read_only_engine
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError

API = Path(__file__).resolve().parents[2] / "lews" / "api"
WRITE_METHODS = ("request_run", "update_run", "request_stop", "set_speed", "emit", "write_states", "insert_alerts",
                 "finish_alert", "mark_interrupted", "heartbeat", "delete_runs", "ensure_schema")  # = frontend/tests/ops_check.py + migrate


def test_sqlite_engine_refuses_write(filled):
    eng = create_app(filled[0]).state.api["store"].engine
    with pytest.raises(DBAPIError, match="readonly"), eng.begin() as c:
        c.execute(text("INSERT INTO live_service (service, updated_wall) VALUES ('m17_1_probe', '2026-12-21')"))


def test_sqlite_connections_survive_other_threads(empty):
    """Each request runs in its own thread: a pool that closes another thread's connection crashes the process."""
    eng, n = read_only_engine(empty[0]), 8
    ready = threading.Barrier(n, timeout=30)

    def use():
        with eng.connect() as c:
            ready.wait()  # all n connections are open now
            return c.execute(text("SELECT count(*) FROM live_run")).scalar()

    with ThreadPoolExecutor(n) as ex:
        assert [f.result() for f in [ex.submit(use) for _ in range(n)]] == [0] * n


@pytest.mark.pg
def test_postgres_engine_refuses_write():
    with pytest.raises(DBAPIError, match="read-only transaction"), read_only_engine(os.environ["LEWS_DB_URL"]).begin() as c:
        c.execute(text("CREATE TABLE m17_1_ro_probe (x integer)"))


def test_api_source_rules():
    bad = []
    for p in sorted(API.glob("*.py")):
        src = p.read_text(encoding="utf-8")
        if "ai_score" in src:
            bad.append(f"{p.name}: names ai_score")
        for node in ast.walk(ast.parse(src)):
            mods = ([a.name for a in node.names] if isinstance(node, ast.Import)
                    else [node.module or ""] if isinstance(node, ast.ImportFrom) else [])
            bad += [f"{p.name}: imports {m}" for m in mods if m.startswith("lews.live") and m != "lews.live.store"]
            if isinstance(node, ast.ImportFrom) and node.module == "lews.live":
                bad.append(f"{p.name}: from lews.live import {[a.name for a in node.names]}")
            if isinstance(node, ast.Attribute) and node.attr in WRITE_METHODS:
                bad.append(f"{p.name}: calls {node.attr}")
    assert not bad, "\n".join(bad)


def test_every_route_is_get(filled):
    methods = {m for r in create_app(filled[0]).routes if r.path.startswith("/api/") for m in r.methods}
    assert methods == {"GET"}
