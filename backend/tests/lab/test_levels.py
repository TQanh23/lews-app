"""m17_8: three levels of the real node (Normal, Warning, Critical), the alert that reaches Critical, its messages. AI2 is a stand-in;
the measured CSVs with the real AI2 file are compared in gate L1 to L3 (lews-system)."""
import json
import math
import os
import shutil
import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.exc import IntegrityError

from lews.lab import core, forecast, message, service
from lews.lab.store import Store
from test_alert import Phone, alerts, packet
from test_forecast import MODEL, answer, client, fake, scores  # noqa: F401 (fake is a fixture)

CRITICAL = forecast.load_critical()
# (tilt, gyro) of a packet after the rest: the level both real coefficient files give it with the stand-in AI2
KIND = {"N": (0.0, 0.05), "W": (0.0, 0.35), "C": (9.0, 0.35), "c": (5.0, 0.05)}  # c: Critical while V4 is still quiet
REST = "NNNNNN"  # the first six packets have no p


def run(c, kinds, start=0, **headers):
    for i, k in enumerate(kinds, start):
        tilt, gyro = KIND[k]
        assert c.post("/api/sensor", json={**packet(i, tilt), "gyro_rms_deg_s": gyro}, headers=headers).status_code == 201


def shown(c, sid=1):
    return "".join(x[0] for x in c.get(f"/lab-api/sessions/{sid}").json()["level"])


def ack(c):
    assert c.post(f"/lab-api/alerts/{alerts(c)[0]['alert_id']}/ack").status_code == 200


def raised(c):
    """(packet, level, packet that reached Critical) of the alerts, oldest first."""
    return [(a["packet_seq"], a["level"], a["critical_packet_seq"]) for a in alerts(c)[::-1]]


def test_p_critical_is_the_written_formula():
    rows = [(k, 0.7 * k, 0.004 + 0.001 * k, 0.05 + 0.03 * k) for k in range(9)]
    f = [abs(rows[8][1] - rows[6][1]), abs(rows[8][1] - rows[2][1]), abs(rows[8][1] - 0.7 * 2.5),
         math.log10(0.012 / 0.0065), 0.29 - 0.125, 0.3, 0.05]
    z = CRITICAL["intercept"] + sum(c * (x - m) / s for c, x, m, s in
                                    zip(CRITICAL["coef"], f, CRITICAL["mean"], CRITICAL["scale"]))
    got = forecast.score(MODEL, rows, 8, answer(), CRITICAL)
    assert got["p_critical"] == pytest.approx(1 / (1 + math.exp(-z)), abs=1e-12)
    assert got["p"] == forecast.score(MODEL, rows, 8, answer())["p"]  # V4 does not change
    assert forecast.score(MODEL, rows, 8, answer())["p_critical"] is None
    assert forecast.score(MODEL, rows[:5], 4, answer(), CRITICAL)["p_critical"] is None
    assert forecast.score(None, rows, 8, answer(), CRITICAL)["p_critical"] is None


@pytest.mark.parametrize("change, p, p_critical, level", [
    (None, None, None, 0), (0.29, None, None, 0), (0.3, None, None, 1), (90.0, None, None, 1),
    (90.0, None, 1.0, 1),                                                   # no p: never Critical
    (90.0, 0.49, None, 0), (90.0, 0.49, 0.49, 0), (0.0, 0.5, None, 1), (0.0, 0.5, 0.49, 1),
    (0.0, 0.5, 0.5, 2), (0.0, 0.49, 0.5, 2), (None, 0.49, 0.5, 2)])         # Critical straight from Normal
def test_level_table(change, p, p_critical, level):
    assert core.levels([change], [p], [p_critical]) == [level]


