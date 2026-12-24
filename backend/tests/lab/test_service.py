"""m17_2: the lab service, its store (SQLite) and the bridge / replay clients over real HTTP. Made-up packets only."""
import contextlib
import json
import os
import threading
import time
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest
import uvicorn
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text

from lews.lab import clients
from lews.lab.service import create_app
from test_core import packet

T0 = datetime(2026, 12, 21, 8, 0, tzinfo=timezone.utc)


def at(p, delay_s=0.3, boot_s=0.0):
    """The packet with receivedAt = boot + window end + delay."""
    t = T0 + timedelta(seconds=boot_s + p["windowEndMillis"] / 1000 + delay_s)
    return {**p, "receivedAt": t.isoformat().replace("+00:00", "Z")}


def series(tilts, first_seq=1):
    return [packet(seq=first_seq + i, end=80_000 + 10_000 * i, tilt_reference_mean_deg=x) for i, x in enumerate(tilts)]


@pytest.fixture
def url(tmp_path):
    return f"sqlite:///{(tmp_path / 'lab.sqlite').as_posix()}"


@pytest.fixture
def client(url):
    return TestClient(create_app(url))


def post(client, p, **kw):
    r = client.post("/api/sensor", json=p, **kw)
    return r.status_code, r.json()


def test_new_duplicate_and_refused(client):
    p = at(packet())
    assert post(client, p) == (201, {"status": "ok"})
    assert post(client, p) == (200, {"status": "duplicate"})
    assert post(client, {**p, "soilRawMean": 9999}) == (400, {"status": "error", "message": "soilRawMean"})
    assert post(client, {**p, "receivedAt": "TIME_ERROR"})[1]["message"] == "receivedAt"
    assert post(client, {**p, "windowEndMillis": 2**40})[1]["message"] == "range"
    assert post(client, {**p, "bootCount": "x"})[1]["message"] == "bootCount"
    assert post(client, p, headers={"X-LEWS-Source": "other"})[1]["message"] == "X-LEWS-Source"
    r = client.post("/api/sensor", content=b"{not json", headers={"Content-Type": "application/json"})
    assert (r.status_code, r.json()["message"]) == (400, "json")


def test_unknown_fields_are_ignored_and_receivedAt_is_optional(client, url):
    assert post(client, {**packet(), "predictedPorePressureKpa": 3.7, "measurementTime": "TIME_ERROR"})[0] == 201
    with create_engine(url).connect() as c:
        row = dict(c.execute(text("SELECT * FROM lab_packet")).mappings().one())
    assert not [k for k in row if "pore" in k.lower() or "pressure" in k.lower()]
    s = client.get("/lab-api/sessions").json()[0]
    assert (s["transmission"], s["provenance"]) == ("RADIO", "PHYSICAL_SENSOR_LAB")
    assert client.get(f"/lab-api/sessions/{s['session_id']}").json()["state"] == "NO_REFERENCE"  # one packet only


def test_session_detail(client):
    for p in series([0, 0.05, 0.1, 0.9, 1.0, 1.0, 1.0]):
        if p["packetSeq"] != 3:  # one packet lost
            post(client, at(p))
    s = client.get("/lab-api/sessions/1").json()
    assert (s["n_packets"], s["n_lost"], s["state"]) == (6, 1, "STILL")
    assert s["ts_utc"][0] == "2026-12-21T08:01:20.300Z"
    assert s["tilt_change"] == [None, 0.05, pytest.approx(0.85), pytest.approx(0.1), pytest.approx(0.1), 0.0]
    assert s["episodes"] == [{"packet_seq": 4, "start_utc": "2026-12-21T08:01:50.300Z",
                              "end_utc": "2026-12-21T08:01:50.300Z", "max_change_deg": pytest.approx(0.85)}]
    assert s["moisture_pct"][0] == pytest.approx(100 * (2377 - 1900) / 757)
    assert s["moisture_mismatch"] is False
    assert client.get("/lab-api/sessions/99").status_code == 404


def test_moving_offline_and_mismatch(client, url):
    for p in series([0, 0.5]):
        post(client, at({**p, "soilMoistureRelativePct": 12.0}))
    s = client.get("/lab-api/sessions/1").json()
    assert (s["state"], s["moisture_mismatch"]) == ("MOVING", True)
    with create_engine(url).begin() as c:
        c.execute(text("UPDATE lab_packet SET ingested_at = '2026-12-21 00:00:00.000000'"))
    assert client.get("/lab-api/sessions/1").json()["state"] == "OFFLINE"


def test_reboot_opens_a_session_and_late_packets_stay_in_theirs(client):
    a = series([0] * 6)
    for i in (0, 1, 2, 4, 5):
        post(client, at(a[i]))
    post(client, at(a[3], delay_s=40))                        # out of order
    late = at(packet(seq=9, end=160_000), delay_s=200)       # queued 200 s, continues the session
    post(client, late)
    post(client, at(packet(seq=0, end=70_000), boot_s=900))   # reboot: packetSeq and millis restart
    got = [(s["session_id"], s["n_packets"]) for s in client.get("/lab-api/sessions").json()]
    assert got == [(2, 1), (1, 7)]
    assert post(client, late) == (200, {"status": "duplicate"})  # sent again by a restarted bridge: no third session
    assert len(client.get("/lab-api/sessions").json()) == 2


