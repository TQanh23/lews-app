import pytest


@pytest.fixture(autouse=True)
def no_real_message(monkeypatch):
    """The made-up packets of these tests raise alerts: never let the keys of the developer's shell send them."""
    for k in ("LEWS_LAB_CHANNEL", "LEWS_NOTIFY_SEND"):
        monkeypatch.delenv(k, raising=False)
    monkeypatch.setenv("LEWS_LAB_AI2_URL", "no-scheme")  # AI2 off at once (a closed port takes 2 s on Windows): the tilt rule
