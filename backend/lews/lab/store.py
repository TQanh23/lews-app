"""Storage of the lab node (m17_2, m17_3, m17_7, m17_8): tables of db/migrations/008, 009, 011 and 012 on PostgreSQL, or the same tables in SQLite.
URL: LEWS_LAB_DB_URL, else LEWS_DB_URL, else the SQLite file results/lab/lab.sqlite. Every timestamp is UTC.
"""
import os
import threading
from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy import (BigInteger, Column, DateTime, Float, Integer, MetaData, Table, Text, and_, create_engine, func,
                        insert, or_, select, update)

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
LAB_ALERT = Table(  # m17_3, db/migrations/009_lab_alert.sql
    "lab_alert", MD,
    Column("alert_id", BigInteger().with_variant(Integer, "sqlite"), primary_key=True, autoincrement=True),
    Column("session_id", BigInteger, nullable=False), Column("mode", Text, nullable=False),
    Column("packet_seq", BigInteger, nullable=False), Column("window_end_ms", BigInteger, nullable=False),
    Column("change_deg", Float, nullable=False), Column("raised_at", TS, nullable=False),
    Column("message_status", Text, nullable=False), Column("acked_at", TS), Column("handled_ms", BigInteger),
    Column("trigger", Text, nullable=False, server_default="RULE"), Column("p", Float),  # m17_7, migration 011
    Column("level", Text, nullable=False, server_default="WARNING"), Column("critical_packet_seq", BigInteger),  # m17_8, 012
    Column("critical_window_end_ms", BigInteger), Column("critical_p", Float), Column("critical_at", TS),
    Column("critical_message_status", Text))
LAB_FORECAST = Table(  # m17_7, db/migrations/011_lab_forecast.sql
    "lab_forecast", MD, Column("session_id", BigInteger, primary_key=True),
    Column("packet_seq", BigInteger, primary_key=True), Column("window_end_ms", BigInteger, primary_key=True),
    Column("p", Float), Column("ai2_warning", Float), Column("ai2_critical", Float),
    Column("source", Text, nullable=False), Column("reason", Text), Column("p_critical", Float))
