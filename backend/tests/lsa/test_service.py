"""HTTP API of the LSA service and its demo page (TestClient), plus one run over real HTTP (uvicorn)."""
import json
import socket
import threading
import time
import urllib.request

import numpy as np
import pytest
from fastapi.testclient import TestClient

from lews.lsa import model as mdl
from lews.lsa.service import MAX_ROWS, create_app

TRAM_TAU = (104.38, 21.47)  # inside the province (near the Trạm Tấu recorded positives)
HANOI = (105.85, 21.03)     # outside the raster


def raw(reference, n=3):
    cols = mdl.read_card()["raw_features_ordered"]
    return [{k: (int(v) if k == "landcover_2015" else float(v)) for k, v in r.items()}
            for r in reference[cols].head(n).to_dict(orient="records")]


def test_health_and_model_card(client):
    h = client.get("/health").json()
    assert h["status"] == "OK" and h["model_status"] in ("IDENTICAL_FILE", "FUNCTIONALLY_EQUAL")
    assert h["output_type"] == "RELATIVE_SUSCEPTIBILITY_RANK" and h["provenance"] == "HISTORICAL_EVENT"
    assert set(h["map"]["sources"]) == {"lsa2_8_classes_yenbai.tif", "lsa2_8_outside_domain_yenbai.tif",
                                        "lsa2_8_score_yenbai.tif"}
    c = client.get("/model").json()
    assert c["raw_features"] == mdl.read_card()["raw_features_ordered"] and len(c["feature_names_in_"]) == 15
    assert c["thresholds"]["top10"] == 0.6 and c["thresholds"]["top20"] == 0.47
    assert "không dùng cho cảnh báo" in c["limit"]


def test_missing_model_keeps_the_map_up(layer, tmp_path):
    c = TestClient(create_app(lambda: mdl.load(tmp_path / "nope.joblib"), lambda: layer))
    h = c.get("/health")
    assert h.status_code == 503 and h.json()["status"] == "MODEL_MISSING"
    assert c.get("/model").status_code == 503
    assert c.post("/predict", json={"rows": [{"elevation": 1}]}).status_code == 503
    assert c.get("/point", params={"lon": TRAM_TAU[0], "lat": TRAM_TAU[1]}).json()["status"] == "OK"


def test_predict_shape_and_flags(client, reference):
    rows = raw(reference)
    r = client.post("/predict", json={"rows": rows}).json()
    assert r["n"] == 3 and len(r["score"]) == len(r["class"]) == len(r["outside_features"]) == 3
    assert all(0 <= s <= 1 for s in r["score"]) and set(r["class"]) <= {"High", "Medium", "Low"}
    far = {**rows[0], "elevation": 5000.0, "landcover_2015": 20}
    o = client.post("/predict", json={"rows": [far]}).json()
    assert o["outside_training_domain"] == [True] and {"elevation", "landcover_2015"} <= set(o["outside_features"][0])


@pytest.mark.parametrize("bad", ["missing", "extra", "null", "too_many", "empty"])
def test_predict_rejects_bad_rows(client, reference, bad):
    row = raw(reference, 1)[0]
    body = {"missing": {"rows": [{k: v for k, v in row.items() if k != "slope"}]},
            "extra": {"rows": [{**row, "rain": 1.0}]},
            "null": {"rows": [{**row, "slope": None}]},
            "too_many": {"rows": [row] * (MAX_ROWS + 1)},
            "empty": {"rows": []}}[bad]
    assert client.post("/predict", json=body).status_code == 422


def test_point_statuses(client, layer):
    ok = client.get("/point", params={"lon": TRAM_TAU[0], "lat": TRAM_TAU[1]}).json()
    assert ok["status"] == "OK" and ok["class"] in ("High", "Medium", "Low") and 0 <= ok["score"] <= 1
    assert isinstance(ok["outside_training_domain"], bool) and ok["pixel"]["row"] >= 0
    out = client.get("/point", params={"lon": HANOI[0], "lat": HANOI[1]}).json()
    assert out["status"] == "OUTSIDE_MAP" and out["score"] is None and out["class"] == "UNKNOWN"
    corner = client.get("/point", params={"x": layer.spatial.transform.c + 15, "y": layer.spatial.transform.f - 15})
    assert corner.json()["status"] == "NO_DATA"  # top-left pixel of the grid lies outside the province


