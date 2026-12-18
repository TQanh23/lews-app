"""m16_4 PostgreSQL tests: one migrate + full load per session on the database of LEWS_DB_URL."""
import pytest

from lews.db import load as L
from lews.db.connection import engine
from lews.db.migrate import migrate


@pytest.fixture(scope="session")
def eng():
    e = engine()
    yield e
    e.dispose()


@pytest.fixture(scope="session")
def loaded(eng):
    migrate(eng)
    return L.load(eng)

