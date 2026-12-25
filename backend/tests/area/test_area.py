"""m17_5 S3-S5: the area alert of the week. Made-up rain and a stand-in for Open-Meteo; no network."""
import json
import urllib.request
from io import BytesIO
from urllib.parse import parse_qs, urlparse

import numpy as np
import pandas as pd
import pytest
import yaml
from fastapi.testclient import TestClient
from lews.api.app import create_app
from lews.area import bulletin, feed, rule
from lews.packs import data

T0 = pd.Timestamp("2026-08-01T05:00Z")
CFG = bulletin.config()
HOURS = pd.date_range("2026-07-29", periods=11 * 24, freq="h", tz="UTC")


def rain(at=None, mm=0.0, base=0.0):
    x = pd.Series(base, index=HOURS)
    if at is not None:
        x[pd.Timestamp(at)] = mm
    return HOURS, x.to_numpy()


def window(series, cfg=CFG):
    return rule.heaviest_window(*series, T0, cfg)


def test_threshold_is_the_one_of_wsr():
    w = yaml.safe_load((bulletin.REPO / "config" / "warning_config.yaml").read_text(encoding="utf-8"))["temporal_detectors"]["WSR"]
    assert (CFG["r_mm"], CFG["rain_window_h"]) == (w["r_mm"], w["rain_window_h"])


@pytest.mark.parametrize(("mm", "over"), [(79.9, False), (80.0, True)])
def test_threshold(mm, over):
    r = window(rain("2026-08-04T10:00Z", mm))
    assert (r["over"], r["r72_max_mm"]) == (over, mm)
    assert r["first_over_utc"] == (pd.Timestamp("2026-08-04T10:00Z") if over else None)


def test_sum_of_tenths_reaches_the_threshold():
    s = pd.Series(0.0, index=HOURS)
    s["2026-08-03T00:00Z":"2026-08-05T23:00Z"] = 80 / 72
    assert window((HOURS, s.to_numpy()))["over"] is True


def test_rain_already_fallen_counts_until_its_window_has_passed():
    assert window(rain(T0 - pd.Timedelta(hours=70), 90))["over"] is True  # still inside the window that ends in 1 h
    assert window(rain(T0 - pd.Timedelta(hours=71), 90))["over"] is False  # the last window with it ended at T0


def test_rain_after_the_week_does_not_count():
    end = T0 + pd.Timedelta(hours=168)
    assert window(rain(end, 90))["over"] is True
    assert window(rain(end + pd.Timedelta(hours=1), 90))["over"] is False


def test_missing_rain_is_never_no():
    t, x = rain()
    x = x.copy()
    x[100] = np.nan
    assert window((t, x)) == {"over": None, "r72_max_mm": 0.0, "first_over_utc": None}
    t, x = rain("2026-08-04T10:00Z", 90)
    x = x.copy()
    x[-30] = np.nan
    assert window((t, x))["over"] is True  # one full window over the threshold is enough
    assert window((t[:50], x[:50]))["over"] is None
    assert rule.heaviest_window(pd.DatetimeIndex([], tz="UTC"), [], T0, CFG)["r72_max_mm"] is None


def test_districts():
    c = pd.DataFrame({"lat": [1.0, 1.0, 2.0, 3.0], "lon": 5.0, "district": ["A", "B", "B", "C"], "high_km2": [1.0, 2.0, 4.0, 9.0]})
    out = rule.assess(c, {(1.0, 5.0): rain("2026-08-04T10:00Z", 90), (2.0, 5.0): rain(base=0.1)}, T0, CFG)
    got = {x["name"]: (x["alert"], x["alert_km2"], x["high_km2"]) for x in out}
    assert got == {"B": (True, 2.0, 6.0), "A": (True, 1.0, 1.0), "C": (None, 0.0, 9.0)}  # C: no rain for its cell
    assert [x["name"] for x in out] == ["B", "A", "C"]


def test_high_area_equals_lsa2_8():
    """S4: the cells of each former district add up to its share of class High in lsa2_8 (m16_11 properties)."""
    got = feed.cells().groupby("district")["high_km2"].sum()
    for f in data.districts():
        p = f["properties"]
        if p["valid_area_km2"] > 100:
            assert got[p["name_vn"]] == pytest.approx(p["share_top10"] * p["valid_area_km2"], rel=0.01)
    assert set(got.index) == {f["properties"]["name_vn"] for f in data.districts()}


