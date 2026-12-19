"""Loading checks of the LSA model (invariant 7) and the pure helpers of lews.lsa.model."""
import json
import shutil

import numpy as np
import pandas as pd
import pytest

from lews.lsa import model as mdl
from tests.lsa.conftest import refit


def test_pack_files_match_the_mirror_manifest():
    got = mdl.check_pack()
    want = json.loads((mdl.PACK / mdl.MIRROR).read_text(encoding="utf-8"))["files"]
    assert set(got) == set(want) and all(got[k] == v["sha256"] for k, v in want.items())


def test_tampered_pack_is_refused(tmp_path):
    pack = tmp_path / "lsa2_9"
    shutil.copytree(mdl.PACK, pack)
    p = pack / mdl.TRAIN
    b = bytearray(p.read_bytes())
    b[-20] ^= 0xFF
    p.write_bytes(bytes(b))
    with pytest.raises(mdl.ModelError, match="PACK_INVALID"):
        mdl.check_pack(pack)


def test_load_accepts_the_lsa2_8_model(bundle):
    assert bundle.status in ("IDENTICAL_FILE", "FUNCTIONALLY_EQUAL")
    assert list(bundle.model.feature_names_in_) == bundle.card["feature_names_in_"]
    assert bundle.model.n_features_in_ == 15 == len(bundle.card["feature_names_in_"])
    assert bundle.card["n_pos"] == 2908 and bundle.card["n_neg"] == 3016


def test_missing_model_file(tmp_path):
    with pytest.raises(mdl.ModelError, match="MODEL_MISSING"):
        mdl.load(tmp_path / "nope.joblib")


def test_other_seed_is_refused_by_the_reference_hash(tmp_path):
    """Same columns, other seed. lsa2_9 D2: the TRAIN hash still matches (a fully grown ExtraTrees returns the labels
    on TRAIN for any seed); the hash on the reference points does not."""
    import joblib
    card = mdl.read_card()
    path = refit(tmp_path / "seed18.joblib", params={**card["params"], "random_state": 18})
    m = joblib.load(path)
    tr = pd.read_parquet(mdl.PACK / mdl.TRAIN)
    assert mdl.pred_hash(m, tr[card["feature_names_in_"]]) == card["training_prediction_sha256"]
    with pytest.raises(mdl.ModelError, match="reference_prediction_sha256"):
        mdl.load(path)


def test_model_with_other_column_order_is_refused(tmp_path):
    cols = mdl.read_card()["feature_names_in_"]
    with pytest.raises(mdl.ModelError, match="feature_names_in_"):
        mdl.load(refit(tmp_path / "order.joblib", columns=cols[1:] + cols[:1]))


def test_encode_one_hot_and_order(reference):
    card = mdl.read_card()
    rows = reference.head(200)
    X = mdl.encode(rows, card)
    assert list(X.columns) == card["feature_names_in_"]
    lc = [c for c in X.columns if c.startswith("landcover_2015_")]
    assert (X[lc].sum(axis=1) == 1).all()
    odd = rows.head(1).assign(landcover_2015=999)
    assert mdl.encode(odd, card)["landcover_2015_other"].iloc[0] == 1.0


def test_outside_domain_rule(reference):
    card = mdl.read_card()
    r = reference[card["raw_features_ordered"]].head(1).copy()
    assert isinstance(mdl.outside_domain(r, card)[0], list)
    hi = card["training_domain"]["numeric"]["elevation"]["max"]
    r2 = r.assign(elevation=hi + 1, landcover_2015=20)
    out = mdl.outside_domain(r2, card)[0]
    assert "elevation" in out and "landcover_2015" in out


def test_classify_uses_the_province_thresholds():
    card = mdl.read_card()
    t10, t20 = card["thresholds"]["top10"], card["thresholds"]["top20"]
    got = mdl.classify([t10, np.nextafter(t10, 0), t20, np.nextafter(t20, 0), 0.0, 1.0], card)
    assert list(got) == [1, 2, 2, 3, 3, 1]


def test_score_is_deterministic(bundle, reference):
    rows = reference[bundle.raw_features].head(50)
    a, b = bundle.score(rows), bundle.score(rows.copy())
    assert np.array_equal(a, b) and ((a >= 0) & (a <= 1)).all()
