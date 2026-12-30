# lews-app: Landslide Early Warning System prototype (Yên Bái)

Source code of the LEWS prototype built for the graduation thesis (ĐATN): `backend/` holds the services (node simulator, IoT ingestion + QC + health, WSR detector, live loop, test notifications, weekly area alert, AI service, PostgreSQL), `frontend/` the operator app (React; the older Streamlit one is kept beside it).

> **Scope:** experimental prototype on simulated sensor data. It has **not** been field-validated and must not be used as an operational or life-safety warning system. The only hardware is one real node in a lab flume (made by Hoàng Khắc Anh Nhật), shown with its own three test levels (Normal, Warning, Critical) and test alert, never the levels NORMAL..DANGER of the simulated nodes. Levels and messages are test notifications to the operator.

## Two repositories

- **lews-app** (this repo): product source only.
- **[lews-system](https://github.com/TQanh23/lews-system)**: development and research. Plans and gates (`artifacts/decisions`, `artifacts/gates`), result packs, milestone scripts (`experiments/`, m11–m16, pwp), the dev app on port 8502 (run control, Mô phỏng with the HYDRUS mode, the m16_1 research pages). Every commit, path and gate result cited in the thesis before 18/12/2026 is looked up there.

This repo was split from lews-system at tag `pre-split-2026-12-17` (`516eb48`) with `git filter-repo` (history of the kept files preserved, hashes changed) and one restructuring commit. Plan, build script and gate: lews-system `artifacts/decisions/sys_split2_plan.md`, `experiments/split/`.

## Layout

```text
backend/
  lews/          Python package: iot (simulator, ingestion, QC, health, pipeline), temporal (W1, W3, WSR), fusion (sensor level,
                 lsa2_8 lookup, node state), engine (reservoir chain), live (simulator, worker, store, rain feed),
                 notify (Zalo / SMS / dry-run), ai (R7 service + shadow), lab (real lab node), area (weekly area alert), db (migrations, loader), packs (pack readers)
  config/        sensor contract v2, node registry, simulator_v1 (generated in lews-system), warning_config, notify_config
  db/migrations/ 001–012 SQL (never edit an applied file; add a new one)
  packs/         input data packs, byte-equal to lews-system: m16_1, m16_11, lsa2_8 rasters, m14_7 model manifest, GPM
  tests/         pytest (PostgreSQL tests behind the pg marker)
  Dockerfile, Dockerfile.ai
frontend/
  src/           operator app (React, default, port 8088)
  lews_ui/       old Streamlit operator app (port 8501, Docker profile old-ui): ops_app.py, ops_views/ (Tổng quan, Theo dõi nút, Thông báo, Giới thiệu), static/
  .streamlit/    local-only Streamlit config
  tests/
  Dockerfile, Dockerfile.web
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

Docker: copy `.env.example` to `.env`, set `POSTGRES_PASSWORD`, then `docker compose up -d --build`. It starts PostgreSQL, `loader`, `simulator`, `rainfeed`, `worker`, `area`, `api`, `ai` (images `lews-backend` / `lews-ai`) and `web`, the operator app (image `lews-web`), on `http://127.0.0.1:8088`. These services are off by default: the lab node (`--profile lab`, `--profile lab-bridge`, see below), the old Streamlit app `ops` (`docker compose --profile old-ui up -d --build`, `http://127.0.0.1:8501`) and the shadow scoring `ai_shadow` (`--profile shadow`). If port 5432 is taken on your machine, set `LEWS_DB_PORT` in `.env`. The simulator keeps presets `HYD_AI_2025`, `DEMO_I6` and `NOW_OPENMETEO` running (`LEWS_LIVE_AUTOSTART`; an older `.env` that sets it needs `HYD_AI_2025` added). `HYD_AI_2025` (m17_7, proof of concept) takes its level from the AI model R7 and falls back to the WSR rule when `ai` does not answer. The R7 model file (214 MB) is not in git: copy `results/m14_7/models/R7_s17.joblib` from lews-system to `backend/results/m14_7/models/`, otherwise `ai` answers `/health` with 503 and everything else runs. Notifications are dry-run unless `LEWS_NOTIFY_SEND=1` and `LEWS_LIVE_CHANNEL=sms|zalo` are in `.env` (and `LEWS_LIVE_AUTOSTART_SEND=1` for the autostart runs). PostgreSQL tests run only with `LEWS_DB_URL` set and reload the whole m16_1 pack into that database, so point it at a dev database.

## Two separate alerts (m17_5)

- **Areas that may slide in the next 7 days**: LSA class High (lsa2_8) × Open-Meteo forecast rain, per former district. `python -m lews.area now` from `backend/` (one bulletin), `serve` (every 3 h, Docker service `area`), `replay --date 2024-09-07` (a past week, for a demo in the dry season; choose it on the page). The threshold (80 mm in 72 h) is borrowed from the WSR rule and not validated: illustrative only, no message is sent. The replayed rain is stitched from the first hours of each model run and says nothing about 7-day forecast skill.
- **Sensor alerts**: each node on its own measurements, simulated nodes and the real one. The LSA class is no input. Levels of the simulated nodes: NORMAL, WARNING (WSR), DANGER (tilt W3), NODE_DEGRADED; the real node has its own three (below). On the node `HYD_AI_2025` WARNING comes from R7 (m17_7), with WSR as the fallback.

Neither reads the other. Before the first build with m17_5, stop the running runs (`python -m lews.live status`, then `stop <RUN_ID>`), so that no run mixes old fused levels with sensor levels.

## Real lab node (m17_2, m17_3, m17_6)

The page of the real node in the React app (tab "Nút thí nghiệm" under "Nút cảm biến", address `/nut-that`; plus one row on "Tổng quan" and its alerts on "Thông báo") shows one real sensor node in a flume, made by Hoàng Khắc Anh Nhật (ESP32, MPU6050, capacitive soil sensor, LoRa). It has its own service (`lews.lab`, port 8700) and tables, off by default, and never enters the levels or the messages of the simulated chain. Replay of a measured CSV, no hardware and no Docker, one window per command (the CSVs are not in this public repo):

```powershell
cd backend;  python -m lews.lab serve
cd backend;  python -m lews.lab replay results/lab/run3_2212.csv --speed 10
cd frontend; npm run dev        # open http://127.0.0.1:5173/nut-that
```

With the real node: start `server.js` as usual and run `python -m lews.lab bridge --source http://<address of the server.js machine>:5000` instead of `replay`. With Docker: `docker compose --profile lab up -d` (page on `http://127.0.0.1:8088/nut-that`), plus `--profile lab-bridge` and `LEWS_LAB_SOURCE` in `.env` for the bridge. The service has no login: keep it on 127.0.0.1 or inside the lab network.

Test alert (m17_3, m17_7): when the forecast gives at least 0.5 for a slide within 2 minutes, or, for a packet it cannot score, when the tilt changes by at least 0.3° in 20 s, the page shows a red bar until somebody presses "Xác nhận"; "Bật âm báo" adds a sound. A replay raises alerts too, marked as such. Neither the forecast nor the rule surely tells a slide from the vibration of the watering, and this is not an official warning. A test SMS or Zalo message is off by default and needs both `LEWS_LAB_CHANNEL=sms` (or `zalo`) and `LEWS_NOTIFY_SEND=1` in `.env`; a replay never sends.

Forecast (m17_7, experimental): a small model (`backend/packs/lab_forecast`, learned from 8 measured runs) on tilt, vibration and the probabilities of AI2 below. Without AI2 the tilt rule takes over by itself; `forecast: rule` in `backend/config/lab_node.yaml` switches the model off.

Levels (m17_8, experimental): each packet is Normal, Warning (the forecast or the tilt rule above) or Critical (a second small model, `backend/packs/lab_critical`, learned only from the simulated flume of Hoàng Khắc Anh Nhật, gives at least 0.5). An alert keeps the highest level it reached until it is acknowledged; at most two test messages per alert. Without AI2 there is no Critical. Critical does not mean that a slide is certain, a small slide may never reach it, and Normal does not mean safe. These are not the levels of the simulated nodes, nor the class of AI2.

AI2 (m17_6): the page also shows the class (Normal / Warning / Critical) that the model of Hoàng Khắc Anh Nhật (landside, module 8) gives each packet. It was trained on simulated data labelled by elapsed time and in the flume it follows the vibration, watering included: the class raises no alert and sends nothing. Put his `best_landslide_classifier.joblib` (not in git, SHA256 in `backend/packs/lab_ai2/manifest.json`) in `backend/results/lab/ai2/`; the profile `lab` starts it, and without Docker run `cd backend; python -m lews.lab ai2`. Without it the page says AI2 is off.

## Disk space of the live database

Each round of a looping preset stays in PostgreSQL (about 4 MB, about 1 GB per day when the stack runs all day). List the old rounds, then delete them:

```powershell
docker compose exec worker python -m lews.live prune          # only prints
docker compose exec worker python -m lews.live prune --yes    # keeps the 2 newest finished rounds of each node
```

It touches neither the running rounds, nor the current-time runs, nor the lab node (`lab_*`). `docker compose down -v` would delete all of them, the measured lab sessions included.

## Known limits

- QC thresholds: every live node, the m16_1 pack shown by default and the About page use the set `CALIBRATED_THIRD_PARTY_M12_30`. Only its stuck-sensor check was calibrated, and only on third-party data (Pukrongta, m12_30 `PARTIAL`); its other thresholds are still the placeholders of `PLACEHOLDER_UNCALIBRATED`, which stays the default of `run_pipeline`. No threshold was calibrated on the project's own sensors; levels are display states of a prototype; the truth used in simulation is model FS < 1, not observed landslides.
- The live node is simulated; with `NOW_*` presets only the rain is current (Open-Meteo weather-model data or IMERG/GSMaP via Earth Engine). Never call it real-time.
- R7 runs in shadow on a node outside its training domain (`OUT_OF_DOMAIN`): no lead or detection may be quoted from `ai_score`, and nothing in the warning chain reads it.
- `lews.packs.data` still holds readers for research packs (m16_5, m16_7, reports) used by the dev app in lews-system; without those packs they return empty.

## Licence and data

Code: see `pyproject.toml`. GPM IMERG: see the provider's terms. lsa2_8 susceptibility rasters: from the LSA v2 work in TQanh23/landslide_ai.
