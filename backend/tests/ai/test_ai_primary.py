"""m17_7: R7 is the main forecast of the simulated node HYD_AI_2025, WSR its fallback (lews-system
artifacts/decisions/m17_7_ai_primary_plan.md section 3, gates P2 and P3). A stand-in scorer in CI; the counts of the real R7
only where its file is present. SQLite in a temp folder."""
import json
import os

import numpy as np
import pandas as pd
import pytest

from lews.ai import model
from lews.ai import shadow as sh
from lews.ai.client import AIUnavailable, Client
from lews.ai.service import create_app
from lews.engine import reservoir as sr
from lews.live import check, core
from lews.live.store import Store
from lews.live.worker import Worker
from tests.ai import ai_check

PRE = core.PRESETS["HYD_AI_2025"]
PARAMS, N = PRE["params"], 8640


class StandIn:
    """Scores that change from hour to hour and depend on the long history; `down` hours raise as a stopped service."""
    tau, domain = 0.025, "IN_DOMAIN_M14_7"

    def __init__(self, down=()):
        self.down, self.asked, self.failed = set(down), [], set()

    def predict(self, F, source):
        assert source == "m14_7_hydrus_imerg"
        self.asked += list(F.index)
        if self.down & set(F.index):
            self.failed |= set(F.index)
            raise AIUnavailable("down on purpose")
        p = (F["x_60"].fillna(0) + F["d30_60"].fillna(0).abs()).to_numpy(float) * 1e-4 + 0.02 * (F["rain_1h"] > 0)
        return {"p": [float(x) for x in p], "alarm": [bool(x >= self.tau) for x in p], "domain": self.domain}


class Local:
    """The service without HTTP, on a loaded model."""
    def __init__(self, bundle):
        self.b = bundle

    def predict(self, F, source):
        p = self.b.predict(F)
        return {"p": p.tolist(), "alarm": (p >= self.b.tau).tolist(), "domain": model.domain_of(source)}


def run(tmp_path, ai, **kw):
    st = Store(f"sqlite:///{(tmp_path / 'live.sqlite').as_posix()}").ensure_schema()
    r = check.drive(st, PARAMS, backfill_days=PRE["backfill_days"],
                    worker_kw={"log_path": tmp_path / "log.jsonl", "env": {}, "ai": ai}, **kw)
    return st, r["run_id"]


def assert_equal(st, rid, batch):
    c, a = check.compare(st, rid, batch), check.compare_alerts(st, rid, batch)
    assert c["equal"] and a["equal"], (c, a)


def assert_texts(st, rid, says):
    a = st.alerts(rid)
    texts = a.loc[a["status"] == "DRY_RUN", "text"].tolist()
    assert texts and all(says in t and "mô phỏng" in t for t in texts)


def counts(st, rid):
    return st.states(rid)["level"].value_counts().to_dict()


@pytest.fixture(scope="module")
def wsr_only():
    return ai_check.batch_ai(PARAMS, StandIn(down=range(N)))


