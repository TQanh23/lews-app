"""Loading and scoring of the LSA v2 model (lsa2_8 ExtraTrees) for the LSA service; invariant 7.

The pack backend/packs/lsa2_9/ (built and gated in TQanh23/landslide_ai, lsa2_9) holds the model card, the 5,924 TRAIN
rows already encoded (15 columns + label) and the reference points. The model file itself is not in git
(lsa_v2_et_yenbai_lsa2_8.joblib, 44 MB, on Quynh's machine in landslide_ai/models/lsa/v2/; LEWS_LSA_MODEL to switch).

load() refuses a model whose n_features_in_ / feature_names_in_ differ from the card, or whose predict_proba (float64,
n_jobs=1) does not reproduce the card's training_prediction_sha256 on the TRAIN rows and reference_prediction_sha256 on
the 3,292 reference points (lsa2_9 D2: on TRAIN any fully grown ExtraTrees returns the labels, so only the second hash
tells the seed-17 model from another). The check is on what the file predicts, not on its bytes: a pickle is not
byte-stable across machines, so a refit with the card's params (landslide_ai lsa2_9 script) is accepted as
FUNCTIONALLY_EQUAL, the original lsa2_8 file as IDENTICAL_FILE. Pack files are checked against lsa2_9_mirror_manifest.json first.

Scores rank relative susceptibility inside Yên Bái (lsa2_8); not a hazard map, not a probability of a landslide, not a
warning. Experimental prototype, not field-validated. Only the LSA service and its tests import this module.
"""
import hashlib
import json
import os
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
import pandas as pd

REPO = Path(__file__).resolve().parents[2]
PACK = REPO / "packs" / "lsa2_9"
CARD = "lsa2_9_model_card.json"
TRAIN = "lsa2_9_train_encoded.parquet"
REFERENCE = "lsa2_9_reference_points.parquet"
MIRROR = "lsa2_9_mirror_manifest.json"
ENV_MODEL, ENV_PACK = "LEWS_LSA_MODEL", "LEWS_LSA_PACK"
MODEL_FILE = REPO / "results" / "lsa2_8" / "models" / "lsa_v2_et_yenbai_lsa2_8.joblib"
MODEL_ID = "lsa_v2_et_yenbai_lsa2_8"
CLASS_LABELS = {1: "High", 2: "Medium", 3: "Low"}  # = lews.fusion spatial_lookup.CLASS_LABELS (lsa2_8 classes)
LIMIT = ("Xếp hạng mức nhạy cảm tương đối trong tỉnh Yên Bái (lsa2_8); không phải bản đồ hiểm họa, không phải xác "
         "suất xảy ra trượt lở, không dùng cho cảnh báo. Prototype thử nghiệm, chưa kiểm chứng ngoài thực địa.")


class ModelError(Exception):
    pass