def test_no_district_pack_is_an_error(monkeypatch):
    """In Docker without the 30 m PNG the pack reader gives no district; that must not become an empty bulletin."""
    monkeypatch.setattr(data, "districts", lambda: [])
    with pytest.raises(FileNotFoundError, match="LEWS_STATIC_DIR"):
        feed.cells.__wrapped__()


# ------------------------------------------------------------------ Open-Meteo stand-in and the API
class OpenMeteo:
    def __init__(self):
        self.mm, self.urls, self.down = 0.0, [], False

    def __call__(self, req, timeout=None):
        if self.down:
            raise OSError("no network")
        self.urls.append(req.full_url)
        q = parse_qs(urlparse(req.full_url).query)
        a = pd.Timestamp(q["start_date"][0], tz="UTC") if "start_date" in q else pd.Timestamp.now(tz="UTC").normalize() - pd.Timedelta(days=3)
        t = pd.date_range(a, periods=11 * 24, freq="h")
        one = {"hourly": {"time": [int(x.timestamp()) for x in t], "precipitation": [self.mm] * len(t)}}
        return BytesIO(json.dumps([one] * len(q["latitude"][0].split(","))).encode())


@pytest.fixture
def meteo(monkeypatch, tmp_path):
    m = OpenMeteo()
    monkeypatch.setattr(urllib.request, "urlopen", m)
    monkeypatch.setenv(bulletin.ENV_DIR, str(tmp_path / "area"))
    return m


@pytest.fixture
def api(tmp_path):
    return TestClient(create_app(f"sqlite:///{(tmp_path / 'none.sqlite').as_posix()}"))


def test_no_bulletin_yet(meteo, api):
    assert api.get("/api/area").json() == {"now": None, "replay": None}  # and no database is needed


def test_dry_then_wet_then_offline(meteo, api):
    feed.make()
    b = api.get("/api/area").json()["now"]
    assert [x["alert"] for x in b["districts"]] == [False] * 9 and not b["stale"]
    meteo.mm = 2.0  # 144 mm in 72 h everywhere
    feed.make()
    b = api.get("/api/area").json()["now"]
    assert all(x["alert"] and x["alert_km2"] == pytest.approx(x["high_km2"]) and x["r72_max_mm"] == 144 for x in b["districts"])
    assert b["districts"][0]["name"] == "Mù Cang Chải"  # the largest area first
    meteo.down = True
    with pytest.raises(OSError, match="no network"):
        feed.make()
    assert api.get("/api/area").json()["now"] == b  # S5: the old bulletin stays


def test_old_bulletin_is_marked(meteo, api):
    feed.make(wall=pd.Timestamp.now(tz="UTC") - pd.Timedelta(hours=13))
    assert api.get("/api/area").json()["now"]["stale"] is True


def test_replay_reads_the_archive_and_leaves_now_alone(meteo, api):
    meteo.mm = 2.0
    b = feed.make("2024-09-07")
    assert (b["kind"], b["issued_utc"], b["until_utc"]) == ("replay", "2024-09-07T00:00:00+00:00", "2024-09-14T00:00:00+00:00")
    q = parse_qs(urlparse(meteo.urls[0]).query)
    assert meteo.urls[0].startswith(feed.ARCHIVE_URL) and (q["start_date"], q["end_date"]) == (["2024-09-04"], ["2024-09-14"])
    r = api.get("/api/area").json()
    assert r["now"] is None and r["replay"]["stale"] is False and all(x["alert"] for x in r["replay"]["districts"])


def test_answer_without_rain_is_refused(meteo, api):
    meteo.mm = None
    with pytest.raises(ValueError, match="no usable rain"):
        feed.make()
    assert api.get("/api/area").json()["now"] is None


def test_wrong_number_of_locations():
    with pytest.raises(ValueError, match="1 locations, asked for 2"):
        feed.parse({"hourly": {"time": [], "precipitation": []}}, [(1, 2), (3, 4)])
