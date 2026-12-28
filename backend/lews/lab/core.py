"""Lab node (Anh Nhat's ESP32: MPU6050 + capacitive soil, LoRa E32): packet check, boot session, tilt rule. Pure functions.

Times: `window_end_ms` is the node's millis(); the rule uses it alone, so late or out-of-order packets do not change it.
`received_at` (UTC epoch seconds) is only used to tell two boots apart (packetSeq and millis restart at every boot).
Known limit: a packet that is both more than BOOT_TOL_S late and out of order opens a wrong new session, unless the
firmware sends bootCount (lews.lab.store).
"""
import math

SCHEMA = "mpu6050_m4a2_v1"
FLOATS = ("soilMoistureRelativePct", "acc_magnitude_mean_g", "dynamic_rms_g", "dynamic_variance_m_s4",
          "gyro_rms_deg_s", "tilt_reference_mean_deg")
BOOT_TOL_S = 75.0     # the first packet of a boot is sent after ~70 s, so two boots are always further apart
LATE_MAX_S = 600.0    # a packet delayed longer than BOOT_TOL_S (Wi-Fi down, queue) still continues its session
RULE_DEG, RULE_S = 0.3, 20.0
TAU = 0.5             # threshold of the m17_7 forecast, fixed before the runs were scored; load() checks it against the file
JITTER_S = 0.5
FRESH_S = 120.0       # an older packet (backlog of server.js at the first poll) is stored but raises no alert


def check_packet(d: dict) -> str | None:
    """Reason to refuse the packet, or None (same checks as Anh Nhat's server.js)."""
    num = lambda v: isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)
    whole = lambda v: num(v) and float(v).is_integer()
    if d.get("schema") != SCHEMA:
        return "schema"
    if not whole(d.get("packetSeq")) or d["packetSeq"] < 0:
        return "packetSeq"
    if not (whole(d.get("windowStartMillis")) and whole(d.get("windowEndMillis"))) or \
            d["windowEndMillis"] < d["windowStartMillis"]:
        return "window"
    if d.get("sampleCount") != 100:
        return "sampleCount"
    if not whole(d.get("soilRawMean")) or not 0 <= d["soilRawMean"] <= 4095:
        return "soilRawMean"
    return next((k for k in FLOATS if not num(d.get(k))), None)


def pick_session(sessions: list, received_at: float, window_end_ms: int):
    """Index of the boot session the packet belongs to, or None for a new one.
    sessions: [{"boot_epoch": earliest received_at - window_end, "max_end_ms": largest window_end}] of one source."""
    boot = received_at - window_end_ms / 1000
    near = [(abs(boot - s["boot_epoch"]), i) for i, s in enumerate(sessions) if abs(boot - s["boot_epoch"]) <= BOOT_TOL_S]
    if near:
        return min(near)[1]
    late = [(boot - s["boot_epoch"], i) for i, s in enumerate(sessions)
            if BOOT_TOL_S < boot - s["boot_epoch"] <= LATE_MAX_S and window_end_ms > s["max_end_ms"]]
    return min(late)[1] if late else None


def moisture_pct(adc: float, dry: float, wet: float) -> float:
    """Relative moisture of Anh Nhat's two-point calibration (dry -> 0 %, wet -> 100 %), not a volumetric content."""
    return min(100.0, max(0.0, 100.0 * (dry - adc) / (dry - wet)))


def tilt_change(packets: list) -> list:
    """packets of one session [(window_end_ms, tilt_deg)] sorted by window_end_ms -> largest |tilt now - tilt earlier|
    over the packets of the last RULE_S seconds; None when there is no such packet (start, or a gap)."""
    out = []
    for i, (t, x) in enumerate(packets):
        prev = [y for u, y in packets[max(0, i - 10):i] if 0 < (t - u) / 1000 <= RULE_S + JITTER_S]
        out.append(max(abs(x - y) for y in prev) if prev else None)
    return out


def episodes(packets: list, change: list) -> list:
    """[(first_ms, last_ms, max_change)] of the runs of packets with change >= RULE_DEG, merged when <= RULE_S apart."""
    out = []
    for (t, _), c in zip(packets, change):
        if c is None or c < RULE_DEG:
            continue
        if out and (t - out[-1][1]) / 1000 <= RULE_S + JITTER_S:
            out[-1] = (out[-1][0], t, max(out[-1][2], c))
        else:
            out.append((t, t, c))
    return out


def fires(change: list, p: list) -> list:
    """Is each packet on: by the forecast (p >= TAU) when it has a p, else by the tilt rule (m17_7)."""
    return [q >= TAU if q is not None else c is not None and c >= RULE_DEG for c, q in zip(change, p)]


def alert_packet(packets: list, on: list, since_ms: int, handled_ms: int | None) -> int | None:
    """Index of the packet that raises an alert (m17_3), or None. on: `fires`.
    since_ms: window_end of the packet just stored (only it and later ones can raise). handled_ms: newest window_end when
    the previous alert of the session was acknowledged, None when there was none; a new alert then needs a packet that
    is off after it, so an acknowledged slide that goes on does not alert again at every packet."""
    armed = handled_ms is None
    for i, ((t, _), x) in enumerate(zip(packets, on)):
        if handled_ms is not None and t <= handled_ms:
            continue
        if not x:
            armed = True
        elif armed and t >= since_ms:
            return i
    return None
