"""Main forecast of the real lab node (m17_7, amendment A2): will the slope slide in the next 2 minutes. numpy only, no I/O
but the coefficient file.

A logistic model on five tilt and vibration features plus P(Warning) and P(Critical) of AI2, learned from 8 measured runs
(exploratory: it does not beat the tilt rule, and does not surely tell a coming slide from the vibration of the
watering). A packet it cannot score has no p and a reason, and the tilt rule of lews.lab.core decides; AI2 is never
replaced by zeros. Features go by packet_seq inside one power-on session (k-2 and k-6 must have arrived); the rest level
is the median of the first 6 packets. Reference: score_session of lews-system m17_7_score_run.py.

m17_8: a second logistic model on the same seven features gives p_critical, for the level Critical. It learned from the
simulated flume of Hoang Khac Anh Nhat only (SIMULATED_SENSOR), is close to "the tilt is about 3 degrees off", and does not
mean that a slide is certain. No p, no p_critical.
"""
import hashlib
import json
from pathlib import Path

import numpy as np

from lews.lab import core

PACK = Path(__file__).resolve().parents[2] / "packs" / "lab_forecast"
CRITICAL_PACK = PACK.with_name("lab_critical")
FEATURES = ["dtilt20", "dtilt60", "tilt_abs", "vib_log", "gyro_ex", "ai2_warning", "ai2_critical"]
N_BASE = 6


def _read(pack: Path) -> dict:
    man = json.loads((pack / "manifest.json").read_text(encoding="utf-8"))
    raw = (pack / man["file"]).read_bytes()
    got = hashlib.sha256(raw).hexdigest()
    if got != man["sha256"]:
        raise ValueError(f"{man['file']}: SHA256 {got} != {man['sha256']}")
    m = json.loads(raw)
    if m["features"] != FEATURES or m["features"] != man["features"] or m["tau"] != core.TAU:
        raise ValueError(f"{man['file']}: features or threshold differ from lews.lab.forecast")
    return m


def load(pack: Path = PACK) -> dict:
    """The coefficients; ValueError or OSError when the file is not the frozen one."""
    m = _read(pack)
    if m["n_base_packets"] != N_BASE:
        raise ValueError("n_base_packets differs from lews.lab.forecast")
    return m


def load_critical(pack: Path = CRITICAL_PACK) -> dict:
    """The coefficients of p_critical; the rest level and the AI2 file are those of the main model."""
    return _read(pack)


def result(p=None, reason=None, proba=(None, None), p_critical=None) -> dict:
    """The lab_forecast columns of one packet."""
    return {"p": p, "source": "RULE" if p is None else "AI", "reason": reason, "ai2_warning": proba[0], "ai2_critical": proba[1],
            "p_critical": p_critical}


def logistic(m: dict, f: np.ndarray) -> float:
    return float(1 / (1 + np.exp(-(((f - m["mean"]) / m["scale"]) @ np.array(m["coef"]) + m["intercept"]))))


def score(model: dict | None, rows: list, seq: int, ai2: dict | None, critical: dict | None = None) -> dict:
    """rows: (packet_seq, tilt_deg, dynamic_rms_g, gyro_rms_dps) of the session so far, packet seq among them;
    ai2: the answer of lews.lab.ai2.ask for that packet alone; critical: the second model, None when its file is broken."""
    if model is None:
        return result(reason="MODEL")
    if ai2 is None:
        return result(reason="AI2_OFF")
    if ai2.get("sha256") != model["ai2_sha256"]:
        return result(reason="AI2_FILE")
    proba = ai2["proba"]["Warning"][0], ai2["proba"]["Critical"][0]
    x = {r[0]: np.array(r[1:], dtype=float) for r in rows}
    if sum(k < seq for k in x) < N_BASE:
        return result(reason="WARMUP", proba=proba)
    if seq - 2 not in x or seq - 6 not in x:
        return result(reason="GAP", proba=proba)
    tilt, rms, gyro = x[seq]
    tilt0, rms0, gyro0 = np.median([x[k] for k in sorted(x)[:N_BASE]], axis=0)
    with np.errstate(all="ignore"):
        f = np.array([abs(tilt - x[seq - 2][0]), abs(tilt - x[seq - 6][0]), abs(tilt - tilt0), np.log10(rms / rms0),
                      gyro - gyro0, *proba])
        if not np.isfinite(f).all():
            return result(reason="GAP", proba=proba)
        return result(logistic(model, f), proba=proba, p_critical=critical and logistic(critical, f))
