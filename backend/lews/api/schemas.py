"""Response schemas of the read-only API (m17_1 plan section 5): the contract the React app is generated from
(backend/tests/api/openapi.json). Times are UTC; the app shows them in Asia/Ho_Chi_Minh."""
from datetime import datetime
from typing import Literal

from pydantic import BaseModel

Level = Literal["NORMAL", "ADVISORY", "WATCH", "WARNING", "DANGER", "NODE_DEGRADED", "SPATIAL_UNKNOWN"]
RunStatus = Literal["REQUESTED", "RUNNING", "FINISHED", "STOPPED", "FAILED"]


class Health(BaseModel):
    status: Literal["OK", "DB_DOWN"]
    db: str | None
    version: str


class Service(BaseModel):
    service: Literal["simulator", "worker"]
    updated_wall: datetime | None
    age_s: float | None
    ok: bool  # heartbeat younger than FRESH_S


class NowRun(BaseModel):
    node_id: str | None
    data_until_utc: datetime | None
    lag_h: float | None
    waiting_rain: bool  # lag above LAG_WAIT_H: "chờ mưa mới"


class Status(BaseModel):
    state: Literal["LIVE", "PAUSED", "DOWN"]
    server_now_utc: datetime
    db: str
    mode: Literal["replay", "now", "mixed"]
    replay_now: bool
    services: list[Service]
    last_packet_age_s: float | None
    replay_data_until_utc: datetime | None
    speeds_h_per_s: list[float]
    now_runs: list[NowRun]


class NodeState(BaseModel):
    ts_utc: datetime
    level: Level
    value_60: float | None
    rain_72h: float | None
    value_tilt: float | None
    wsr_alarm: bool
    w3_alarm: bool
    health_ok: bool
    health_60: str
    health_tilt: str


class LastAlert(BaseModel):
    level: str | None
    ts_utc: datetime


class Site(BaseModel):
    lat: float
    lon: float


class Node(BaseModel):
    node_id: str
    run_id: int
    run_status: RunStatus
    spatial_class: str | None
    rain_provenance: str | None
    qc: str | None
    mode: Literal["replay", "now"]
    speed_h_per_s: float
    state: NodeState | None
    packets: int
    lost: int
    silent_min: int | None
    last_alert: LastAlert | None
    site: Site | None
