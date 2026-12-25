"""Batch run of one reservoir-mode node, states only (sys_split2, artifacts/decisions/sys_split2_plan.md 2.4 in
lews-system). The lines of lews-system src/dashboard/sim_runner.run_simulation (tag pre-split-2026-12-17) that lead to
its "states" frame, copied unchanged; the rest of run_simulation (sensor/truth exports, summary, sources table) serves
the dev app's Mô phỏng page and stays there. src/live/check.py compares the live loop with this (m16_12 G1); gate G5
of sys_split2 checked run_states(p) == sim_runner.run_simulation(p)["states"] cell for cell; since m17_5 column `level`
differs by design (sensors only, no LSA class).
"""
import pandas as pd

from lews.engine import reservoir
from lews.engine.reservoir import PROV_MODEL, PROV_RS, SITE, check_params, inject_faults, node_config, spatial_class
from lews.iot.simulator import rain as rain_mod
from lews.iot.simulator.export import sim_registry, to_envelopes
from lews.iot.simulator.node import simulate_node
from lews.iot.simulator.params import load_simulator_config


def run_states(params: dict) -> pd.DataFrame:
    p = check_params(params)
    sim = load_simulator_config()
    gpm = p["rain"] == "gpm"
    node0 = simulate_node(node_config(p), sim, rain_mod.load_gpm(SITE) if gpm else None)
    node, finfo = inject_faults(node0, float(p["loss_extra"]), p["stuck"])
    n_bins = int(p["n_days"]) * rain_mod.BINS_PER_DAY
    index = pd.date_range(node.index[0], periods=n_bins, freq="10min")
    rain = node.rain_input[:n_bins]
    rain_prov = PROV_RS if gpm else PROV_MODEL
    sp = spatial_class(p)
    # m16_15 R2: the chain shared with src.live.core.process (pipeline -> states -> node frame -> level)
    nf, st, pr = reservoir.process(to_envelopes(node, 1), sim_registry([node]), node.node_id, index, rain, rain_prov,
                                   p)
    nf["spatial_class"] = sp["class"]
    return nf
