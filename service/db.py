"""Wardrobe persistence — the one place SQLModel/SQLAlchemy is set up.

`DATABASE_URL` is read lazily, on first use, exactly like `GEMINI_API_KEY` and
`FAL_KEY` elsewhere in this service. That matters here more than there: the
endpoints that came before this file have nothing to do with the database, and
must keep working whether it is unconfigured or unreachable (a paused Supabase
project, no internet). Either way only the database endpoints answer 503;
startup never fails.
"""

import logging
import os
from typing import Iterator

from fastapi import HTTPException
from sqlmodel import Session, SQLModel, create_engine

import db_models  # noqa: F401 — import registers Wardrobe with SQLModel.metadata

logger = logging.getLogger(__name__)

_engine = None
_tables_ready = False


def _get_engine():
    global _engine
    if _engine is None:
        url = os.environ.get("DATABASE_URL")
        if not url:
            raise HTTPException(
                status_code=503,
                detail="Wardrobe sync is not set up — the service needs DATABASE_URL. See .env.example.",
            )
        # libpq's own default can leave startup waiting minutes on a dead host.
        options = {"connect_timeout": 10} if url.startswith("postgresql") else {}
        _engine = create_engine(url, pool_pre_ping=True, connect_args=options)
    return _engine


def _ensure_tables() -> None:
    global _tables_ready
    if not _tables_ready:
        SQLModel.metadata.create_all(_get_engine())
        _tables_ready = True


def init_db() -> None:
    """Create the wardrobes table if the database can be reached.

    Called once from main.py's startup. Never raises: an exception here would
    stop the whole service, including the endpoints that need no database.
    """
    if not os.environ.get("DATABASE_URL"):
        logger.info("DATABASE_URL not set — /wardrobe will return 503 until it is.")
        return
    try:
        _ensure_tables()
    except Exception as err:
        logger.warning("Database unreachable — /wardrobe will return 503 until it is back: %s", err)


def get_session() -> Iterator[Session]:
    """FastAPI dependency: a session, or a 503 if there is no usable database."""
    try:
        _ensure_tables()
    except HTTPException:
        raise
    except Exception as err:
        logger.warning("Database unreachable: %s", err)
        raise HTTPException(status_code=503, detail="The wardrobe database cannot be reached.") from err
    with Session(_get_engine()) as session:
        yield session