def test_live_equals_one_go_and_no_hour_is_known_early(tmp_path):
    ai = StandIn()
    st, rid = run(tmp_path, ai, restart_at_bin=6500, step_bins=(3, 400))
    assert_equal(st, rid, ai_check.batch_ai(PARAMS, StandIn()))
    assert ai.asked == list(range(N // 6))  # every hour asked once, a restarted worker included
    s = st.states(rid)
    src = core.source(PARAMS)
    p = StandIn().predict(ai_check.features(src), "m14_7_hydrus_imerg")
    hour = np.arange(5, N) // 6 - (np.arange(5, N) % 6 != 5)  # hour k is complete after bin 6k + 5, used up to 6k + 10
    assert (s["forecast_source"][:5] == "WSR_FALLBACK").all() and (s["forecast_source"][5:] == "AI").all()
    assert np.array_equal(s["ai_p"][5:], np.array(p["p"])[hour])
    assert s["ai_alarm"][5:].astype(bool).tolist() == np.array(p["alarm"])[hour].tolist()
    ok = s["health_ok"]
    assert (s.loc[ok, "level"][5:] == np.where(s.loc[ok, "ai_alarm"][5:].astype(bool), "WARNING", "NORMAL")).all()
    assert (s["wsr_alarm"] != (s["level"] == "WARNING"))[ok].any()  # WSR is still there to compare with
    assert_texts(st, rid, "Dự báo bằng AI.")


def test_ai_off_is_the_wsr_rule(tmp_path, wsr_only):
    st, rid = run(tmp_path, StandIn(down=range(N)), step_bins=(200, 700))
    assert_equal(st, rid, wsr_only)
    assert counts(st, rid) == {"NORMAL": 7424, "NODE_DEGRADED": 837, "WARNING": 379}  # plan P3
    assert_texts(st, rid, "Dự báo bằng luật dự phòng")
    src = core.source(PARAMS)
    rule = core.process({**src.params, "rule": "wsr"}, src.node_id, src.t0, src.rain_provenance, src.envelopes,
                        src.rain_mm, N - 1)
    assert (rule["level"] == wsr_only["level"]).all() and set(rule["forecast_source"]) == {"WSR"}


def test_ai_off_for_some_hours(tmp_path):
    ai = StandIn(down=range(1050, 1100))
    st, rid = run(tmp_path, ai, restart_at_bin=6400, step_bins=(3, 200))
    s = st.states(rid)
    fallback = {(b - 5) // 6 for b in s.loc[s["forecast_source"] == "WSR_FALLBACK", "bin"] if b >= 5}
    assert fallback == ai.failed >= set(range(1050, 1100)) and len(fallback) < 120
    assert ai.asked == list(range(N // 6))  # an hour written by the rule stays by the rule
    assert check.compare_alerts(st, rid, s.assign(timestamp=s["ts_utc"]))["equal"]  # nothing sent twice


@pytest.mark.parametrize("mode", ["500", "slow", "domain"])
def test_unusable_answer_is_the_fallback(tmp_path, wsr_only, mode):
    ai, srv = StandIn(), None
    if mode == "domain":
        ai.domain = "OUT_OF_DOMAIN"
    else:
        srv, url = ai_check.broken_server(mode)
        ai = Client(url, timeout=0.3)
    try:
        st, rid = run(tmp_path, ai, step_bins=(400, 900))
        assert_equal(st, rid, wsr_only)
    finally:
        if srv:
            srv.shutdown()


def test_shadow_skips_the_node(tmp_path, stub_bundle):
    st, rid = run(tmp_path, StandIn(), step_bins=(900, 1800))
    sh.ensure_schema(st)
    srv = ai_check.serve(create_app(lambda: stub_bundle))
    try:
        assert sh.Shadow(st, Client(srv.url), log=lambda *_: None).step() == {}
    finally:
        srv.stop()
    assert sh.n_scored(st, rid) == 0


def test_rule_ai_only_inside_the_domain():
    demo = core.PRESETS[core.DEMO]["params"]
    with pytest.raises(ValueError, match="hyd_ai"):
        sr.check_params({**demo, "rule": "ai"})
    with pytest.raises(ValueError, match="pack"):  # the reservoir simulator must not run under this node's name
        check.batch(PARAMS)


def test_pack_sha256_is_checked(tmp_path, monkeypatch):
    man = json.loads((core.AI_NODE / "manifest.json").read_text(encoding="utf-8"))
    (tmp_path / man["file"]).write_bytes((core.AI_NODE / man["file"]).read_bytes() + b"x")
    (tmp_path / "manifest.json").write_text(json.dumps(man), encoding="utf-8")
    monkeypatch.setattr(core, "AI_NODE", tmp_path)
    with pytest.raises(ValueError, match="SHA256"):
        core.source(PARAMS)


def test_sqlite_file_of_an_older_version_gets_the_columns(tmp_path):
    from sqlalchemy import text
    st = Store(f"sqlite:///{(tmp_path / 'old.sqlite').as_posix()}").ensure_schema()
    with st.engine.begin() as c:
        for col in ("ai_p", "ai_alarm", "forecast_source"):
            c.execute(text(f"ALTER TABLE live_state DROP COLUMN {col}"))
        c.execute(text("INSERT INTO live_state (run_id, bin, ts_utc, w1_alarm, w3_alarm, wsr_alarm, quality_flag_60, "
                       "quality_flag_tilt, health_60, health_tilt, health_ok, temporal_class, level, written_wall) VALUES "
                       "(1, 0, '2025-01-01 00:00:00', 0, 0, 0, 'V', 'V', 'V', 'V', 1, 'Low', 'NORMAL', '2025-01-01 00:00:00')"))
    s = st.ensure_schema().states(1)
    assert s["forecast_source"].tolist() == ["WSR"] and pd.isna(s["ai_p"][0]) and s["ai_alarm"][0] is None


def test_real_r7(tmp_path):
    try:
        ai = Local(model.load())
    except model.ModelError as e:
        if os.environ.get("LEWS_R7_REQUIRED") == "1":  # model-gate.yml
            raise
        pytest.skip(f"real R7 not available: {e}")
    st, rid = run(tmp_path, ai, restart_at_bin=7000, step_bins=(100, 500))
    assert_equal(st, rid, ai_check.batch_ai(PARAMS, ai))
    assert counts(st, rid) == {"NORMAL": 7659, "NODE_DEGRADED": 837, "WARNING": 144}  # plan P2
    al = st.alerts(rid)
    first = al[(al["decision"] == "NOTIFY") & (al["ts_utc"] >= "2025-09-25")].iloc[0]
    assert str(first["ts_utc"]) == "2025-09-29 05:50:00+00:00" and first["level"] == "WARNING"


def test_worker_default_client_waits_two_seconds(tmp_path):
    st = Store(f"sqlite:///{(tmp_path / 'live.sqlite').as_posix()}").ensure_schema()
    assert Worker(st, env={}, log_path=tmp_path / "l.jsonl").ai.timeout == 2
