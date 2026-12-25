"""Level of one node from its own sensors (m17_5, lews-system artifacts/decisions/m17_5_separate_alerts_plan.md 3).

The live loop no longer calls matrix_fusion.fuse(): the LSA class of the node's place does not enter its level. The
area alert of the week (lews.area) is the other alert, and neither reads the other. fuse() stays for the m16_1 pack and
its gates. Display states of a prototype, not warnings to anyone.
"""
from lews.fusion.spatial_temporal.matrix_fusion import NODE_DEGRADED, UNKNOWN

SENSOR_LEVELS = {  # temporal class (node_state.py) -> level; = warning_config.yaml sensor_levels
    "Low": "NORMAL",        # no rule on
    "Medium": "WARNING",    # WSR on (or W1 with rule "w1")
    "High": "DANGER",       # W3 on (tilt)
    UNKNOWN: NODE_DEGRADED,  # sensors not usable: never NORMAL
}


def sensor_level(temporal: str, health_ok: bool) -> str:
    """KeyError on an unknown temporal class."""
    return SENSOR_LEVELS[temporal if health_ok else UNKNOWN]
