"""System tests on recorded data: the service, called over its HTTP API, reproduces the published LSA v2 numbers.

Reference points (lsa2_9 pack): the 2,122 Trạm Tấu test rows of 2017-10-10 (1,258 landslide / 864 non-landslide
points) and the 1,170 Mù Cang Chải landslide points of 2017-08-02, labelled HISTORICAL_EVENT, never used to fit the
model. These are reproduction checks of lsa2_7 / lsa2_8 numbers, not new metrics."""
import time

import numpy as np
import pytest
from sklearn.metrics import roc_auc_score

from lews.lsa import model as mdl


@pytest.fixture(scope="module")
def card():
    return mdl.read_card()


def rows_of(df, card):
    cols = card["raw_features_ordered"]
    return [{k: (int(v) if k == "landcover_2015" else float(v)) for k, v in r.items()}
            for r in df[cols].to_dict(orient="records")]


def test_predict_reproduces_the_lsa2_7_tram_tau_auc(client, reference, card):
    tt = reference[reference["set"] == "TT"]
    assert len(tt) == 2122 and int(tt["label"].sum()) == 1258
    t = time.perf_counter()
    r = client.post("/predict", json={"rows": rows_of(tt, card)})
    dt = time.perf_counter() - t
    assert r.status_code == 200
    auc = roc_auc_score(tt["label"], r.json()["score"])
    assert auc == card["expected"]["G2_roc_auc_tt"] == 0.7982021543602426
    assert dt < 10, f"/predict of 2,122 rows took {dt:.2f} s"


def test_points_reproduce_the_lsa2_8_capture(client, reference, card):
    """Class of the map pixel at every recorded positive (by stored x, y, as lsa2_8 indexed them): the share in the
    top 10% and top 20% classes equals lsa2_8_capture.csv exactly."""
    want = {(r["set"], r["top_q"]): r for r in card["expected"]["G3_capture"]}
    for key in ("TT", "MCC"):
        pos = reference[(reference["set"] == key) & (reference["label"] == 1)]
        body = {"points": [{"x": float(x), "y": float(y)} for x, y in zip(pos["x"], pos["y"])]}
        res = client.post("/points", json=body).json()["points"]
        codes = np.array([p["class_code"] for p in res])
        assert len(codes) == want[(key, 0.1)]["n"]
        assert np.isin(codes, (1,)).mean() == want[(key, 0.1)]["capture"]
        assert np.isin(codes, (1, 2)).mean() == want[(key, 0.2)]["capture"]


def test_lonlat_lookup_matches_lsa2_9_d1(client, reference, card):
    """By lon/lat only points on a pixel edge may land in the neighbouring pixel (lsa2_9 D1): same count and same
    captures as recorded in the model card."""
    note = card["lonlat_lookup_note"]
    t = time.perf_counter()
    res = client.post("/points", json={"points": [{"lon": float(a), "lat": float(b)}
                                                  for a, b in zip(reference["lon"], reference["lat"])]})
    dt = time.perf_counter() - t
    by_ll = np.array([p["class_code"] for p in res.json()["points"]])
    by_xy = np.array([p["class_code"] for p in client.post("/points", json={"points": [
        {"x": float(a), "y": float(b)} for a, b in zip(reference["x"], reference["y"])]}).json()["points"]])
    assert int((by_ll != by_xy).sum()) == note["n_other_pixel_class_by_lonlat"]
    for key in ("TT", "MCC"):
        m = ((reference["set"] == key) & (reference["label"] == 1)).to_numpy()
        assert np.isin(by_ll[m], (1,)).mean() == note[f"capture_lonlat_{key}"]["top10"]
        assert np.isin(by_ll[m], (1, 2)).mean() == note[f"capture_lonlat_{key}"]["top20"]
    assert dt < 10, f"/points of {len(reference)} points took {dt:.2f} s"


def test_map_and_model_paths_agree_on_most_points(client, reference, card):
    """/point reads the map (pixel features), /predict the model on the point's own features: same class (top 10 /
    10-20 / rest) on at least 80% of the points of each set (lsa2_9 descriptive: 82-90%). A guard against a wrong
    raster, threshold or encoding, not an accuracy figure."""
    for key in ("TT", "MCC"):
        sub = reference[reference["set"] == key]
        pred = np.array(client.post("/predict", json={"rows": rows_of(sub, card)}).json()["class_code"])
        pts = client.post("/points", json={"points": [{"x": float(a), "y": float(b)}
                                                      for a, b in zip(sub["x"], sub["y"])]}).json()["points"]
        ok = np.array([p["status"] == "OK" for p in pts])
        mapc = np.array([p["class_code"] for p in pts])
        assert ok.mean() > 0.99
        assert (pred[ok] == mapc[ok]).mean() >= 0.80
