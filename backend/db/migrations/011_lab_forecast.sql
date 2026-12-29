-- m17_7 (lews-system artifacts/decisions/m17_7_plan_amendment_A2.md section 4): forecast of the real lab node, one row per
-- packet, written with the packet and never scored again. Written by lews.lab only (= LAB_FORECAST and LAB_ALERT of
-- lews/lab/store.py); a session of before m17_7, or of a service with `forecast: rule`, has no rows.

CREATE TABLE lab_forecast (
    session_id     bigint NOT NULL,
    packet_seq     bigint NOT NULL,
    window_end_ms  bigint NOT NULL,
    p              double precision CHECK (p >= 0 AND p <= 1),
    ai2_warning    double precision,
    ai2_critical   double precision,
    source         text NOT NULL CONSTRAINT ck_lab_forecast_source CHECK (source IN ('AI', 'RULE')),
    reason         text CONSTRAINT ck_lab_forecast_reason CHECK (reason IN ('WARMUP', 'GAP', 'AI2_OFF', 'AI2_FILE', 'MODEL')),
    PRIMARY KEY (session_id, packet_seq, window_end_ms),
    FOREIGN KEY (session_id, packet_seq, window_end_ms)
        REFERENCES lab_packet (session_id, packet_seq, window_end_ms) ON DELETE CASCADE,
    CONSTRAINT ck_lab_forecast_p CHECK ((source = 'AI') = (p IS NOT NULL) AND (source = 'RULE') = (reason IS NOT NULL))
);

ALTER TABLE lab_alert
    ADD COLUMN trigger text NOT NULL DEFAULT 'RULE' CONSTRAINT ck_lab_alert_trigger CHECK (trigger IN ('AI', 'RULE')),
    ADD COLUMN p double precision;

COMMENT ON TABLE lab_forecast IS 'Dự báo từng gói của nút thật (m17_7): mô hình nhỏ có đầu vào từ AI2, hoặc luật nghiêng khi mô hình không tính được. Ghi lúc gói tới, không chấm lại. Mô hình thử nghiệm học từ 8 lần đo.';
COMMENT ON COLUMN lab_forecast.session_id IS 'Phiên (lab_session).';
COMMENT ON COLUMN lab_forecast.packet_seq IS 'packetSeq của gói.';
COMMENT ON COLUMN lab_forecast.window_end_ms IS 'Cuối cửa sổ đo của gói, theo millis() của nút.';
COMMENT ON COLUMN lab_forecast.p IS 'Điểm "sạt trong 2 phút tới" của mô hình m17_7_flume_logistic_ai2_aug_v1; NULL khi gói dùng luật.';
COMMENT ON COLUMN lab_forecast.ai2_warning IS 'Xác suất Warning của AI2 (Hoàng Khắc Anh Nhật), đầu vào của p; NULL khi AI2 không trả lời.';
COMMENT ON COLUMN lab_forecast.ai2_critical IS 'Xác suất Critical của AI2, đầu vào của p; NULL khi AI2 không trả lời.';
COMMENT ON COLUMN lab_forecast.source IS 'AI: p quyết định (p ≥ 0,5); RULE: luật nghiêng 0,3° trong 20 s quyết định.';
COMMENT ON COLUMN lab_forecast.reason IS 'Vì sao dùng luật: WARMUP chưa đủ 6 gói trước; GAP mất gói k−2 hoặc k−6, hoặc số đo không dùng được; AI2_OFF AI2 không trả lời; AI2_FILE AI2 chạy file khác file đã học; MODEL file hệ số hỏng.';
COMMENT ON COLUMN lab_alert.trigger IS 'Cái gì bật cảnh báo: AI (p ≥ 0,5) hoặc RULE (luật nghiêng).';
COMMENT ON COLUMN lab_alert.p IS 'p của gói làm bật cảnh báo; NULL khi trigger là RULE.';
