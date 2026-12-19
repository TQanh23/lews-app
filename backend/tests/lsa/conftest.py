"""LSA service tests (lsa2_9 pack + lsa2_8 map in backend/packs).

The model file is not in git. If backend/results/lsa2_8/models/lsa_v2_et_yenbai_lsa2_8.joblib (or LEWS_LSA_MODEL) is
present it is used (status IDENTICAL_FILE on Quynh's machine); otherwise the session refits the lsa2_8 ExtraTrees from
the pack's encoded TRAIN rows with the card's params, which lews.lsa.model.load must accept as FUNCTIONALLY_EQUAL by the
training prediction hash. Either way every test below runs against the lsa2_8 model's exact predictions."""
import os

import pandas as pd
import pytest

from lews.lsa import model as mdl


def refit(path, params=None, columns=None):
    import joblib
    from sklearn.ensemble import ExtraTreesClassifier
    card = mdl.read_card()
    tr = pd.read_parquet(mdl.PACK / mdl.TRAIN)
    X = tr[columns or card["feature_names_in_"]]
    m = ExtraTreesClassifier(**(params or card["params"])).fit(X, tr["label"].astype(int))
    joblib.dump(m, path)
    return path


@pytest.fixture(scope="session")
def model_path(tmp_path_factory):
    real = os.environ.get(mdl.ENV_MODEL) or mdl.MODEL_FILE
    if os.path.isfile(real):
        return str(real)
    return str(refit(tmp_path_factory.mktemp("lsa") / "lsa_v2_et_yenbai_lsa2_8.joblib"))


@pytest.fixture(scope="session")
def bundle(model_path):
    return mdl.load(model_path)


@pytest.fixture(scope="session")
def layer():
    from lews.lsa.maps import MapLayer
    return MapLayer()


@pytest.fixture(scope="session")
def client(bundle, layer):
    from fastapi.testclient import TestClient

    from lews.lsa.service import create_app
    return TestClient(create_app(lambda: bundle, lambda: layer))


@pytest.fixture(scope="session")
def reference():
    return mdl.read_reference()
