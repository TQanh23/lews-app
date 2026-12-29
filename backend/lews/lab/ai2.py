"""AI2 of Hoàng Khắc Anh Nhật on the lab node (m17_6): class Normal / Warning / Critical per 10 s packet.

The model is module 8 of his repo landside (random forest, 7 features, the pore pressure being the output of his AI1,
saved in the same file). It learned labels that a simulation script assigned by elapsed time, so its class is not a
warning: no alert or message reads the class. m17_7: its P(Warning) and P(Critical) are two of the seven inputs of the main
forecast (lews.lab.forecast), stored with the packet; without them that packet is decided by the tilt rule.

serve: python -m lews.lab ai2 (port 8701, image lews-ai: the only process that needs scikit-learn). The lab service asks
it through `ask`; every failure becomes None and the page says AI2 is off. Model file: LEWS_LAB_AI2_DIR, default
results/lab/ai2 (not in git), checked against packs/lab_ai2/manifest.json: SHA256, feature names and order, classes.
"""
import hashlib
import json
import os
import urllib.request
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
MANIFEST = REPO / "packs" / "lab_ai2" / "manifest.json"
MODEL_DIR = REPO / "results" / "lab" / "ai2"
URL = "http://127.0.0.1:8701"
MOISTURE, PWP = "feature_soil_moisture_percent", "predicted_pore_pressure_kpa"
# lab_packet column -> feature name; the moisture is the value the node sent, as Anh Nhat's server.js passes it
COLUMNS = {MOISTURE: "moisture_node_pct", "acc_magnitude_mean_g": "acc_g", "dynamic_rms_g": "dynamic_rms_g",
           "dynamic_variance_m_s4": "dynamic_variance", "gyro_rms_deg_s": "gyro_rms_dps",
           "tilt_reference_mean_deg": "tilt_deg"}
CLASSES = ("Normal", "Warning", "Critical")  # what the page can show
MAX_ROWS = 5000


class ModelError(Exception):
    pass


class Model:
    def __init__(self, model_dir=None, manifest=None):
        import joblib
        self.man = json.loads(Path(manifest or MANIFEST).read_text(encoding="utf-8"))
        p = Path(model_dir or os.environ.get("LEWS_LAB_AI2_DIR") or MODEL_DIR) / self.man["file"]
        if not p.exists():
            raise ModelError(f"MODEL_MISSING: {p}")
        got = hashlib.sha256(p.read_bytes()).hexdigest()
        if got != self.man["sha256"]:
            raise ModelError(f"SHA256 {got} != {self.man['sha256']}")
        bundle = joblib.load(p)
        self.clf, self.ai1, self.features = bundle["model"], bundle["pwp_model"], self.man["features"]
        if list(bundle["feature_columns"]) != self.features or list(self.clf.feature_names_in_) != self.features:
            raise ModelError("feature names differ from the manifest")
        if set(self.clf.classes_) != set(self.man["classes"]):
            raise ModelError("classes differ from the manifest")
        if hasattr(self.clf, "n_jobs"):
            self.clf.n_jobs = 1  # a few hundred rows: starting threads costs more than it saves

    def score(self, rows: list) -> dict:
        """rows: [{feature: value}] without the pore pressure -> class, probabilities and training-domain flag per row."""
        import numpy as np
        import pandas as pd
        X = pd.DataFrame(rows, columns=[f for f in self.features if f != PWP], dtype=float)
        if not np.isfinite(X.to_numpy()).all():
            raise ValueError("missing or non-finite feature")
        X[PWP] = np.maximum(np.asarray(self.ai1.predict(X[[MOISTURE]]), dtype=float).reshape(-1), 0.0)
        X = X[self.features]
        P = self.clf.predict_proba(X)
        lo, hi = (np.array([self.man["train_range"][f][i] for f in self.features]) for i in (0, 1))
        return {"sha256": self.man["sha256"], "label": [str(c) for c in self.clf.classes_[P.argmax(axis=1)]],
                "proba": {str(c): P[:, i].tolist() for i, c in enumerate(self.clf.classes_)},
                "in_domain": ((X.to_numpy() >= lo) & (X.to_numpy() <= hi)).all(axis=1).tolist()}


def create_app(model_dir=None):
    from fastapi import Body, FastAPI, HTTPException
    app = FastAPI(title="AI2 trên nút thật (m17_6), chạy song song", version="m17_6")
    try:
        model, error = Model(model_dir), None
    except Exception as e:  # stays up and says why, as lews.ai (m16_14)
        model, error = None, f"{type(e).__name__}: {e}"

    @app.get("/health")
    def health():
        if model is None:
            raise HTTPException(503, detail=error)
        return {"status": "OK", "role": "SHADOW", "model_id": model.man["model_id"], "sha256": model.man["sha256"]}

    @app.post("/score")
    def score(rows: list[dict] = Body(...)):
        if model is None:
            raise HTTPException(503, detail=error)
        if not 0 < len(rows) <= MAX_ROWS:
            raise HTTPException(422, detail=f"1..{MAX_ROWS} rows")
        try:
            return model.score(rows)
        except (TypeError, ValueError) as e:
            raise HTTPException(422, detail=str(e))

    return app


def ask(packets: list, url: str = None, timeout: float = 2.0) -> dict | None:
    """Scores of the lab_packet rows from the AI2 service, or None when it does not answer properly."""
    rows = [{f: p[c] for f, c in COLUMNS.items()} for p in packets[-MAX_ROWS:]]
    try:
        req = urllib.request.Request((url or os.environ.get("LEWS_LAB_AI2_URL") or URL).rstrip("/") + "/score",
                                     json.dumps(rows).encode(), {"Content-Type": "application/json"})
        with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(req, timeout=timeout) as r:
            out = json.load(r)
        columns = [out["label"], out["in_domain"], *(out["proba"][c] for c in CLASSES)]
        if any(len(c) != len(rows) for c in columns) or not set(out["label"]) <= set(CLASSES) or \
                not all(0 <= v <= 1 for c in CLASSES for v in out["proba"][c]):
            return None
        return {"sha256": out.get("sha256"), **{k: out[k] for k in ("label", "proba", "in_domain")}}
    except Exception:  # whatever goes wrong here, the packet is stored and the page of the node works
        return None
