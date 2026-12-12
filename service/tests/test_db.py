"""A database that cannot be reached must not take the service down with it."""

import pytest
from fastapi import HTTPException

import db


@pytest.fixture(autouse=True)
def unreachable_database(monkeypatch):
    # Port 1 refuses immediately, like a paused or deleted project.
    monkeypatch.setenv("DATABASE_URL", "postgresql+psycopg://u:p@127.0.0.1:1/nothing?connect_timeout=2")
    monkeypatch.setattr(db, "_engine", None)
    monkeypatch.setattr(db, "_tables_ready", False)


def test_startup_survives():
    db.init_db()


def test_wardrobe_requests_get_a_503():
    with pytest.raises(HTTPException) as excinfo:
        next(db.get_session())
    assert excinfo.value.status_code == 503
