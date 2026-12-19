"""The lsa2_8 Yên Bái map for the LSA service: score, class and outside-training-domain rasters, point lookups and the
overlay image of the demo page.

The class and outside-domain rasters are read through lews.fusion.spatial_temporal.spatial_lookup.SpatialLayer (the
same lookup the fusion uses); the score raster (float32, NaN on masked pixels) is checked against the same
lsa2_8_artifact_manifest.csv and must sit on the same grid. Points come as WGS84 lon/lat or as x, y in the raster CRS
(EPSG:32648); lsa2_8 indexed its positives by stored x, y, and a point stored on a pixel edge can fall in the
neighbouring pixel when it comes back from lon/lat (lsa2_9 D1: 14 of 3,292 reference points).
"""
import hashlib
import json
import struct
import zlib
from pathlib import Path

import numpy as np

from lews.fusion.spatial_temporal.spatial_lookup import SpatialLayer, check_sha256

REPO = Path(__file__).resolve().parents[2]
PACK = REPO / "packs" / "lsa2_8"
SCORE_TIF = "lsa2_8_score_yenbai.tif"
CLASSES_TIF = "lsa2_8_classes_yenbai.tif"
MANIFEST = "lsa2_8_artifact_manifest.csv"
# colours and alpha of the operator app map (m16_11_map_30m_bounds.json): High, Medium, Low; outside domain fainter
COLORS = {1: (0xE6, 0x7E, 0x22), 2: (0xF1, 0xC4, 0x0F), 3: (0x2E, 0xCC, 0x71)}
ALPHA_IN, ALPHA_OUT = 200, 90
DISTRICTS = REPO / "packs" / "m16_11" / "m16_11_districts.geojson"  # GAUL 2015 old districts (lsa2_8), for orientation


def districts_geojson(path=None) -> bytes:
    """The m16_11 district outlines, after the SHA256 check against m16_11_mirror_manifest.json."""
    p = Path(path or DISTRICTS)
    want = json.loads((p.parent / "m16_11_mirror_manifest.json").read_text(encoding="utf-8"))["files"][p.name]["sha256"]
    data = p.read_bytes()
    if hashlib.sha256(data).hexdigest() != want:
        raise ValueError(f"SHA256 mismatch for {p}")
    return data


class MapLayer:
    def __init__(self, pack=None):
        import rasterio
        folder = Path(pack or PACK)
        manifest = folder / MANIFEST
        self.spatial = SpatialLayer.from_tif(str(folder / CLASSES_TIF), manifest_path=str(manifest))
        score_path = folder / SCORE_TIF
        self.sources = {**{Path(k).name: v for k, v in self.spatial.sources.items()},
                        SCORE_TIF: check_sha256(str(score_path), str(manifest))}
        with rasterio.open(score_path) as r:
            if r.transform != self.spatial.transform or r.shape != self.spatial.classes.shape or r.crs != self.spatial.crs:
                raise ValueError("score raster is not on the class raster grid")
            self.score = r.read(1)
        self.crs = self.spatial.crs.to_string()
        self._png = None

    def bounds_wgs84(self) -> dict:
        h, w = self.score.shape
        t = self.spatial.transform
        xs = np.array([t.c, t.c + w * t.a])
        ys = np.array([t.f + h * t.e, t.f])
        gx, gy = np.meshgrid(np.linspace(xs[0], xs[1], 9), np.linspace(ys[0], ys[1], 9))
        lon, lat = self.spatial._to_wgs.transform(gx.ravel(), gy.ravel())
        return {"west": float(np.min(lon)), "east": float(np.max(lon)), "south": float(np.min(lat)),
                "north": float(np.max(lat))}

    def lookup(self, lon=None, lat=None, x=None, y=None) -> list:
        """One dict per point: status OK | NO_DATA (masked pixel or outside the province) | OUTSIDE_MAP."""
        if x is not None:
            xx, yy = np.atleast_1d(np.asarray(x, float)), np.atleast_1d(np.asarray(y, float))
            lon, lat = self.spatial._to_wgs.transform(xx, yy)
            res = self.spatial.lookup_xy(xx, yy)
        else:
            lon, lat = np.atleast_1d(np.asarray(lon, float)), np.atleast_1d(np.asarray(lat, float))
            xx, yy = self.spatial._to_crs.transform(lon, lat)
            res = self.spatial.lookup(lon, lat)
        out = []
        for i in range(len(res["row"])):
            r, c, inside = int(res["row"][i]), int(res["col"][i]), bool(res["inside_raster"][i])
            code = int(res["class_code"][i])
            d = {"lon": float(np.atleast_1d(lon)[i]), "lat": float(np.atleast_1d(lat)[i]), "x": float(xx[i]),
                 "y": float(yy[i]), "crs": self.crs, "status": "OUTSIDE_MAP", "class_code": 0, "class": "UNKNOWN",
                 "score": None, "outside_training_domain": None, "pixel": None}
            if inside:
                px, py, plon, plat = self.spatial.pixel_center(r, c)
                d["pixel"] = {"row": r, "col": c, "x": float(px), "y": float(py), "lon": float(plon),
                              "lat": float(plat)}
                s = round(float(self.score[r, c]), 6)  # float32 raster; 6 decimals
                if code in (1, 2, 3) and np.isfinite(s):
                    d.update(status="OK", class_code=code, **{"class": str(res["class"][i])}, score=s,
                             outside_training_domain=bool(res["outside_training_domain"][i]))
                else:
                    d["status"] = "NO_DATA"
            out.append(d)
        return out

    def overlay_png(self, step: int = 3) -> bytes:
        """RGBA PNG of the class map warped to a WGS84 lon/lat grid (nearest pixel, every `step` source pixels), for
        a Leaflet image overlay on bounds_wgs84(). Transparent where the map has no class. Built once, then cached."""
        if self._png is None:
            b = self.bounds_wgs84()
            deg = abs(self.spatial.transform.a) * step / 111_320.0
            w = int(np.ceil((b["east"] - b["west"]) / deg))
            h = int(np.ceil((b["north"] - b["south"]) / deg))
            lon = b["west"] + (np.arange(w) + 0.5) * deg
            lat = b["north"] - (np.arange(h) + 0.5) * deg
            glon, glat = np.meshgrid(lon, lat)
            res = self.spatial.lookup(glon.ravel(), glat.ravel())
            code = res["class_code"].reshape(h, w)
            outside = np.array([bool(v) for v in res["outside_training_domain"]]).reshape(h, w)
            rgba = np.zeros((h, w, 4), dtype=np.uint8)
            for k, col in COLORS.items():
                m = code == k
                rgba[m, :3] = col
                rgba[m, 3] = np.where(outside[m], ALPHA_OUT, ALPHA_IN)
            self._png = (png_rgba(rgba), {**b, "south": float(b["north"] - h * deg), "east": float(b["west"] + w * deg),
                                         "width_px": w, "height_px": h, "pixel_deg": deg})
        return self._png[0]

    def overlay_bounds(self) -> dict:
        self.overlay_png()
        return self._png[1]


def png_rgba(rgba: np.ndarray) -> bytes:
    """Minimal PNG encoder (8-bit RGBA, filter 0), so the service needs no imaging library."""
    h, w, _ = rgba.shape
    raw = b"".join(b"\x00" + rgba[i].tobytes() for i in range(h))

    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(raw, 6)) + chunk(b"IEND", b""))
