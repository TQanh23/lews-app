-- sys_split2 D5 (local gate 2026-12-18): 005_live.sql and 006_ai_score.sql left most columns without COMMENT ON, so
-- tests/db/test_schema.py::test_every_table_and_column_has_a_comment failed on PostgreSQL (also at tag
-- pre-split-2026-12-17). Applied files are SHA256-locked (lews.db.migrate), so the comments are added here. Comments
-- only: no table, column, constraint or data changes. Simulated data; no operational claim.

COMMENT ON COLUMN live_run.run_id IS 'Khóa lần chạy (tự tăng).';
COMMENT ON COLUMN live_run.created_wall IS 'Giờ thật lúc yêu cầu lần chạy được ghi.';
COMMENT ON COLUMN live_run.status IS 'REQUESTED → RUNNING → FINISHED; STOPPED khi người dùng dừng; FAILED khi simulator hoặc worker lỗi (lý do ở detail).';
COMMENT ON COLUMN live_run.preset IS 'Tên preset trong lews.live.core.PRESETS (ví dụ DEMO_I6, NOW_OPENMETEO); NULL nếu tham số nhập tay.';
COMMENT ON COLUMN live_run.stop_requested IS 'Người dùng yêu cầu dừng; simulator chuyển sang STOPPED.';
COMMENT ON COLUMN live_run.node_id IS 'Mã nút mô phỏng do simulator dựng (SIMULATED_SENSOR).';
COMMENT ON COLUMN live_run.spatial_class IS 'Lớp nhạy cảm không gian lsa2_8 tại vị trí nút (đầu vào của fuse()).';
COMMENT ON COLUMN live_run.rain_provenance IS 'Nguồn gốc mưa của lần chạy: HISTORICAL_REMOTE_SENSING (GPM, IMERG, GSMaP), WEATHER_MODEL (Open-Meteo) hoặc SIMULATED (Markov).';
COMMENT ON COLUMN live_run.provenance IS 'Nguồn gốc số liệu nút; luôn SIMULATED_SENSOR (bất biến 4).';
COMMENT ON COLUMN live_run.t0_utc IS 'Thời điểm UTC của bin 0.';
COMMENT ON COLUMN live_run.n_bins IS 'Tổng số bin 10 phút của lần chạy (số ngày × 144).';
COMMENT ON COLUMN live_run.backfill_bins IS 'Số bin phát ngay lúc bắt đầu; sự kiện trước mốc này là BACKFILL, không gửi.';
COMMENT ON COLUMN live_run.anchor_bin IS 'Bin (số thực) tại anchor_wall; đặt lại khi đổi tốc độ.';
COMMENT ON COLUMN live_run.worker_done IS 'Worker đã ghi xong mọi bin của lần chạy (hoặc lần chạy hỏng).';
COMMENT ON COLUMN live_run.started_wall IS 'Giờ thật simulator chuyển lần chạy sang RUNNING.';
COMMENT ON COLUMN live_run.finished_wall IS 'Giờ thật lần chạy kết thúc (FINISHED, STOPPED hoặc FAILED).';
COMMENT ON COLUMN live_run.detail IS 'Lý do chờ hoặc lỗi gần nhất (ví dụ chưa có mưa, tên ngoại lệ); NULL khi bình thường.';

COMMENT ON COLUMN live_packet.run_id IS 'Lần chạy (live_run).';
COMMENT ON COLUMN live_packet.bin IS 'Chỉ số bin 10 phút tính từ t0_utc.';
COMMENT ON COLUMN live_packet.ts_utc IS 'Thời điểm đo UTC của bin.';
COMMENT ON COLUMN live_packet.gateway_id IS 'Mã gateway mô phỏng trong phong bì gói tin.';
COMMENT ON COLUMN live_packet.payload_hex IS 'Payload v2 dạng hex (config/sensor_contract_v2.yaml), chưa giải mã, chưa QC.';

COMMENT ON COLUMN live_rain.run_id IS 'Lần chạy (live_run).';
COMMENT ON COLUMN live_rain.bin IS 'Chỉ số bin 10 phút tính từ t0_utc.';
COMMENT ON COLUMN live_rain.ts_utc IS 'Thời điểm UTC của bin.';
COMMENT ON COLUMN live_rain.rain_mm IS 'Mưa trong bin (mm); NULL khi nguồn chưa có số liệu.';

