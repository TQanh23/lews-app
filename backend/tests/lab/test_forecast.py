"""m17_7 A2: the main forecast of the real node (small model + AI2) and its fallback, the tilt rule. AI2 is a stand-in here;
the measured CSVs with the real AI2 file are compared packet by packet in gate P5 (lews-system)."""
import http.server
import json
import math
import random
import shutil
import statistics
import threading
import time

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text

from lews.lab import ai2, forecast, message, service
from test_alert import STILL, Phone, alerts, packet, play

MODEL = forecast.load()
RESTING = STILL + [0.0, 0.05, 0.0, 0.05]  # 8 packets: the model scores from the seventh on


def answer(warning=0.3, critical=0.05, sha=MODEL["ai2_sha256"]):
    return {"sha256": sha, "label": ["Normal"], "in_domain": [True],
            "proba": {"Normal": [1 - warning - critical], "Warning": [warning], "Critical": [critical]}}


class Ai2:
    """Stand-in for ai2.ask: `up` is switched by the test, `asked` counts the packets."""
    def __init__(self):
        self.up, self.asked, self.sha = True, [], MODEL["ai2_sha256"]

    def __call__(self, packets, **_):
        assert len(packets) == 1  # one packet per question
        self.asked.append(packets[0]["packet_seq"])
        return answer(sha=self.sha) if self.up else None


@pytest.fixture
def fake(monkeypatch):
    a = Ai2()
    monkeypatch.setattr(ai2, "ask", a)
    return a


def client(tmp_path, name="lab", mode="ai", monkeypatch=None):
    if mode == "rule":
        p = tmp_path / "rule.yaml"
        p.write_text(service.CONFIG.read_text(encoding="utf-8").replace("forecast: ai", "forecast: rule"), encoding="utf-8")
        monkeypatch.setattr(service, "CONFIG", p)
    phone = Phone()
    c = TestClient(service.create_app(f"sqlite:///{(tmp_path / name).as_posix()}.sqlite", phone))
    c.phone = phone
    return c


def scores(c, sid=1):
    return c.get(f"/lab-api/sessions/{sid}").json()["forecast"]


def test_score_is_the_written_formula():
    rng = random.Random(17)
    rows = [(k, rng.uniform(0, 3), rng.uniform(0.003, 0.05), rng.uniform(0.05, 0.4)) for k in range(12)]
    for k in range(6, 12):
        seen = rows[: k + 1]
        rest = [statistics.median(r[j] for r in seen[:6]) for j in (1, 2, 3)]
        f = [abs(rows[k][1] - rows[k - 2][1]), abs(rows[k][1] - rows[k - 6][1]), abs(rows[k][1] - rest[0]),
             math.log10(rows[k][2] / rest[1]), rows[k][3] - rest[2], 0.3, 0.05]
        z = MODEL["intercept"] + sum(c * (x - m) / s for c, x, m, s in zip(MODEL["coef"], f, MODEL["mean"], MODEL["scale"]))
        got = forecast.score(MODEL, seen[::-1], k, answer())  # the order of arrival does not matter
        assert got["p"] == pytest.approx(1 / (1 + math.exp(-z)), abs=1e-12) and got["source"] == "AI"
        assert (got["ai2_warning"], got["ai2_critical"], got["reason"]) == (0.3, 0.05, None)


def test_no_score_without_every_input():
    rows = [(k, 0.0, 0.004, 0.05) for k in range(9)]
    reason = lambda r, k=8, a=answer(), m=MODEL: forecast.score(m, r, k, a)["reason"]
    assert reason(rows) is None
    assert reason(rows[:6], k=5) == "WARMUP"
    assert reason([r for r in rows if r[0] != 6]) == reason([r for r in rows if r[0] != 2]) == "GAP"
    assert reason(rows[:8] + [(8, 0.0, 0.0, 0.05)]) == "GAP"  # a vibration of exactly 0 is no measurement
    assert reason(rows, a=None) == "AI2_OFF"  # never zeros in its place
    assert reason(rows, a=answer(sha="0" * 64)) == "AI2_FILE"
    assert reason(rows, m=None) == "MODEL"


def test_ai_raises_the_alert_and_says_so(tmp_path, fake):
    c = client(tmp_path)
    play(c, RESTING)
    play(c, [2.0, 5.0, 9.0], start=8)
    a, = alerts(c)
    f = scores(c)
    k = next(i for i, ps in enumerate(zip(f["p"], f["p_critical"])) if ps[0] is not None and max(ps) >= 0.5)  # m17_8: either model
    assert (a["trigger"], a["packet_seq"], a["p"]) == ("AI", k, f["p"][k]) and a["change_deg"] > 0
    assert f["source"] == ["RULE"] * 6 + ["AI"] * 5 and f["reason"][:6] == ["WARMUP"] * 6 and f["tau"] == 0.5
    assert fake.asked == list(range(11)) and len(c.phone.out) == 1 and "AI thay" in c.phone.out[0]


def test_duplicate_is_not_asked_again(tmp_path, fake):
    c = client(tmp_path)
    play(c, RESTING)
    assert c.post("/api/sensor", json=packet(7, 0.05)).json() == {"status": "duplicate"}
    assert fake.asked == list(range(8))


def test_rule_on_while_the_ai_is_quiet_is_shown_not_alerted(tmp_path, fake):
    c = client(tmp_path)
    play(c, RESTING + [0.4, 0.4])  # 0.4 degrees in 20 s, no vibration
    assert scores(c)["rule_only"] == [8, 9] and alerts(c) == []


