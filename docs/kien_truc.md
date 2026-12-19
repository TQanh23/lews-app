# Kiến trúc lews-app

Bản đồ module của sản phẩm sau khi tách (sys_split2, 18/12/2026, từ `lews-system` tag `pre-split-2026-12-17` = `516eb48`). Luật phân tầng ở dưới được kiểm bằng `backend/tests/architecture/` mỗi lần chạy pytest. Prototype thử nghiệm trên dữ liệu mô phỏng, chưa kiểm chứng ngoài thực địa.

Hai repo:

- **lews-app** (repo này): mã nguồn sản phẩm. `backend/` = gói Python `lews` (các service), cấu hình, migration, gói dữ liệu đầu vào; `frontend/` = gói `lews_ui` (app vận hành Streamlit, cổng 8501).
- **lews-system**: kho dev và nghiên cứu. Plan, gate, `artifacts/`, `experiments/` (m11–m16, pwp), app dev 8502 (Mô phỏng + HYDRUS, Điều khiển mô phỏng, các trang nghiên cứu m16_1). Mọi SHA và kết quả gate đã trích trong ĐATN tra ở đó.

Đường chính: `simulator` dựng nút bằng `lews.iot.simulator` và ghi gói vào `live_packet`; `worker` đọc gói, chạy pipeline IoT → bộ phát hiện → ghép mức, ghi `live_state` và `live_alert`, rồi `notify` gửi tin; app vận hành chỉ đọc các bảng đó.

FE/BE ở đây là tách thư mục và image Docker, không phải tách qua API: app vận hành là Streamlit chạy Python, đọc thẳng PostgreSQL (hoặc SQLite) qua `lews.live.store` và `lews.packs`. Backend không bao giờ import frontend.

## Thư mục

| Đường dẫn | Nội dung |
|---|---|
| `backend/lews/` | `iot`, `temporal`, `fusion`, `engine`, `live`, `notify`, `ai`, `lsa`, `db`, `packs` |
| `backend/config/` | `simulator_v1.yaml`, `warning_config.yaml`, `sensor_contract_v2.yaml`, `iot_node_registry.yaml`, `notify_config.yaml`, … |
| `backend/db/migrations/` | `001`–`006`, khoá SHA256 (không sửa file đã áp, thêm migration mới) |
| `backend/packs/` | gói đầu vào, bằng byte với lews-system: `m16_1/`, `m16_11/`, `lsa2_8/` (3 raster điểm, lớp, ngoài miền + ngưỡng + manifest), `lsa2_9/` (thẻ mô hình LSA, TRAIN đã mã hoá, điểm tham chiếu; từ landslide_ai), `m14_7/` (manifest model, `selected.json`), `gpm_imerg_csv/` |
| `backend/results/` | output lúc chạy (SQLite live, log gửi tin, mưa Open-Meteo, model R7), bị gitignore |
| `backend/tests/` | test backend; `frontend/tests/` | test app vận hành |
| `backend/Dockerfile`, `Dockerfile.ai`, `frontend/Dockerfile` | ba image: `lews-backend`, `lews-ai` (chạy `ai` và `lsa`), `lews-frontend` |

Mã backend không phụ thuộc thư mục làm việc (mọi đường dẫn neo theo `backend/`).

## Tầng và luật import

| Tầng | Gói | Không được import |
|---|---|---|
| Lõi xử lý (hàm thuần, không mở CSDL hay mạng) | `iot`, `temporal`, `fusion`, `engine` | `live`, `notify`, `db`, `packs`, `ai`, `lsa`, `lews_ui`; `iot`/`temporal` không import `fusion`; `temporal` không import `iot` |
| Dịch vụ nền | `live` (simulator, worker), `notify`, `ai`, `lsa` | `live` không import `packs`, `ai`, `db` (trừ `store` → `db.migrate`); `notify` không import lõi, `live`, `db`, `packs` (trừ CLI replay); `ai` không import `fusion`, `notify`, `db`, `packs`; `lsa` chỉ dùng `fusion.spatial_lookup` để đọc bản đồ lsa2_8, không import lõi khác, dịch vụ khác, `db`, `packs`; không tầng nào khác import `lsa` |
| Dữ liệu | `db` (+ migration), `packs` (đọc gói, kiểm SHA256; parquet hoặc PostgreSQL) | lõi, dịch vụ nền, `lews_ui`; `db` và `packs` dùng lẫn nhau (loader nạp gói, repository đọc CSDL) |
| Giao diện | `lews_ui` (frontend) | không giới hạn theo tầng; tự giới hạn ở `frontend/tests/ops_check.py` (không import lõi, `live.core/worker/simulator`, không gọi hàm ghi của `Store`) |

Ngoại lệ đang có nằm trong `KNOWN` của `backend/tests/architecture/test_layers.py`, mỗi cái có lý do. `test_backend_never_imports_frontend` chặn mọi import `lews_ui`, `src`, `experiments` từ backend. `test_contracts.py` giữ bằng nhau lược đồ bảng live (`005_live.sql` và `lews/live/store.py`) và thứ tự 5 mức.

## Từng module

