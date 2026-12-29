-- m17_8 (lews-system artifacts/decisions/m17_8_three_levels_plan.md): the real lab node warns at two levels, WARNING and CRITICAL.
-- Written by lews.lab only (= LAB_FORECAST and LAB_ALERT of lews/lab/store.py); an alert of before m17_8 is a WARNING.

ALTER TABLE lab_forecast
    ADD COLUMN p_critical double precision CHECK (p_critical >= 0 AND p_critical <= 1),
    ADD CONSTRAINT ck_lab_forecast_p_critical CHECK (p_critical IS NULL OR source = 'AI');

ALTER TABLE lab_alert
    ADD COLUMN level text NOT NULL DEFAULT 'WARNING' CONSTRAINT ck_lab_alert_level CHECK (level IN ('WARNING', 'CRITICAL')),
    ADD COLUMN critical_packet_seq bigint,
    ADD COLUMN critical_window_end_ms bigint,
    ADD COLUMN critical_p double precision,
    ADD COLUMN critical_at timestamptz,
    ADD COLUMN critical_message_status text CONSTRAINT ck_lab_alert_critical_message CHECK
        (critical_message_status IN ('OFF', 'PENDING', 'DRY_RUN', 'SENT', 'FAILED', 'INTERRUPTED')),
    ADD CONSTRAINT ck_lab_alert_critical CHECK (num_nonnulls(critical_packet_seq, critical_window_end_ms, critical_p, critical_at,
        critical_message_status) = CASE level WHEN 'CRITICAL' THEN 5 ELSE 0 END);

COMMENT ON COLUMN lab_forecast.p_critical IS 'Điểm của mô hình m17_7_a5_sim_only_s2 (chỉ học mô phỏng của Hoàng Khắc Anh Nhật); ≥ 0,5 là mức Critical. NULL khi gói dùng luật hoặc file hệ số hỏng.';
COMMENT ON COLUMN lab_alert.level IS 'Mức cao nhất cảnh báo đã tới: WARNING hoặc CRITICAL; không tự hạ. Riêng của nút thật, không phải mức NORMAL..DANGER.';
COMMENT ON COLUMN lab_alert.critical_packet_seq IS 'packetSeq của gói đưa cảnh báo lên CRITICAL; NULL khi chưa lên.';
COMMENT ON COLUMN lab_alert.critical_window_end_ms IS 'Cuối cửa sổ đo của gói đó, theo millis() của nút.';
COMMENT ON COLUMN lab_alert.critical_p IS 'p_critical của gói đó.';
COMMENT ON COLUMN lab_alert.critical_at IS 'Giờ service đưa cảnh báo lên CRITICAL (UTC).';
COMMENT ON COLUMN lab_alert.critical_message_status IS 'Tin nhắn lúc lên CRITICAL, các giá trị như message_status. Cảnh báo mở thẳng ở CRITICAL chỉ có tin này, message_status là OFF.';
