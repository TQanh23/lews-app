"""The lab node service (m17_2): takes packets as Anh Nhat's server.js does, and serves them to the "Nút thật" page.

POST /api/sensor            201 ok, 200 duplicate, 400 with the reason. JSON of server.js, plus optional receivedAt (ISO,
                            UTC) and bootCount; header X-LEWS-Source: radio (default) or replay:<sha8>:<start>; header
                            X-LEWS-Age: seconds since server.js received it (default 0). Every other field is ignored,
                            predictedPorePressureKpa and measurementTime ("TIME_ERROR") included.
GET /lab-api/health, /lab-api/sessions, /lab-api/sessions/{id}, /lab-api/alerts
GET /lab-api/sessions/{id}/ai2  m17_6: the class of AI2 of Anh Nhat, asked for on read (lews.lab.ai2); no alert reads it
m17_7: the main forecast (lews.lab.forecast) decides the alerts, with the probabilities of AI2 among its inputs, asked for
once per new packet before the packet is stored; without it the tilt rule decides. `forecast: rule` in the config = m17_3.
m17_8: every packet has a level, NORMAL, WARNING or CRITICAL (core.levels), of this node only; the class of AI2 is not it.
POST /lab-api/alerts/{id}/ack   m17_3: the only write of the page
Run: python -m lews.lab serve (port 8700). No login: publish it only on 127.0.0.1 or inside the lab network.
"""
import re
from datetime import datetime, timezone
from pathlib import Path

import yaml
from fastapi import BackgroundTasks, Body, FastAPI, Header, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from lews.lab import ai2, core, forecast, message
from lews.lab.store import Store, utc

CONFIG = Path(__file__).resolve().parents[2] / "config" / "lab_node.yaml"
SOURCE = re.compile(r"radio|replay:[0-9a-f]{8}:[0-9TZ:.+-]{1,40}")
UINT32 = 2**32  # packetSeq and millis() are 32 bits on the ESP32
MISMATCH_PCT = 0.5


