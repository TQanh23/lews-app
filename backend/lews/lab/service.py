"""The lab node service (m17_2): takes packets as Anh Nhat's server.js does, and serves them to the "Nút thật" page.

POST /api/sensor            201 ok, 200 duplicate, 400 with the reason. JSON of server.js, plus optional receivedAt (ISO,
                            UTC) and bootCount; header X-LEWS-Source: radio (default) or replay:<sha8>:<start>. Every other
                            field is ignored, predictedPorePressureKpa and measurementTime ("TIME_ERROR") included.
GET /lab-api/health, /lab-api/sessions, /lab-api/sessions/{id}
Run: python -m lews.lab serve (port 8700). No login: publish it only on 127.0.0.1 or inside the lab network.
"""
import re
from datetime import datetime, timezone
from pathlib import Path

import yaml
from fastapi import Body, FastAPI, Header, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from lews.lab import core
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


def create_app(url: str = None) -> FastAPI:
    cfg = yaml.safe_load(CONFIG.read_text(encoding="utf-8"))
    dry, wet = cfg["moisture"]["adc_dry"], cfg["moisture"]["adc_wet"]
    store = Store(url)
    app = FastAPI(title="LEWS nút thí nghiệm (m17_2)", version="m17_2",
                  description="Thử nghiệm trong máng, nút của Hoàng Khắc Anh Nhật. Không phải cảnh báo chính thức.")

    @app.exception_handler(RequestValidationError)
    def not_json(_: Request, __: RequestValidationError):
        return refusal("json")

    @app.post("/api/sensor", status_code=201)
    def sensor(d: dict = Body(...), source: str = Header("radio", alias="X-LEWS-Source")):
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
        new = store.add(
            {"source": source, "transmission": "RADIO" if source == "radio" else "SIMULATED_REPLAY",
             "provenance": "PHYSICAL_SENSOR_LAB", "node_id": cfg["node_id"]},
            {"packet_seq": int(d["packetSeq"]), "window_start_ms": int(d["windowStartMillis"]),
             "window_end_ms": int(d["windowEndMillis"]), "soil_adc": int(d["soilRawMean"]),
             "moisture_node_pct": d["soilMoistureRelativePct"], "acc_g": d["acc_magnitude_mean_g"],
             "dynamic_rms_g": d["dynamic_rms_g"], "dynamic_variance": d["dynamic_variance_m_s4"],
             "gyro_rms_dps": d["gyro_rms_deg_s"], "tilt_deg": d["tilt_reference_mean_deg"], "received_at": received},
            boot_count)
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
                "ts_utc": [ts(t) for t, _ in tilt], "moisture_pct": moisture, "soil_adc": [r["soil_adc"] for r in rows],
                "tilt_deg": [x for _, x in tilt], "tilt_change": change,
                "dynamic_rms_g": [r["dynamic_rms_g"] for r in rows]}

    return app
