"""R7 inputs when rain is missing: a gap spoils only the windows that hold it, and complete rain gives the same bits.

The comparison of node_features with the m14_5 script is tests/ai/test_features.py of lews-system (m16_14 G3a)."""
import numpy as np
import pandas as pd
import pytest
from lews.ai import features as fx
from lews.live import core

RAIN = ["rain_1h", "rain_24h", "rain_72h"]


def test_one_missing_rain_bin_spoils_only_its_windows():
    rain = np.ones(6 * 100)
    rain[60] = np.nan  # hour 10
    F = fx.features_from_bins(np.full((600, 3), 30.0), rain)
    assert F[RAIN].isna().sum().tolist() == [1, 24, 72]
    assert F["rain_24h"].iloc[99] == pytest.approx(144.0) and F["rain_72h"].iloc[99] == pytest.approx(432.0)


def test_complete_rain_gives_the_bits_of_m14_5():
    """The formula R7 was trained with (plain cumulative sum), on the rain of the node whose main forecast is R7."""
    d = pd.read_parquet(core.AI_NODE / "ai_node.parquet")
    rain = d["rain_10min"].to_numpy(float)
    assert not np.isnan(rain).any()
    F = fx.features_from_bins(d[["value_20", "value_40", "value_60"]], rain)
    cs, k = np.r_[0.0, np.cumsum(rain.reshape(-1, 6).sum(axis=1))], np.arange(len(rain) // 6)
    for name, w in (("rain_24h", 24), ("rain_72h", 72)):
        assert np.array_equal(F[name], (cs[k + 1] - cs[np.maximum(0, k + 1 - w)]).astype(np.float32))
