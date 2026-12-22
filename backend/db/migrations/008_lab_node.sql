-- m17_2 (lews-system artifacts/decisions/m17_2_lab_node_plan.md): packets of the real lab node of Hoàng Khắc Anh Nhật,
-- written by lews.lab only (= TABLES of lews/lab/store.py). No key, view or code joins them to live_* or to a level.
-- The node's AI pore pressure (predictedPorePressureKpa) is not stored.

CREATE TABLE lab_session (
    session_id    bigserial PRIMARY KEY,
    source        text NOT NULL,
    transmission  text NOT NULL CONSTRAINT ck_lab_session_transmission CHECK (transmission IN ('RADIO', 'SIMULATED_REPLAY')),
    provenance    text NOT NULL CONSTRAINT ck_lab_session_provenance CHECK (provenance = 'PHYSICAL_SENSOR_LAB'),
    node_id       text NOT NULL,
    boot_epoch    double precision NOT NULL,
    max_end_ms    bigint NOT NULL,
    boot_count    bigint,
    created_wall  timestamptz NOT NULL
);

CREATE TABLE lab_packet (
    session_id         bigint NOT NULL REFERENCES lab_session (session_id) ON DELETE CASCADE,
    packet_seq         bigint NOT NULL CHECK (packet_seq >= 0),
    window_end_ms      bigint NOT NULL,
    window_start_ms    bigint NOT NULL,
    soil_adc           integer NOT NULL CHECK (soil_adc BETWEEN 0 AND 4095),
    moisture_node_pct  double precision NOT NULL,
    acc_g              double precision NOT NULL,
    dynamic_rms_g      double precision NOT NULL,
    dynamic_variance   double precision NOT NULL,
    gyro_rms_dps       double precision NOT NULL,
    tilt_deg           double precision NOT NULL,
    received_at        timestamptz NOT NULL,
    ingested_at        timestamptz NOT NULL,
    PRIMARY KEY (session_id, packet_seq, window_end_ms),
    CONSTRAINT ck_lab_packet_window CHECK (window_end_ms >= window_start_ms)
);

COMMENT ON TABLE lab_session IS 'Một lần bật nguồn của nút thật trong máng thí nghiệm (nút của Hoàng Khắc Anh Nhật), nhận trực tiếp hoặc phát lại từ CSV đã đo (m17_2).';
COMMENT ON COLUMN lab_session.session_id IS 'Khóa phiên (tự tăng).';
COMMENT ON COLUMN lab_session.source IS 'radio, hoặc replay:<8 ký tự SHA256 của file CSV>:<thời điểm bắt đầu phát>; mỗi lần phát lại là một nguồn mới.';
COMMENT ON COLUMN lab_session.transmission IS 'RADIO: nhận qua LoRa (trực tiếp hoặc qua bridge); SIMULATED_REPLAY: phát lại CSV đã đo.';
COMMENT ON COLUMN lab_session.provenance IS 'Nguồn gốc số đo; luôn PHYSICAL_SENSOR_LAB (bất biến 4).';
COMMENT ON COLUMN lab_session.node_id IS 'Mã nút trong config/lab_node.yaml.';
COMMENT ON COLUMN lab_session.boot_epoch IS 'Thời điểm nút bật nguồn, giây UTC: nhỏ nhất của received_at − window_end_ms trong phiên.';
COMMENT ON COLUMN lab_session.max_end_ms IS 'window_end_ms lớn nhất đã nhận trong phiên.';
COMMENT ON COLUMN lab_session.boot_count IS 'bootCount do firmware gửi; NULL khi firmware chưa có trường này.';
COMMENT ON COLUMN lab_session.created_wall IS 'Giờ thật lúc service tạo phiên (UTC).';

COMMENT ON TABLE lab_packet IS 'Gói tin của nút thật, mỗi gói tóm tắt một cửa sổ 100 mẫu khoảng 10 s; chưa qua QC của m12_1 (m17_2).';
COMMENT ON COLUMN lab_packet.session_id IS 'Phiên (lab_session).';
COMMENT ON COLUMN lab_packet.packet_seq IS 'packetSeq của nút, đếm lại từ đầu mỗi lần bật nguồn.';
COMMENT ON COLUMN lab_packet.window_end_ms IS 'Cuối cửa sổ đo theo millis() của nút.';
COMMENT ON COLUMN lab_packet.window_start_ms IS 'Đầu cửa sổ đo theo millis() của nút.';
COMMENT ON COLUMN lab_packet.soil_adc IS 'ADC trung bình của cảm biến ẩm điện dung (soilRawMean, 0–4095).';
COMMENT ON COLUMN lab_packet.moisture_node_pct IS 'Độ ẩm tương đối do nút gửi (soilMoistureRelativePct, %), để đối chiếu với giá trị tính từ ADC; không phải độ ẩm thể tích.';
COMMENT ON COLUMN lab_packet.acc_g IS 'Độ lớn gia tốc trung bình (g).';
COMMENT ON COLUMN lab_packet.dynamic_rms_g IS 'RMS gia tốc động (g), dùng làm độ rung.';
COMMENT ON COLUMN lab_packet.dynamic_variance IS 'Phương sai gia tốc động như nút gửi (dynamic_variance_m_s4).';
COMMENT ON COLUMN lab_packet.gyro_rms_dps IS 'RMS vận tốc góc (°/s).';
COMMENT ON COLUMN lab_packet.tilt_deg IS 'Độ nghiêng trung bình so với tư thế lúc bật nguồn (°).';
COMMENT ON COLUMN lab_packet.received_at IS 'Giờ server.js của Anh Nhật nhận gói (UTC); gửi thẳng tới service thì là giờ service nhận.';
COMMENT ON COLUMN lab_packet.ingested_at IS 'Giờ service lab lưu gói (UTC).';
