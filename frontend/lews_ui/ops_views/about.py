"""Giới thiệu (operator app, m16_13): processing chain, the levels, the notification rule, the data sources and
the limits of the prototype. Static text plus config files; no database write."""
import pandas as pd
import streamlit as st
import yaml

from lews.packs import data
from lews_ui import ops

st.title("Giới thiệu")
st.subheader("Hệ thống làm gì")
st.markdown("Mỗi nút đo độ ẩm đất ở 20, 40, 60 cm và độ nghiêng, gửi một gói tin mỗi 10 phút qua gateway LoRa. "
            "Máy chủ nhận gói, kiểm tra chất lượng (QC) và sức khoẻ cảm biến, chạy hai luật thời gian và ra mức cho "
            "từng nút, không dùng bản đồ nhạy cảm. Khi mức lên WARNING trở lên, hệ thống gửi tin thử nghiệm cho "
            "người vận hành.")
st.graphviz_chart("""
digraph {
  rankdir=LR; node [shape=box, style="rounded,filled", fillcolor="#F5F5F5", fontsize=10];
  n [label="Nút cảm biến\\nSIMULATED_SENSOR"]; g [label="Gateway LoRa\\npayload v2"];
  p [label="QC + sức khoẻ\\ncảm biến"]; r [label="Mưa 10 phút\\nGPM 2017"];
  w [label="WSR (độ ẩm 60 cm + mưa 72 h)\\nW3 (nghiêng)"];
  f [label="Mức của\\ntừng nút"]; t [label="Tin cho\\nngười vận hành"]; d [label="Giao diện này"];
  n -> g -> p -> w -> f; r -> w; f -> t; f -> d;
}
""")

st.subheader("Mức của nút")
lv = data.levels()
wc = yaml.safe_load((data.REPO / "config" / "warning_config.yaml").read_text(encoding="utf-8"))
sl = wc["warning_engine"]["sensor_levels"]
st.markdown(ops.swatches((v["color"], f"**{k}** ({v['name']})") for k, v in lv.items() if k in sl.values()),
            unsafe_allow_html=True)
st.markdown("Cảm biến không đủ tin cậy thì luôn là **NODE_DEGRADED**, không bao giờ kết luận NORMAL. Các mức ADVISORY, "
            "WATCH và SPATIAL_UNKNOWN chỉ còn trong dữ liệu cũ, tính khi mức còn ghép với bản đồ nhạy cảm.")
TEMP = {"Low": "Không luật nào bật", "Medium": "WSR bật (độ ẩm 60 cm và mưa 72 h)", "High": "W3 bật (nghiêng)",
        "UNKNOWN": "Cảm biến không đủ tin cậy"}
st.dataframe(pd.DataFrame([{"sensor": TEMP[t], "mức": sl[t]} for t in TEMP]), hide_index=True, width="stretch")
st.caption("Nguồn: `backend/config/warning_config.yaml` (sensor_levels), `backend/lews/fusion/warning/sensor_level.py`.")

st.subheader("Quy tắc gửi tin")
rule = ops.notify_rule()
st.dataframe(pd.DataFrame([
    {"quy tắc": "Mức tối thiểu để gửi", "giá trị": rule["min_level"]},
    {"quy tắc": "Không gửi lại ở mức không cao hơn trong", "giá trị": f"{rule['cooldown_h']} giờ (giờ dữ liệu)"},
    {"quy tắc": "Lên mức cao hơn", "giá trị": "gửi ngay, bỏ qua thời gian chờ"},
    {"quy tắc": "Tin khi cảm biến suy giảm", "giá trị": "bật" if rule["notify_degraded"] else "tắt"},
    {"quy tắc": "Trần tin gửi thật mỗi lần chạy", "giá trị": str(rule["max_messages_per_run"])},
    {"quy tắc": "Kênh", "giá trị": "SMS (SMS Gateway for Android) hoặc Zalo Bot; mặc định chỉ ghi nhật ký"},
]), hide_index=True, width="stretch")

wsr = wc.get("temporal_detectors", {}).get("WSR", {})
st.subheader("Tham số luật")
st.dataframe(pd.DataFrame([
    {"tham số": "WSR κ", "giá trị": str(wsr.get("kappa", "–")), "nguồn": "backend/config/warning_config.yaml (m14_4)"},
    {"tham số": "WSR r (mm mưa 72 h)", "giá trị": str(wsr.get("r_mm", "–")), "nguồn": "backend/config/warning_config.yaml (m14_4)"},
    {"tham số": "Ngưỡng QC", "giá trị": "CALIBRATED_THIRD_PARTY_M12_30 (mặc định)",
     "nguồn": "backend/lews/iot/quality/thresholds.py; hiệu chỉnh một phần trên dữ liệu Pukrongta (m12_30 PARTIAL)"},
]), hide_index=True, width="stretch")

st.subheader("Nguồn dữ liệu")
ops.source_lines(("node", "rain", "clock", "site"))
st.markdown("Bản đồ nhạy cảm: LSA v2 (lsa2_8) Yên Bái, raster 30 m (HISTORICAL_EVENT); là mức nhạy cảm tương đối "
            "của địa hình, không phải xác suất sạt lở.")

st.subheader("Giới hạn")
st.markdown("""
- Prototype thử nghiệm: nút thật mới chạy trong máng thí nghiệm, chưa kiểm chứng ngoài thực địa; không dùng để ra quyết định an toàn.
- Ngưỡng QC mới hiệu chỉnh một phần trên dữ liệu bên thứ ba; WSR chọn trên chuỗi HYDRUS-1D, không trên sạt lở thật.
- Tin nhắn chỉ gửi người vận hành. Phát tin cho cộng đồng do cơ quan có thẩm quyền thực hiện (QĐ 18/2021/QĐ-TTg).
- AI (R7) là dự báo chính ở nút HYD_AI_2025 theo dạng thử nghiệm, luật WSR dự phòng; ở các nút khác WSR là luật chính.
""")
