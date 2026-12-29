"""Response schemas of the read-only API (m17_1 plan section 5): the contract the React app is generated from
(backend/tests/api/openapi.json). Times are UTC; the app shows them in Asia/Ho_Chi_Minh."""
from datetime import datetime
from typing import Literal

from pydantic import BaseModel

Level = Literal["NORMAL", "ADVISORY", "WATCH", "WARNING", "DANGER", "NODE_DEGRADED", "SPATIAL_UNKNOWN"]
Forecast = Literal["AI", "WSR_FALLBACK", "WSR"]  # m17_7: what decided WARNING; WSR = the node does not use the AI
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
    ai_p: float | None  # R7 score, not a landslide probability; None unless forecast_source is AI
    ai_alarm: bool | None
    forecast_source: Forecast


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


class States(BaseModel):
    """Columns of live_state for the node chart (one list per column, same length), newest run of the node."""
    node_id: str
    run_id: int
    rain_provenance: str | None
    days: int
    ts_utc: list[datetime]
    value_60: list[float | None]
    rain_10min: list[float | None]
    rain_72h: list[float | None]
    value_tilt: list[float | None]
    wsr_alarm: list[bool]
    ai_p: list[float | None]
    ai_alarm: list[bool | None]
    forecast_source: list[Forecast]
    level: list[Level]


class Alert(BaseModel):
    run_id: int
    event_id: str
    node_id: str | None
    ts_utc: datetime
    level: str | None
    prev_level: str | None
    kind: Literal["RAISE", "ESCALATE", "DEGRADED"]
    status: str
    channel: str | None
    text: str | None
    detected_wall: datetime  # the app marks a row "mới" while server_now_utc - detected_wall < 60 s


class Facets(BaseModel):
    nodes: list[str]
    statuses: list[str]


class AlertPage(BaseModel):
    items: list[Alert]
    total: int
    next_cursor: str | None
    server_now_utc: datetime
    facets: Facets | None  # only on the first page (no cursor)


class AreaDistrict(BaseModel):
    name: str
    alert: bool | None  # None: rain missing for a part of the district, so it cannot be told
    high_km2: float
    alert_km2: float
    r72_max_mm: float | None
    first_over_utc: datetime | None


class AreaBulletin(BaseModel):
    """Area alert of the week (m17_5): lsa2_8 class High x forecast rain. Illustrative, not validated."""
    issued_utc: datetime
    made_wall: datetime
    until_utc: datetime
    stale: bool  # older than stale_after_h; always false for a replay
    r_mm: float
    rain_window_h: int
    rain_provenance: str
    districts: list[AreaDistrict]


class Area(BaseModel):
    now: AreaBulletin | None  # None: no bulletin yet, which says nothing about the areas
    replay: AreaBulletin | None  # a past week, for the demo


class LevelInfo(BaseModel):
    code: str
    name: str
    color: str
    level: int | None


class Meta(BaseModel):
    levels: list[LevelInfo]  # warning_config.yaml order
    sensor_levels: dict[str, str]  # temporal class of the sensors -> level (m17_5: no LSA class)
    wsr: dict[str, float | None]  # kappa, r_mm
    ai_tau: float  # threshold of ai_p (m14_7, frozen); the page shows ai_p / ai_tau, never ai_p as a percentage
    notify: dict[str, str | int | float | bool]  # min_level, cooldown_h, notify_degraded, max_messages_per_run


class HiMap(BaseModel):
    url: str
    bounds: list[list[float]]
    zoom_min: int


class MapInfo(BaseModel):
    bounds: list[list[float]]  # [[south, west], [north, east]] (Leaflet order)
    class_colors: dict[str, dict[str, str]]
    downscale_factor: int
    base_png: str
    hi: HiMap | None  # None without the m16_11 pack