def test_one_alert_goes_from_warning_to_critical_and_stays(tmp_path, fake):
    c = client(tmp_path)
    run(c, REST + "NW")
    assert raised(c) == [(7, "WARNING", None)]
    a, = alerts(c)
    assert {a[k] for k in ("critical_ts_utc", "critical_p", "critical_at", "critical_message_status")} == {None}
    run(c, "WCCNNN", start=8)
    assert shown(c) == "NNNNNNNWWCCNNN" and raised(c) == [(7, "CRITICAL", 9)]
    b, = alerts(c)
    assert {k: b[k] for k in ("alert_id", "ts_utc", "raised_at", "p", "change_deg", "trigger")} == {k: a[k] for k in (
        "alert_id", "ts_utc", "raised_at", "p", "change_deg", "trigger")}  # what raised it does not change
    f = scores(c)
    assert b["critical_p"] == f["p_critical"][9] >= 0.5 and b["critical_ts_utc"] == "2026-12-24T07:02:40.000Z" and b["critical_at"]
    assert f["p_critical"][:6] == [None] * 6 and f["critical_available"] is True


@pytest.mark.parametrize("kind", ["C", "c"])
def test_critical_straight_from_normal(tmp_path, fake, kind):
    c = client(tmp_path)
    run(c, REST + "N" + kind)
    a, = alerts(c)
    assert raised(c) == [(7, "CRITICAL", 7)] and a["trigger"] == "AI" and (a["p"] < 0.5) == (kind == "c")
    assert (a["message_status"], a["critical_message_status"]) == ("OFF", "SENT")
    assert len(c.phone.out) == 1 and "CRITICAL" in c.phone.out[0]


def test_ack_at_warning_does_not_silence_critical(tmp_path, fake):
    c = client(tmp_path)
    run(c, REST + "WW")
    ack(c)
    run(c, "WW", start=8)
    assert len(alerts(c)) == 1  # the same Warning goes on
    run(c, "CC", start=10)
    assert raised(c) == [(6, "WARNING", None), (10, "CRITICAL", 10)]


def test_ack_at_critical_needs_a_normal_packet(tmp_path, fake):
    c = client(tmp_path)
    run(c, REST + "WC")
    ack(c)
    run(c, "CCC", start=8)
    assert shown(c)[6:] == "WCCCC" and len(alerts(c)) == 1
    run(c, "NC", start=11)
    assert shown(c)[11:] == "NC" and raised(c) == [(6, "CRITICAL", 7), (12, "CRITICAL", 12)]
    t = [(k * 10_000, 0.0) for k in range(5)]  # Warning and Critical in turn, acknowledged at 0 s
    assert core.alert_packet(t, [2, 1, 2, 1, 2], 0, 0, 2) is None and core.alert_packet(t, [1, 1, 2, 1, 2], 0, 0, 1) == 2
    assert core.alert_packet(t, [2, 1, 0, 1, 2], 0, 0, 2) == 3


def test_old_critical_packet_neither_raises_nor_escalates(tmp_path, fake):
    c = client(tmp_path)
    run(c, REST + "N")
    run(c, "C", start=7, **{"X-LEWS-Age": "121"})
    assert alerts(c) == []
    run(c, "W", start=8)
    run(c, "C", start=9, **{"X-LEWS-Age": "121"})
    assert raised(c) == [(8, "WARNING", None)]
    run(c, "C", start=10, **{"X-LEWS-Age": "120"})
    assert raised(c) == [(8, "CRITICAL", 10)]


def test_late_packet_of_before_the_acknowledgement_does_not_escalate():
    t = [(k * 10_000, 0.0) for k in range(5)]
    assert core.critical_packet(t, [0, 2, 1, 2, 2], 10_000, None) == 1
    assert core.critical_packet(t, [0, 2, 1, 2, 2], 10_000, 20_000) == 3
    assert core.critical_packet(t, [0, 2, 1, 1, 1], 20_000, None) is None


def test_no_critical_without_p_however_far_it_tilts(tmp_path, fake):
    c = client(tmp_path)
    run(c, "NNC")  # WARMUP
    assert raised(c) == [(2, "WARNING", None)] and scores(c)["critical_available"] is False
    d = client(tmp_path, "gap")
    run(d, REST + "N")
    run(d, "NC", start=8)  # 7 is lost, so 9 has no k-2
    assert shown(d) == "NNNNNNNNW" and scores(d)["reason"][-1] == "GAP" and raised(d) == [(9, "WARNING", None)]


