"""m17_3: alert of the lab node (raised once, held until acknowledged), message, backlog of the bridge."""
import json
import threading
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest
from fastapi.testclient import TestClient

from lews.lab import clients, core, message
from lews.lab.service import create_app
from lews.notify.channels import SendResult

T0 = datetime(2026, 12, 24, 7, 0, tzinfo=timezone.utc)
STILL, STEP = [0.0, 0.05, 0.0, 0.05], [0.6, 1.2, 1.8]


def packet(i, tilt, t0=T0):
    end = 70_000 + 10_000 * i
    return {"schema": core.SCHEMA, "packetSeq": i, "windowStartMillis": end - 9_900, "windowEndMillis": end,
            "sampleCount": 100, "soilRawMean": 1900, "soilMoistureRelativePct": 63.0, "acc_magnitude_mean_g": 1.0,
            "dynamic_rms_g": 0.004, "dynamic_variance_m_s4": 0.0003, "gyro_rms_deg_s": 0.05,
            "tilt_reference_mean_deg": tilt, "receivedAt": (t0 + timedelta(milliseconds=end)).isoformat()}


class Phone:
    real, recipients = True, ["+840000001"]

    def __init__(self, status="SENT"):
        self.out, self.status = [], status

    def send(self, text, recipient):
        self.out.append(text)
        return SendResult(self.status == "SENT", self.status)


@pytest.fixture
def app(tmp_path):
    phone = Phone()
    c = TestClient(create_app(f"sqlite:///{tmp_path / 'lab.sqlite'}", phone))
    c.phone = phone
    return c


def play(c, tilts, start=0, **headers):
    for i, x in enumerate(tilts, start):
        assert c.post("/api/sensor", json=packet(i, x), headers=headers).status_code == 201


def alerts(c):
    return c.get("/lab-api/alerts").json()


def test_raised_once_and_held_after_the_tilt_returns(app):
    play(app, STILL)
    assert alerts(app) == []
    play(app, STEP + [0.0] * 6, start=4)
    a, = alerts(app)
    assert (a["packet_seq"], a["mode"], a["acked_at"], a["message_status"]) == (4, "LIVE", None, "SENT")
    assert a["change_deg"] == pytest.approx(0.6) and a["ts_utc"] == "2026-12-24T07:01:50.000Z"
    assert len(app.phone.out) == 1


def test_after_ack_a_going_slide_is_silent_and_a_new_one_alerts(app):
    play(app, STILL + STEP)
    first = alerts(app)[0]["alert_id"]
    assert app.post(f"/lab-api/alerts/{first}/ack").status_code == 200
    play(app, [2.4, 3.0], start=7)
    assert len(alerts(app)) == 1
    play(app, [3.0, 3.0, 3.0, 3.5], start=9)
    assert [a["packet_seq"] for a in alerts(app)] == [12, 4]
    acked = alerts(app)[1]["acked_at"]
    app.post(f"/lab-api/alerts/{first}/ack")
    assert alerts(app)[1]["acked_at"] == acked
    assert app.post("/lab-api/alerts/99/ack").status_code == 404


def test_duplicate_does_not_alert_again(app):
    play(app, STILL + STEP)
    app.post("/lab-api/alerts/1/ack")
    assert app.post("/api/sensor", json=packet(4, 0.6)).json() == {"status": "duplicate"}
    assert len(alerts(app)) == 1


def test_new_boot_can_alert_while_the_old_alert_waits(app):
    play(app, STILL + STEP)
    for i, x in enumerate(STILL + STEP):
        app.post("/api/sensor", json=packet(i, x, T0 + timedelta(minutes=10)))
    assert [a["session_id"] for a in alerts(app)] == [2, 1]


def test_replay_alerts_but_never_sends(app):
    play(app, STILL + STEP, **{"X-LEWS-Source": "replay:0123abcd:2026-12-24T08:00:00Z"})
    a, = alerts(app)
    assert (a["mode"], a["message_status"]) == ("REPLAY", "OFF") and app.phone.out == []


def test_old_packets_do_not_alert_but_a_going_slide_does(app):
    play(app, STILL + STEP, **{"X-LEWS-Age": "300"})
    assert alerts(app) == [] and app.get("/lab-api/sessions/1").json()["episodes"]
    play(app, [2.4], start=7)
    assert [a["packet_seq"] for a in alerts(app)] == [7]


def test_failed_message_keeps_the_alert(tmp_path):
    class Broken(Phone):
        def send(self, *_):
            raise RuntimeError("secret")
    for ch in (Phone("FAILED"), Broken()):
        c = TestClient(create_app(f"sqlite:///{tmp_path / type(ch).__name__}.sqlite", ch))
        play(c, STILL + STEP)
        assert alerts(c)[0]["message_status"] == "FAILED"


def test_pending_message_of_a_stopped_service_is_not_sent_again(tmp_path):
    url = f"sqlite:///{tmp_path / 'lab.sqlite'}"
    c = TestClient(create_app(url, Phone()))
    play(c, STILL + STEP)
    from lews.lab.store import Store
    Store(url).message_status("PENDING", 1)
    phone = Phone()
    assert alerts(TestClient(create_app(url, phone)))[0]["message_status"] == "INTERRUPTED" and phone.out == []


def test_channel_needs_two_keys():
    sms = {"LEWS_LAB_CHANNEL": "sms", "SMSGW_URL": "http://x", "SMSGW_USERNAME": "u", "SMSGW_PASSWORD": "p",
           "SMSGW_PHONES": "+840000001"}
    assert message.channel({}) is None
    assert message.channel(sms).name == "dry_run"
    assert message.channel({**sms, "LEWS_NOTIFY_SEND": "1"}).name == "sms"
    with pytest.raises(ValueError):
        message.channel({**sms, "SMSGW_PHONES": ""})


def test_text_is_one_sms():
    t = message.text(118.05, 1766563199.0)
    assert t.isascii() and len(t) <= 160 and t.startswith("[THU NGHIEM]") and "khong phai canh bao chinh thuc" in t


def test_bridge_sends_the_age_by_the_clock_of_server_js(app, monkeypatch):
    skew = timedelta(hours=-3)  # server.js three hours behind this machine
    now = datetime.now(timezone.utc) + skew
    t0 = now - timedelta(milliseconds=70_000 + 60_000)
    rows = [packet(i, x, t0) for i, x in enumerate(STILL + STEP)]
    rows = [packet(i, x, t0 - timedelta(hours=1)) for i, x in enumerate(STILL + STEP)] + rows

    class Fake(BaseHTTPRequestHandler):
        def date_time_string(self, timestamp=None):
            from email.utils import format_datetime
            return format_datetime(now, usegmt=True)

        def do_GET(self):
            body = json.dumps(rows).encode()
            self.send_response(200)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *_):
            pass
    srv = HTTPServer(("127.0.0.1", 0), Fake)
    threading.Thread(target=srv.serve_forever, daemon=True).start()

    def send(service, p, source="radio", age_s=0.0):
        return app.post("/api/sensor", json=p, headers={"X-LEWS-Age": f"{age_s:.0f}"}).json()["status"]
    monkeypatch.setattr(clients, "send", send)
    assert clients.bridge_once(f"http://127.0.0.1:{srv.server_port}", "", set()) == 14
    srv.shutdown()
    assert [(a["session_id"], a["packet_seq"]) for a in alerts(app)] == [(2, 4)]  # the run of one hour ago: no alert
