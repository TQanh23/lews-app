# Kiến trúc lews-app

Bản đồ module của sản phẩm sau khi tách (sys_split2, 18/12/2026, từ `lews-system` tag `pre-split-2026-12-17` = `516eb48`). Luật phân tầng ở dưới được kiểm bằng `backend/tests/architecture/` mỗi lần chạy pytest. Prototype thử nghiệm: chuỗi cảnh báo chạy trên dữ liệu mô phỏng, nút thật mới có một nút trong máng thí nghiệm (`lab`), chưa kiểm chứng ngoài thực địa.

Hai repo:

- **lews-app** (repo này): mã nguồn sản phẩm. `backend/` = gói Python `lews` (các service), cấu hình, migration, gói dữ liệu đầu vào; `frontend/` = app vận hành React (`src/`, mặc định, cổng 8088) và gói `lews_ui` (app Streamlit cũ, cổng 8501, profile `old-ui`).
- **lews-system**: kho dev và nghiên cứu. Plan, gate, `artifacts/`, `experiments/` (m11–m16, pwp), app dev 8502 (Mô phỏng + HYDRUS, Điều khiển mô phỏng, các trang nghiên cứu m16_1). Mọi SHA và kết quả gate đã trích trong ĐATN tra ở đó.

Hai cảnh báo tách riêng (m17_5), không bên nào đọc kết quả của bên kia. Khu vực trong tuần: `area` lấy lớp nhạy cảm cao của lsa2_8 và mưa dự báo 7 ngày, ra danh sách huyện cũ có thể sạt (minh họa, chưa kiểm chứng, không gửi tin). Sensor: từng nút tự ra mức theo số đo của nó, nút thật có luật và cảnh báo thử nghiệm riêng.

Đường của sensor: `simulator` dựng nút bằng `lews.iot.simulator` và ghi gói vào `live_packet`; `worker` đọc gói, chạy pipeline IoT → bộ phát hiện → mức của nút, ghi `live_state` và `live_alert`, rồi `notify` gửi tin; app vận hành chỉ đọc các bảng đó.