def test_ai2_off_after_critical_keeps_the_alert(tmp_path, fake):
    c = client(tmp_path)
    run(c, REST + "WC")
    fake.up = False
    run(c, "CNN", start=8)
    assert raised(c) == [(6, "CRITICAL", 7)] and scores(c)["critical_available"] is False
    assert scores(c)["p_critical"][8:] == [None] * 3 and "C" not in shown(c)[8:]


def test_forecast_rule_has_two_levels_and_asks_nobody(tmp_path, fake, monkeypatch):
    c = client(tmp_path, mode="rule", monkeypatch=monkeypatch)
    run(c, REST + "WCC")
    assert shown(c) == "NNNNNNNWW" and raised(c) == [(7, "WARNING", None)] and fake.asked == []


def broken(tmp_path, monkeypatch, load, pack):
    pack = shutil.copytree(pack, tmp_path / "pack")
    f = pack / json.loads((pack / "manifest.json").read_text(encoding="utf-8"))["file"]
    f.write_bytes(f.read_bytes() + b"\n")
    with pytest.raises(ValueError, match="SHA256"):
        load(pack)
    monkeypatch.setattr(load, "__defaults__", (pack,))


def test_broken_critical_file_leaves_the_warning(tmp_path, fake, monkeypatch):
    broken(tmp_path, monkeypatch, forecast.load_critical, forecast.CRITICAL_PACK)
    c = client(tmp_path)
    run(c, REST + "WC")
    f = scores(c)
    assert shown(c) == "NNNNNNWW" and raised(c) == [(6, "WARNING", None)]
    assert None not in f["p"][6:] and f["p_critical"] == [None] * 8 and f["critical_available"] is False


def test_broken_main_file_goes_to_the_rule(tmp_path, fake, monkeypatch):
    broken(tmp_path, monkeypatch, forecast.load, forecast.PACK)
    c = client(tmp_path)
    run(c, REST + "WC")
    f = scores(c)
    assert shown(c) == "NNNNNNNW" and f["p"] == f["p_critical"] == [None] * 8 and set(f["reason"]) == {"MODEL"}


def test_critical_pack_is_what_its_manifest_says(tmp_path):
    man = json.loads((forecast.CRITICAL_PACK / "manifest.json").read_text(encoding="utf-8"))
    assert man["sha256"] == "05358cdb04781bb36e0c32661acb852feda3d5438d68cbb1e1c4704165fe4d89"
    assert (man["provenance"], man["features"]) == ("SIMULATED_SENSOR", forecast.FEATURES)
    assert man["training_dataset"] == CRITICAL["training"]
    man["features"] = man["features"][::-1]
    (tmp_path / "manifest.json").write_text(json.dumps(man), encoding="utf-8")
    shutil.copy(forecast.CRITICAL_PACK / man["file"], tmp_path)
    with pytest.raises(ValueError, match="features"):
        forecast.load_critical(tmp_path)


def test_two_messages_at_most(tmp_path, fake):
    c = client(tmp_path)
    run(c, REST + "WWCCWC")
    assert [m.split(",")[0].split()[-1] for m in c.phone.out] == ["WARNING", "CRITICAL"]
    assert "AI doan co the sat trong 2 phut toi" in c.phone.out[0] and "AI thay dat da dich nhieu" in c.phone.out[1]
    a, = alerts(c)
    assert a["message_status"] == a["critical_message_status"] == "SENT"
    r = client(tmp_path, "replay")
    run(r, REST + "WC", **{"X-LEWS-Source": "replay:0123abcd:2026-12-24T08:00:00Z"})
    a, = alerts(r)
    assert (a["level"], a["message_status"], a["critical_message_status"], r.phone.out) == ("CRITICAL", "OFF", "OFF", [])


def test_restart_sends_neither_message_again(tmp_path, fake):
    c = client(tmp_path)
    run(c, REST + "WC")
    st = Store(f"sqlite:///{(tmp_path / 'lab').as_posix()}.sqlite")
    for column in ("message_status", "critical_message_status"):
        st.message_status("PENDING", 1, column)
    c = client(tmp_path)
    run(c, "C", start=8)
    a, = alerts(c)
    assert a["message_status"] == a["critical_message_status"] == "INTERRUPTED" and c.phone.out == []


