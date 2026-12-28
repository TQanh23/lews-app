"""Reservoir chain of one simulated node, shared by the Mô phỏng page and the live loop (m16_15 R2,
artifacts/decisions/m16_15_plan.md section 2).

Moved unchanged from src/dashboard/sim_runner.py (m16_6), which re-exports every name, so the page, the tests and the
gate scripts keep calling sim_runner.*. process() is the one copy of the steps that sim_runner.run_simulation (batch)
and lews.live.core.process (live prefix) both ran: run_pipeline (QC, health) -> node_temporal_states (W1, W3, WSR) ->
node_frame -> sensor_level (m17_5; fuse() before it). Pure functions over the config files and the lsa2_8 rasters;
no database, no Streamlit.
Simulated data (SIMULATED_SENSOR); the levels are display states of a prototype, not warnings. No operational claim.
"""
import dataclasses
import functools
from pathlib import Path

import numpy as np
import pandas as pd
import yaml

from lews.fusion.warning.node_state import node_temporal_states
from lews.fusion.warning.sensor_level import sensor_level
from lews.iot.ingestion.contract_v2 import load_contract
from lews.iot.pipeline import run_pipeline
from lews.iot.quality import thresholds as thresholds_mod
from lews.iot.simulator import rain as rain_mod
from lews.iot.simulator.export import TRANSMISSION
from lews.iot.simulator.node import NodeConfig
from lews.iot.simulator.params import PROV_SIM, load_simulator_config
from lews.temporal.warning import detectors as det

REPO = Path(__file__).resolve().parents[2]
SITE = "YenBai_001"  # the only CALIBRATED branch-C site with a GPM file (m13_1 scenarios.yaml)
QC = {"PLACEHOLDER_UNCALIBRATED": None, "CALIBRATED_THIRD_PARTY_M12_30": thresholds_mod.CALIBRATED_THIRD_PARTY_M12_30}
RULES = ("wsr", "w1", "ai")
BPH = 6  # 10-min bins per hour
AI, AI_FALLBACK, NO_AI = "AI", "WSR_FALLBACK", "WSR"  # forecast_source of a bin (m17_7)
SPATIAL = ("High", "Medium", "Low")
ALLOWED_QUARANTINE = {"DUPLICATE", "TIMESTAMP_COLLISION"}  # m15_1 ALLOWED_QUARANTINE
FAULT_SEED = 66000  # plan section 1: extra packet loss rng(66000 + node seed)
LOSS_MAX = 0.30
DAYS = (7, 60)
STUCK_SENSORS = ("soil_moisture_20cm", "soil_moisture_40cm", "soil_moisture_60cm", "rotation_x")
FAULT_FIELDS = {"soil_moisture_20cm": ("X", 0), "soil_moisture_40cm": ("X", 1), "soil_moisture_60cm": ("X", 2),
                "rotation_x": ("tilt", None)}
PROV_MODEL, PROV_RS = "SIMULATED", "HISTORICAL_REMOTE_SENSING"
LSA = REPO / "packs" / "lsa2_8"
CLASSES_TIF, OUTSIDE_TIF = LSA / "lsa2_8_classes_yenbai.tif", LSA / "lsa2_8_outside_domain_yenbai.tif"
LSA_MANIFEST = LSA / "lsa2_8_artifact_manifest.csv"
SENSOR_COLS = ("soil_moisture_20cm", "soil_moisture_40cm", "soil_moisture_60cm", "rotation_x", "temperature",
               "humidity", "rain_raw")
DEFAULTS = {"rain": "gpm", "start_date": "2017-06-15", "i": 24, "seed_base": 9950, "n_days": 60,
            "qc": "PLACEHOLDER_UNCALIBRATED", "rule": "wsr", "spatial": "Medium", "lon": None, "lat": None,
            "loss_extra": 0.0, "stuck": None, "node_id": None}


# ----------------------------------------------------------------------------- inputs
@functools.lru_cache(maxsize=1)
def wsr_params() -> dict:
    w = yaml.safe_load((REPO / "config" / "warning_config.yaml").read_text(encoding="utf-8"))["temporal_detectors"]["WSR"]
    return {"kappa": w["kappa"], "r_mm": w["r_mm"], "rain_provenance": w["rain_provenance"]}


def detector_thresholds() -> dict:
    """W1 rho and W3 tau of the site (config/simulator_v1.yaml thresholds.per_site, m12_14)."""
    return load_simulator_config()["thresholds"]["per_site"][SITE]


def gpm_range() -> tuple:
    g = rain_mod.load_gpm(SITE)
    return g.index.min(), g.index.max()


@functools.lru_cache(maxsize=1)
def spatial_layer():
    from lews.fusion.spatial_temporal.spatial_lookup import SpatialLayer
    return SpatialLayer.from_tif(str(CLASSES_TIF), str(OUTSIDE_TIF), str(LSA_MANIFEST))  # ValueError on SHA256 mismatch


