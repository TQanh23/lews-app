import pytest


@pytest.fixture(autouse=True)
def no_real_message(monkeypatch):
    """The made-up packets of these tests raise alerts: never let the keys of the developer's shell send them."""
    for k in ("LEWS_LAB_CHANNEL", "LEWS_NOTIFY_SEND"):
        monkeypatch.delenv(k, raising=False)
