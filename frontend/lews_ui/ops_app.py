"""Operator app of the LEWS prototype (m16_13, artifacts/decisions/m16_13_plan.md); entry point.

Run from frontend/:  streamlit run lews_ui/ops_app.py --server.port 8501
(Docker Compose: service `ops`, http://127.0.0.1:8501). Four pages read the live database of m16_12 (simulator and
worker services) read only: Tổng quan, Theo dõi nút, Thông báo, Giới thiệu. The developer tools (run control, Mô phỏng,
the m16_1 research pages) stay in the dev repo lews-system (sys_split2).
Experimental prototype on a simulated node: levels and messages are test notifications to the operator.
"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
for _p in (ROOT / "backend", ROOT / "frontend"):  # sys_split2: `streamlit run` puts lews_ui/ on the path, not these
    if str(_p) not in sys.path:
        sys.path.insert(0, str(_p))

import streamlit as st  # noqa: E402

from lews_ui import ops  # noqa: E402

VIEWS = Path(__file__).resolve().parent / "ops_views"
PAGES = [st.Page(str(VIEWS / "overview.py"), title="Tổng quan", url_path="tong-quan", default=True),
         st.Page(str(VIEWS / "node.py"), title="Theo dõi nút", url_path="theo-doi-nut"),
         st.Page(str(VIEWS / "alerts.py"), title="Thông báo", url_path="thong-bao"),
         st.Page(str(VIEWS / "about.py"), title="Giới thiệu", url_path="gioi-thieu")]

st.set_page_config(page_title="LEWS Yên Bái · hệ thống thử nghiệm", layout="wide")
nav = st.navigation(PAGES)
ops.banner()
ops.status_bar()  # m16_13 A1: "Đang cập nhật liên tục" bar and new-message pop-ups on every page
nav.run()
