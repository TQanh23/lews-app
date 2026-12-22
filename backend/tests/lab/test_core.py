"""m17_2: packet check, boot session, tilt rule of the lab node. Made-up series; the measured CSVs are not in the repo."""
import pytest

from lews.lab import core


def packet(seq=1, end=80_000, **kw):
    return {"schema": core.SCHEMA, "packetSeq": seq, "windowStartMillis": end - 9_900, "windowEndMillis": end,
            "sampleCount": 100, "soilRawMean": 1900, "soilMoistureRelativePct": 63.0, "acc_magnitude_mean_g": 1.0,
            "dynamic_rms_g": 0.004, "dynamic_variance_m_s4": 0.0003, "gyro_rms_deg_s": 0.06,
            "tilt_reference_mean_deg": 0.0, **kw}


def test_good_packet_passes():
    assert core.check_packet(packet()) is None
    assert core.check_packet(packet(seq=0, soilRawMean=4095)) is None


@pytest.mark.parametrize("change, reason", [
    ({"schema": "v0"}, "schema"), ({"packetSeq": -1}, "packetSeq"), ({"packetSeq": 1.5}, "packetSeq"),
    ({"packetSeq": True}, "packetSeq"), ({"windowEndMillis": 10}, "window"), ({"windowStartMillis": None}, "window"),
    ({"sampleCount": 99}, "sampleCount"), ({"soilRawMean": 4096}, "soilRawMean"),
    ({"tilt_reference_mean_deg": float("nan")}, "tilt_reference_mean_deg"), ({"gyro_rms_deg_s": "0.1"}, "gyro_rms_deg_s"),
])
def test_bad_packet_names_the_field(change, reason):
    assert core.check_packet(packet(**change)) == reason


def test_session_of_a_packet():
    s = [{"boot_epoch": 1000.0, "max_end_ms": 120_000}, {"boot_epoch": 1200.0, "max_end_ms": 90_000}]
    assert core.pick_session([], 1080.0, 80_000) is None
    assert core.pick_session(s, 1131.0, 130_000) == 0          # same boot, 1 s late
    assert core.pick_session(s, 1140.0, 110_000) == 0          # out of order, 30 s late
    assert core.pick_session(s, 1301.0, 100_000) == 1          # the newer boot is nearer
    assert core.pick_session(s[:1], 1000 + 130 + 300, 130_000) == 0  # 300 s late but continues the session
    assert core.pick_session(s[:1], 1000 + 110 + 300, 110_000) is None  # known limit: late and out of order
    assert core.pick_session(s[:1], 1000 + 130 + 601, 130_000) is None


def test_moisture_two_points_and_clip():
    assert core.moisture_pct(2377, 2377, 1620) == 0
    assert core.moisture_pct(1620, 2377, 1620) == 100
    assert core.moisture_pct(1998.5, 2377, 1620) == pytest.approx(50)
    assert core.moisture_pct(4095, 2377, 1620) == 0 and core.moisture_pct(0, 2377, 1620) == 100


def test_tilt_change_uses_the_last_20_s_only():
    p = [(0, 0.0), (10_000, 0.1), (20_000, 0.2), (30_000, 0.6), (90_000, 5.0), (100_000, 5.0)]
    assert core.tilt_change(p) == [None, pytest.approx(0.1), pytest.approx(0.2), pytest.approx(0.5), None, 0.0]


def test_episodes_merge_when_at_most_20_s_apart():
    p = [(t * 10_000, 0.0) for t in range(8)]
    c = [None, 0.3, 0.29, 0.9, 0.0, 0.0, 0.31, None]
    assert core.episodes(p, c) == [(10_000, 30_000, 0.9), (60_000, 60_000, 0.31)]
