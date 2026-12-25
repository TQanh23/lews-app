"""m17_5 S1, S2: the level of a node comes from its own sensors only."""
import numpy as np
import pytest
import yaml

from lews.engine import batch, reservoir
from lews.fusion.warning.sensor_level import SENSOR_LEVELS, sensor_level


@pytest.mark.parametrize(("temporal", "want"), [("Low", "NORMAL"), ("Medium", "WARNING"), ("High", "DANGER"),
                                                ("UNKNOWN", "NODE_DEGRADED")])
def test_table(temporal, want):
    assert sensor_level(temporal, True) == want
    assert sensor_level(temporal, False) == "NODE_DEGRADED"  # bad sensors are never NORMAL


def test_unknown_class_is_an_error():
    with pytest.raises(KeyError):
        sensor_level("Severe", True)


def test_config_is_the_same_table():
    cfg = yaml.safe_load((reservoir.REPO / "config" / "warning_config.yaml").read_text(encoding="utf-8"))
    assert cfg["warning_engine"]["sensor_levels"] == SENSOR_LEVELS


def test_the_lsa_class_changes_nothing():
    """S1: the FAULTS_I20 node (WSR, W3 and lost packets) with each LSA class: the same frame but for the label."""
    p = {"rain": "gpm", "start_date": "2017-06-15", "i": 20, "seed_base": 9950, "n_days": 60, "loss_extra": 0.1,
         "qc": "CALIBRATED_THIRD_PARTY_M12_30", "rule": "wsr"}
    a, b, c = (batch.run_states({**p, "spatial": s}).drop(columns="spatial_class") for s in ("Low", "Medium", "High"))
    assert a.equals(b) and a.equals(c)
    assert set(np.unique(a["level"].astype(str))) <= set(SENSOR_LEVELS.values()) and "WARNING" in set(a["level"])