def check_params(p: dict) -> dict:
    """Defaults filled in and every bound of plan section 1 checked; ValueError outside them."""
    p = {**DEFAULTS, **(p or {})}
    if p["rain"] not in ("markov", "gpm"):
        raise ValueError(f"rain {p['rain']!r} not in ('markov', 'gpm')")
    if not (0 <= int(p["i"]) <= 47):
        raise ValueError(f"node index i {p['i']} outside 0-47")
    if not (DAYS[0] <= int(p["n_days"]) <= DAYS[1]):
        raise ValueError(f"n_days {p['n_days']} outside {DAYS}")
    if p["qc"] not in QC:
        raise ValueError(f"qc {p['qc']!r} not in {list(QC)}")
    if p["rule"] not in RULES:
        raise ValueError(f"rule {p['rule']!r} not in {RULES}")
    if p["rule"] == "ai" and p.get("source") != "hyd_ai":  # m17_7: the reservoir nodes are outside R7's training domain
        raise ValueError("rule 'ai' needs source 'hyd_ai'")
    if not (0.0 <= float(p["loss_extra"]) <= LOSS_MAX):
        raise ValueError(f"loss_extra {p['loss_extra']} outside [0, {LOSS_MAX}]")
    if p["lon"] is None and p["spatial"] not in SPATIAL:
        raise ValueError(f"spatial {p['spatial']!r} not in {SPATIAL}")
    if p["rain"] == "gpm":
        lo, hi = gpm_range()
        s = pd.Timestamp(p["start_date"])
        if s < lo or s + pd.Timedelta(days=int(p["n_days"]) - 1) > hi:
            raise ValueError(f"GPM {SITE} window {s.date()} + {p['n_days']} d outside {lo.date()}..{hi.date()}")
    st = p["stuck"]
    if st:
        if st["sensor"] not in STUCK_SENSORS:
            raise ValueError(f"stuck sensor {st['sensor']!r} not in {STUCK_SENSORS}")
        if int(st["start_bin"]) < 0 or int(st["n_bins"]) < 1:
            raise ValueError("stuck segment needs start_bin >= 0 and n_bins >= 1")
    return p


# ----------------------------------------------------------------------------- reservoir mode (plan section 1)
def node_config(p: dict) -> NodeConfig:
    gpm = p["rain"] == "gpm"
    return NodeConfig(i=int(p["i"]), seed_base=int(p["seed_base"]), branch="C", site=SITE,
                      start_date=str(pd.Timestamp(p["start_date"]).date()) if gpm else None, n_days=int(p["n_days"]),
                      node_id=p["node_id"])


def inject_faults(node, loss_extra: float = 0.0, stuck: dict = None):
    """Faults on the measured series after the simulator (plan section 1). Extra packet loss: bins with
    rng(66000 + seed).random() < loss_extra become lost (every channel NaN). Stuck segment: the channel holds the value
    of the first received bin of the segment over its received bins. Off (0, None): the same node object, unchanged."""
    if not loss_extra and not stuck:
        return node, {"n_extra_lost": 0, "stuck_bins": 0}
    lost = node.lost.copy()
    arr = {f: getattr(node, f).copy() for f in ("X", "tilt", "raindrop", "temp", "rh")}
    info = {"n_extra_lost": 0, "stuck_bins": 0}
    if loss_extra:
        u = np.random.default_rng(FAULT_SEED + node.seed).random(len(lost))
        extra = (u < loss_extra) & ~lost
        lost |= extra
        info["n_extra_lost"] = int(extra.sum())
    if stuck:
        f, col = FAULT_FIELDS[stuck["sensor"]]
        a, b = int(stuck["start_bin"]), min(int(stuck["start_bin"]) + int(stuck["n_bins"]), len(lost))
        seg = np.flatnonzero(~lost[a:b]) + a
        if len(seg):
            v = arr[f][seg[0]] if col is None else arr[f][seg[0], col]
            if col is None:
                arr[f][seg] = v
            else:
                arr[f][seg, col] = v
        info["stuck_bins"] = int(len(seg))
    arr["X"][lost] = np.nan
    for f in ("tilt", "raindrop", "temp", "rh"):
        arr[f][lost] = np.nan
    return dataclasses.replace(node, lost=lost, **arr), info


