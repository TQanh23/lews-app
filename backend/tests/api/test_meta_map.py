"""m17_1 tests for static endpoints: /api/meta, /api/map, /api/map/districts, /api/map/base.png, /api/map/30m.png."""
from fastapi.testclient import TestClient
from lews.api.app import create_app
from lews.fusion.warning.sensor_level import SENSOR_LEVELS
from lews.packs import data


def client(url: str) -> TestClient:
    return TestClient(create_app(url))


def test_meta(empty):
    r = client(empty[0]).get("/api/meta")
    assert r.status_code == 200 and "max-age=86400" in r.headers["cache-control"]
    m = r.json()
    assert [lv["code"] for lv in m["levels"]] == list(data.levels())
    assert m["sensor_levels"] == SENSOR_LEVELS
    assert m["wsr"] == {"kappa": 1, "r_mm": 80}
    assert m["ai_tau"] == 0.02758531617629184
    assert m["notify"]["min_level"] == "WARNING"
    assert set(m["notify"]) == {"min_level", "cooldown_h", "notify_degraded", "max_messages_per_run"}


def test_map_info(empty):
    r = client(empty[0]).get("/api/map")
    assert r.status_code == 200 and "max-age=86400" in r.headers["cache-control"]
    m = r.json()
    b = data.map_bounds()
    assert m["bounds"] == b["bounds_folium"]
    assert m["class_colors"] == b["class_colors"]
    assert m["downscale_factor"] == b["downscale_factor"]
    assert m["base_png"] == "/api/map/base.png"
    assert m["hi"] is not None
    assert m["hi"]["url"] == "/api/map/30m.png"
    assert m["hi"]["bounds"] == data.map_30m_bounds()["bounds_folium"]
    assert m["hi"]["zoom_min"] == 11


def test_map_pngs(empty):
    c = client(empty[0])
    cases = [
        ("/api/map/base.png", data.map_png()),
        ("/api/map/30m.png", data.static_file(data.map_30m_bounds()["file"])),
    ]
    for path, file_path in cases:
        r = c.get(path)
        assert r.status_code == 200
        assert r.headers["content-type"] == "image/png"
        assert r.content == file_path.read_bytes()
        assert r.headers["etag"] == f'"{data.sha256(file_path)}"'
        assert "max-age=86400" in r.headers["cache-control"]


def test_map_districts(empty):
    r = client(empty[0]).get("/api/map/districts")
    assert r.status_code == 200 and "max-age=86400" in r.headers["cache-control"]
    d = r.json()
    assert d["type"] == "FeatureCollection"
    assert len(d["features"]) == 9


def test_missing_30m_pack(empty, tmp_path, monkeypatch):
    monkeypatch.setenv("M16_11_DATA_DIR", str(tmp_path))
    c = client(empty[0])
    m = c.get("/api/map")
    assert m.status_code == 200 and m.json()["hi"] is None
    assert c.get("/api/map/30m.png").status_code == 404
    d = c.get("/api/map/districts")
    assert d.status_code == 200 and d.json() == {"type": "FeatureCollection", "features": []}
