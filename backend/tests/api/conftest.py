"""Live databases for the m17_1 API tests, filled the same way as the operator app tests (frontend/tests): SQLite files
written by the real simulator and worker (lews.live.check.drive, now_check.start_running), then read by the API."""
import pytest
from lews.live import check, core, now_check
from lews.live.store import Store


def sqlite_url(folder) -> str:
    return f"sqlite:///{(folder / 'live.sqlite').as_posix()}"


@pytest.fixture(scope="session")
def filled(tmp_path_factory):
    """Two finished replay runs (DEMO_I6, FAULTS_I20)."""
    d = tmp_path_factory.mktemp("api_filled")
    st = Store(sqlite_url(d)).ensure_schema()
    for p in (core.DEMO, "FAULTS_I20"):
        check.drive(st, core.PRESETS[p]["params"], worker_kw={"log_path": d / "log.jsonl", "env": {}})
    yield sqlite_url(d), st
    st.close()


@pytest.fixture(scope="session")
def mixed(tmp_path_factory):
    """A finished replay run plus two current-time runs left RUNNING (m16_16 G6 set-up)."""
    d = tmp_path_factory.mktemp("api_mixed")
    st = Store(sqlite_url(d)).ensure_schema()
    check.drive(st, core.PRESETS["FAULTS_I20"]["params"], worker_kw={"log_path": d / "log.jsonl", "env": {}})
    now_check.start_running(st, d, ("NOW_OPENMETEO", "NOW_REPLAY2017"))
    yield sqlite_url(d), st
    st.close()


@pytest.fixture(scope="session")
def ai_node(tmp_path_factory):
    """m17_7: the AI node, its first 7 days answered by a stand-in service, the second half of them not."""
    class Half:
        def predict(self, F, source):
            if F.index[0] > 0:
                raise RuntimeError("down")
            return {"p": [0.5] * len(F), "alarm": [True] * len(F), "domain": "IN_DOMAIN_M14_7"}
    d = tmp_path_factory.mktemp("api_ai")
    st = Store(sqlite_url(d)).ensure_schema()
    check.drive(st, {**core.PRESETS["HYD_AI_2025"]["params"], "n_days": 7}, backfill_days=3,
                worker_kw={"log_path": d / "log.jsonl", "env": {}, "ai": Half()})
    yield sqlite_url(d), st
    st.close()


@pytest.fixture
def empty(tmp_path):
    st = Store(sqlite_url(tmp_path)).ensure_schema()
    yield sqlite_url(tmp_path), st
    st.close()

