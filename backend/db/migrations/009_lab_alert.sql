-- m17_3 (lews-system artifacts/decisions/m17_3_lab_alert_plan.md): alerts of the real lab node, raised by the tilt rule of
-- m17_2 and held until somebody acknowledges them. Written by lews.lab only (= LAB_ALERT of lews/lab/store.py); never
-- joined to live_alert or to a level.

CREATE TABLE lab_alert (
    alert_id        bigserial PRIMARY KEY,
    session_id      bigint NOT NULL REFERENCES lab_session (session_id) ON DELETE CASCADE,
    mode            text NOT NULL CONSTRAINT ck_lab_alert_mode CHECK (mode IN ('LIVE', 'REPLAY')),
    packet_seq      bigint NOT NULL,
    window_end_ms   bigint NOT NULL,
    change_deg      double precision NOT NULL,
    raised_at       timestamptz NOT NULL,
    message_status  text NOT NULL CONSTRAINT ck_lab_alert_message CHECK
                    (message_status IN ('OFF', 'PENDING', 'DRY_RUN', 'SENT', 'FAILED', 'INTERRUPTED')),
    acked_at        timestamptz,
    handled_ms      bigint,
    CONSTRAINT ck_lab_alert_ack CHECK ((acked_at IS NULL) = (handled_ms IS NULL))
);
CREATE UNIQUE INDEX uq_lab_alert_open ON lab_alert (session_id) WHERE acked_at IS NULL;

COMMENT ON TABLE lab_alert IS 'Cảnh báo thử nghiệm của nút thật trong máng: góc nghiêng đổi ít nhất 0,3° trong 20 s; giữ tới khi có người xác nhận (m17_3).';
COMMENT ON COLUMN lab_alert.alert_id IS 'Khóa cảnh báo (tự tăng).';
COMMENT ON COLUMN lab_alert.session_id IS 'Phiên (lab_session).';
COMMENT ON COLUMN lab_alert.mode IS 'LIVE: gói nhận trực tiếp hoặc qua bridge; REPLAY: phát lại CSV đã đo.';
COMMENT ON COLUMN lab_alert.packet_seq IS 'packetSeq của gói làm bật cảnh báo.';
COMMENT ON COLUMN lab_alert.window_end_ms IS 'Cuối cửa sổ đo của gói đó, theo millis() của nút.';
COMMENT ON COLUMN lab_alert.change_deg IS 'Góc nghiêng đổi nhiều nhất trong 20 s tại gói đó (°).';
COMMENT ON COLUMN lab_alert.raised_at IS 'Giờ service lưu cảnh báo (UTC).';
COMMENT ON COLUMN lab_alert.message_status IS 'Tin nhắn thử nghiệm: OFF, PENDING, DRY_RUN, SENT, FAILED, hoặc INTERRUPTED khi service dừng giữa chừng; không gửi lại.';
COMMENT ON COLUMN lab_alert.acked_at IS 'Giờ người trực bấm xác nhận (UTC); NULL khi chưa.';
COMMENT ON COLUMN lab_alert.handled_ms IS 'window_end_ms lớn nhất của phiên lúc xác nhận; cảnh báo mới chỉ xét gói sau mốc này.';
