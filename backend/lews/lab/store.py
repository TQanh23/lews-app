"""Storage of the lab node (m17_2): tables of db/migrations/008_lab_node.sql on PostgreSQL, or the same tables in SQLite.
URL: LEWS_LAB_DB_URL, else LEWS_DB_URL, else the SQLite file results/lab/lab.sqlite. Every timestamp is UTC.
"""
import os
import threading
from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy import (BigInteger, Column, DateTime, Float, Integer, MetaData, Table, Text, create_engine, func, insert,
                        or_, select, update)

from lews.lab import core

REPO = Path(__file__).resolve().parents[2]
SQLITE_DEFAULT = REPO / "results" / "lab" / "lab.sqlite"

MD = MetaData()
TS = DateTime(timezone=True)
LAB_SESSION = Table(
    "lab_session", MD,
    Column("session_id", BigInteger().with_variant(Integer, "sqlite"), primary_key=True, autoincrement=True),
    Column("source", Text, nullable=False), Column("transmission", Text, nullable=False),
    Column("provenance", Text, nullable=False), Column("node_id", Text, nullable=False),
    Column("boot_epoch", Float, nullable=False), Column("max_end_ms", BigInteger, nullable=False),
    Column("boot_count", BigInteger), Column("created_wall", TS, nullable=False))
LAB_PACKET = Table(
    "lab_packet", MD, Column("session_id", BigInteger, primary_key=True),
    Column("packet_seq", BigInteger, primary_key=True), Column("window_end_ms", BigInteger, primary_key=True),
    Column("window_start_ms", BigInteger, nullable=False), Column("soil_adc", Integer, nullable=False),
    *[Column(c, Float, nullable=False) for c in ("moisture_node_pct", "acc_g", "dynamic_rms_g", "dynamic_variance",
                                                 "gyro_rms_dps", "tilt_deg")],
    Column("received_at", TS, nullable=False), Column("ingested_at", TS, nullable=False))
TABLES = [LAB_SESSION, LAB_PACKET]


def utc(t: datetime) -> datetime:
    """SQLite returns naive values, stored as UTC."""
    return t.replace(tzinfo=timezone.utc) if t.tzinfo is None else t.astimezone(timezone.utc)


def lab_url() -> str:
    url = os.environ.get("LEWS_LAB_DB_URL") or os.environ.get("LEWS_DB_URL")
    if not url:
        SQLITE_DEFAULT.parent.mkdir(parents=True, exist_ok=True)
        url = f"sqlite:///{SQLITE_DEFAULT.as_posix()}"
    return url


class Store:
    def __init__(self, url: str = None):
        url = url or lab_url()
        self.lock = threading.Lock()  # one service process writes: choosing the session and inserting is one step
        if url.startswith("sqlite"):
            self.engine = create_engine(url, connect_args={"timeout": 30})
            MD.create_all(self.engine)
        else:
            from lews.db.migrate import migrate
            self.engine = create_engine(url, connect_args={"options": "-c TimeZone=UTC"}, pool_pre_ping=True)
            migrate(self.engine)

    def add(self, session: dict, packet: dict, boot_count: int = None) -> bool:
        """Store one packet in its boot session (opened when needed); False when it is already there.
        session: source, transmission, provenance, node_id; packet: the lab_packet columns except the session and
        ingested_at."""
        received, end_ms = packet["received_at"].timestamp(), packet["window_end_ms"]
        boot, now = received - end_ms / 1000, datetime.now(timezone.utc)
        s, p = LAB_SESSION.c, LAB_PACKET.c
        with self.lock, self.engine.begin() as c:
            known = c.execute(select(s.session_id, s.boot_epoch, s.max_end_ms)
                              .where(s.source == session["source"], s.boot_count == boot_count)).mappings().all()
            i = core.pick_session(known, received, end_ms)
            if i is None and boot_count is not None:  # bootCount says it is the same boot: late and out of order
                late = [(abs(boot - k["boot_epoch"]), j) for j, k in enumerate(known)]
                i = min(late)[1] if late and min(late)[0] <= core.LATE_MAX_S else None
            sid = known[i]["session_id"] if i is not None else None
            # received_at: a late packet sent again (bridge restarted) no longer passes pick_session, but is the same one
            if c.execute(select(p.session_id).join(LAB_SESSION, s.session_id == p.session_id).where(
                    s.source == session["source"], p.packet_seq == packet["packet_seq"], p.window_end_ms == end_ms,
                    or_(p.session_id == sid, p.received_at == packet["received_at"])).limit(1)).first():
                return False
            if sid is None:
                sid = c.execute(insert(LAB_SESSION).values(**session, boot_epoch=boot, max_end_ms=end_ms,
                                                           boot_count=boot_count, created_wall=now)
                                .returning(s.session_id)).scalar_one()
            else:
                c.execute(update(LAB_SESSION).where(s.session_id == sid).values(
                    boot_epoch=min(boot, known[i]["boot_epoch"]), max_end_ms=max(end_ms, known[i]["max_end_ms"])))
            c.execute(insert(LAB_PACKET).values(session_id=sid, **packet, ingested_at=now))
        return True

    def sessions(self, limit: int = 50, session_id: int = None) -> list:
        """Newest first, with the packet count and the window range of each session."""
        s, p = LAB_SESSION.c, LAB_PACKET.c
        q = (select(LAB_SESSION, func.count().label("n_packets"), func.min(p.window_end_ms).label("min_end_ms"),
                    func.max(p.ingested_at).label("last_ingested_at"))
             .join(LAB_PACKET, p.session_id == s.session_id).group_by(*LAB_SESSION.columns)
             .order_by(s.session_id.desc()).limit(limit))
        if session_id is not None:
            q = q.where(s.session_id == session_id)
        with self.engine.connect() as c:
            return [dict(r) for r in c.execute(q).mappings()]

    def packets(self, session_id: int) -> list:
        p = LAB_PACKET.c
        with self.engine.connect() as c:
            return [dict(r) for r in c.execute(select(LAB_PACKET).where(p.session_id == session_id)
                                               .order_by(p.window_end_ms, p.packet_seq)).mappings()]
