"""Rule of the area alert (m17_5 plan section 2). Pure functions; no file, no network."""
import numpy as np
import pandas as pd

PIXEL_KM2 = 0.0009  # 30 m pixel


def high_cells(layer, districts: list, grid_deg: float) -> pd.DataFrame:
    """km2 of lsa2_8 class High per grid cell and former district: lat, lon (cell centre), district, high_km2.
    layer: fusion SpatialLayer; districts: GeoJSON features with name_vn (m16_11, simplified boundaries)."""
    from rasterio.features import rasterize
    from rasterio.warp import transform_geom
    shapes = [(transform_geom("EPSG:4326", layer.crs, f["geometry"]), i + 1) for i, f in enumerate(districts)]
    number = rasterize(shapes, out_shape=layer.classes.shape, transform=layer.transform, fill=0, dtype="uint8")
    row, col = np.nonzero((layer.classes == 1) & (number > 0))
    _, _, lon, lat = layer.pixel_center(row, col)
    d = pd.DataFrame({"i": np.floor(lat / grid_deg).astype(int), "j": np.floor(lon / grid_deg).astype(int),
                      "k": number[row, col]})
    g = d.groupby(["i", "j", "k"]).size().rename("n").reset_index()
    return pd.DataFrame({"lat": ((g["i"] + 0.5) * grid_deg).round(4), "lon": ((g["j"] + 0.5) * grid_deg).round(4),
                         "district": [districts[k - 1]["properties"]["name_vn"] for k in g["k"]],
                         "high_km2": g["n"] * PIXEL_KM2})


def heaviest_window(t_end: pd.DatetimeIndex, mm: np.ndarray, issued, cfg: dict) -> dict:
    """One cell. t_end: end of each hour, consecutive; mm: rain of that hour (NaN = unknown). Among the rain_window_h
    windows that end in (issued, issued + horizon_h]: over (True / False / None = cannot tell), the largest complete
    sum, and the end of the first window that reaches r_mm."""
    w = int(cfg["rain_window_h"])
    s = pd.Series(np.asarray(mm, dtype=float), index=t_end)
    s = s.reindex(pd.date_range(issued - pd.Timedelta(hours=w - 1), issued + pd.Timedelta(hours=cfg["horizon_h"]),
                                freq="h"))  # missing hours -> NaN
    total = s.rolling(w, min_periods=w).sum().iloc[w:].round(3)
    hit = total[total >= cfg["r_mm"]]
    over = True if len(hit) else (None if total.isna().any() else False)
    return {"over": over, "r72_max_mm": float(total.max()) if total.notna().any() else None,
            "first_over_utc": hit.index[0] if len(hit) else None}


def assess(cells: pd.DataFrame, rain: dict, issued, cfg: dict) -> list:
    """One row per district, the largest alerted area first. rain: {(lat, lon): (t_end, mm)}; a cell without rain
    cannot be told. issued: UTC, on the hour."""
    nothing = (pd.DatetimeIndex([], tz="UTC"), [])
    res = {p: heaviest_window(*rain.get(p, nothing), issued, cfg) for p in set(zip(cells["lat"], cells["lon"]))}
    out = []
    for name, g in cells.groupby("district"):
        r = [res[p] for p in zip(g["lat"], g["lon"])]
        over = [x["over"] for x in r]
        maxima = [x["r72_max_mm"] for x in r if x["r72_max_mm"] is not None]
        first = [x["first_over_utc"] for x in r if x["first_over_utc"] is not None]
        out.append({"name": name, "alert": True if True in over else (None if None in over else False),
                    "high_km2": float(g["high_km2"].sum()),
                    "alert_km2": float(sum(a for a, o in zip(g["high_km2"], over) if o is True)),
                    "r72_max_mm": max(maxima) if maxima else None,
                    "first_over_utc": min(first).isoformat() if first else None})
    return sorted(out, key=lambda x: (-x["alert_km2"], -x["high_km2"]))
