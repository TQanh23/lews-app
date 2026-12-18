# CLAUDE.md

This file guides Claude Code when working in this repository.

## What this is

`lews-app` is the product source of the experimental Landslide Early Warning System (LEWS) prototype for Yên Bái, built for the graduation thesis (ĐATN). `backend/` = Python package `lews` (services), `frontend/` = package `lews_ui` (Streamlit operator app). It runs on simulated sensor data; there is no lab hardware.

It was split on 2026-12-18 from `TQanh23/lews-system` at tag `pre-split-2026-12-17` (`516eb48`) with `git filter-repo` plus one restructuring commit (sys_split2: plan `artifacts/decisions/sys_split2_plan.md`, build and gate scripts `experiments/split/` in lews-system). lews-system stays the development and research repo: plans, gates, `artifacts/`, `experiments/` (m11–m16, pwp), the dev app (port 8502: run control, Mô phỏng + HYDRUS, m16_1 research pages) and every SHA, path or gate result cited before the split. Do not add plans, gate results, research packs or milestone scripts here; they go to lews-system. `docs/kien_truc.md` maps every module to its service, tests and thesis chapter.

## Environment

- Windows, Python 3.12 in `.venv/`; `pip install -r requirements-lock.txt` then `pip install -e . --no-deps` (exact versions of the venv that passed the sys_split2 gate; numpy, pandas and scipy are also pinned in `pyproject.toml` because the golden simulator test compares bit for bit, sys_split2 D1). Do not upgrade them in passing.
- Tests: `python -m pytest -q -p no:cacheprovider` from the repo root (`pyproject.toml` sets `testpaths` and `pythonpath`); run one folder at a time on a low-memory machine. `backend/tests/db` carries the `pg` marker and is skipped unless `LEWS_DB_URL` is set; with it set, the session fixture migrates and reloads the whole m16_1 pack into that database, so point it at a dev database.
- Backend code is independent of the working directory: every path is anchored on `backend/` (`REPO = Path(__file__).resolve().parents[2]` in `lews/<pkg>/<module>.py`). Runtime output goes to `backend/results/` (gitignored): `m16_12/live.sqlite`, send logs, `m16_16/rain_feed_*.parquet`, `m14_7/models/R7_s17.joblib` (214 MB, copied from lews-system, `LEWS_AI_MODEL_DIR` to switch).
- Secrets only in `.env` (gitignored; see `.env.example`): `POSTGRES_PASSWORD`, optional `LEWS_DB_URL`, `LEWS_NOTIFY_SEND`, `LEWS_LIVE_CHANNEL`, `ZALO_*`, `SMSGW_*`.
- Docker: `docker compose up -d --build`. Images `lews-backend` (`backend/Dockerfile`: `loader`, `simulator`, `rainfeed`, `worker`, `ai_shadow`), `lews-ai` (`backend/Dockerfile.ai`: `ai`, port 8600) and `lews-frontend` (`frontend/Dockerfile`: `ops`, port 8501); `db` = `postgres:16.15` with `shm_size: 256mb` (m16_4 A1-D9/D11). Ports only on 127.0.0.1; `.dockerignore` is an allow-list; `backend/packs/` is inside the images. `docker compose down -v` removes the data volume.
- Without Docker: `cd backend; python -m lews.live up` (simulator + worker + operator app, SQLite unless `LEWS_LIVE_DB_URL`/`LEWS_DB_URL`); `cd frontend; streamlit run lews_ui/ops_app.py` for the app alone (reads `.streamlit/config.toml` from `frontend/`).

## Code layout