App vận hành mặc định là React (service `web`, http://127.0.0.1:8088), đọc qua `api`. App Streamlit cũ (service `ops`, cổng 8501, chỉ chạy khi bật `docker compose --profile old-ui up -d`) đọc thẳng PostgreSQL (hoặc SQLite) qua `lews.live.store` và `lews.packs`. Backend không bao giờ import frontend.

## Thư mục

| Đường dẫn | Nội dung |
|---|---|
| `backend/lews/` | `iot`, `temporal`, `fusion`, `engine`, `live`, `notify`, `ai`, `db`, `packs`, `api`, `lab`, `area` |
| `backend/config/` | `simulator_v1.yaml`, `warning_config.yaml`, `sensor_contract_v2.yaml`, `iot_node_registry.yaml`, `notify_config.yaml`, `lab_node.yaml`, `area_alert.yaml`, … |
| `backend/db/migrations/` | `001`–`012`, khoá SHA256 (không sửa file đã áp, thêm migration mới) |
| `backend/packs/` | gói đầu vào, bằng byte với lews-system: `m16_1/`, `m16_11/`, `lsa2_8/` (2 raster + manifest), `m14_7/` (manifest model, `selected.json`), `gpm_imerg_csv/` |
| `backend/results/` | output lúc chạy (SQLite live, log gửi tin, mưa Open-Meteo, model R7), bị gitignore |
| `backend/tests/` | test backend; `frontend/tests/` | test app vận hành |
| `backend/Dockerfile`, `Dockerfile.ai`, `frontend/Dockerfile.web`, `frontend/Dockerfile` | bốn image: `lews-backend`, `lews-ai`, `lews-web`, `lews-frontend` (app Streamlit cũ) |

Mã backend không phụ thuộc thư mục làm việc (mọi đường dẫn neo theo `backend/`).

## Tầng và luật import

| Tầng | Gói | Không được import |
|---|---|---|
| Lõi xử lý (hàm thuần, không mở CSDL hay mạng) | `iot`, `temporal`, `fusion`, `engine` | `live`, `notify`, `db`, `packs`, `ai`, `lews_ui`; `iot`/`temporal` không import `fusion`; `temporal` không import `iot` |
| Dịch vụ nền | `live` (simulator, worker), `notify`, `ai`, `api` (m17_1), `lab` (m17_2), `area` (m17_5) | `live` không import `packs`, `ai`, `db` (trừ `store` → `db.migrate` và `worker` → `ai.client`, `ai.features`, m17_7); `notify` không import lõi, `live`, `db`, `packs` (trừ CLI replay); `ai` không import `fusion`, `notify`, `db`, `packs`; `api` không import lõi, `notify`, `ai`, `lews_ui`, và trong `live` chỉ dùng `live.store`, trong `area` chỉ dùng `area.bulletin`. `area` chỉ import `fusion.spatial_temporal.spatial_lookup` và `packs.data`; chỉ `api` import `area`. Không tầng backend nào import `api`. `lab` chỉ import `db.migrate` và `notify.notifier` (kênh gửi tin, m17_3), và không gói nào import `lab` |
| Dữ liệu | `db` (+ migration), `packs` (đọc gói, kiểm SHA256; parquet hoặc PostgreSQL) | lõi, dịch vụ nền, `lews_ui`; `db` và `packs` dùng lẫn nhau (loader nạp gói, repository đọc CSDL) |
| Giao diện | `lews_ui` (frontend) | không giới hạn theo tầng; tự giới hạn ở `frontend/tests/ops_check.py` (không import lõi, `live.core/worker/simulator`, không gọi hàm ghi của `Store`) |

Ngoại lệ đang có nằm trong `KNOWN` của `backend/tests/architecture/test_layers.py`, mỗi cái có lý do. `test_backend_never_imports_frontend` chặn mọi import `lews_ui`, `src`, `experiments` từ backend. `test_contracts.py` giữ bằng nhau lược đồ bảng live (`005_live.sql`, `010_live_forecast_source.sql` và `lews/live/store.py`) và thứ tự 5 mức.

## Từng module

| Module | Làm gì | Vào → ra | Chạy ở | Test | Chương ĐATN |
|---|---|---|---|---|---|
| `iot/simulator` (m13_1) | Sinh một nút mô phỏng: mưa Markov hoặc GPM, 3 bể ẩm, biến dạng, cảm biến nhiễu và mất gói | `NodeConfig` → `SimNode` → gói payload v2 | simulator | `tests/iot/test_m13_1_simulator.py` | 4 |
| `iot/ingestion` (m12_6) | Giải mã payload 32 byte, envelope gateway, kiểm hợp đồng v2, cách ly gói lỗi hoặc trùng, lưới 10 phút | envelope → gói + quarantine → bảng dài | worker | `test_payload_v2`, `test_ingest_quarantine`, `test_regularize` | 3 |
| `iot/quality`, `iot/health` | Cờ QC (MISSING > OUTLIER > STUCK > VALID), sức khoẻ VALID/DEGRADED/FAILED | bảng dài → `quality_flag`, `health_state` | worker | `test_qc_priority`, `test_stuck_*`, `test_m12_30_*`, `test_health_transitions` | 3, 6 |
| `iot/pipeline.py`, `iot/features` | `run_pipeline`: giải mã → kiểm → lưới → QC → health; đặc trưng nhân quả | envelopes → `qc_health`, `features`, `quarantine` | worker | `test_pipeline_end_to_end`, `test_feature_causality` | 3 |
| `temporal/warning/detectors.py` | W1, W3, WS, R72, WSR (κ = 1, r = 80 mm) | chuỗi 10 phút → cờ báo động | worker | `test_m13_1_detectors`, `test_m15_2_wsr` | 3, 5 |
| `engine/reservoir.py`, `engine/batch.py` | Chuỗi xử lý một nút dùng chung: kiểm tham số, tiêm lỗi, `process()` = pipeline → trạng thái → `node_frame` → mức; `batch.run_states` = bản chạy một lần để so | gói nhận được → khung nút có mức | simulator, worker | `tests/live` (live bằng batch) | 3 |
| `fusion` | `node_state` (lớp thời gian, `health_ok`), `sensor_level` (m17_5: NORMAL, WARNING, DANGER, NODE_DEGRADED, không dùng LSA), `spatial_lookup` (lsa2_8). `fuse()` và ma trận 3 × 3 chỉ còn cho pack m16_1, vòng live không gọi nữa | `qc_health` + cờ → mức | worker | `tests/fusion` | 3 |
| `live` (m16_12, m16_16) | `store` (6 bảng), `clock`, `simulator`, `worker`, `core`, `now`, `rainfeed`, `check`, CLI | `live_run` → `live_packet`, `live_rain` → `live_state`, `live_alert` | simulator, worker, rainfeed | `tests/live`, `frontend/tests` | 3, 6 |
| `notify` (m16_10) | RAISE, ESCALATE, cooldown; tin Zalo, SMS ≤ 160 ký tự; DryRun, Zalo Bot, SMS Gateway; log không gửi lại | mức → sự kiện → tin | worker | `tests/notify` | 6 |
| `ai` (m16_14) | R7 (m14_7) thành service FastAPI; `shadow` chấm các nút khác, ghi `ai_score` (OUT_OF_DOMAIN, chỉ chạy song song). m17_7: R7 là dự báo chính của nút `HYD_AI_2025` (dữ liệu trong miền đã học); worker hỏi service mỗi giờ, không trả lời được thì giờ đó dùng WSR | đặc trưng giờ → p, alarm | ai, ai_shadow (profile `shadow`, mặc định tắt) | `tests/ai` (RF thay thế) | 5, 6 |
| `api` (m17_1) | API chỉ đọc cho app React: `/api/health`, `/api/status`, `/api/nodes` (`views.py` giữ nguyên ngữ nghĩa của `lews_ui/ops.py`); kết nối CSDL chỉ đọc, chỉ GET, không đọc `ai_score` | `live_*` → JSON | api (8000) | `tests/api`, `frontend/tests/test_g1_api_parity.py` | 6 |
| `area` (m17_5) | Cảnh báo khu vực trong tuần: ô 0,1° có lớp High của lsa2_8 và mưa 72 h lớn nhất trong 7 ngày tới ≥ 80 mm (mượn từ WSR, chưa kiểm chứng) → huyện cũ. `now`, `serve` (mưa dự báo), `replay --date` (tuần đã qua, để demo). Thiếu mưa thì không kết luận | lsa2_8 + Open-Meteo → `results/m17_5/area_week_*.json` → `/api/area` | area | `tests/area` | 3, 6 |
| `lab` (m17_2, m17_3, m17_7, m17_8) | Nút cảm biến thật trong máng của Hoàng Khắc Anh Nhật (PHYSICAL_SENSOR_LAB): nhận gói như `server.js`, chia phiên theo lần bật nguồn, `forecast` (m17_7) dự báo khả năng sạt trong 2 phút tới từ nghiêng, rung và xác suất của AI2; gói nào không tính được thì dùng luật nghiêng ≥ 0,3° trong 20 s; ba mức riêng của nút (m17_8): Critical khi mô hình thứ hai, chỉ học dữ liệu mô phỏng của Anh Nhật (`packs/lab_critical`), cho ≥ 0,5; Warning theo `forecast` hoặc luật; còn lại Normal (Critical không có nghĩa là chắc chắn sạt, Normal không có nghĩa là an toàn); cảnh báo thử nghiệm riêng, giữ tới khi người trực xác nhận (chưa phân biệt chắc đất sắp sạt với rung do tưới); `bridge` đọc từ `server.js`, `replay` phát lại CSV. Không QC m12_1, không có mức NORMAL..DANGER, không vào `live_alert`; tin SMS/Zalo thử nghiệm mặc định tắt; độ ẩm tương đối. `ai2` (m17_6): AI2 của Anh Nhật, xác suất là đầu vào của `forecast`, lớp của nó chỉ hiện trên trang, cảnh báo không đọc | JSON gói tin → `lab_session`, `lab_packet`, `lab_forecast`, `lab_alert` → JSON | lab (8700), lab_ai2 (8701), lab_bridge; mặc định tắt | `tests/lab` | 3, 6 |
| `db` (m16_4) | Migration có khoá SHA256, nạp gói m16_1 vào 15 bảng, ERD | gói → PostgreSQL | loader | `tests/db` (cần `LEWS_DB_URL`) | 3, 6 |
| `packs` | Đọc gói m16_1, m16_11 có kiểm SHA256; parquet hoặc PostgreSQL | file gói → DataFrame | loader, app vận hành | `tests/packs`, `tests/db/test_parity.py` | 6 |
| `lews_ui` (frontend) | Tổng quan, Theo dõi nút, Thông báo, Giới thiệu; chỉ đọc `live_*` và gói tĩnh | `live_*` → trang | ops (8501, profile `old-ui`, mặc định tắt) | `frontend/tests` | 6 |

## Đọc hệ thống theo một gói tin

1. `docker-compose.yml`: các service và thứ tự khởi động.
2. `backend/lews/live/core.py` (`PRESETS`, `source()`) và `backend/lews/engine/reservoir.py`: nút DEMO_I6 được dựng và xử lý thế nào; nút HYD_AI_2025 đọc từ `backend/packs/m17_7` và lấy mức từ R7 (`apply_ai`).
3. `backend/lews/live/simulator.py`: đồng hồ tăng tốc ghi gói vào `live_packet`.
4. `backend/lews/iot/pipeline.py`: năm bước; mở từng bước khi cần.
5. `backend/lews/temporal/warning/detectors.py` (`wsr`) và `backend/lews/fusion/warning/node_state.py`: lớp Medium từ đâu ra.
6. `backend/lews/fusion/warning/sensor_level.py`: toàn bộ luật ra mức. Cảnh báo khu vực là đường riêng: `backend/lews/area/rule.py`.
7. `backend/lews/live/worker.py`: mỗi nhịp, ghi mỗi bin một lần, tin PENDING trước khi gửi.
8. `backend/lews/notify/events.py` rồi `notifier.py`: khi nào gửi, vì sao không gửi lại.
9. `frontend/lews_ui/ops.py` và `ops_views/`: người vận hành thấy gì.
10. `backend/db/migrations/005_live.sql`: các bảng là hợp đồng giữa các service.
