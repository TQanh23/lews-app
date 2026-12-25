"""Rain of the area alert from Open-Meteo, and the bulletin made from it (m17_5 plan section 2).

now:    Forecast API, 3 past days + 8 forecast days, one request for every cell.
replay: Historical Forecast API around a past date. That series joins the first hours of each model run, so it does not
        show how good a 7-day forecast was: for the demo only.
Weather-model output (WEATHER_MODEL), not observations. No key; non-commercial use, CC BY 4.0 (open-meteo.com).
"""
import json
import time
import urllib.parse
import urllib.request
from functools import lru_cache

import numpy as np
import pandas as pd

from lews.area import bulletin, rule
from lews.area.bulletin import REPO, config
from lews.fusion.spatial_temporal.spatial_lookup import CLASSES_TIF, SpatialLayer
from lews.packs import data

FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
ARCHIVE_URL = "https://historical-forecast-api.open-meteo.com/v1/forecast"
RETRY_S = 900


@lru_cache(maxsize=1)
def cells() -> pd.DataFrame:
    districts = data.districts()
    if not districts:
        raise FileNotFoundError("m16_11 district pack incomplete; in Docker its 30 m PNG is mounted (LEWS_STATIC_DIR)")
    layer = SpatialLayer.from_tif(str(REPO / "packs" / "lsa2_8" / CLASSES_TIF))  # ValueError on a SHA256 mismatch
    return rule.high_cells(layer, districts, config()["grid_deg"])


def parse(js, points: list) -> dict:
    """{(lat, lon): (end of each hour, mm)}. One location gives an object, several give a list in the same order.
    Open-Meteo's precipitation at time T is the sum of the preceding hour, so T is the end of the hour."""
    js = js if isinstance(js, list) else [js]
    if len(js) != len(points):
        raise ValueError(f"Open-Meteo returned {len(js)} locations, asked for {len(points)}")
    out = {}
    for p, x in zip(points, js):
        h = x["hourly"]
        mm = pd.to_numeric(pd.Series(h["precipitation"], dtype=object), errors="coerce").to_numpy(dtype=float)
        out[p] = (pd.to_datetime(pd.Series(h["time"], dtype="int64"), unit="s", utc=True).pipe(pd.DatetimeIndex),
                  np.where(mm < 0, np.nan, mm))
    return out


def fetch(points: list, replay_date=None, timeout: float = 60) -> dict:
    q = {"latitude": ",".join(str(p[0]) for p in points), "longitude": ",".join(str(p[1]) for p in points),
         "hourly": "precipitation", "timezone": "GMT", "timeformat": "unixtime", "cell_selection": "nearest"}
    if replay_date is None:
        url, more = FORECAST_URL, {"past_days": 3, "forecast_days": 8}
    else:
        d = pd.Timestamp(replay_date)
        url, more = ARCHIVE_URL, {"start_date": str((d - pd.Timedelta(days=3)).date()),
                                  "end_date": str((d + pd.Timedelta(days=7)).date())}
    req = urllib.request.Request(f"{url}?{urllib.parse.urlencode({**q, **more})}",
                                 headers={"User-Agent": "lews-prototype (research)"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return parse(json.load(r), points)


def make(replay_date=None, wall=None, get=fetch) -> dict:
    """Fetch, assess, save; returns the bulletin. A failed fetch raises and leaves the old bulletin in place."""
    cfg, c = config(), cells()
    wall = pd.Timestamp(wall) if wall is not None else pd.Timestamp.now(tz="UTC")
    issued = pd.Timestamp(replay_date, tz="UTC") if replay_date is not None else wall.floor("h")
    points = sorted(set(zip(c["lat"], c["lon"])))
    rows = rule.assess(c, get(points, replay_date), issued, cfg)
    if all(x["r72_max_mm"] is None for x in rows):
        raise ValueError("no usable rain in the answer")
    kind = "now" if replay_date is None else "replay"
    b = {"kind": kind, "issued_utc": issued.isoformat(), "made_wall": wall.isoformat(),
         "until_utc": (issued + pd.Timedelta(hours=cfg["horizon_h"])).isoformat(), "r_mm": cfg["r_mm"],
         "rain_window_h": cfg["rain_window_h"], "grid_deg": cfg["grid_deg"], "n_cells": len(points),
         "rain_provenance": "WEATHER_MODEL", "rain_source": FORECAST_URL if kind == "now" else ARCHIVE_URL,
         "districts": rows}
    bulletin.save(kind, b)
    return b


def serve(log=print):
    while True:
        try:
            b = make()
            log(f"[area] bulletin {b['issued_utc']}: {[x['name'] for x in b['districts'] if x['alert']] or 'no district'}")
            time.sleep(config()["every_h"] * 3600)
        except Exception as e:  # noqa: BLE001  keep the old bulletin, try again later
            log(f"[area] error: {type(e).__name__}: {e}")
            time.sleep(RETRY_S)
