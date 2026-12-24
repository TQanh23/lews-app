"""Two ways to feed the lab service (m17_2), both through POST /api/sensor: `bridge` copies new packets from Anh Nhat's
server.js (GET /api/sensor/history, nothing changes on that side), `replay` plays a measured CSV again. urllib only.
"""
import csv
import hashlib
import http.client
import json
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path

from lews.lab import core

SERVICE = "http://127.0.0.1:8700"
OPENER = urllib.request.build_opener(urllib.request.ProxyHandler({}))  # local addresses: never through a proxy
DOWN = (OSError, ValueError, http.client.HTTPException)
RETRY_S, MAX_WAIT_S = 5.0, 2.0


def to_packet(r: dict) -> dict:
    """A record of server.js (MongoDB names: dataType, soilRaw, time) or a CSV row -> the JSON of POST /api/sensor."""
    first = lambda *keys: next((r[k] for k in keys if r.get(k) is not None), None)
    p = {k: r.get(k) for k in ("packetSeq", "windowStartMillis", "windowEndMillis", "sampleCount", *core.FLOATS)}
    p.update(schema=first("schema", "dataType"), soilRawMean=first("soilRawMean", "soilRaw"),
             receivedAt=first("receivedAt", "time"))
    if r.get("bootCount") is not None:
        p["bootCount"] = r["bootCount"]
    return p


def read_csv(path) -> list:
    """Packets of an exported CSV in file order; receivedAt is UTC without a zone (timeLocal is the Vietnam time)."""
    def value(v):
        for kind in (int, float):
            try:
                return kind(v)
            except ValueError:
                pass
        return v or None
    with open(path, encoding="utf-8-sig", newline="") as f:
        return [to_packet({k: value(v) for k, v in row.items() if isinstance(v, str)}) for row in csv.DictReader(f)]


def send(service: str, packet: dict, source: str = "radio", age_s: float = 0.0) -> str:
    """'ok', 'duplicate', or 'refused: <reason>' (400); anything else raises."""
    req = urllib.request.Request(f"{service.rstrip('/')}/api/sensor", data=json.dumps(packet).encode(), method="POST",
                                 headers={"Content-Type": "application/json", "X-LEWS-Source": source,
                                          "X-LEWS-Age": f"{age_s:.0f}"})
    try:
        with OPENER.open(req, timeout=10) as resp:
            return json.load(resp)["status"]
    except urllib.error.HTTPError as e:
        if e.code != 400:
            raise
        return f"refused: {json.load(e)['message']}"


def age(now: str | None, received_at: str | None) -> float:
    """Seconds between two times of server.js; 0 (treated as new) when one is missing or not readable."""
    try:
        return max(0.0, (parsedate_to_datetime(now) - datetime.fromisoformat(received_at)).total_seconds())
    except (TypeError, ValueError):
        return 0.0


def bridge_once(source: str, service: str, sent: set) -> int:
    """Copy the packets of the history that are not in `sent` (updated in place); returns how many were new."""
    with OPENER.open(f"{source.rstrip('/')}/api/sensor/history?limit=300", timeout=10) as resp:
        history = json.load(resp)
        now = resp.headers.get("Date")  # clock of server.js, the one that wrote receivedAt: no skew between machines
    if not isinstance(history, list):
        raise ValueError("history is not a list")
    new, current = 0, set()
    for p in map(to_packet, history):
        key = (p["packetSeq"], p["windowEndMillis"], p["receivedAt"])
        current.add(key)
        if key in sent:
            continue
        status = send(service, p, age_s=age(now, p["receivedAt"]))
        sent.add(key)
        new += status == "ok"
        if status.startswith("refused"):
            print(f"bridge: packet {p['packetSeq']} {status}", flush=True)
    sent &= current
    return new


def bridge(source: str, service: str = SERVICE, every: float = 2.0):
    sent = set()
    print(f"bridge: {source} -> {service}", flush=True)
    while True:
        try:
            new = bridge_once(source, service, sent)
            if new:
                print(f"bridge: {new} new packet(s)", flush=True)
            time.sleep(every)
        except DOWN as e:
            print(f"bridge: no connection ({type(e).__name__}: {e}), retry in {RETRY_S:g} s", flush=True)
            time.sleep(RETRY_S)


def replay(path, service: str = SERVICE, speed: float = 10.0) -> dict:
    """Send the CSV in file order, spaced by receivedAt / speed (at most 2 s); returns the count of each answer."""
    start = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%fZ")
    source = f"replay:{hashlib.sha256(Path(path).read_bytes()).hexdigest()[:8]}:{start}"
    count, last = {}, None
    for p in read_csv(path):
        t = datetime.fromisoformat(p["receivedAt"])
        if last is not None:
            time.sleep(min(MAX_WAIT_S, max(0.0, (t - last).total_seconds() / speed)))
        last = t
        status = send(service, p, source)
        count[status] = count.get(status, 0) + 1
    return {"source": source, **count}