def test_texts_are_one_sms():
    for t in (message.text(118.0, 1766563199.0), message.ai_text(1766563199.0), message.critical_text(1766563199.0)):
        assert t.isascii() and len(t) <= 160 and t.startswith("[THU NGHIEM] LEWS hop dat: ")
        assert t.endswith("Thi nghiem trong phong, khong phai canh bao chinh thuc.")
    assert "hop dat: WARNING, goc nghieng doi 118.0 do trong 20 s, luc " in message.text(118.0, 1766563199.0)


def test_sqlite_file_of_before_m17_8(tmp_path, fake):
    c = client(tmp_path)
    run(c, REST + "W")
    with create_engine(f"sqlite:///{(tmp_path / 'lab').as_posix()}.sqlite").begin() as db:
        db.execute(text("ALTER TABLE lab_forecast DROP COLUMN p_critical"))
        for col in ("level", "critical_packet_seq", "critical_window_end_ms", "critical_p", "critical_at", "critical_message_status"):
            db.execute(text(f"ALTER TABLE lab_alert DROP COLUMN {col}"))
    c = client(tmp_path)
    assert raised(c) == [(6, "WARNING", None)] and shown(c) == "NNNNNNW" and scores(c)["critical_available"] is False
    run(c, "C", start=7)
    assert raised(c) == [(6, "CRITICAL", 7)]


@pytest.mark.pg
def test_migration_012_on_a_database_with_an_old_alert(tmp_path, fake, monkeypatch):
    """In a database of its own: 001 to 011 and an open alert, then 012 and the service."""
    from lews.db import migrate as M
    admin = create_engine(os.environ["LEWS_DB_URL"], isolation_level="AUTOCOMMIT")
    name = f"lews_m17_8_{uuid.uuid4().hex[:8]}"
    with admin.connect() as db:
        db.execute(text(f"CREATE DATABASE {name}"))
    url = admin.url.set(database=name).render_as_string(hide_password=False)
    eng = create_engine(url)
    try:
        for f in M.files():
            if f.name < "012":
                shutil.copy(f, tmp_path)
        with monkeypatch.context() as m:
            m.setattr(M, "MIGRATIONS", tmp_path)
            M.migrate(eng)
        with eng.begin() as db:
            db.execute(text("INSERT INTO lab_session (source, transmission, provenance, node_id, boot_epoch, max_end_ms, created_wall) VALUES "
                            "('radio', 'RADIO', 'PHYSICAL_SENSOR_LAB', 'LAB_NHAT_01', 0, 1, now())"))
            db.execute(text("INSERT INTO lab_alert (session_id, mode, packet_seq, window_end_ms, change_deg, raised_at, message_status) "
                            "VALUES (1, 'LIVE', 1, 1, 0.5, now(), 'OFF')"))
        assert M.migrate(eng) == [f.name for f in M.files() if f.name >= "012"]
        for bad in ("UPDATE lab_alert SET level = 'CRITICAL'", "UPDATE lab_alert SET critical_p = 0.7", "UPDATE lab_alert SET level = 'DANGER'"):
            with pytest.raises(IntegrityError), eng.begin() as db:
                db.execute(text(bad))
        c = TestClient(service.create_app(url, Phone()))
        run(c, REST + "WC")
        assert raised(c) == [(1, "WARNING", None), (6, "CRITICAL", 7)] and shown(c, 2) == "NNNNNNWC"
        for bad in ("p_critical = 1.1 WHERE source = 'AI'", "p_critical = 0.7 WHERE source = 'RULE'"):
            with pytest.raises(IntegrityError), eng.begin() as db:
                db.execute(text(f"UPDATE lab_forecast SET {bad}"))
    finally:
        eng.dispose()
        with admin.connect() as db:
            db.execute(text(f"DROP DATABASE {name} WITH (FORCE)"))
        admin.dispose()