def node_frame(states: pd.DataFrame, qc: pd.DataFrame, node_id: str, rain: np.ndarray, rain_prov: str) -> pd.DataFrame:
    """The node columns charts.node_figure draws (m16_1 extras: 20 / 40 cm channels, x~60, M(t), 10-min rain)."""
    out = states.copy()
    index = pd.DatetimeIndex(states["timestamp"])
    g = qc[(qc["node_id"] == node_id) & qc["sensor"].isin(["soil_moisture_20cm", "soil_moisture_40cm"])]
    for tag in ("20", "40"):
        w = g[g["sensor"] == f"soil_moisture_{tag}cm"].set_index("timestamp").reindex(index)
        out[f"value_{tag}"] = w["value"].to_numpy(dtype=float)
        out[f"quality_flag_{tag}"] = w["quality_flag"].astype(object).where(w["quality_flag"].notna(), "MISSING").to_numpy()
        out[f"health_{tag}"] = w["health_state"].astype(object).where(w["health_state"].notna(), "MISSING").to_numpy()
    out["ws_xt60"], out["ws_M"], out["ws_score"] = det.ws_score(states["value_60"].to_numpy())
    out["rain_10min"] = np.asarray(rain, dtype=float)
    out["provenance"], out["transmission"], out["rain_provenance"] = PROV_SIM, TRANSMISSION, rain_prov
    return out


def levels(states: pd.DataFrame) -> np.ndarray:
    """Level per bin from the node's own sensors (m17_5)."""
    return np.array([sensor_level(t, h) for t, h in zip(states["temporal_class"], states["health_ok"].astype(bool))],
                    dtype=object)


def spatial_class(p: dict) -> dict:
    if p["lon"] is None:
        return {"class": p["spatial"], "source": "chosen on the page", "outside_training_domain": None}
    r = spatial_layer().lookup(float(p["lon"]), float(p["lat"]))
    return {"class": str(r["class"][0]), "source": f"lsa2_8 SpatialLayer at ({p['lon']}, {p['lat']})",
            "outside_training_domain": bool(r["outside_training_domain"][0])}


def apply_ai(st: pd.DataFrame, ai: pd.DataFrame) -> pd.DataFrame:
    """m17_7: temporal_class of a rule "ai" node, plus ai_p, ai_alarm, forecast_source per bin. ai: one row per complete
    hour k (p, alarm, source). Hour k is known only after bin 6k + 5, so it decides bins 6k + 5 .. 6k + 10; the first five
    bins and every hour whose source is not AI keep the WSR class. Tilt (W3) and unusable sensors go before the AI."""
    n = len(st)
    if len(ai) != n // BPH:
        raise ValueError(f"{len(ai)} AI hours for {n} bins, need {n // BPH}")
    h = pd.concat([pd.DataFrame({"p": [np.nan], "alarm": [None], "source": [AI_FALLBACK]}), ai], ignore_index=True)
    h = h.iloc[(np.arange(n) + 1) // BPH]
    on = (h["source"] == AI).to_numpy()
    alarm = h["alarm"].eq(True).to_numpy(dtype=bool)
    out = st.copy()
    cls = np.where(st["w3_alarm"], "High", np.where(alarm, "Medium", "Low")).astype(object)
    cls[~st["health_ok"].to_numpy(dtype=bool)] = "UNKNOWN"
    out["temporal_class"] = np.where(on, cls, st["temporal_class"])
    out["ai_p"] = np.where(on, h["p"].to_numpy(dtype=float), np.nan)
    out["ai_alarm"] = np.where(on, alarm.astype(object), None)
    out["forecast_source"] = h["source"].to_numpy()
    return out


# ----------------------------------------------------------------------------- the shared chain (m16_15 R2)
def process(envelopes: list, registry: dict, node_id: str, index, rain, rain_prov: str, params: dict, ai=None):
    """run_pipeline -> node_temporal_states -> node_frame -> level, on the envelopes received so far.
    index: the 10-min bins to report (len(rain) == len(index)); params: checked (check_params). The spatial
    class of the node is not an input (m17_5). ai: the hourly scores of a rule "ai" node (apply_ai), asked by the caller:
    nothing here opens a network. Returns (node frame with level, states, pipeline result). ValueError on a quarantine reason other than ALLOWED_QUARANTINE."""
    pr = run_pipeline(envelopes, load_contract(), registry, PROV_SIM, TRANSMISSION, thresholds=QC[params["qc"]])
    q = pr["quarantine"]
    reasons = sorted(set(q["reason"])) if len(q) and "reason" in q else []
    if set(reasons) - ALLOWED_QUARANTINE:
        raise ValueError(f"unexpected quarantine reasons {reasons}")
    th = detector_thresholds()
    wsr = {**wsr_params(), "rain_provenance": rain_prov}
    st = node_temporal_states(pr["qc_health"], node_id, index, th["W1_rho"], th["W3_tau"], rain_mm=rain, wsr=wsr,
                              moisture_rule="wsr" if params["rule"] == "ai" else params["rule"])
    if params["rule"] == "ai":
        st = apply_ai(st, ai)
    else:
        st["ai_p"], st["ai_alarm"], st["forecast_source"] = np.nan, None, NO_AI
    nf = node_frame(st, pr["qc_health"], node_id, rain, rain_prov)
    nf["level"] = levels(st)
    return nf, st, pr
