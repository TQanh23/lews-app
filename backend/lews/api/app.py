"""The read-only API app (m17_1 plan section 5).

GET /api/health  200 {status OK, db} or 503 {status DB_DOWN}
GET /api/status  the status bar of every page: LIVE / PAUSED / DOWN, heartbeats, mode, data time and lag
GET /api/nodes   one row per node: newest run, last processed bin, packets received / lost, last alert, map position
Database: LEWS_LIVE_DB_URL > LEWS_DB_URL > the SQLite file of m16_12 (lews.live.store.live_url), opened read only
(PostgreSQL default_transaction_read_only + statement_timeout; SQLite mode=ro). Never calls Store.ensure_schema (it
migrates) or a Store write method, never reads the AI shadow scores. Run: python -m lews.api (uvicorn, port 8000).
"""
import os
import sqlite3
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import create_engine
from sqlalchemy.engine import make_url
from sqlalchemy.exc import SQLAlchemyError

from lews.api import schemas, views
from lews.live.store import Store, live_url

VERSION = "m17_1"
ENV_CORS = "LEWS_API_CORS_ORIGINS"
CORS_DEFAULT = "http://localhost:5173,http://127.0.0.1:5173"  # Vite dev server; deployed pages call /api same-origin
STATEMENT_TIMEOUT_MS = 3000


def read_only_engine(url: str):
    """SQLAlchemy engine that cannot write: PostgreSQL rejects writes per transaction, SQLite opens the file read only."""
    u = make_url(url)
    if u.get_backend_name() == "sqlite":
        path = Path(u.database).resolve()
        if not path.exists():  # mode=ro never creates the file; say so instead of a bare "unable to open"
            raise FileNotFoundError(f"live database not found: {path}")
        uri = path.as_uri() + "?mode=ro"
        return create_engine("sqlite://", creator=lambda: sqlite3.connect(uri, uri=True, timeout=30,
                                                                          check_same_thread=False))
    opts = f"-c TimeZone=UTC -c default_transaction_read_only=on -c statement_timeout={STATEMENT_TIMEOUT_MS}"
    return create_engine(url, connect_args={"options": opts}, pool_pre_ping=True)


def create_app(url: str = None) -> FastAPI:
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

    return app