TABLES = [LAB_SESSION, LAB_PACKET, LAB_ALERT, LAB_FORECAST]
SAME_PACKET = and_(*(LAB_FORECAST.c[k] == LAB_PACKET.c[k] for k in ("session_id", "packet_seq", "window_end_ms")))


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
            from lews.db.migrate import add_missing_columns
            self.engine = create_engine(url, connect_args={"timeout": 30})
            MD.create_all(self.engine)
            for table in (LAB_ALERT, LAB_FORECAST):  # a file written before m17_7 or m17_8
                add_missing_columns(self.engine, table)
        else:
            from lews.db.migrate import migrate
            self.engine = create_engine(url, connect_args={"options": "-c TimeZone=UTC"}, pool_pre_ping=True)
            migrate(self.engine)

    @staticmethod
    def _find(c, source: str, packet: dict, boot_count: int | None) -> tuple:
        """(boot session of the packet or None, is the packet already stored)."""
        received, end_ms = packet["received_at"].timestamp(), packet["window_end_ms"]
        boot = received - end_ms / 1000
        s, p = LAB_SESSION.c, LAB_PACKET.c
        known = c.execute(select(s.session_id, s.boot_epoch, s.max_end_ms)
                          .where(s.source == source, s.boot_count == boot_count)).mappings().all()
        i = core.pick_session(known, received, end_ms)
        if i is None and boot_count is not None:  # bootCount says it is the same boot: late and out of order
            late = [(abs(boot - k["boot_epoch"]), j) for j, k in enumerate(known)]
            i = min(late)[1] if late and min(late)[0] <= core.LATE_MAX_S else None
        found = known[i] if i is not None else None
        # received_at: a late packet sent again (bridge restarted) no longer passes pick_session, but is the same one
        stored = c.execute(select(p.session_id).join(LAB_SESSION, s.session_id == p.session_id).where(
            s.source == source, p.packet_seq == packet["packet_seq"], p.window_end_ms == end_ms,
            or_(p.session_id == (found and found["session_id"]), p.received_at == packet["received_at"])).limit(1)).first()
        return found, stored is not None

    def has(self, source: str, packet: dict, boot_count: int = None) -> bool:
        with self.engine.connect() as c:
            return self._find(c, source, packet, boot_count)[1]

    def add(self, session: dict, packet: dict, boot_count: int = None, fresh: bool = False, message: str = "OFF",
            forecast=None):
        """Store one packet in its boot session (opened when needed): (is it new, the alert it raised or took to Critical, or None).
        fresh: the packet may do so; message: status of the message of that step (OFF or PENDING).
        forecast: (rows of lews.lab.forecast.score) -> the lab_forecast columns of this packet, stored with it.
        session: source, transmission, provenance, node_id; packet: the lab_packet columns except the session and
        ingested_at."""
        end_ms, now = packet["window_end_ms"], datetime.now(timezone.utc)
        boot = packet["received_at"].timestamp() - end_ms / 1000
        s, p = LAB_SESSION.c, LAB_PACKET.c
        with self.lock, self.engine.begin() as c:
            found, stored = self._find(c, session["source"], packet, boot_count)
            if stored:
                return False, None
            if found is None:
                sid = c.execute(insert(LAB_SESSION).values(**session, boot_epoch=boot, max_end_ms=end_ms,
                                                           boot_count=boot_count, created_wall=now)
                                .returning(s.session_id)).scalar_one()
            else:
                sid = found["session_id"]
                c.execute(update(LAB_SESSION).where(s.session_id == sid).values(
                    boot_epoch=min(boot, found["boot_epoch"]), max_end_ms=max(end_ms, found["max_end_ms"])))
            c.execute(insert(LAB_PACKET).values(session_id=sid, **packet, ingested_at=now))
            if forecast:
                rows = c.execute(select(p.packet_seq, p.tilt_deg, p.dynamic_rms_g, p.gyro_rms_dps)
                                 .where(p.session_id == sid)).all()
                c.execute(insert(LAB_FORECAST).values(session_id=sid, packet_seq=packet["packet_seq"], window_end_ms=end_ms,
                                                      **forecast(rows)))
            return True, self._raise(c, sid, session, end_ms, message, now) if fresh else None

    def _raise(self, c, sid: int, session: dict, since_ms: int, message: str, now: datetime) -> dict | None:
        """At most one alert per session waits for its acknowledgement, at the highest level it reached (m17_8); same transaction
        as the packet."""
        p, a = LAB_PACKET.c, LAB_ALERT.c
        last = c.execute(select(LAB_ALERT).where(a.session_id == sid).order_by(a.alert_id.desc()).limit(1)).mappings().first()
        waiting = last and last["acked_at"] is None
        if waiting and last["level"] == "CRITICAL":
            return None
        rows = c.execute(select(p.window_end_ms, p.tilt_deg, p.packet_seq, LAB_FORECAST.c.p, LAB_FORECAST.c.p_critical)
                         .join(LAB_FORECAST, SAME_PACKET, isouter=True).where(p.session_id == sid)
                         .order_by(p.window_end_ms, p.packet_seq)).all()
        tilt = [(r[0], r[1]) for r in rows]
        change, prob = core.tilt_change(tilt), [r[3] for r in rows]
        level = core.levels(change, prob, [r[4] for r in rows])
        handled = c.execute(select(func.max(a.handled_ms)).where(a.session_id == sid)).scalar()
        i = (core.critical_packet(tilt, level, since_ms, handled) if waiting else
             core.alert_packet(tilt, level, since_ms, handled, core.LEVELS.index(last["level"]) if last else 0))
        if i is None:
            return None
        critical = {} if level[i] < 2 else {
            "level": "CRITICAL", "critical_packet_seq": rows[i][2], "critical_window_end_ms": rows[i][0], "critical_p": rows[i][4],
            "critical_at": now, "critical_message_status": message}
        if waiting:
            c.execute(update(LAB_ALERT).where(a.alert_id == last["alert_id"]).values(**critical))
            return {**last, **critical}
        if change[i] is None:  # forecast on a late clock: no packet within 20.5 s, but k-2 exists
            change[i] = abs(rows[i][1] - next(r[1] for r in rows if r[2] == rows[i][2] - 2))
        row = {"session_id": sid, "mode": "LIVE" if session["transmission"] == "RADIO" else "REPLAY",
               "packet_seq": rows[i][2], "window_end_ms": rows[i][0], "change_deg": change[i], "raised_at": now,
               "message_status": "OFF" if critical else message, "trigger": "RULE" if prob[i] is None else "AI", "p": prob[i],
               "level": "WARNING", **critical}
        return {**row, "alert_id": c.execute(insert(LAB_ALERT).values(**row).returning(a.alert_id)).scalar_one()}

    def alerts(self, limit: int = 50) -> list:
        """Newest first, with boot_epoch of the session (time of the packet = boot_epoch + window_end_ms)."""
        a, s = LAB_ALERT.c, LAB_SESSION.c
        q = (select(LAB_ALERT, s.boot_epoch, s.node_id).join(LAB_SESSION, s.session_id == a.session_id)
             .order_by(a.alert_id.desc()).limit(limit))
        with self.engine.connect() as c:
            return [dict(r) for r in c.execute(q).mappings()]

    def ack(self, alert_id: int) -> bool:
        """Acknowledge once (a second click changes nothing); False when there is no such alert."""
        a, s = LAB_ALERT.c, LAB_SESSION.c
        with self.lock, self.engine.begin() as c:
            sid = c.execute(select(a.session_id).where(a.alert_id == alert_id)).scalar()
            if sid is None:
                return False
            newest = c.execute(select(s.max_end_ms).where(s.session_id == sid)).scalar_one()
            c.execute(update(LAB_ALERT).where(a.alert_id == alert_id, a.acked_at.is_(None))
                      .values(acked_at=datetime.now(timezone.utc), handled_ms=newest))
        return True

    def message_status(self, status: str, alert_id: int = None, column: str = "message_status"):
        """Result of one message (column: message_status or critical_message_status); without alert_id: PENDING rows left by a
        stopped service (never sent again)."""
        a = LAB_ALERT.c
        where = a.alert_id == alert_id if alert_id is not None else a[column] == "PENDING"
        with self.engine.begin() as c:
            c.execute(update(LAB_ALERT).where(where).values({column: status}))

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
        """The packets with their forecast (p, p_critical, source, reason; all None when none was stored)."""
        p, f = LAB_PACKET.c, LAB_FORECAST.c
        q = (select(LAB_PACKET, f.p, f.p_critical, f.source, f.reason).join(LAB_FORECAST, SAME_PACKET, isouter=True)
             .where(p.session_id == session_id).order_by(p.window_end_ms, p.packet_seq))
        with self.engine.connect() as c:
            return [dict(r) for r in c.execute(q).mappings()]