def test_boot_count_keeps_a_late_out_of_order_packet(client):
    b = {"bootCount": 7}
    for p in (at(packet(seq=5, end=120_000)), at(packet(seq=3, end=100_000), delay_s=300)):
        assert post(client, {**p, **b})[0] == 201
    assert post(client, {**at(packet(seq=5, end=120_000), delay_s=2), "bootCount": 8})[0] == 201
    assert [(s["boot_count"], s["n_packets"]) for s in client.get("/lab-api/sessions").json()] == [(8, 1), (7, 2)]


@pytest.mark.pg
def test_same_answers_on_postgresql():
    url, src = os.environ["LEWS_DB_URL"], "replay:00000000:2026-12-22T00:00:00Z"
    client, head = TestClient(create_app(url)), {"X-LEWS-Source": src}
    try:
        for p in series([0, 0, 0.5]):
            assert post(client, at(p), headers=head)[0] == 201
        assert post(client, at(packet()), headers=head) == (200, {"status": "duplicate"})
        mine = [s for s in client.get("/lab-api/sessions").json() if s["source"] == src]
        assert [(s["n_packets"], s["first_ts_utc"]) for s in mine] == [(3, "2026-12-21T08:01:20.300Z")]
        s = client.get(f"/lab-api/sessions/{mine[0]['session_id']}").json()
        assert (s["state"], [e["packet_seq"] for e in s["episodes"]]) == ("MOVING", [3])
        alert = lambda: next(a for a in client.get("/lab-api/alerts").json() if a["session_id"] == s["session_id"])  # m17_3
        assert (alert()["packet_seq"], alert()["mode"], alert()["message_status"], alert()["acked_at"]) == (3, "REPLAY", "OFF", None)
        assert client.post(f"/lab-api/alerts/{alert()['alert_id']}/ack").status_code == 200 and alert()["acked_at"]
    finally:
        with create_engine(url).begin() as c:
            c.execute(text("DELETE FROM lab_session WHERE source = :s"), {"s": src})


# ------------------------------------------------------------------ clients over HTTP

@pytest.fixture
def service(url):
    server = uvicorn.Server(uvicorn.Config(create_app(url), host="127.0.0.1", port=0, log_level="warning"))
    th = threading.Thread(target=server.run, daemon=True)
    th.start()
    end = time.time() + 10
    while not server.started and time.time() < end:
        time.sleep(0.01)
    yield f"http://127.0.0.1:{server.servers[0].sockets[0].getsockname()[1]}"
    server.should_exit = True
    th.join(10)


def sessions(service):
    with clients.OPENER.open(f"{service}/lab-api/sessions") as r:
        return json.load(r)


@contextlib.contextmanager
def server_js(records):
    """GET /api/sensor/history as server.js answers it (MongoDB field names)."""
    class H(BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200)
            self.end_headers()
            self.wfile.write(json.dumps(records).encode())

        def log_message(self, *a):
            pass
    s = HTTPServer(("127.0.0.1", 0), H)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{s.server_port}"
    s.shutdown()
    s.server_close()


def mongo(p):
    r = {k: v for k, v in at(p).items() if k not in ("schema", "soilRawMean", "receivedAt")}
    return {**r, "_id": "x", "dataType": p["schema"], "soilRaw": p["soilRawMean"], "time": at(p)["receivedAt"],
            "predictedPorePressureKpa": 3.7, "measurementTime": None}


def test_bridge_sends_only_new_packets(service, capsys):
    records = [mongo(p) for p in series([0, 0, 0])] + [{"dataType": "old", "time": "2026-01-01T00:00:00Z"}]
    sent = set()
    with server_js(records) as src:
        assert clients.bridge_once(src, service, sent) == 3
        assert "refused: schema" in capsys.readouterr().out
        records.append(mongo(packet(seq=4, end=110_000)))
        assert clients.bridge_once(src, service, sent) == 1
        assert capsys.readouterr().out == ""                       # the refused record is not sent again
        assert clients.bridge_once(src, service, set()) == 0       # restarted bridge: the service drops duplicates
    assert [(s["source"], s["n_packets"]) for s in sessions(service)] == [("radio", 4)]
    with pytest.raises(clients.DOWN):
        clients.bridge_once("http://127.0.0.1:9", service, sent)


def test_replay_twice_makes_two_sources(service, tmp_path):
    f = tmp_path / "run.csv"
    cols = ["dataType", "schema", "packetSeq", "windowStartMillis", "windowEndMillis", "sampleCount", "measurementTime",
            "soilRawMean", "soilMoistureRelativePct", "acc_magnitude_mean_g", "dynamic_rms_g", "dynamic_variance_m_s4",
            "gyro_rms_deg_s", "tilt_reference_mean_deg", "aiError", "receivedAt"]
    lines = [",".join(cols)]
    for p in series([0, 0.1, 0.5]):
        row = {**p, "dataType": p["schema"], "measurementTime": "TIME_ERROR", "aiError": "",
               "receivedAt": at(p)["receivedAt"].replace("T", " ").replace("Z", "")}
        lines.append(",".join(str(row[c]) for c in cols))
    f.write_text("\n".join(lines), encoding="utf-8-sig")
    for _ in range(2):
        assert clients.replay(f, service, speed=1e6)["ok"] == 3
    got = sessions(service)
    assert [s["n_packets"] for s in got] == [3, 3] and got[0]["source"] != got[1]["source"]
    assert {s["transmission"] for s in got} == {"SIMULATED_REPLAY"}
    assert got[0]["first_ts_utc"] == "2026-12-21T08:01:20.300Z"  # the measured time, not the replay time