def iso(epoch: float) -> str:
    return datetime.fromtimestamp(epoch, timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def refusal(message: str) -> JSONResponse:
    return JSONResponse({"status": "error", "message": message}, status_code=400)


def parse_received(v) -> datetime | None:
    try:
        return utc(datetime.fromisoformat(v)) if v is not None else datetime.now(timezone.utc)
    except (TypeError, ValueError, OverflowError):
        return None


def coefficients(load) -> dict | None:
    try:
        return load()
    except (OSError, ValueError, KeyError) as e:  # the packets go on without this model; the page says what is missing
        print(f"lab forecast: {type(e).__name__}: {e}", flush=True)


def create_app(url: str = None, channel=None) -> FastAPI:
    cfg = yaml.safe_load(CONFIG.read_text(encoding="utf-8"))
    dry, wet = cfg["moisture"]["adc_dry"], cfg["moisture"]["adc_wet"]
    store, channel = Store(url), channel or message.channel()
    for column in ("message_status", "critical_message_status"):
        store.message_status("INTERRUPTED", column=column)
    if cfg["forecast"] not in ("ai", "rule"):
        raise ValueError(f"forecast: {cfg['forecast']!r} is not ai or rule ({CONFIG.name})")
    use_ai = cfg["forecast"] == "ai"
    model, critical = (coefficients(f) if use_ai else None for f in (forecast.load, forecast.load_critical))
    app = FastAPI(title="LEWS nút thí nghiệm (m17_2)", version="m17_2",
                  description="Thử nghiệm trong máng, nút của Hoàng Khắc Anh Nhật. Không phải cảnh báo chính thức.")

    @app.exception_handler(RequestValidationError)
    def not_json(_: Request, __: RequestValidationError):
        return refusal("json")

    @app.post("/api/sensor", status_code=201)
    def sensor(later: BackgroundTasks, d: dict = Body(...), source: str = Header("radio", alias="X-LEWS-Source"),
               age_s: float = Header(0.0, alias="X-LEWS-Age")):
        reason = core.check_packet(d)
        if reason:
            return refusal(reason)
        if max(d["packetSeq"], d["windowEndMillis"]) >= UINT32 or d["windowStartMillis"] < 0:
            return refusal("range")
        received, boot_count = parse_received(d.get("receivedAt")), d.get("bootCount")
        if received is None:
            return refusal("receivedAt")
        if boot_count is not None and (type(boot_count) is not int or not 0 <= boot_count < UINT32):
            return refusal("bootCount")
        if not SOURCE.fullmatch(source):
            return refusal("X-LEWS-Source")
        radio = source == "radio"
        packet = {"packet_seq": int(d["packetSeq"]), "window_start_ms": int(d["windowStartMillis"]),
                  "window_end_ms": int(d["windowEndMillis"]), "soil_adc": int(d["soilRawMean"]),
                  "moisture_node_pct": d["soilMoistureRelativePct"], "acc_g": d["acc_magnitude_mean_g"],
                  "dynamic_rms_g": d["dynamic_rms_g"], "dynamic_variance": d["dynamic_variance_m_s4"],
                  "gyro_rms_dps": d["gyro_rms_deg_s"], "tilt_deg": d["tilt_reference_mean_deg"], "received_at": received}
        score = None
        if use_ai:
            if store.has(source, packet, boot_count):
                return JSONResponse({"status": "duplicate"})
            answer = ai2.ask([packet]) if model else None  # up to 2 s, so before the transaction
            score = lambda rows: forecast.score(model, rows, packet["packet_seq"], answer, critical)
        new, alert = store.add(
            {"source": source, "transmission": "RADIO" if radio else "SIMULATED_REPLAY",
             "provenance": "PHYSICAL_SENSOR_LAB", "node_id": cfg["node_id"]}, packet, boot_count,
            fresh=not radio or age_s <= core.FRESH_S, message="PENDING" if channel and radio else "OFF", forecast=score)
        if alert:  # raised, or just taken to Critical: one message for this step
            at, up = received.timestamp(), alert["level"] == "CRITICAL"
            column = "critical_message_status" if up else "message_status"
            body = (message.critical_text(at) if up else message.ai_text(at) if alert["trigger"] == "AI"
                    else message.text(alert["change_deg"], at))
            if alert[column] == "PENDING":
                later.add_task(lambda: store.message_status(message.deliver(channel, body), alert["alert_id"], column))
        return {"status": "ok"} if new else JSONResponse({"status": "duplicate"})

    def info(s: dict) -> dict:
        return {**{k: s[k] for k in ("session_id", "source", "transmission", "provenance", "node_id", "boot_count",
                                     "n_packets")},
                "owner": cfg["owner"], "first_ts_utc": iso(s["boot_epoch"] + s["min_end_ms"] / 1000),
                "last_ts_utc": iso(s["boot_epoch"] + s["max_end_ms"] / 1000),
                "last_ingested_at": iso(utc(s["last_ingested_at"]).timestamp())}

    @app.get("/lab-api/health")
    def health():
        store.sessions(limit=1)
        return {"status": "OK", "node_id": cfg["node_id"]}

    @app.get("/lab-api/sessions")
    def sessions():
        return [info(s) for s in store.sessions()]

    @app.get("/lab-api/sessions/{session_id}")
    def session(session_id: int):
        found = store.sessions(session_id=session_id)
        if not found:
            raise HTTPException(404, detail="session")
        s, rows = found[0], store.packets(session_id)
        ts = lambda ms: iso(s["boot_epoch"] + ms / 1000)
        tilt = [(r["window_end_ms"], r["tilt_deg"]) for r in rows]
        change = core.tilt_change(tilt)
        level = core.levels(change, *([r[k] for r in rows] for k in ("p", "p_critical")))
        moisture = [core.moisture_pct(r["soil_adc"], dry, wet) for r in rows]
        seq = [r["packet_seq"] for r in rows]
        seq_at = {r["window_end_ms"]: r["packet_seq"] for r in rows}
        age_s = (datetime.now(timezone.utc) - utc(s["last_ingested_at"])).total_seconds()
        state = ("OFFLINE" if age_s > cfg["offline_after_s"] else "NO_REFERENCE" if change[-1] is None
                 else "MOVING" if change[-1] >= core.RULE_DEG else "STILL")
        return {**info(s), "state": state, "n_lost": max(seq) - min(seq) + 1 - len(set(seq)),
                "moisture_status": cfg["moisture"]["status"],
                "moisture_mismatch": any(abs(m - r["moisture_node_pct"]) > MISMATCH_PCT for m, r in zip(moisture, rows)),
                "episodes": [{"packet_seq": seq_at[a], "start_utc": ts(a), "end_utc": ts(b), "max_change_deg": c}
                             for a, b, c in core.episodes(tilt, change)],
                "ts_utc": [ts(t) for t, _ in tilt], "packet_seq": seq, "moisture_pct": moisture, "soil_adc": [r["soil_adc"] for r in rows],
                "tilt_deg": [x for _, x in tilt], "tilt_change": change, "level": [core.LEVELS[x] for x in level],
                "dynamic_rms_g": [r["dynamic_rms_g"] for r in rows],
                "forecast": {"mode": cfg["forecast"], "tau": core.TAU,
                             **{k: [r[k] for r in rows] for k in ("p", "p_critical", "source", "reason")},
                             "critical_available": rows[-1]["p_critical"] is not None,  # of the newest packet
                             "rule_only": [r["packet_seq"] for r, c in zip(rows, change)
                                           if r["p"] is not None and r["p"] < core.TAU and c is not None and c >= core.RULE_DEG]}}

    @app.get("/lab-api/sessions/{session_id}/ai2")
    def session_ai2(session_id: int):
        found = store.sessions(session_id=session_id)
        if not found:
            raise HTTPException(404, detail="session")
        rows = store.packets(session_id)[-ai2.MAX_ROWS:]
        out = ai2.ask(rows)
        if out is None:
            return {"status": "OFF"}
        return {"status": "OK", "role": "SHADOW", "ts_utc": [iso(found[0]["boot_epoch"] + r["window_end_ms"] / 1000) for r in rows],
                "packet_seq": [r["packet_seq"] for r in rows], "window_end_ms": [r["window_end_ms"] for r in rows], **out}

    @app.get("/lab-api/alerts")
    def alerts():
        return [{**{k: a[k] for k in ("alert_id", "session_id", "node_id", "mode", "packet_seq", "change_deg",
                                      "message_status", "trigger", "p", "level", "critical_packet_seq", "critical_p",
                                      "critical_message_status")},
                 "critical_ts_utc": iso(a["boot_epoch"] + a["critical_window_end_ms"] / 1000) if a["critical_at"] else None,
                 "critical_at": iso(utc(a["critical_at"]).timestamp()) if a["critical_at"] else None,
                 "ts_utc": iso(a["boot_epoch"] + a["window_end_ms"] / 1000), "raised_at": iso(utc(a["raised_at"]).timestamp()),
                 "acked_at": iso(utc(a["acked_at"]).timestamp()) if a["acked_at"] else None} for a in store.alerts()]

    @app.post("/lab-api/alerts/{alert_id}/ack")
    def ack(alert_id: int):
        if not store.ack(alert_id):
            raise HTTPException(404, detail="alert")
        return {"status": "ok"}

    return app