| Module | Làm gì | Vào → ra | Chạy ở | Test | Chương ĐATN |
|---|---|---|---|---|---|
| `iot/simulator` (m13_1) | Sinh một nút mô phỏng: mưa Markov hoặc GPM, 3 bể ẩm, biến dạng, cảm biến nhiễu và mất gói | `NodeConfig` → `SimNode` → gói payload v2 | simulator | `tests/iot/test_m13_1_simulator.py` | 4 |
| `iot/ingestion` (m12_6) | Giải mã payload 32 byte, envelope gateway, kiểm hợp đồng v2, cách ly gói lỗi hoặc trùng, lưới 10 phút | envelope → gói + quarantine → bảng dài | worker | `test_payload_v2`, `test_ingest_quarantine`, `test_regularize` | 3 |
| `iot/quality`, `iot/health` | Cờ QC (MISSING > OUTLIER > STUCK > VALID), sức khoẻ VALID/DEGRADED/FAILED | bảng dài → `quality_flag`, `health_state` | worker | `test_qc_priority`, `test_stuck_*`, `test_m12_30_*`, `test_health_transitions` | 3, 6 |
| `iot/pipeline.py`, `iot/features` | `run_pipeline`: giải mã → kiểm → lưới → QC → health; đặc trưng nhân quả | envelopes → `qc_health`, `features`, `quarantine` | worker | `test_pipeline_end_to_end`, `test_feature_causality` | 3 |
| `temporal/warning/detectors.py` | W1, W3, WS, R72, WSR (κ = 1, r = 80 mm) | chuỗi 10 phút → cờ báo động | worker | `test_m13_1_detectors`, `test_m15_2_wsr` | 3, 5 |
| `engine/reservoir.py`, `engine/batch.py` | Chuỗi xử lý một nút dùng chung: kiểm tham số, tiêm lỗi, `process()` = pipeline → trạng thái → `node_frame` → mức; `batch.run_states` = bản chạy một lần để so | gói nhận được → khung nút có mức | simulator, worker | `tests/live` (live bằng batch) | 3 |
| `fusion` | `node_state` (lớp thời gian, `health_ok`), `fuse()` (5 mức, NODE_DEGRADED, SPATIAL_UNKNOWN), `spatial_lookup` (lsa2_8) | `qc_health` + cờ → mức | worker | `tests/fusion` | 3 |
| `live` (m16_12, m16_16) | `store` (6 bảng), `clock`, `simulator`, `worker`, `core`, `now`, `rainfeed`, `check`, CLI | `live_run` → `live_packet`, `live_rain` → `live_state`, `live_alert` | simulator, worker, rainfeed | `tests/live`, `frontend/tests` | 3, 6 |
| `notify` (m16_10) | RAISE, ESCALATE, cooldown; tin Zalo, SMS ≤ 160 ký tự; DryRun, Zalo Bot, SMS Gateway; log không gửi lại | mức → sự kiện → tin | worker | `tests/notify` | 6 |
| `ai` (m16_14) | R7 (m14_7) thành service FastAPI; `shadow` chấm nút trực tiếp, ghi `ai_score` (OUT_OF_DOMAIN, chỉ chạy song song) | đặc trưng giờ → p, alarm | ai, ai_shadow | `tests/ai` (RF thay thế) | 5, 6 |
| `lsa` (lsa2_9) | Mô hình LSA v2 (ExtraTrees lsa2_8) và bản đồ nhạy cảm Yên Bái thành service FastAPI có trang bản đồ demo; nạp mô hình chỉ khi tái lập đúng hai mã băm dự đoán của thẻ (TRAIN, điểm tham chiếu) | lon/lat hoặc x, y → điểm, lớp, cờ ngoài miền; 9 đặc trưng → điểm, lớp | lsa (8601) | `tests/lsa` (tái lập AUC Trạm Tấu lsa2_7 và capture lsa2_8 qua API) | 2, 5, 6 |
| `db` (m16_4) | Migration có khoá SHA256, nạp gói m16_1 vào 15 bảng, ERD | gói → PostgreSQL | loader | `tests/db` (cần `LEWS_DB_URL`) | 3, 6 |
| `packs` | Đọc gói m16_1, m16_11 có kiểm SHA256; parquet hoặc PostgreSQL | file gói → DataFrame | loader, app vận hành | `tests/packs`, `tests/db/test_parity.py` | 6 |
| `lews_ui` (frontend) | Tổng quan, Theo dõi nút, Thông báo, Giới thiệu; chỉ đọc `live_*` và gói tĩnh | `live_*` → trang | ops (8501) | `frontend/tests` | 6 |

## Đọc hệ thống theo một gói tin

1. `docker-compose.yml`: các service và thứ tự khởi động.
2. `backend/lews/live/core.py` (`PRESETS`, `source()`) và `backend/lews/engine/reservoir.py`: nút DEMO_I6 được dựng và xử lý thế nào.
3. `backend/lews/live/simulator.py`: đồng hồ tăng tốc ghi gói vào `live_packet`.
4. `backend/lews/iot/pipeline.py`: năm bước; mở từng bước khi cần.
5. `backend/lews/temporal/warning/detectors.py` (`wsr`) và `backend/lews/fusion/warning/node_state.py`: lớp Medium từ đâu ra.
6. `backend/lews/fusion/spatial_temporal/matrix_fusion.py`: toàn bộ luật ra mức.
7. `backend/lews/live/worker.py`: mỗi nhịp, ghi mỗi bin một lần, tin PENDING trước khi gửi.
8. `backend/lews/notify/events.py` rồi `notifier.py`: khi nào gửi, vì sao không gửi lại.
9. `frontend/lews_ui/ops.py` và `ops_views/`: người vận hành thấy gì.
10. `backend/db/migrations/005_live.sql`: các bảng là hợp đồng giữa các service.