def walk(seed):
    rng, x, out = random.Random(seed), 0.0, []
    for _ in range(60):
        x += rng.choice([0, 0, 0, 0.02, 0.1, 0.5])
        out.append(round(x, 3))
    return out


def same_as_m17_3(c, seed):
    """Play a walk with acknowledgements on the way; what the alerts were."""
    for i, x in enumerate(walk(seed)):
        play(c, [x], start=i)
        if i % 9 == 8 and alerts(c):
            c.post(f"/lab-api/alerts/{alerts(c)[0]['alert_id']}/ack")
    return [(a["packet_seq"], a["change_deg"], a["trigger"], a["p"], a["message_status"]) for a in alerts(c)]


@pytest.mark.parametrize("seed", [17, 29, 41])
def test_ai2_off_is_m17_3(tmp_path, fake, monkeypatch, seed):
    fake.up = False
    c = client(tmp_path, "off")
    off = same_as_m17_3(c, seed)
    assert set(scores(c)["source"]) == {"RULE"} and set(scores(c)["reason"]) == {"AI2_OFF"}
    fake.up, fake.asked = True, []
    r = client(tmp_path, "rule", "rule", monkeypatch)
    assert same_as_m17_3(r, seed) == off and off and {a[2] for a in off} == {"RULE"}
    assert fake.asked == [] and set(scores(r)["source"]) == {None}  # `forecast: rule` asks nobody and stores nothing


def test_ai2_off_in_the_middle(tmp_path, fake):
    c = client(tmp_path)
    play(c, RESTING)
    fake.up = False
    play(c, [2.0, 5.0], start=8)  # the rule raises it
    before = scores(c)
    fake.up = True
    play(c, [9.0, 13.0], start=10)
    f = scores(c)
    assert f["source"][6:] == ["AI", "AI", "RULE", "RULE", "AI", "AI"]
    assert [f[k][:10] for k in ("p", "source", "reason")] == [before[k] for k in ("p", "source", "reason")]
    assert [(a["packet_seq"], a["trigger"], a["p"]) for a in alerts(c)] == [(8, "RULE", None)]  # not alerted twice


def test_hanging_ai2_holds_a_packet_two_seconds_only(tmp_path, monkeypatch):
    class Slow(http.server.BaseHTTPRequestHandler):
        def do_POST(self):
            time.sleep(6)
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Slow)
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    monkeypatch.setenv("LEWS_LAB_AI2_URL", f"http://127.0.0.1:{srv.server_address[1]}")
    c = client(tmp_path)
    t = time.monotonic()
    play(c, [0.0])
    assert 1.5 < time.monotonic() - t < 4
    assert scores(c)["reason"] == ["AI2_OFF"]
    srv.shutdown()


def test_wrong_ai2_file_or_broken_coefficients_go_to_the_rule(tmp_path, fake, monkeypatch):
    fake.sha = "0" * 64
    c = client(tmp_path, "sha")
    play(c, RESTING + [0.6])
    assert set(scores(c)["reason"]) == {"AI2_FILE"} and alerts(c)[0]["trigger"] == "RULE"
    pack = shutil.copytree(forecast.PACK, tmp_path / "pack")
    f = pack / json.loads((pack / "manifest.json").read_text(encoding="utf-8"))["file"]
    f.write_bytes(f.read_bytes().replace(b"\n", b"\r\n"))
    with pytest.raises(ValueError, match="SHA256"):
        forecast.load(pack)
    monkeypatch.setattr(forecast.load, "__defaults__", (pack,))
    fake.asked = []
    c = client(tmp_path, "model")
    play(c, RESTING + [0.6])
    assert set(scores(c)["reason"]) == {"MODEL"} and alerts(c)[0]["trigger"] == "RULE" and fake.asked == []


def test_alert_of_a_late_clock_is_stored(tmp_path, fake):
    """k-2 can be more than 20.5 s old: tilt_change is None there, and the packet must not be lost for it."""
    c = client(tmp_path)
    for i, x in enumerate(RESTING + [9.0]):
        end = 70_000 + 21_000 * i
        p = {**packet(i, x), "windowStartMillis": end - 9_900, "windowEndMillis": end}
        assert c.post("/api/sensor", json={**p, "receivedAt": f"2026-12-24T07:{(end // 1000) // 60:02d}:{(end // 1000) % 60:02d}+00:00"}).status_code == 201
    a, = alerts(c)
    assert a["trigger"] == "AI" and a["change_deg"] == pytest.approx(9.0)


def test_database_of_before_m17_7(tmp_path, fake):
    url = f"sqlite:///{(tmp_path / 'old.sqlite').as_posix()}"
    c = TestClient(service.create_app(url))
    play(c, STILL + [0.6])
    with create_engine(url).begin() as db:
        db.execute(text("DROP TABLE lab_forecast"))
        for col in ("trigger", "p"):
            db.execute(text(f'ALTER TABLE lab_alert DROP COLUMN "{col}"'))
    c = TestClient(service.create_app(url))
    assert scores(c)["p"] == scores(c)["source"] == [None] * 5  # nothing is scored afterwards
    assert (alerts(c)[0]["trigger"], alerts(c)[0]["p"]) == ("RULE", None)


def test_ai_text_is_one_sms():
    t = message.ai_text(1766563199.0)
    assert t.isascii() and len(t) <= 160 and t.startswith("[THU NGHIEM]") and "AI doan co the sat trong 2 phut toi" in t
    assert "khong phai canh bao chinh thuc" in t
