# lews-app: Landslide Early Warning System prototype (Yên Bái)

Source code of the LEWS prototype built for the graduation thesis (ĐATN): `backend/` holds the services (node simulator, IoT ingestion + QC + health, WSR detector, spatio-temporal fusion, live loop, test notifications, AI shadow service, PostgreSQL), `frontend/` the operator app (Streamlit).

> **Scope:** experimental prototype on simulated sensor data. It has **not** been field-validated and must not be used as an operational or life-safety warning system. There is no lab hardware. Levels and messages are test notifications to the operator.

## Two repositories

- **lews-app** (this repo): product source only.
- **[lews-system](https://github.com/TQanh23/lews-system)**: development and research. Plans and gates (`artifacts/decisions`, `artifacts/gates`), result packs, milestone scripts (`experiments/`, m11–m16, pwp), the dev app on port 8502 (run control, Mô phỏng with the HYDRUS mode, the m16_1 research pages). Every commit, path and gate result cited in the thesis before 18/12/2026 is looked up there.

This repo was split from lews-system at tag `pre-split-2026-12-17` (`516eb48`) with `git filter-repo` (history of the kept files preserved, hashes changed) and one restructuring commit. Plan, build script and gate: lews-system `artifacts/decisions/sys_split2_plan.md`, `experiments/split/`.

## Layout

```text
backend/
  lews/          Python package: iot (simulator, ingestion, QC, health, pipeline), temporal (W1, W3, WSR), fusion (fuse(),
                 lsa2_8 lookup, node state), engine (reservoir chain), live (simulator, worker, store, rain feed),
                 notify (Zalo / SMS / dry-run), ai (R7 service + shadow), db (migrations, loader), packs (pack readers)
  config/        sensor contract v2, node registry, simulator_v1 (generated in lews-system), warning_config, notify_config
  db/migrations/ 001–007 SQL (never edit an applied file; add a new one)
  packs/         input data packs, byte-equal to lews-system: m16_1, m16_11, lsa2_8 rasters, m14_7 model manifest, GPM
  tests/         pytest (PostgreSQL tests behind the pg marker)
  Dockerfile, Dockerfile.ai
frontend/
  lews_ui/       operator app: ops_app.py, ops_views/ (Tổng quan, Theo dõi nút, Thông báo, Giới thiệu), static/
  .streamlit/    local-only Streamlit config
  tests/
  Dockerfile
docs/kien_truc.md   module map, layer rules, reading order (Vietnamese)
docker-compose.yml
```

Runtime output (`backend/results/`: SQLite live database, send logs, rain feeds, the R7 model file) is gitignored. Backend code does not depend on the working directory.

## Quick start (Windows, Python 3.12)

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements-lock.txt   # exact versions (sys_split2 D1)
pip install -e . --no-deps
python -m pytest -q -p no:cacheprovider backend/tests/iot   # one folder at a time on a low-memory machine
cd backend; python -m lews.live up                          # simulator + worker + operator app http://127.0.0.1:8501 (SQLite)
cd frontend; streamlit run lews_ui/ops_app.py               # operator app alone
```

Docker: copy `.env.example` to `.env`, set `POSTGRES_PASSWORD`, then `docker compose up -d --build`. It starts PostgreSQL, `loader`, `simulator`, `rainfeed`, `worker`, `ai`, `ai_shadow` (image `lews-backend` / `lews-ai`) and `ops` (image `lews-frontend`) on `http://127.0.0.1:8501`. The simulator keeps presets `DEMO_I6` and `NOW_OPENMETEO` running (`LEWS_LIVE_AUTOSTART`). The R7 model file (214 MB) is not in git: copy `results/m14_7/models/R7_s17.joblib` from lews-system to `backend/results/m14_7/models/`, otherwise `ai` answers `/health` with 503 and everything else runs. The LSA service (`lsa`, http://127.0.0.1:8601: Yên Bái susceptibility map of LSA v2 with a demo map page and an API) needs the lsa2_8 model file: copy `models/lsa/v2/lsa_v2_et_yenbai_lsa2_8.joblib` from landslide_ai to `backend/results/lsa2_8/models/` (or run landslide_ai `experiments/lsa/v2/lsa2_9/run_lsa2_9_package.py` and copy its refit), otherwise `/health` answers 503 and the map lookups still work. Without Docker: `cd backend; python -m lews.lsa serve`. Notifications are dry-run unless `LEWS_NOTIFY_SEND=1` and `LEWS_LIVE_CHANNEL=sms|zalo` are in `.env` (and `LEWS_LIVE_AUTOSTART_SEND=1` for the autostart runs). PostgreSQL tests run only with `LEWS_DB_URL` set and reload the whole m16_1 pack into that database, so point it at a dev database.

## Known limits

- QC thresholds stay `PLACEHOLDER_UNCALIBRATED` (the m12_30 dict is opt-in); fused levels are display states of a prototype; the truth used in simulation is model FS < 1, not observed landslides.
- The live node is simulated; with `NOW_*` presets only the rain is current (Open-Meteo weather-model data or IMERG/GSMaP via Earth Engine). Never call it real-time.
- R7 runs in shadow on a node outside its training domain (`OUT_OF_DOMAIN`): no lead or detection may be quoted from `ai_score`, and nothing in the warning chain reads it.
- `lews.packs.data` still holds readers for research packs (m16_5, m16_7, reports) used by the dev app in lews-system; without those packs they return empty.

## Licence and data

Code: see `pyproject.toml`. GPM IMERG: see the provider's terms. lsa2_8 susceptibility rasters: from the LSA v2 work in TQanh23/landslide_ai.
