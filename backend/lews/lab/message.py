"""Test message of one lab alert (m17_3), through the channels of lews.notify. Off by default.

LEWS_LAB_CHANNEL: empty (off), dry_run, sms or zalo. A real send also needs LEWS_NOTIFY_SEND=1. A replay never sends.
One message when the alert is raised and one when it reaches Critical (m17_8), so at most two per alert. Never sent again.
"""
import os
from datetime import datetime, timedelta, timezone

from lews.notify.notifier import build_channel, send_enabled

VN = timezone(timedelta(hours=7))


def channel(env: dict = None):
    """The channel of LEWS_LAB_CHANNEL, or None. A wrong name or missing credentials stop the service at start."""
    env = dict(os.environ) if env is None else env
    name = (env.get("LEWS_LAB_CHANNEL") or "").strip()
    if not name:
        return None
    ch = build_channel(name, env)
    if ch.real and not ch.recipients:
        raise ValueError("no recipient: set SMSGW_PHONES or ZALO_CHAT_IDS in .env")
    return ch if not ch.real or send_enabled(True, env) else build_channel("dry_run", env)


def text(change_deg: float, epoch: float) -> str:
    """ASCII, one SMS (at most 160 characters)."""
    at = datetime.fromtimestamp(epoch, VN).strftime("%H:%M:%S %d/%m")
    return (f"[THU NGHIEM] LEWS hop dat: WARNING, goc nghieng doi {change_deg:.1f} do trong 20 s, luc {at}. "
            "Thi nghiem trong phong, khong phai canh bao chinh thuc.")


def ai_text(epoch: float) -> str:
    """The same for an alert of the forecast (m17_7)."""
    at = datetime.fromtimestamp(epoch, VN).strftime("%H:%M:%S %d/%m")
    return (f"[THU NGHIEM] LEWS hop dat: WARNING, AI doan co the sat trong 2 phut toi, luc {at}. "
            "Thi nghiem trong phong, khong phai canh bao chinh thuc.")


def critical_text(epoch: float) -> str:
    """The same when the alert reaches Critical (m17_8)."""
    at = datetime.fromtimestamp(epoch, VN).strftime("%H:%M:%S %d/%m")
    return (f"[THU NGHIEM] LEWS hop dat: CRITICAL, AI thay dat da dich nhieu, luc {at}. "
            "Thi nghiem trong phong, khong phai canh bao chinh thuc.")


def deliver(ch, body: str) -> str:
    """SENT, DRY_RUN or FAILED (at least one recipient failed)."""
    try:
        status = {ch.send(body, r).status for r in ch.recipients}
    except Exception as e:  # a broken gateway must not touch the ingestion
        print(f"lab message: {type(e).__name__}", flush=True)
        return "FAILED"
    return "FAILED" if "FAILED" in status else status.pop()
