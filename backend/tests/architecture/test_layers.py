"""m16_15 R1: import rules between the packages (artifacts/decisions/m16_15_plan.md section 1, lews-system).
sys_split2: two packages, backend/lews (one layer per subpackage, plus packs = readers of backend/packs/) and
frontend/lews_ui (one layer, "ui"). No backend layer may import lews_ui.

Every import of backend/lews/**/*.py and frontend/lews_ui/**/*.py is read with ast, including imports inside functions.
A package may not import the packages listed in FORBIDDEN for it. The few imports that break a rule today are listed in
KNOWN with their reason; a new one makes test_layer_rules fail, and an exception that no longer exists makes
test_known_exceptions_still_exist fail, so the list stays true. Map of the system: docs/kien_truc.md.
"""
import ast
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[3]
SRC = ROOT / "backend" / "lews"
UI = ROOT / "frontend" / "lews_ui"
BACKEND = {"iot", "temporal", "fusion", "engine", "notify", "db", "live", "ai", "packs", "api", "lab", "area"}

# layer -> layers it must not import (m16_15 plan section 1; sys_split2: dashboard = packs + ui)
FORBIDDEN = {
    "iot": {"area", "lab", "api", "temporal", "fusion", "live", "notify", "db", "packs", "ui", "ai", "engine"},
    "temporal": {"area", "lab", "api", "iot", "fusion", "live", "notify", "db", "packs", "ui", "ai", "engine"},
    "fusion": {"area", "lab", "api", "live", "notify", "db", "packs", "ui", "ai", "engine"},
    "engine": {"area", "lab", "api", "live", "notify", "db", "packs", "ui", "ai"},
    "notify": {"area", "lab", "api", "iot", "temporal", "fusion", "live", "db", "packs", "ui", "ai", "engine"},
    "db": {"area", "lab", "api", "iot", "temporal", "fusion", "live", "notify", "ui", "ai", "engine"},  # load.py verifies and loads packs
    "packs": {"area", "lab", "api", "iot", "temporal", "fusion", "live", "notify", "ui", "ai", "engine"},  # repository reads db
    "live": {"area", "lab", "api", "ui", "packs", "db", "ai"},
    "ai": {"area", "lab", "api", "fusion", "notify", "db", "packs", "ui", "engine"},  # m16_14 (service AI)
    "ui": {"area", "lab"},  # top layer: reads every layer but lab (its own limits: frontend/tests/ops_check.py)
    # m17_1: read-only API of the React app; live = only lews.live.store, checked in backend/tests/api/test_readonly.py
    "api": {"lab", "iot", "temporal", "fusion", "engine", "notify", "ai", "ui"},
    # m17_2: the real lab node, apart from the simulated chain in both directions (only store -> db.migrate, KNOWN)
    "lab": {"area", "iot", "temporal", "fusion", "engine", "notify", "db", "live", "ai", "packs", "api", "ui"},
    # m17_5: area alert of the week = lsa2_8 x forecast rain, apart from the sensors in both directions; only the API
    # reads its bulletin
    "area": {"lab", "api", "iot", "temporal", "engine", "notify", "db", "live", "ai", "ui"},
}

# (file, imported module) -> reason. Gỡ dần; xem docs/kien_truc.md "Chỗ rối".
KNOWN = {
    ("backend/lews/notify/__main__.py", "lews.packs.data"): "lệnh replay đọc pack m16_1 (giữ)",
    ("backend/lews/live/worker.py", "lews.ai.client"): "R7 là dự báo chính của nút HYD_AI_2025, hỏi service ai qua HTTP (m17_7)",
    ("backend/lews/live/worker.py", "lews.ai.features"): "21 đặc trưng của R7, cùng hàm với ai_shadow (m17_7)",
    ("backend/lews/live/store.py", "lews.db.migrate"): "store áp migration 005 khi dùng PostgreSQL",
    ("backend/lews/lab/store.py", "lews.db.migrate"): "store áp migration 008, 009 khi dùng PostgreSQL",
    ("backend/lews/lab/message.py", "lews.notify.notifier"): "tin nhắn thử nghiệm của nút thật dùng lại kênh SMS/Zalo (m17_3)",
}


