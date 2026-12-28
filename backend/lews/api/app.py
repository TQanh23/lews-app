"""The read-only API app (m17_1 plan section 5).

GET /api/health  200 {status OK, db} or 503 {status DB_DOWN}
GET /api/status  the status bar of every page: LIVE / PAUSED / DOWN, heartbeats, mode, data time and lag
GET /api/area    m17_5: the area alert of the week (files of lews.area, no database)
GET /api/nodes   one row per node: newest run, last processed bin, packets received / lost, last alert, map position
Database: LEWS_LIVE_DB_URL > LEWS_DB_URL > the SQLite file of m16_12 (lews.live.store.live_url), opened read only
(PostgreSQL default_transaction_read_only + statement_timeout; SQLite mode=ro). Never calls Store.ensure_schema (it
migrates) or a Store write method, never reads the AI shadow scores. Run: python -m lews.api (uvicorn, port 8000).
"""
import os
import sqlite3
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, HTTPException, Query, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, JSONResponse
from sqlalchemy import create_engine
from sqlalchemy.engine import make_url
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.pool import NullPool

from lews.api import queries, schemas, views
from lews.live.store import Store, live_url
from lews.packs import data

VERSION = "m17_1"
ENV_CORS = "LEWS_API_CORS_ORIGINS"
CORS_DEFAULT = "http://localhost:5173,http://127.0.0.1:5173"  # Vite dev server; deployed pages call /api same-origin
STATEMENT_TIMEOUT_MS = 3000
CACHE_STATIC = "public, max-age=86400"


def read_only_engine(url: str):
    """SQLAlchemy engine that cannot write: PostgreSQL rejects writes per transaction, SQLite opens the file read only."""
    u = make_url(url)
    if u.get_backend_name() == "sqlite":
        path = Path(u.database).resolve()
        if not path.exists():  # mode=ro never creates the file; say so instead of a bare "unable to open"
            raise FileNotFoundError(f"live database not found: {path}")
        uri = path.as_uri() + "?mode=ro"
        # "sqlite://" reads as an in-memory database, whose default pool closes connections other threads still use
        return create_engine("sqlite://", poolclass=NullPool,
                             creator=lambda: sqlite3.connect(uri, uri=True, timeout=30, check_same_thread=False))
    opts = f"-c TimeZone=UTC -c default_transaction_read_only=on -c statement_timeout={STATEMENT_TIMEOUT_MS}"
    return create_engine(url, connect_args={"options": opts}, pool_pre_ping=True)


def create_app(url: str | None = None) -> FastAPI:
    """url: database URL (default live_url()). A missing or unreachable database leaves the app up: every endpoint
    then answers 503 DB_DOWN, so the page can show the outage instead of failing."""
    app = FastAPI(title="LEWS API chỉ đọc (m17_1)", version=VERSION,
                  description="Prototype thử nghiệm trên dữ liệu mô phỏng. Chỉ đọc các bảng live_*; mức và tin nhắn là "
                              "thông báo thử nghiệm cho người vận hành, không phải cảnh báo chính thức.")
    origins = [o.strip() for o in os.environ.get(ENV_CORS, CORS_DEFAULT).split(",") if o.strip()]
    app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["GET"], allow_credentials=False)
    app.add_middleware(GZipMiddleware, minimum_size=1000)
    state = {"store": None, "error": None}
    try:
        state["store"] = Store(eng=read_only_engine(url or live_url()))
    except (FileNotFoundError, SQLAlchemyError, ValueError) as e:
        state["error"] = f"{type(e).__name__}: {e}"
    app.state.api = state

    def store() -> Store:
        if state["store"] is None:
            raise SQLAlchemyError(state["error"])
        return state["store"]

    @app.exception_handler(SQLAlchemyError)
    def db_down(_: Request, e: SQLAlchemyError):
        return JSONResponse({"detail": {"status": "DB_DOWN", "error": type(e).__name__}}, status_code=503,
                            headers={"Cache-Control": "no-store"})

    @app.middleware("http")
    async def no_store(request: Request, call_next):
        resp = await call_next(request)
        resp.headers.setdefault("Cache-Control", "no-store")  # live data: never served from a cache
        return resp

    @app.get("/api/health", response_model=schemas.Health)
    def health():
        st = store()
        st.ping()
        return {"status": "OK", "db": st.engine.dialect.name, "version": VERSION}

    @app.get("/api/status", response_model=schemas.Status)
    def status():
        return views.status(store())

    @app.get("/api/nodes", response_model=list[schemas.Node])
    def nodes():
        return views.nodes(store())

    @app.get("/api/nodes/{node_id}/states", response_model=schemas.States)
    def node_states(node_id: str, days: int = 7):
        if days not in queries.WINDOW_DAYS:
            raise HTTPException(422, f"days must be one of {queries.WINDOW_DAYS}")
        out = queries.states(store(), node_id, days)
        if out is None:
            raise HTTPException(404, "unknown node")
        return out

    @app.get("/api/alerts", response_model=schemas.AlertPage)
    def alerts(node_id: str | None = None, run_id: int | None = None, runs: Literal["latest", "earlier"] | None = None,
               status: str | None = None, include_backfill: bool = False,
               limit: int = Query(50, ge=1, le=200), cursor: str | None = None):
        # run_id: the node page shows its newest run only; older replay loops of the node would fill the page of 200
        # runs: the newest run of each node (as /api/nodes), or every other run
        try:
            cur = queries.decode_cursor(cursor) if cursor else None
        except ValueError as e:
            raise HTTPException(422, str(e)) from e
        statuses = [s.strip() for s in status.split(",") if s.strip()] if status else None
        node_ids = [s.strip() for s in node_id.split(",") if s.strip()] if node_id else None  # m17_1: Thông báo multiselect
        return queries.alerts(store(), node_ids=node_ids, run_id=run_id, runs=runs, statuses=statuses,
                              include_backfill=include_backfill, limit=limit, cur=cur)

    @app.get("/api/area", response_model=schemas.Area)
    def area():
        return queries.area()

    @app.get("/api/meta", response_model=schemas.Meta)
    def meta(response: Response):
        response.headers["Cache-Control"] = CACHE_STATIC
        return queries.meta()

    @app.get("/api/map", response_model=schemas.MapInfo)
    def map_info(response: Response):
        response.headers["Cache-Control"] = CACHE_STATIC
        return queries.map_info()

    @app.get("/api/map/districts")
    def map_districts(response: Response):
        response.headers["Cache-Control"] = CACHE_STATIC
        return {"type": "FeatureCollection", "features": data.districts()}

    @app.get("/api/map/base.png")
    def map_base_png():
        p = data.map_png()
        return FileResponse(p, media_type="image/png",
                            headers={"ETag": queries.file_etag(str(p)), "Cache-Control": CACHE_STATIC})

    @app.get("/api/map/30m.png")
    def map_30m_png():
        hi = data.map_30m_bounds()
        if not hi:
            raise HTTPException(404, "30m map not available")
        p = data.static_file(hi["file"])
        if not p.exists():
            raise HTTPException(404, "30m map not available")
        return FileResponse(p, media_type="image/png",
                            headers={"ETag": queries.file_etag(str(p)), "Cache-Control": CACHE_STATIC})

    return app
