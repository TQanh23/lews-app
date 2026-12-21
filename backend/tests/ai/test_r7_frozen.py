"""m17_1 step 9: the real R7 (214 MB, not in git) against p frozen in m16_7 (plan section 9b, model-gate.yml).

fixtures/r7_frozen: the 21 FEATURES of one m16_7 node (SIMULATED_SENSOR inputs, OUT_OF_DOMAIN for R7), rebuilt with
lews.ai.features from the m16_7 bins, and the p that m16_7 recorded at each hour-end bin. The model must give the same
p within 1e-12 (m16_7 D10: compare values, not SHA256) and the same alarms (p >= tau). Shadow only: nothing here is a
lead time or a detection rate. Without the model file the tests skip, unless LEWS_R7_REQUIRED=1 (model-gate.yml)."""
import json
import os
from pathlib import Path

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from lews.ai import model
from lews.ai.features import FEATURES
from lews.ai.service import create_app

FIX = Path(__file__).resolve().parent / "fixtures" / "r7_frozen"
META = json.loads((FIX / "r7_frozen.json").read_text(encoding="utf-8"))


@pytest.fixture(scope="module")
def bundle():
    try:
        return model.load()  # LEWS_AI_MODEL_DIR / default backend/results/m14_7; checks SHA256 and feature names
    except model.ModelError as e:
        if os.environ.get("LEWS_R7_REQUIRED") == "1":
            raise
        pytest.skip(f"real R7 not available: {e}")


@pytest.fixture(scope="module")
def frozen():
    return pd.read_parquet(FIX / "r7_frozen.parquet")


def test_model_is_the_frozen_one(bundle):
    """Invariant 7: the manifest SHA256 and the 21 feature names, in order; tau from m14_7_selected.json."""
    assert bundle.model_sha256 == META["model_sha256"]
    assert bundle.manifest_sha256 == META["manifest_sha256"]
    assert list(bundle.features) == FEATURES and len(FEATURES) == 21
    assert bundle.tau == META["tau"]


def test_p_equals_frozen(bundle, frozen):
    assert len(frozen) == META["rows"] and int(frozen["alarm_frozen"].sum()) == META["alarms"] > 0
    p = bundle.predict(frozen[FEATURES])
    d = np.abs(p - frozen["p_frozen"].to_numpy())
    assert np.nanmax(d) <= META["tolerance_abs_p"], f"max |dp| = {np.nanmax(d):.3e}"
    assert ((p >= bundle.tau) == frozen["alarm_frozen"].to_numpy()).all()


def test_service_health_and_predict(bundle, frozen):
    c = TestClient(create_app(lambda: bundle))
    assert c.get("/health").status_code == 200
    rows = frozen[FEATURES].head(200)
    body = {"source": "m16_7_frozen", "rows": [{k: (None if pd.isna(v) else float(v)) for k, v in r.items()}
                                                for r in rows.to_dict("records")]}
    r = c.post("/predict", json=body)
    assert r.status_code == 200
    out = r.json()
    assert out["domain"] == model.DOMAIN_OUT and out["role"] == "SHADOW" and out["output_type"] == "MODEL_OUTPUT"
    assert len(out["p"]) == len(out["alarm"]) == len(rows)
    assert np.abs(np.array(out["p"]) - frozen["p_frozen"].head(200).to_numpy()).max() <= META["tolerance_abs_p"]