def src_imports():
    """(file relative to the repo, imported module) for every lews / lews_ui import in the two packages."""
    out = set()
    is_ours = lambda m: m == "lews_ui" or m.startswith(("lews.", "lews_ui."))
    for p in sorted([*SRC.rglob("*.py"), *UI.rglob("*.py")]):
        rel = p.relative_to(ROOT).as_posix()
        for node in ast.walk(ast.parse(p.read_text(encoding="utf-8"), filename=rel)):
            if isinstance(node, ast.ImportFrom) and node.level == 0 and node.module and is_ours(node.module):
                mods = [node.module]
                if node.module in ("lews_ui",) or node.module.count(".") == 1 and node.module.startswith("lews."):
                    mods = [f"{node.module}.{a.name}" for a in node.names]  # from lews.packs import data
                out.update((rel, m) for m in mods)
            elif isinstance(node, ast.Import):
                out.update((rel, a.name) for a in node.names if is_ours(a.name))
    return out


def package_of_file(rel: str) -> str:
    parts = rel.split("/")
    if parts[0] == "frontend":
        return "ui"
    return parts[2] if len(parts) > 3 else ""


def package_of_module(mod: str) -> str:
    return "ui" if mod.split(".")[0] == "lews_ui" else mod.split(".")[1]


IMPORTS = src_imports()


def test_every_package_has_a_layer():
    pkgs = {p.name for p in SRC.iterdir() if p.is_dir() and p.name != "__pycache__" and any(p.rglob("*.py"))} | {"ui"}
    missing = sorted(pkgs - set(FORBIDDEN))
    assert not missing, f"gói mới chưa xếp tầng trong FORBIDDEN: {missing} (cập nhật cả docs/kien_truc.md)"


def test_layer_rules():
    bad = []
    for rel, mod in sorted(IMPORTS):
        src_pkg, dst_pkg = package_of_file(rel), package_of_module(mod)
        if dst_pkg in FORBIDDEN.get(src_pkg, set()) and (rel, mod) not in KNOWN:
            bad.append(f"{rel} imports {mod} ({src_pkg} -> {dst_pkg} bị cấm)")
    assert not bad, "\n".join(bad)


def test_area_and_sensors_share_only_the_lsa_raster():
    """m17_5 S1: lews.area takes the lsa2_8 reader from fusion and nothing of the node levels; the API reads its files only."""
    seen = {(package_of_file(r), m) for r, m in IMPORTS}
    assert {m for p, m in seen if p == "area" and m.startswith("lews.fusion")} == {"lews.fusion.spatial_temporal.spatial_lookup"}
    assert {m for p, m in seen if p != "area" and m.startswith("lews.area")} == {"lews.area.bulletin"}


@pytest.mark.parametrize("key", sorted(KNOWN))
def test_known_exceptions_still_exist(key):
    assert key in IMPORTS, f"ngoại lệ {key} không còn trong code: xoá khỏi KNOWN ({KNOWN[key]})"


def test_core_packages_are_leaves_of_io():
    """iot, temporal, fusion read only config and data files they are given; they open no database or network."""
    banned = ("sqlalchemy", "psycopg", "streamlit", "urllib.request", "requests", "socket")
    bad = []
    for pkg in ("iot", "temporal", "fusion"):
        for p in sorted((SRC / pkg).rglob("*.py")):
            tree = ast.parse(p.read_text(encoding="utf-8"))
            for node in ast.walk(tree):
                names = ([a.name for a in node.names] if isinstance(node, ast.Import)
                         else [node.module or ""] if isinstance(node, ast.ImportFrom) else [])
                bad += [f"{p.relative_to(ROOT).as_posix()}: {n}" for n in names if n.startswith(banned)]
    assert not bad, "\n".join(bad)


def test_backend_never_imports_frontend():
    """sys_split2 G2: backend/lews has no import of lews_ui, and neither package imports experiments or src."""
    bad = [f"{r} imports {m}" for r, m in sorted(IMPORTS) if r.startswith("backend/") and m.split(".")[0] == "lews_ui"]
    for p in sorted([*SRC.rglob("*.py"), *UI.rglob("*.py")]):
        for node in ast.walk(ast.parse(p.read_text(encoding="utf-8"))):
            names = ([a.name for a in node.names] if isinstance(node, ast.Import)
                     else [node.module or ""] if isinstance(node, ast.ImportFrom) else [])
            bad += [f"{p.relative_to(ROOT).as_posix()}: {n}" for n in names if n.split(".")[0] in ("src", "experiments")]
    assert not bad, "\n".join(bad)
