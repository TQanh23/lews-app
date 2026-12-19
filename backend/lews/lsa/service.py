"""The LSA service: the LSA v2 (lsa2_8) model and map behind FastAPI, with a demo map page.

GET  /health   200 {status OK, model status, sha256} or 503 {status MODEL_MISSING | MODEL_INVALID | PACK_*, error};
               the map endpoints keep working without the model
GET  /model    the model card (features, params, training domain, thresholds, checks, interpretation); 503 without it
POST /predict  {"rows": [{9 raw features}]} -> score, class (lsa2_8 province thresholds), outside-domain features
GET  /point    ?lon=&lat= (WGS84) or ?x=&y= (EPSG:32648) -> the lsa2_8 map pixel: score, class, outside-domain flag
POST /points   {"points": [{"lon", "lat"} | {"x", "y"}]} -> the same for many points
GET  /         demo page: the class map on a Leaflet map (vendored, no CDN), click -> /point
GET  /overlay.png, /overlay.json, /districts.geojson   warped class map, its WGS84 bounds, old district outlines
Run: python -m lews.lsa serve (uvicorn, port 8601). The service writes nothing.

Output type RELATIVE_SUSCEPTIBILITY_RANK, provenance HISTORICAL_EVENT: a ranking inside Yên Bái, not a hazard map,
not a probability of a landslide, not a warning. Experimental prototype, not field-validated.
"""
import math
import time
from pathlib import Path

import pandas as pd
from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from lews.lsa import model as mdl
from lews.lsa.maps import MapLayer, districts_geojson

VERSION = "lsa2_9"
MAX_ROWS = 5000
STATIC = Path(__file__).resolve().parent / "static"
COMMON = {"model": mdl.MODEL_ID, "output_type": "RELATIVE_SUSCEPTIBILITY_RANK", "provenance": "HISTORICAL_EVENT"}


class PredictIn(BaseModel):
    rows: list[dict[str, float | int | None]] = Field(min_length=1, max_length=MAX_ROWS)


class PointIn(BaseModel):
    lon: float | None = None
    lat: float | None = None
    x: float | None = None
    y: float | None = None


class PointsIn(BaseModel):
    points: list[PointIn] = Field(min_length=1, max_length=MAX_ROWS)


def _split(points):
    """Points must be all lon/lat or all x/y (one CRS per request)."""
    ll = [p.lon is not None and p.lat is not None and p.x is None and p.y is None for p in points]
    xy = [p.x is not None and p.y is not None and p.lon is None and p.lat is None for p in points]
    if all(ll):
        return {"lon": [p.lon for p in points], "lat": [p.lat for p in points]}
    if all(xy):
        return {"x": [p.x for p in points], "y": [p.y for p in points]}
    raise HTTPException(422, detail="each point needs lon and lat, or x and y (EPSG:32648); one kind per request")


def _finite(values, what):
    if not all(isinstance(v, (int, float)) and math.isfinite(v) for v in values):
        raise HTTPException(422, detail=f"{what} must be finite numbers")


def create_app(loader=None, map_loader=None) -> FastAPI:
    """loader: () -> model.Bundle (default model.load); map_loader: () -> MapLayer. A failing loader leaves the service
    up with /health 503 (as lews.ai); the map endpoints only need the map."""
    app = FastAPI(title="LEWS · LSA v2 (bản đồ nhạy cảm Yên Bái)", version=VERSION,
                  description="Prototype thử nghiệm. " + mdl.LIMIT)
    state = {"bundle": None, "status": "MODEL_MISSING", "error": None, "loaded_s": None}
    t = time.perf_counter()
    try:
        state["bundle"] = (loader or mdl.load)()
        state["status"], state["loaded_s"] = "OK", round(time.perf_counter() - t, 3)
    except mdl.ModelError as e:
        state["error"] = str(e)
        state["status"] = str(e).split(":", 1)[0] if ":" in str(e) else "MODEL_INVALID"
    layer = (map_loader or MapLayer)()
    app.state.lsa = state
    app.state.map = layer
    app.mount("/static", StaticFiles(directory=STATIC), name="static")

    def bundle():
        if state["bundle"] is None:
            raise HTTPException(503, detail={"status": state["status"], "error": state["error"]})
        return state["bundle"]

    @app.get("/health")
    def health():
        b = state["bundle"]
        body = {"version": VERSION, "map": {"crs": layer.crs, "sources": layer.sources}, **COMMON}
        if b is None:
            return JSONResponse({"status": state["status"], "error": state["error"], **body}, status_code=503)
        return {"status": "OK", "model_status": b.status, "model_sha256": b.model_sha256,
                "loaded_s": state["loaded_s"], **body}

    @app.get("/model")
    def model_card():
        return bundle().info()

    @app.post("/predict")
    def predict(body: PredictIn):
        b = bundle()
        want = set(b.raw_features)
        for i, r in enumerate(body.rows):
            if set(r) != want:
                raise HTTPException(422, detail={"row": i, "missing": sorted(want - set(r)),
                                                 "extra": sorted(set(r) - want)})
            _finite(list(r.values()), f"row {i}: every feature")
        rows = pd.DataFrame(body.rows, columns=b.raw_features)
        s = b.score(rows)
        codes = mdl.classify(s, b.card)
        out = mdl.outside_domain(rows, b.card)
        return {"score": [float(v) for v in s], "class_code": [int(c) for c in codes],
                "class": [mdl.CLASS_LABELS[int(c)] for c in codes],
                "outside_training_domain": [bool(o) for o in out], "outside_features": out,
                "thresholds": b.card["thresholds"], "model_status": b.status, "n": len(s), **COMMON}

    @app.get("/point")
    def point(lon: float | None = Query(None), lat: float | None = Query(None),
              x: float | None = Query(None), y: float | None = Query(None)):
        q = _split([PointIn(lon=lon, lat=lat, x=x, y=y)])
        _finite([v[0] for v in q.values()], "coordinates")
        return {**layer.lookup(**q)[0], **COMMON}

    @app.post("/points")
    def points(body: PointsIn):
        q = _split(body.points)
        for v in q.values():
            _finite(v, "coordinates")
        res = layer.lookup(**q)
        return {"points": res, "n": len(res), **COMMON}

    @app.get("/overlay.png")
    def overlay_png():
        return Response(layer.overlay_png(), media_type="image/png", headers={"Cache-Control": "max-age=3600"})

    @app.get("/overlay.json")
    def overlay_json():
        return {**layer.overlay_bounds(), "colors": {"High": "#E67E22", "Medium": "#F1C40F", "Low": "#2ECC71"},
                "note": "relative susceptibility inside the province (lsa2_8), not a hazard map"}

    @app.get("/districts.geojson")
    def districts():
        return Response(districts_geojson(), media_type="application/geo+json")

    @app.get("/", include_in_schema=False)
    def demo():
        return FileResponse(STATIC / "index.html", media_type="text/html")

    return app
