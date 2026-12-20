"""Put the service folder on the import path for the test suite.

`main.py` imports its siblings flatly (`from models import ...`) because uvicorn
is run from this directory. Tests live a level down in tests/, so without this
they would not find those modules.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

import pytest
from cryptography.hazmat.primitives.asymmetric import rsa


@pytest.fixture(autouse=True)
def isolated_try_on_count(tmp_path, monkeypatch):
    """Keep every test's try-ons out of the real usage file, and out of each other's."""
    import limits

    monkeypatch.setenv("TRYON_USAGE_FILE", str(tmp_path / "usage.json"))
    monkeypatch.delenv("TRYON_LIMIT_PER_DAY", raising=False)
    limits.reset()
    yield
    limits.reset()


@pytest.fixture()
def signed_in(monkeypatch):
    """Stand in for a verified Clerk session, for tests of what lies behind it."""
    from auth import get_current_user_id
    from main import app

    monkeypatch.setitem(app.dependency_overrides, get_current_user_id, lambda: "user_test")


@pytest.fixture()
def signed_out(monkeypatch):
    """The real check, even if another test module has overridden it."""
    from auth import get_current_user_id
    from main import app

    monkeypatch.delitem(app.dependency_overrides, get_current_user_id, raising=False)


@pytest.fixture()
def keypair():
    """A throwaway RSA keypair standing in for Clerk's.

    Nothing here is a real Clerk credential — it exists so test_auth.py can
    exercise get_current_user_id's real RS256 verification without a live
    JWKS endpoint.
    """
    return rsa.generate_private_key(public_exponent=65537, key_size=2048)
