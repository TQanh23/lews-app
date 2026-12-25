"""The newest bulletins on disk: area_week_now.json (forecast) and area_week_replay.json (a past week, for the demo).
Written by lews.area.feed, read by the API. LEWS_AREA_DIR switches the folder."""
import json
import os
from functools import lru_cache
from pathlib import Path

import yaml

REPO = Path(__file__).resolve().parents[2]
ENV_DIR = "LEWS_AREA_DIR"
KINDS = ("now", "replay")


@lru_cache(maxsize=1)
def config() -> dict:
    return yaml.safe_load((REPO / "config" / "area_alert.yaml").read_text(encoding="utf-8"))["area_alert"]


def path(kind: str) -> Path:
    if kind not in KINDS:
        raise ValueError(f"kind {kind!r} not in {KINDS}")
    return Path(os.environ.get(ENV_DIR) or REPO / "results" / "m17_5") / f"area_week_{kind}.json"


def load(kind: str) -> dict | None:
    p = path(kind)
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else None


def save(kind: str, b: dict) -> Path:
    p = path(kind)
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_suffix(".tmp")
    tmp.write_text(json.dumps(b, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
    os.replace(tmp, p)  # the API never sees half a file
    return p