def sha256(path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def pred_hash(model, X: pd.DataFrame) -> str:
    """sha256 of predict_proba(X)[:, 1] as little-endian float64 (the lsa2_8 training_prediction_hash_method)."""
    p = model.predict_proba(X)[:, 1].astype("<f8")
    return hashlib.sha256(p.tobytes()).hexdigest()


def pack_dir(pack=None) -> Path:
    return Path(pack or os.environ.get(ENV_PACK) or PACK)


def check_pack(pack=None) -> dict:
    """{file: sha256} of the pack after checking every file of lsa2_9_mirror_manifest.json (ModelError otherwise)."""
    d = pack_dir(pack)
    mirror = d / MIRROR
    if not mirror.is_file():
        raise ModelError(f"PACK_MISSING: {mirror}")
    want = json.loads(mirror.read_text(encoding="utf-8"))["files"]
    got = {}
    for name, meta in want.items():
        p = d / name
        if not p.is_file():
            raise ModelError(f"PACK_MISSING: {p}")
        got[name] = sha256(p)
        if got[name] != meta["sha256"]:
            raise ModelError(f"PACK_INVALID: SHA256 mismatch for {p}: {got[name]} != {meta['sha256']}")
    return got


def read_card(pack=None) -> dict:
    return json.loads((pack_dir(pack) / CARD).read_text(encoding="utf-8"))


def read_reference(pack=None) -> pd.DataFrame:
    return pd.read_parquet(pack_dir(pack) / REFERENCE)


def encode(rows: pd.DataFrame, card: dict) -> pd.DataFrame:
    """The lsa2_8 encoding (check_lsa2_8_model_match.encode): numeric raw features as float, land cover one-hot on the
    card's categories, any other class -> landcover_2015_other. Columns in feature_names_in_ order."""
    cat, cats = card["one_hot"]["feature"], [int(c) for c in card["one_hot"]["categories"]]
    num = [f for f in card["raw_features_ordered"] if f != cat]
    out = rows[num].astype(float).reset_index(drop=True).copy()
    lc = rows[cat].astype(int).reset_index(drop=True)
    for c in cats:
        out[f"{cat}_{c}"] = (lc == c).astype(float)
    out[card["one_hot"]["other_column"]] = (~lc.isin(cats)).astype(float)
    return out[card["feature_names_in_"]]


def outside_domain(rows: pd.DataFrame, card: dict) -> list:
    """Per row, the features outside the TRAIN domain (lsa2_8 rule 5): numeric < min or > max, or a land-cover class
    absent from TRAIN. [] = inside."""
    dom = card["training_domain"]
    lim = dom["numeric"]
    classes = set(int(c) for c in dom["landcover_2015_classes_in_train"])
    out = []
    for r in rows.to_dict(orient="records"):
        bad = [f for f, v in lim.items() if r[f] < v["min"] or r[f] > v["max"]]
        if int(r["landcover_2015"]) not in classes:
            bad.append("landcover_2015")
        out.append(bad)
    return out


def classify(scores, card: dict) -> np.ndarray:
    """Class code of a score with the lsa2_8 province thresholds: 1 = top 10%, 2 = top 10-20%, 3 = rest."""
    s = np.asarray(scores, float)
    t = card["thresholds"]
    return np.where(s >= t["top10"], 1, np.where(s >= t["top20"], 2, 3))


@dataclass
class Bundle:
    model: object
    card: dict
    status: str                 # IDENTICAL_FILE | FUNCTIONALLY_EQUAL
    model_path: str
    model_sha256: str
    pack_sha256: dict
    extra: dict = field(default_factory=dict)

    @property
    def raw_features(self) -> list:
        return list(self.card["raw_features_ordered"])

    def score(self, rows: pd.DataFrame) -> np.ndarray:
        return self.model.predict_proba(encode(rows, self.card))[:, 1]

    def info(self) -> dict:
        c = self.card
        return {"model": MODEL_ID, "status": self.status, "model_path": self.model_path,
                "model_sha256": self.model_sha256, "lsa2_8_model_sha256": c["model_file"]["lsa2_8_sha256"],
                "estimator": c["estimator"], "params": c["params"], "raw_features": self.raw_features,
                "feature_names_in_": c["feature_names_in_"], "one_hot": c["one_hot"],
                "training": {"n_pos": c["n_pos"], "n_neg": c["n_neg"], "rule": c["train_rule"]},
                "training_domain": c["training_domain"], "thresholds": c["thresholds"], "classes": c["classes"],
                "expected": c["expected"], "provenance": c["provenance"], "output_type": c["output_type"],
                "interpretation_vi": c["interpretation_vi"], "limit": LIMIT, "pack": self.pack_sha256,
                "source": "TQanh23/landslide_ai lsa2_8 (model, map) + lsa2_9 (pack, gates G0-G3)", **self.extra}


def load(model_path=None, pack=None) -> Bundle:
    import joblib
    pack_sha = check_pack(pack)
    card = read_card(pack)
    path = Path(model_path or os.environ.get(ENV_MODEL) or MODEL_FILE)
    if not path.is_file():
        raise ModelError(f"MODEL_MISSING: {path} (copy landslide_ai/models/lsa/v2/{path.name}, or set {ENV_MODEL})")
    model = joblib.load(path)
    names = list(getattr(model, "feature_names_in_", []))
    if int(getattr(model, "n_features_in_", -1)) != card["n_features_in_"] or names != card["feature_names_in_"]:
        raise ModelError(f"MODEL_INVALID: feature_names_in_ {names} != card {card['feature_names_in_']}")
    train = pd.read_parquet(pack_dir(pack) / TRAIN)
    X = train[card["feature_names_in_"]]
    if list(X.columns) != names:
        raise ModelError("MODEL_INVALID: TRAIN columns differ from feature_names_in_")
    if hasattr(model, "set_params"):
        model.set_params(n_jobs=1)
    if pred_hash(model, X) != card["training_prediction_sha256"]:
        raise ModelError("MODEL_INVALID: predict_proba on TRAIN does not reproduce training_prediction_sha256")
    # lsa2_9 D2: on TRAIN a fully grown ExtraTrees returns the labels for any seed, so the hash above only shows that
    # the model memorises this TRAIN; the hash on the reference points (never fitted) tells the seed-17 model apart
    ref = read_reference(pack)
    if pred_hash(model, encode(ref, card)) != card["reference_prediction_sha256"]:
        raise ModelError("MODEL_INVALID: predict_proba on the reference points does not reproduce "
                         "reference_prediction_sha256 (another seed, data or version)")
    file_sha = sha256(path)
    status = "IDENTICAL_FILE" if file_sha == card["model_file"]["lsa2_8_sha256"] else "FUNCTIONALLY_EQUAL"
    return Bundle(model=model, card=card, status=status, model_path=str(path), model_sha256=file_sha,
                  pack_sha256=pack_sha)
