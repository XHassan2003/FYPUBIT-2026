"""The per-account try-on limit.

Nothing here calls a model. The endpoint tests stub `tryon.fal_client`, and the
ones that matter most assert it was *not* reached.
"""

import json

import pytest
from fastapi.testclient import TestClient

import limits
from limits import TryOnLimitReached, UsageLimiter
from main import app

client = TestClient(app)

HOUR = 60 * 60
DAY = 24 * HOUR
FAKE = "ZmFrZQ=="  # "fake", a real base64 string


class Clock:
    """A clock the test can move."""

    def __init__(self, now=1_000_000.0):
        self.now = now

    def __call__(self):
        return self.now


@pytest.fixture
def clock():
    return Clock()


def limiter(tmp_path, clock, limit=3):
    return UsageLimiter(tmp_path / "usage.json", limit, clock=clock)


# --- the limiter itself ----------------------------------------------------


def test_an_account_can_use_its_allowance_and_no_more(tmp_path, clock):
    counter = limiter(tmp_path, clock, limit=3)

    for _ in range(3):
        counter.claim("user_a")

    with pytest.raises(TryOnLimitReached):
        counter.claim("user_a")


def test_one_account_using_its_allowance_does_not_use_another_s(tmp_path, clock):
    counter = limiter(tmp_path, clock, limit=1)

    counter.claim("user_a")
    counter.claim("user_b")

    with pytest.raises(TryOnLimitReached):
        counter.claim("user_a")


def test_an_allowance_comes_back_a_day_after_it_was_used(tmp_path, clock):
    counter = limiter(tmp_path, clock, limit=1)
    counter.claim("user_a")

    clock.now += DAY - 1
    with pytest.raises(TryOnLimitReached):
        counter.claim("user_a")

    clock.now += 2
    counter.claim("user_a")


def test_using_the_last_one_starts_a_whole_day_s_wait(tmp_path, clock):
    counter = limiter(tmp_path, clock, limit=2)
    counter.claim("user_a")
    clock.now += 10 * HOUR
    counter.claim("user_a")

    with pytest.raises(TryOnLimitReached) as stopped:
        counter.claim("user_a")
    assert stopped.value.retry_after == DAY
    assert "You can generate more in 24 hours." in str(stopped.value)

    # A day after the first one, it still waits for the last. Someone else
    # trying on meanwhile clears out old entries and must not clear these.
    clock.now += 15 * HOUR
    counter.claim("user_b")
    with pytest.raises(TryOnLimitReached):
        counter.claim("user_a")

    # A day after the last one, the whole allowance is back.
    clock.now += 9 * HOUR + 1
    counter.claim("user_a")
    counter.claim("user_a")
    with pytest.raises(TryOnLimitReached):
        counter.claim("user_a")


def test_try_ons_that_did_not_use_up_the_allowance_age_out_one_by_one(tmp_path, clock):
    counter = limiter(tmp_path, clock, limit=3)
    counter.claim("user_a")
    clock.now += 20 * HOUR
    counter.claim("user_a")

    # The first is over a day old, the second is not: two are left.
    clock.now += 5 * HOUR
    counter.claim("user_a")
    counter.claim("user_a")
    with pytest.raises(TryOnLimitReached):
        counter.claim("user_a")


def test_the_message_says_how_long_is_left(tmp_path, clock):
    counter = limiter(tmp_path, clock, limit=1)
    counter.claim("user_a")
    clock.now += 22 * HOUR + 30 * 60

    with pytest.raises(TryOnLimitReached) as stopped:
        counter.claim("user_a")

    assert "1 hour 30 minutes" in str(stopped.value)
    assert "all 1 of your try-ons" in str(stopped.value)
    assert 1 * HOUR + 29 * 60 < stopped.value.retry_after <= 1 * HOUR + 31 * 60


def test_the_wait_is_never_rounded_down_to_nothing(tmp_path, clock):
    counter = limiter(tmp_path, clock, limit=1)
    counter.claim("user_a")
    clock.now += DAY - 5

    with pytest.raises(TryOnLimitReached) as stopped:
        counter.claim("user_a")

    assert "1 minute" in str(stopped.value)


def test_the_count_survives_a_restart(tmp_path, clock):
    limiter(tmp_path, clock, limit=1).claim("user_a")

    after_restart = limiter(tmp_path, clock, limit=1)
    with pytest.raises(TryOnLimitReached):
        after_restart.claim("user_a")


def test_a_damaged_file_is_an_empty_record_not_a_crash(tmp_path, clock):
    (tmp_path / "usage.json").write_text("{not json", encoding="utf-8")

    limiter(tmp_path, clock, limit=1).claim("user_a")


def test_a_file_of_the_wrong_shape_is_an_empty_record_too(tmp_path, clock):
    (tmp_path / "usage.json").write_text("[1, 2, 3]", encoding="utf-8")

    limiter(tmp_path, clock, limit=1).claim("user_a")


def test_a_limit_of_zero_switches_it_off(tmp_path, clock):
    counter = limiter(tmp_path, clock, limit=0)

    for _ in range(50):
        counter.claim("user_a")


