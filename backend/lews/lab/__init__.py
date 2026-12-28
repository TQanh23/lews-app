"""Lab node of m17_2 (lews-system artifacts/decisions/m17_2_lab_node_plan.md): packets of one real sensor node in a flume
(ESP32 + MPU6050 + capacitive soil sensor + LoRa E32, made by Hoàng Khắc Anh Nhật), live or replayed from a CSV.

A separate service with its own three tables, off by default. No QC of m12_1, no level; AI2 of Anh Nhat only in shadow (ai2.py, m17_6): no alert reads it. m17_3
(m17_3_lab_alert_plan.md): a fast tilt change raises a test alert of this package alone, held until somebody acknowledges it
on the page; its SMS / Zalo message is off by default. Never a level, never in live_alert. Experimental; no operational claim.
"""