- **Layer rules** (`backend/tests/architecture/test_layers.py`): core `iot`, `temporal`, `fusion`, `engine` open no database or network; `live`, `notify`, `ai` are services; `db` and `packs` are data; `lews_ui` is the top layer. No backend module imports `lews_ui`, `src` or `experiments` (`test_backend_never_imports_frontend`). Exceptions are listed in `KNOWN` with a reason. `test_contracts.py` keeps `db/migrations/005_live.sql` equal to `lews/live/store.py` `TABLES` and the level order equal in fusion, notify and `packs/data.py`. A new package must be added to `FORBIDDEN`.
- `lews/iot/simulator/` (m13_1): node simulator, value-for-value equal to the m12_14 script (fixtures `backend/tests/fixtures/m13_1_golden/`). Per-site m, thresholds, noise and the GPM file list (SHA256, paths relative to `backend/`) come from `config/simulator_v1.yaml`, generated in lews-system; do not edit it by hand. Keep the rng draw order: G1 compares every value.
- `lews/iot/ingestion`, `quality`, `health`, `features`, `pipeline.py` (m12_1, m12_6, m12_30): payload v2, envelope parser, contract v2, quarantine, 10-min grid, QC flags, health states, `run_pipeline`. `PLACEHOLDER_UNCALIBRATED` stays the default; `CALIBRATED_THIRD_PARTY_M12_30` is opt-in.
- `lews/temporal/warning/detectors.py`: W1, W3, `ws_score`, `rain_sum`, `wsr` (κ = 1, r = 80 mm via `config/warning_config.yaml`).
- `lews/fusion/`: `fuse(spatial, temporal, w3_active, health_ok)` (health first → `NODE_DEGRADED`, then `SPATIAL_UNKNOWN`, the 3 × 3 matrix, W3 → at least `WARNING`), `spatial_lookup.SpatialLayer` (lsa2_8 rasters, SHA256 vs the manifest), `node_state.node_temporal_states`.
- `lews/engine/reservoir.py` (m16_15 R2): the reservoir chain of one simulated node and `process()` (run_pipeline → node_temporal_states → node_frame → level), shared by the simulator and the worker. `engine/batch.py` `run_states` = the batch run the live loop is checked against (`lews/live/check.py`); equal to lews-system `sim_runner.run_simulation(...)["states"]` (sys_split2 G5).
- `lews/live/` (m16_12, m16_13, m16_16): `store` (live tables, PostgreSQL or SQLite), `clock`, `simulator` (autostart presets, accelerated or real clock), `worker` (each bin written once, alerts PENDING before sending, never resent), `core.PRESETS`, `now`, `rainfeed` (Open-Meteo hourly, IMERG/GSMaP via Earth Engine on the host), CLI `python -m lews.live {up,simulator,worker,start,speed,stop,status,rainfeed}`. Live bins equal the batch run bin for bin.
- `lews/notify/` (m16_10): `alert_events` (RAISE, ESCALATE, cooldown), Zalo / SMS text (every text says simulated data, not an official warning), channels (dry-run, Zalo Bot, SMS Gateway for Android), JSONL send log. Real sending needs `LEWS_NOTIFY_SEND=1` and `--send`.
- `lews/ai/` (m16_14): R7 (m14_7 RF) behind FastAPI (`/health` 503 without a valid model, `/model`, `/predict`; manifest SHA256 + `feature_names_in_` checked), `shadow` scores the live node hourly into `ai_score` (`OUT_OF_DOMAIN`). The worker, `fuse()`, levels and notifications never read `ai_score` or import `lews.ai`. Never quote lead or detection from `ai_score`.
- `lews/db/` (m16_4): `migrate` (SHA256-locked migrations 001–007: add a new file, never edit one), `load` (m16_1 pack into 15 tables + `mv_node_part`, one transaction), `docs` (ERD).
- `lews/packs/` (moved from `src/dashboard/` in sys_split2): `data.py` (pack readers with SHA256 checks, `st.cache_data`), `repository.py` (parquet or PostgreSQL). The readers for research packs (m16_5, m16_7, reports) return empty here.
- `frontend/lews_ui/`: `ops_app.py` (entry), `ops_views/` (Tổng quan, Theo dõi nút, Thông báo, Giới thiệu), `ops.py` (shared readers, status bar, the only places that say "mô phỏng"), `live_charts.py`, `charts.py`, `maplayers.py`, `ui.py`, `static/` (vendored Leaflet/jQuery, 30 m map PNG). It reads the live tables and the packs only: no import of the core, `live.core`/`worker`/`simulator`, no `Store` write method (`frontend/tests/ops_check.py`). Wording "cập nhật liên tục", never "realtime".

## Conventions

- New text files with LF line endings; datasets as parquet. `backend/db/migrations/*.sql` stay LF (`.gitattributes`) so the recorded SHA256 match on Windows.
- Changes that need a pre-registered plan, a gate or a milestone label are planned in lews-system (`artifacts/decisions/`), implemented here, and their gate results recorded there.

## Scientific invariants: do not violate

1–3. **LSA invariants** (LSA v1 immutable, zero lookahead, locked evaluation protocol) apply to the LSA work in `TQanh23/landslide_ai`. This repo has no LSA code; the lsa2_8 rasters in `backend/packs/lsa2_8/` are read-only inputs. The project default seeds stay `[17, 29, 41, 53, 67]`.
4. **Provenance tags.** Every record is labelled `PHYSICAL_SENSOR_LAB` (the project's own lab sensor nodes), `THIRD_PARTY_SENSOR` (the published Pukrongta et al. LoRaWAN dataset, currently `Node1`/`Node2`), `SIMULATED_SENSOR`, `HISTORICAL_REMOTE_SENSING` or `HISTORICAL_EVENT`. Never mix simulated, third-party and lab sensor data without labelling it.
5. **No operational claims.** This is an experimental prototype that has not been field-validated. Reports and docs must not describe it as a deployable life-safety system.
6. **IoT sensor contract** (M11.6, M11.6 contract (`backend/config/sensor_contract_v2.yaml` here)): absolute UTC timestamps, 10-minute sampling, and missing values are kept and flagged as MISSING by QC. Compare floats in a NaN-aware way; the M11.5 "determinism mismatches" came from `NaN != NaN`. The reference QC/health implementation is `backend/lews/iot/quality/` and `backend/lews/iot/health/node_health.py` (ported from M11.4 in m12_1); the old QC stubs are no longer used. The thresholds in `backend/lews/iot/quality/thresholds.py` are `PLACEHOLDER_UNCALIBRATED` and may only be changed in a pre-registered calibration milestone.
7. **Model artifacts must match their training data.** Every new model artifact must ship with a manifest (training dataset path and SHA256, ordered feature list, threshold selection method) and a check that the model's feature count and feature names match the training dataset (e.g. `feature_names_in_` vs the dataset's predictor columns). A hash check alone is not sufficient: it only proves a file is unchanged, not what it is.

## Other notes

- `.agent/` (symlinked as `.agents/`) holds a gitignored collection of third-party agent skills. It is not project code.