def test_point_xy_equals_lonlat_off_the_edges(client):
    a = client.get("/point", params={"lon": TRAM_TAU[0], "lat": TRAM_TAU[1]}).json()
    b = client.get("/point", params={"x": a["x"], "y": a["y"]}).json()
    assert a["pixel"] == b["pixel"] and a["score"] == b["score"]


@pytest.mark.parametrize("params", [{"lon": 104.4}, {"lon": 104.4, "lat": 21.5, "x": 1.0}, {}])
def test_point_rejects_bad_queries(client, params):
    assert client.get("/point", params=params).status_code == 422


def test_points_one_kind_per_request(client):
    body = {"points": [{"lon": TRAM_TAU[0], "lat": TRAM_TAU[1]}, {"x": 440000.0, "y": 2375000.0}]}
    assert client.post("/points", json=body).status_code == 422


def test_demo_page_and_overlay(client):
    page = client.get("/")
    assert page.status_code == 200 and "LSA v2" in page.text and "/static/leaflet.js" in page.text
    assert "không dùng cho cảnh báo" in page.text
    assert client.get("/static/leaflet.js").status_code == 200
    png = client.get("/overlay.png")
    assert png.status_code == 200 and png.content[:8] == b"\x89PNG\r\n\x1a\n"
    b = client.get("/overlay.json").json()
    assert 103.8 < b["west"] < b["east"] < 105.2 and 21.2 < b["south"] < b["north"] < 22.4
    d = json.loads(client.get("/districts.geojson").content)
    assert len(d["features"]) == 9


def test_overlay_pixels_follow_the_class_map(layer):
    """Warped overlay: every opaque pixel has the class colour of the map pixel at its centre."""
    import struct
    import zlib
    data = layer.overlay_png()
    b = layer.overlay_bounds()
    w, h = struct.unpack(">II", data[16:24])
    raw = zlib.decompress(data[data.index(b"IDAT") + 4: data.index(b"IEND") - 8])
    img = np.frombuffer(raw, np.uint8).reshape(h, 1 + 4 * w)[:, 1:].reshape(h, w, 4)
    rng = np.random.default_rng(17)
    i, j = rng.integers(0, h, 400), rng.integers(0, w, 400)
    lon = b["west"] + (j + 0.5) * b["pixel_deg"]
    lat = b["north"] - (i + 0.5) * b["pixel_deg"]
    codes = layer.spatial.lookup(lon, lat)["class_code"]
    from lews.lsa.maps import COLORS
    for k in range(400):
        px, c = img[i[k], j[k]], int(codes[k])
        if c in COLORS:
            assert tuple(px[:3]) == COLORS[c] and px[3] > 0
        else:
            assert px[3] == 0


def test_real_http_round_trip(bundle, layer):
    import uvicorn
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    server = uvicorn.Server(uvicorn.Config(create_app(lambda: bundle, lambda: layer), host="127.0.0.1", port=port,
                                           log_level="error"))
    th = threading.Thread(target=server.run, daemon=True)
    th.start()
    t = time.monotonic()
    while not server.started:
        assert time.monotonic() - t < 30, "server did not start"
        time.sleep(0.05)
    try:
        url = f"http://127.0.0.1:{port}"
        h = json.loads(urllib.request.urlopen(f"{url}/health", timeout=10).read())
        p = json.loads(urllib.request.urlopen(f"{url}/point?lon={TRAM_TAU[0]}&lat={TRAM_TAU[1]}", timeout=10).read())
        assert h["status"] == "OK" and p["status"] == "OK"
    finally:
        server.should_exit = True
        th.join(10)