def test_old_entries_are_cleared_out_of_the_file(tmp_path, clock):
    counter = limiter(tmp_path, clock, limit=5)
    counter.claim("user_old")
    clock.now += 2 * DAY
    counter.claim("user_new")

    saved = json.loads((tmp_path / "usage.json").read_text(encoding="utf-8"))
    assert list(saved) == ["user_new"]


def test_a_disk_that_cannot_be_written_does_not_stop_a_try_on(tmp_path, clock):
    counter = UsageLimiter(tmp_path / "missing-folder" / "usage.json", 2, clock=clock)

    counter.claim("user_a")
    counter.claim("user_a")
    with pytest.raises(TryOnLimitReached):
        counter.claim("user_a")


def test_asking_how_long_is_left_does_not_use_one_up(tmp_path, clock):
    counter = limiter(tmp_path, clock, limit=1)

    assert [counter.wait("user_a") for _ in range(3)] == [0, 0, 0]
    counter.claim("user_a")
    assert counter.wait("user_a") == DAY

    clock.now += DAY + 1
    assert counter.wait("user_a") == 0


# --- the setting -----------------------------------------------------------


def test_the_default_is_five_a_day():
    assert limits.try_on_limiter().limit == 5


def test_the_environment_sets_the_limit(monkeypatch):
    monkeypatch.setenv("TRYON_LIMIT_PER_DAY", "7")
    limits.reset()

    assert limits.try_on_limiter().limit == 7


def test_something_that_is_not_a_number_falls_back_to_the_default(monkeypatch):
    monkeypatch.setenv("TRYON_LIMIT_PER_DAY", "lots")
    limits.reset()

    assert limits.try_on_limiter().limit == 5


# --- through the endpoint --------------------------------------------------





def garment(category="tops", name="Shirt"):
    return {"image": FAKE, "mimeType": "image/jpeg", "name": name, "category": category}


@pytest.fixture
def model(monkeypatch):
    """A stand-in for fal that counts how often it is asked."""
    monkeypatch.setenv("FAL_KEY", "test-key")
    calls = []

    def fake_subscribe(name, arguments=None, **_):
        calls.append(name)
        return {"images": [{"url": "data:image/jpeg;base64,bG9vaw=="}]}

    monkeypatch.setattr("tryon.fal_client.subscribe", fake_subscribe)
    return calls


def post(garments=None):
    return client.post(
        "/try-on",
        json={"person": FAKE, "personMimeType": "image/jpeg", "garments": garments or [garment()]},
    )


@pytest.mark.usefixtures("signed_in")
def test_a_try_on_past_the_limit_is_refused_without_calling_the_model(monkeypatch, model):
    monkeypatch.setenv("TRYON_LIMIT_PER_DAY", "2")
    limits.reset()

    assert post().status_code == 200
    assert post().status_code == 200
    refused = post()

    assert refused.status_code == 429
    assert "2 of your try-ons" in refused.json()["detail"]
    assert int(refused.headers["Retry-After"]) > 0
    assert len(model) == 2


@pytest.mark.usefixtures("signed_in")
def test_a_request_refused_before_spending_does_not_use_an_allowance(monkeypatch, model):
    monkeypatch.setenv("TRYON_LIMIT_PER_DAY", "1")
    limits.reset()

    # Two tops for one body part: refused before anything is sent.
    for _ in range(3):
        assert post([garment("tops"), garment("outerwear")]).status_code == 502

    assert post().status_code == 200
    assert len(model) == 1


@pytest.mark.usefixtures("signed_in")
def test_a_missing_key_does_not_use_an_allowance(monkeypatch, model):
    monkeypatch.setenv("TRYON_LIMIT_PER_DAY", "1")
    limits.reset()
    monkeypatch.delenv("FAL_KEY")

    assert post().status_code == 503
    assert post().status_code == 503

    monkeypatch.setenv("FAL_KEY", "test-key")
    assert post().status_code == 200


@pytest.mark.usefixtures("signed_in")
def test_a_generation_that_was_sent_and_failed_still_counts(monkeypatch):
    monkeypatch.setenv("FAL_KEY", "test-key")
    monkeypatch.setenv("TRYON_LIMIT_PER_DAY", "1")
    limits.reset()
    calls = []

    def failing(*_, **__):
        calls.append(1)
        raise TimeoutError("took too long")

    monkeypatch.setattr("tryon.fal_client.subscribe", failing)

    assert post().status_code == 502
    assert post().status_code == 429
    assert len(calls) == 1


def test_a_caller_who_is_not_signed_in_is_stopped_before_the_count(signed_out, model):
    assert post().status_code == 401
    assert model == []


@pytest.mark.usefixtures("signed_in")
def test_the_app_can_ask_whether_a_try_on_is_left(monkeypatch, model):
    monkeypatch.setenv("TRYON_LIMIT_PER_DAY", "1")
    limits.reset()

    assert client.get("/try-on/allowance").json() == {"limit": 1, "retryAfter": 0}
    assert post().status_code == 200

    used_up = client.get("/try-on/allowance").json()
    assert used_up["limit"] == 1
    assert DAY - 60 < used_up["retryAfter"] <= DAY


def test_the_allowance_needs_a_sign_in(signed_out):
    assert client.get("/try-on/allowance").status_code == 401