COMMENT ON COLUMN live_state.run_id IS 'Lần chạy (live_run).';
COMMENT ON COLUMN live_state.bin IS 'Chỉ số bin 10 phút tính từ t0_utc.';
COMMENT ON COLUMN live_state.ts_utc IS 'Thời điểm UTC của bin.';
COMMENT ON COLUMN live_state.value_20 IS 'Độ ẩm đất 20 cm sau QC (mô phỏng); NULL khi mất gói hoặc bị QC loại.';
COMMENT ON COLUMN live_state.value_40 IS 'Độ ẩm đất 40 cm sau QC (mô phỏng).';
COMMENT ON COLUMN live_state.value_60 IS 'Độ ẩm đất 60 cm sau QC (mô phỏng); đầu vào ws_score.';
COMMENT ON COLUMN live_state.value_tilt IS 'Độ nghiêng sau QC (mô phỏng); đầu vào W3.';
COMMENT ON COLUMN live_state.rain_10min IS 'Mưa trong bin (mm), lấy từ live_rain.';
COMMENT ON COLUMN live_state.rain_72h IS 'Tổng mưa 72 h (mm); NULL nếu thiếu bất kỳ bin nào trong 432 bin.';
COMMENT ON COLUMN live_state.ws_score IS 'Điểm độ ẩm 60 cm so với cực đại 30 ngày (m14_3).';
COMMENT ON COLUMN live_state.wsr_score IS 'Điểm WSR = min(ws + κ, R72 − r), κ = 1, r = 80 mm (config/warning_config.yaml).';
COMMENT ON COLUMN live_state.w1_alarm IS 'W1 (độ ẩm tương đối, m12_8) đang báo.';
COMMENT ON COLUMN live_state.w3_alarm IS 'W3 (độ nghiêng, m12_7) đang báo; kéo mức ghép lên ít nhất WARNING.';
COMMENT ON COLUMN live_state.wsr_alarm IS 'WSR đang báo (quy tắc độ ẩm chính, lớp thời gian Medium).';
COMMENT ON COLUMN live_state.quality_flag_60 IS 'Cờ QC của cảm biến 60 cm (lews.iot.quality).';
COMMENT ON COLUMN live_state.quality_flag_tilt IS 'Cờ QC của cảm biến nghiêng.';
COMMENT ON COLUMN live_state.health_60 IS 'Trạng thái sức khỏe cảm biến 60 cm (lews.iot.health).';
COMMENT ON COLUMN live_state.health_tilt IS 'Trạng thái sức khỏe cảm biến nghiêng.';
COMMENT ON COLUMN live_state.health_ok IS 'Nút đủ khỏe để xếp mức; false thì mức là NODE_DEGRADED.';
COMMENT ON COLUMN live_state.temporal_class IS 'Lớp thời gian Low/Medium/High/UNKNOWN (node_temporal_states).';
COMMENT ON COLUMN live_state.level IS 'Mức ghép không gian × thời gian của fuse(); mức mô phỏng, không phải cảnh báo chính thức.';

COMMENT ON COLUMN live_alert.run_id IS 'Lần chạy (live_run).';
COMMENT ON COLUMN live_alert.event_id IS 'Mã sự kiện của alert_events (m16_10); khóa chống gửi lại.';
COMMENT ON COLUMN live_alert.ts_utc IS 'Thời điểm UTC của bin làm mức đổi.';
COMMENT ON COLUMN live_alert.level IS 'Mức mới.';
COMMENT ON COLUMN live_alert.prev_level IS 'Mức trước đó.';
COMMENT ON COLUMN live_alert.kind IS 'RAISE: vượt ngưỡng tối thiểu; ESCALATE: lên cao hơn mức đã báo; DEGRADED: nút suy giảm (mặc định tắt).';
COMMENT ON COLUMN live_alert.decision IS 'NOTIFY: gửi; COOLDOWN: trong thời gian chờ, không gửi.';
COMMENT ON COLUMN live_alert.channel IS 'Kênh gửi: dry_run, zalo hoặc sms.';
COMMENT ON COLUMN live_alert.mode IS 'dry_run hoặc send (gửi thật cần LEWS_NOTIFY_SEND=1, worker --send và send_requested).';
COMMENT ON COLUMN live_alert.text IS 'Nội dung tin; luôn ghi rõ số liệu mô phỏng, không phải cảnh báo chính thức.';
COMMENT ON COLUMN live_alert.deliveries IS 'Kết quả từng người nhận: recipient, status, detail (bí mật đã che).';
COMMENT ON COLUMN live_alert.state_written_wall IS 'Giờ thật worker ghi bin gây ra sự kiện.';
COMMENT ON COLUMN live_alert.detected_wall IS 'Giờ thật worker phát hiện sự kiện (ghi PENDING trước khi gửi).';
COMMENT ON COLUMN live_alert.done_wall IS 'Giờ thật gửi xong hoặc bỏ qua; NULL khi còn PENDING.';

COMMENT ON COLUMN live_service.service IS 'Tên dịch vụ: simulator, worker, ai_shadow.';
COMMENT ON COLUMN live_service.updated_wall IS 'Giờ thật của nhịp tim gần nhất; trang vận hành dùng để báo LIVE/PAUSED/DOWN.';
COMMENT ON COLUMN live_service.detail IS 'Mô tả ngắn trạng thái dịch vụ (số lần chạy, kênh, AI_OK/AI_DOWN, lỗi gần nhất).';

COMMENT ON COLUMN ai_score.run_id IS 'Lần chạy (live_run).';
COMMENT ON COLUMN ai_score.bin IS 'Bin cuối của giờ k (= 6k + 5).';
COMMENT ON COLUMN ai_score.ts_utc IS 'Thời điểm UTC của bin cuối giờ k.';
COMMENT ON COLUMN ai_score.tau IS 'Ngưỡng tau của R7 (m14_7_selected.json) dùng để tính alarm.';
COMMENT ON COLUMN ai_score.model IS 'Tên mô hình do service trả về (m14_7_R7).';
COMMENT ON COLUMN ai_score.model_sha256 IS 'SHA256 file mô hình service đã nạp và kiểm theo manifest.';
COMMENT ON COLUMN ai_score.role IS 'Luôn SHADOW: chạy song song, không vào mức hay thông báo.';
COMMENT ON COLUMN ai_score.output_type IS 'Luôn MODEL_OUTPUT (xác suất của mô hình, không phải nhãn hay cảnh báo).';
