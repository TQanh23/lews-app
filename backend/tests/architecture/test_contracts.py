"""m16_15 R1: contracts written in two places stay equal (artifacts/decisions/m16_15_plan.md section 1).

(a) the six live tables: db/migrations/005_live.sql (PostgreSQL) and src/live/store.py TABLES (SQLAlchemy, also
SQLite and the tests): same columns in the same order, same NOT NULL. Before m16_15 only the PostgreSQL tests (with
LEWS_DB_URL) could see a difference. (b) the order of the five levels in fusion, notify and the dashboard reader.
"""
import re
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
SQL = ROOT / "db" / "migrations" / "005_live.sql"


def sql_tables(text: str) -> dict:
    """{table: [(column, not_null)]} of the CREATE TABLE blocks (table constraints such as PRIMARY KEY (...) skipped)."""
    out = {}
    text = re.sub(r"--[^\n]*", "", text)
    for name, body in re.findall(r"CREATE TABLE (\w+) \((.*?)\n\);", text, flags=re.S):
        pk = set()
        m = re.search(r"^\s*PRIMARY KEY \(([^)]*)\)", body, flags=re.M)
        if m:
            pk = {c.strip() for c in m.group(1).split(",")}
        cols = []
        for line in body.splitlines():
            m = re.match(r"\s{4}(\w+)\s+(\w+)(.*)", line)
            if not m or m.group(1).upper() in ("PRIMARY", "CONSTRAINT", "UNIQUE", "FOREIGN", "CHECK"):
                continue
            col, rest = m.group(1), m.group(3)
            not_null = "NOT NULL" in rest or "PRIMARY KEY" in rest or col in pk
            cols.append((col, not_null))
        out[name] = cols
    return out


def added_columns(text: str) -> list:
    """[(column, not_null)] of the ADD COLUMN lines of a migration (m17_7)."""
    return [(c, "NOT NULL" in rest) for c, rest in re.findall(r"ADD COLUMN (\w+)([^\n]*)", text)]


def test_sql_parser_sees_six_tables():
    assert set(sql_tables(SQL.read_text(encoding="utf-8"))) == {"live_run", "live_packet", "live_rain", "live_state",
                                                                "live_alert", "live_service"}


@pytest.mark.parametrize("table", ["live_run", "live_packet", "live_rain", "live_state", "live_alert", "live_service"])
def test_live_tables_equal_migration(table):
    from lews.live.store import TABLES
    sql = sql_tables(SQL.read_text(encoding="utf-8"))[table]
    if table == "live_state":  # m17_7
        added = added_columns((SQL.parent / "010_live_forecast_source.sql").read_text(encoding="utf-8"))
        assert len(added) == 3
        sql += added
    t = {x.name: x for x in TABLES}[table]
    orm = [(c.name, not c.nullable) for c in t.columns]
    assert orm == sql, f"{table}: store.TABLES {orm} != migrations {sql}"


@pytest.mark.parametrize("table", ["lab_session", "lab_packet", "lab_alert", "lab_forecast"])
def test_lab_tables_equal_migration(table):
    """m17_2: lews/lab/store.py TABLES = 008_lab_node.sql + 009_lab_alert.sql + 011_lab_forecast.sql + 012_lab_level.sql, as for the live tables."""
    from lews.lab.store import TABLES
    text = [(SQL.parent / f).read_text(encoding="utf-8")
            for f in ("008_lab_node.sql", "009_lab_alert.sql", "011_lab_forecast.sql")]
    sql = {k: v for t in text for k, v in sql_tables(t).items()}
    level = (SQL.parent / "012_lab_level.sql").read_text(encoding="utf-8").split("ALTER TABLE lab_alert")
    sql["lab_forecast"] += added_columns(level[0])
    sql["lab_alert"] += added_columns(text[-1]) + added_columns(level[1])
    assert set(sql) == {t.name for t in TABLES}
    t = {x.name: x for x in TABLES}[table]
    assert [(c.name, not c.nullable) for c in t.columns] == sql[table]


def test_level_order_is_one_order():
    from lews.packs.data import ORDERED
    from lews.fusion.spatial_temporal.matrix_fusion import LEVEL_ORDER
    from lews.notify.events import LEVEL_ORDER as NOTIFY_ORDER
    assert tuple(LEVEL_ORDER) == tuple(NOTIFY_ORDER) == tuple(ORDERED)
