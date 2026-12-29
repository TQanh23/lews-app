-- m17_7 (lews-system artifacts/decisions/m17_7_ai_primary_plan.md section 3): what decided WARNING or NORMAL in each bin.
-- The simulated node HYD_AI_2025 takes it from R7, with WSR as the fallback; every other node stays on WSR. Bins already
-- written keep 'WSR', which is what decided them.

ALTER TABLE live_state
    ADD COLUMN ai_p double precision CONSTRAINT ck_live_state_ai_p CHECK (ai_p >= 0 AND ai_p <= 1),
    ADD COLUMN ai_alarm boolean,
    ADD COLUMN forecast_source text NOT NULL DEFAULT 'WSR' CONSTRAINT ck_live_state_forecast CHECK
        (forecast_source IN ('AI', 'WSR_FALLBACK', 'WSR'));

COMMENT ON COLUMN live_state.ai_p IS 'Điểm R7 của giờ đã trọn gần nhất (bin 6k+5 đến 6k+10 dùng giờ k); NULL khi forecast_source khác AI. Không phải xác suất sạt lở.';
COMMENT ON COLUMN live_state.ai_alarm IS 'ai_p ≥ tau của R7 (m14_7); NULL khi forecast_source khác AI.';
COMMENT ON COLUMN live_state.forecast_source IS 'AI: R7 quyết định WARNING; WSR_FALLBACK: nút dùng AI nhưng AI không trả lời được cho giờ đó, WSR quyết định; WSR: nút không dùng AI. Ghi một lần, không chấm lại.';
