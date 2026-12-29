"""m17_6: AI2 of Anh Nhat. m17_7: its probabilities feed the forecast (test_forecast.py), its class still raises nothing. The real model file is not in git, so a small stand-in forest is trained here."""
import contextlib
import hashlib
import json
import threading
import time

import pytest
import uvicorn
from fastapi.testclient import TestClient

from lews.lab import ai2
from lews.lab.service import create_app
from test_service import at, post, series

MAN = json.loads(ai2.MANIFEST.read_text(encoding="utf-8"))
F = MAN["features"]


@pytest.fixture(scope="module")
def model_dir(tmp_path_factory):
    """Stand-in: Normal below 0.01 g of vibration, Warning up to 0.05 g, Critical above; AI1 = moisture / 20."""
    import joblib
    import numpy as np
    import pandas as pd
    from sklearn.ensemble import RandomForestClassifier
    from sklearn.linear_model import LinearRegression
    rng = np.random.default_rng(17)
    X = pd.DataFrame({f: rng.uniform(*MAN["train_range"][f], 600) for f in F})
    X["dynamic_rms_g"] = rng.uniform(0, 0.1, 600)
    y = np.select([X.dynamic_rms_g < 0.01, X.dynamic_rms_g < 0.05], ["Normal", "Warning"], "Critical")
    m = pd.DataFrame({ai2.MOISTURE: np.linspace(0, 100, 50)})
    d = tmp_path_factory.mktemp("ai2")
    joblib.dump({"model": RandomForestClassifier(20, max_features=None, random_state=17).fit(X, y), "feature_columns": F,
                 "pwp_model": LinearRegression().fit(m, m[ai2.MOISTURE] / 20)}, d / MAN["file"])
    return d


@pytest.fixture
def stub(model_dir, tmp_path, monkeypatch):
    """The manifest with the SHA256 of the stand-in."""
    p = tmp_path / "manifest.json"
    man = {**MAN, "sha256": hashlib.sha256((model_dir / MAN["file"]).read_bytes()).hexdigest()}
    p.write_text(json.dumps(man), encoding="utf-8")
    monkeypatch.setattr(ai2, "MANIFEST", p)
    return p


def row(rms=0.004, moisture=60.0):
    return {ai2.MOISTURE: moisture, "acc_magnitude_mean_g": 1.0, "dynamic_rms_g": rms, "dynamic_variance_m_s4": 0.001,
            "gyro_rms_deg_s": 0.3, "tilt_reference_mean_deg": 0.1}


def test_score(model_dir, stub):
    m = ai2.Model(model_dir)
    out = m.score([row(0.004), row(0.03), row(0.09), row(0.03, moisture=21.0)])
    assert out["label"] == ["Normal", "Warning", "Critical", "Warning"]
    assert [sum(p) for p in zip(*out["proba"].values())] == pytest.approx([1] * 4)
    assert out["in_domain"][:3] == [False] * 3  # moisture 60 % was never simulated
    with pytest.raises(ValueError):
        m.score([{**row(), "gyro_rms_deg_s": None}])


def test_wrong_or_missing_file_is_refused(model_dir, stub, tmp_path):
    with pytest.raises(ai2.ModelError, match="SHA256"):
        ai2.Model(model_dir, manifest=ai2.REPO / "packs" / "lab_ai2" / "manifest.json")  # the real SHA256
    c = TestClient(ai2.create_app(tmp_path / "none"))
    assert c.get("/health").status_code == c.post("/score", json=[row()]).status_code == 503
    stub.write_text(json.dumps({**json.loads(stub.read_text(encoding="utf-8")), "features": F[::-1]}), encoding="utf-8")
    with pytest.raises(ai2.ModelError, match="feature names"):
        ai2.Model(model_dir)


@contextlib.contextmanager
def running(app):
    srv = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=0, log_level="error"))
    t = threading.Thread(target=srv.run, daemon=True)
    t.start()
    while not srv.started:
        time.sleep(0.02)
    try:
        yield f"http://127.0.0.1:{srv.servers[0].sockets[0].getsockname()[1]}"
    finally:
        srv.should_exit = True
        t.join()


def test_page_endpoint_and_the_class_raises_no_alert(model_dir, stub, tmp_path, monkeypatch):
    """A Critical of AI2 alone raises no alert (too few packets for the forecast here: the tilt rule decides)."""
    seen = {}
    with running(ai2.create_app(model_dir)) as url:
        for name, u in (("on", url), ("off", "http://127.0.0.1:9")):
            monkeypatch.setenv("LEWS_LAB_AI2_URL", u)
            c = TestClient(create_app(f"sqlite:///{(tmp_path / name).as_posix()}"))
            for p in series([0, 0.05, 0.1, 0.1]):  # strong vibration, no tilt: AI2 says Critical, the rule says nothing
                post(c, at({**p, "dynamic_rms_g": 0.09}))
            out = c.get("/lab-api/sessions/1/ai2").json()
            assert out["status"] == ("OK" if name == "on" else "OFF")
            if name == "on":
                assert out["label"] == ["Critical"] * 4 and len(out["ts_utc"]) == 4 and out["role"] == "SHADOW"
                assert out["packet_seq"] == [1, 2, 3, 4] and len(out["window_end_ms"]) == 4  # gate B5 joins on these
            assert c.get("/lab-api/alerts").json() == []
            post(c, at(series([0.9], first_seq=5)[0] | {"windowStartMillis": 110_100, "windowEndMillis": 120_000}))
            seen[name] = [{k: v for k, v in a.items() if k != "raised_at"} for a in c.get("/lab-api/alerts").json()]
            assert c.get("/lab-api/sessions/99/ai2").status_code == 404
    assert len(seen["on"]) == 1 and seen["on"] == seen["off"]


def test_ask_passes_on_only_a_complete_answer(monkeypatch):
    """The page reads proba and in_domain by packet: half an answer must count as AI2 off, not break the page."""
    from fastapi import FastAPI
    good = {"sha256": "x", "label": ["Normal"], "proba": {"Normal": [0.8], "Warning": [0.2], "Critical": [0.0]}, "in_domain": [False]}
    answer = {}
    app = FastAPI()
    app.post("/score")(lambda: answer)
    packet = dict.fromkeys(ai2.COLUMNS.values(), 1.0)
    with running(app) as url:
        for extra, ok in (({}, True), ({"status": "X"}, True), ({"in_domain": []}, False), ({"proba": {}}, False),
                          ({"proba": {"Normal": [0.8], "Warning": [None], "Critical": [0.0]}}, False),
                          ({"label": ["Other"]}, False)):
            answer.clear()
            answer.update(good | extra)
            assert ai2.ask([packet], url) == (good if ok else None)
    assert ai2.ask([packet], "no-scheme") is None


def test_only_the_service_imports_ai2():
    """The rule, the store and the messages cannot read AI2; the forecast gets its probabilities from the service."""
    lab = ai2.REPO / "lews" / "lab"
    users = {p.name for p in lab.glob("*.py") if p.name != "ai2.py" and "import ai2" in p.read_text(encoding="utf-8")}
    assert users == {"service.py", "__main__.py"}
