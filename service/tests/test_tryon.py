"""Virtual try-on.

Nothing here calls a model, and that is deliberate beyond the usual reasons:
generation is the most expensive thing this project does, and a test suite that
quietly spent money on every run would be a trap.

Most of the guards below refuse *before* `fal_client.subscribe` is reached, so
they cannot spend anything however they are run. The two tests that deliberately
get past them stub `tryon.fal_client` — see
`test_the_limit_itself_is_allowed_through` for what happens otherwise.

If this file ever starts taking seconds rather than milliseconds, something in
it is talking to fal.
"""

import base64
import io
import re
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from errors import VisionFailed, VisionRateLimited, VisionUnavailable
from main import app
from tryon import (
    CLIENT_TIMEOUT_S,
    MAX_GARMENTS,
    _check_wearable,
    _data_uri,
    _ordered_outfit,
    _raise_for,
    generate_try_on,
)

client = TestClient(app)

# Tests of the endpoint are of what happens once signed in.
pytestmark = pytest.mark.usefixtures("signed_in")

# "fake" — a real base64 string, because _data_uri validates before spending.
FAKE = "ZmFrZQ=="


def garment(name="Wool Overcoat", category="outerwear"):
    return {"image": FAKE, "mimeType": "image/jpeg", "name": name, "category": category}


# --- guarding the call -----------------------------------------------------


def test_an_outfit_with_no_garments_is_refused():
    with pytest.raises(VisionFailed, match="No garment"):
        generate_try_on(FAKE, "image/jpeg", [])


def test_more_pieces_than_an_outfit_has_are_refused_before_spending_anything():
    """Top, bottom, shoes and three accessories is everything; a seventh has nowhere to go."""
    with pytest.raises(VisionFailed, match="at most"):
        generate_try_on(
            FAKE,
            "image/jpeg",
            [garment(category=c) for c in ("tops", "bottoms", "shoes", "outerwear", "dresses")]
            + [garment(name, "accessories") for name in ("Cap", "Glasses", "Bag")],
        )


def test_two_pieces_for_the_same_part_of_the_body_are_refused():
    """Two jackets both want the outer layer.

    Both cannot be seen, so one would be paid for and missing. Nothing raises
    when that happens — an image comes back, wrong — which is exactly why it is
    caught here instead.
    """
    with pytest.raises(VisionFailed, match="same part of the outfit"):
        generate_try_on(
            FAKE,
            "image/jpeg",
            [garment("Denim Jacket", "outerwear"), garment("Wool Coat", "outerwear")],
        )


@pytest.mark.parametrize("under", ["tops", "dresses"])
def test_a_jacket_goes_on_over_a_top_or_a_one_piece(monkeypatch, under):
    calls = capture(monkeypatch)

    generate_try_on(
        FAKE,
        "image/jpeg",
        [garment("Bomber Jacket", "outerwear"), garment("Underneath", under)],
    )

    prompt = calls[0][1]["prompt"]
    # The inner item is described first, and told to stay on.
    assert 'Image 2 (called "Underneath")' in prompt
    assert 'Image 3 (called "Bomber Jacket")' in prompt
    assert "stays on underneath" in prompt


def test_a_jacket_on_its_own_has_nothing_to_go_over(monkeypatch):
    calls = capture(monkeypatch)

    generate_try_on(FAKE, "image/jpeg", [garment("Bomber Jacket", "outerwear")])

    assert "stays on underneath" not in calls[0][1]["prompt"]


def test_a_one_piece_garment_cannot_be_worn_with_separates():
    """A kameez already covers the body a pair of trousers wants."""
    with pytest.raises(VisionFailed, match="whole outfit on its own"):
        generate_try_on(
            FAKE, "image/jpeg", [garment(category="dresses"), garment(category="bottoms")]
        )


def test_a_full_outfit_is_allowed_through(monkeypatch):
    """A top and a bottom together — the point of the feature.

    The key check is stubbed away because this test deliberately gets past every
    validation, which is the last thing standing between it and a real
    generation. Without the stub it spends money on every run.
    """
    monkeypatch.delenv("FAL_KEY", raising=False)

    with pytest.raises(VisionUnavailable, match="FAL_KEY"):
        generate_try_on(
            FAKE, "image/jpeg", [garment(category="tops"), garment(category="bottoms")]
        )


def test_the_pieces_are_always_described_lower_body_first():
    """The same outfit should reach the model the same way, however the app
    happened to send it. Asserted on the ordering helper, so it costs nothing."""
    shirt = garment(name="Shirt", category="tops")
    trousers = garment(name="Trousers", category="bottoms")

    for sent in ([shirt, trousers], [trousers, shirt]):
        assert [piece["category"] for piece in _ordered_outfit(sent)] == ["bottoms", "tops"]


def test_an_unreadable_image_is_caught_before_the_network(monkeypatch):
    """A payload the app could not encode should cost nothing to find out."""
    monkeypatch.setenv("FAL_KEY", "test-key")

    with pytest.raises(VisionFailed, match="could not be read"):
        generate_try_on("not base64 at all!!", "image/jpeg", [garment()])


# --- what can and cannot be worn -------------------------------------------


def test_an_unknown_category_is_refused_rather_than_guessed():
    """Defaulting to a guess would put trousers on someone's chest at the cost
    of a generation."""
    with pytest.raises(VisionFailed, match="hats"):
        _check_wearable("hats")

    with pytest.raises(VisionFailed, match="no category"):
        _check_wearable(None)


# --- inlining the images ---------------------------------------------------


def test_an_image_becomes_a_data_uri_fal_can_read():
    assert _data_uri(FAKE, "image/jpeg") == f"data:image/jpeg;base64,{FAKE}"


def test_a_broken_payload_does_not_become_a_data_uri():
    with pytest.raises(VisionFailed, match="could not be read"):
        _data_uri("!!!not base64!!!", "image/jpeg")


# --- reading fal's failures ------------------------------------------------
#
# Shaped like fal's FalClientHTTPError, which carries the status on
# `status_code` and shares no ancestor with Gemini's exceptions. Faked rather
# than imported so the suite is not tied to a class path the client is free to
# move — the same reasoning as the fakes in test_vision.py.


class FalError(Exception):
    def __init__(self, status_code: int):
        super().__init__(f"fal returned {status_code}")
        self.status_code = status_code


def test_a_rejected_key_is_setup_not_failure():
    """401 and 403 belong with the missing key, not with the failures. The app
    shows "not set up yet", which is the thing to go and fix."""
    for status in (401, 403):
        with pytest.raises(VisionUnavailable):
            _raise_for(FalError(status))


def test_an_exhausted_balance_does_not_get_reported_as_a_bad_key():
    """A regression test with a story. The first real generation failed with

        403  User is locked. Reason: Exhausted balance.

    and the service reported "fal rejected the API key. Check FAL_KEY" — which
    was wrong, and wrong in the expensive direction: the key was valid, and the
    advice sent you re-copying it instead of topping up. fal uses 403 for both,
    so the status alone cannot tell them apart and the message has to survive.

    This is the same trap `errors.status_of` documents for Gemini quota errors,
    which is why it is worth a test on both providers rather than a comment.
    """
    locked = FalError(403)
    locked.args = ("User is locked. Reason: Exhausted balance. Top up your balance.",)

    with pytest.raises(VisionUnavailable, match="Exhausted balance"):
        _raise_for(locked)


def test_a_rejected_key_with_nothing_to_say_still_names_the_setting():
    """The fallback, for a 401 that carried no message worth passing on."""

    class Silent(Exception):
        status_code = 401

        def __str__(self):
            return ""

    with pytest.raises(VisionUnavailable, match="FAL_KEY"):
        _raise_for(Silent())


def test_a_429_is_rate_limiting():
    with pytest.raises(VisionRateLimited):
        _raise_for(FalError(429))


def test_an_overloaded_model_says_to_wait_rather_than_blaming_the_photo():
    with pytest.raises(VisionFailed, match="overloaded"):
        _raise_for(FalError(503))


def test_a_timeout_is_a_failure_that_says_so():
    with pytest.raises(VisionFailed, match="too long"):
        _raise_for(TimeoutError("client timeout"))


def test_an_exception_with_no_status_is_still_handled():
    with pytest.raises(VisionFailed):
        _raise_for(RuntimeError("connection reset"))


# --- the whole path, with fal and its CDN stubbed out ----------------------


class FakeResponse:
    """Enough of an httpx response for _download."""

    def __init__(self, content: bytes, content_type: str = "image/png"):
        self.content = content
        self.headers = {"content-type": content_type}

    def raise_for_status(self):
        return None


def test_a_single_image_object_is_not_mistaken_for_a_result(monkeypatch):
    """The model answers with `images`, a list. A single `image` object is not
    a result, and reading one as such would hide a changed response shape."""
    monkeypatch.setenv("FAL_KEY", "test-key")
    monkeypatch.setattr(
        "tryon.fal_client.subscribe",
        lambda *_, **__: {"image": {"url": "https://fal.media/files/old-shape.png"}},
    )

    with pytest.raises(VisionFailed, match="without producing an image"):
        generate_try_on(FAKE, "image/jpeg", [garment()])


def test_the_service_gives_up_before_the_phone_does():
    """The one invariant that spans both halves of the project.

    The service must time out *first*, so that a wait which goes nowhere comes
    back as a message the app can show rather than the phone abandoning a
    request in silence. Get the order wrong and the failure mode is a user
    staring at a spinner that resolves into nothing.

    This read the app's number as a hardcoded `< 120` at first, which quietly
    defeated the point: when both timeouts were raised, the test failed on the
    stale literal rather than on the relationship it existed to protect. So it
    now reads the real value out of constants/api.ts. Parsing TypeScript from a
    Python test is not elegant, but the alternative is a constant duplicated
    across two languages with nothing keeping them honest — and that is exactly
    the pair that has already drifted once.
    """
    api_ts = Path(__file__).resolve().parent.parent.parent / "constants" / "api.ts"
    if not api_ts.exists():  # pragma: no cover — only if the app is not checked out
        pytest.skip(f"{api_ts} not found")

    found = re.search(r"TRY_ON_TIMEOUT_MS\s*=\s*(\d+)", api_ts.read_text(encoding="utf-8"))
    assert found, "TRY_ON_TIMEOUT_MS not found in constants/api.ts — did it get renamed?"

    app_timeout_s = int(found.group(1)) / 1000

    assert CLIENT_TIMEOUT_S < app_timeout_s, (
        f"the service waits {CLIENT_TIMEOUT_S}s but the app gives up at "
        f"{app_timeout_s}s — the app must be the more patient of the two"
    )


def test_the_generated_image_comes_back_as_bytes_not_a_link(monkeypatch):
    """fal answers with a public URL to a photograph of the user. The service
    fetches it so that link never reaches the phone, and so the app can keep
    writing base64 straight to a file."""
    monkeypatch.setenv("FAL_KEY", "test-key")
    monkeypatch.setattr(
        "tryon.fal_client.subscribe",
        lambda *_, **__: {"images": [{"url": "https://fal.media/files/look.png"}]},
    )
    monkeypatch.setattr("tryon.httpx.get", lambda url, **_: FakeResponse(b"look"))

    result = generate_try_on(FAKE, "image/jpeg", [garment(category="bottoms")])

    assert result == {"image": "bG9vaw==", "mimeType": "image/png"}


def test_a_charset_on_the_content_type_does_not_reach_the_app(monkeypatch):
    monkeypatch.setenv("FAL_KEY", "test-key")
    monkeypatch.setattr(
        "tryon.fal_client.subscribe",
        lambda *_, **__: {"images": [{"url": "https://fal.media/files/look.jpg"}]},
    )
    monkeypatch.setattr(
        "tryon.httpx.get", lambda url, **_: FakeResponse(b"look", "image/jpeg; charset=binary")
    )

    assert generate_try_on(FAKE, "image/jpeg", [garment()])["mimeType"] == "image/jpeg"


def test_a_finished_job_with_no_image_does_not_blame_the_photograph(monkeypatch):
    """Rare, and not something the user can fix by choosing a different photo —
    so the message must not tell them to."""
    monkeypatch.setenv("FAL_KEY", "test-key")
    monkeypatch.setattr("tryon.fal_client.subscribe", lambda *_, **__: {})

    with pytest.raises(VisionFailed, match="without producing an image"):
        generate_try_on(FAKE, "image/jpeg", [garment()])


def test_an_image_that_cannot_be_fetched_back_is_its_own_failure(monkeypatch):
    monkeypatch.setenv("FAL_KEY", "test-key")
    monkeypatch.setattr(
        "tryon.fal_client.subscribe",
        lambda *_, **__: {"images": [{"url": "https://fal.media/files/gone.png"}]},
    )

    def refuse(url, **_):
        raise RuntimeError("connection reset")

    monkeypatch.setattr("tryon.httpx.get", refuse)

    with pytest.raises(VisionFailed, match="could not be fetched"):
        generate_try_on(FAKE, "image/jpeg", [garment()])


# --- the request -----------------------------------------------------------


def photo(width, height):
    buffer = io.BytesIO()
    Image.new("RGB", (width, height)).save(buffer, "JPEG")
    return base64.b64encode(buffer.getvalue()).decode("ascii")


def capture(monkeypatch, result=None):
    """Stub fal and keep every call that would have been billed."""
    monkeypatch.setenv("FAL_KEY", "test-key")
    calls = []

    def fake_subscribe(model, arguments, **kwargs):
        assert kwargs["client_timeout"] == CLIENT_TIMEOUT_S
        calls.append((model, arguments))
        return result or {"images": [{"url": "data:image/jpeg;base64,bG9vaw=="}]}

    monkeypatch.setattr("tryon.fal_client.subscribe", fake_subscribe)
    return calls


def test_a_whole_outfit_with_shoes_is_one_call(monkeypatch):
    calls = capture(monkeypatch)

    result = generate_try_on(
        photo(768, 1024),
        "image/jpeg",
        [garment("Loafers", "shoes"), garment("Shirt", "tops"), garment("Jeans", "bottoms")],
    )

    assert len(calls) == 1
    model, arguments = calls[0]
    assert model == "google/nano-banana-3/edit"
    # The person, then one picture per piece.
    assert len(arguments["image_urls"]) == 4
    assert arguments["sync_mode"] is True
    assert arguments["resolution"] == "2K"
    assert arguments["num_images"] == 1
    assert arguments["aspect_ratio"] == "3:4"
    # The prompt has to number the pictures in the order they were sent.
    assert 'Image 2 (called "Jeans")' in arguments["prompt"]
    assert 'Image 4 (called "Loafers") is the shoes' in arguments["prompt"]
    assert "face" in arguments["prompt"]
    # Returned in the response, so there is nothing to download.
    assert result == {"image": "bG9vaw==", "mimeType": "image/jpeg"}


def test_the_prompt_asks_for_each_items_own_fit(monkeypatch):
    """Baggy jeans and oversized shirts must not come back tailored."""
    calls = capture(monkeypatch)

    generate_try_on(FAKE, "image/jpeg", [garment("Baggy Jeans", "bottoms")])

    prompt = calls[0][1]["prompt"]
    assert 'called "Baggy Jeans"' in prompt
    assert "oversized" in prompt and "stay that loose" in prompt
    assert "fitted items stay fitted" in prompt


def test_shoes_go_with_a_one_piece(monkeypatch):
    calls = capture(monkeypatch)

    generate_try_on(FAKE, "image/jpeg", [garment(category="dresses"), garment(category="shoes")])

    assert len(calls) == 1


def test_an_accessory_goes_on_with_the_outfit(monkeypatch):
    calls = capture(monkeypatch)

    generate_try_on(
        FAKE,
        "image/jpeg",
        [garment("Cap", "accessories")]
        + [garment(category=c) for c in ("tops", "bottoms", "shoes")],
    )

    prompt = calls[0][1]["prompt"]
    # Last picture, and the face instruction is relaxed only as far as it covers.
    assert 'Image 5 (called "Cap") is an accessory' in prompt
    assert "may cover part of the face" in prompt


def test_a_cap_glasses_and_a_bag_are_worn_together(monkeypatch):
    calls = capture(monkeypatch)

    generate_try_on(
        FAKE,
        "image/jpeg",
        [
            garment("Leather Tote", "accessories"),
            garment("Aviator Sunglasses", "accessories"),
            garment("Mesh Trucker Cap", "accessories"),
        ],
    )

    prompt = calls[0][1]["prompt"]
    assert 'Image 2 (called "Mesh Trucker Cap")' in prompt
    assert 'Image 3 (called "Aviator Sunglasses")' in prompt
    assert 'Image 4 (called "Leather Tote")' in prompt


@pytest.mark.parametrize(
    "first, second",
    [("Trucker Cap", "Bucket Hat"), ("Sunglasses", "Reading Glasses"), ("Tote Bag", "Belt")],
)
def test_two_accessories_for_the_same_place_are_refused(monkeypatch, first, second):
    calls = capture(monkeypatch)

    with pytest.raises(VisionFailed, match="same part of the outfit"):
        generate_try_on(
            FAKE,
            "image/jpeg",
            [garment(first, "accessories"), garment(second, "accessories")],
        )

    assert calls == []


# --- the endpoint ----------------------------------------------------------


def test_a_caller_who_is_not_signed_in_spends_nothing(monkeypatch, signed_out):
    calls = capture(monkeypatch)

    response = client.post("/try-on", json={"person": FAKE, "garments": [garment()]})

    assert response.status_code == 401
    assert calls == []


def post_try_on(**overrides):
    body = {
        "person": FAKE,
        "personMimeType": "image/jpeg",
        "garments": [garment()],
        **overrides,
    }
    return client.post("/try-on", json=body)


def test_a_generated_image_comes_back_camel_cased(monkeypatch):
    monkeypatch.setattr(
        "main.generate_try_on", lambda **_: {"image": "Z2VuZXJhdGVk", "mimeType": "image/png"}
    )
    body = post_try_on().json()

    assert body["image"] == "Z2VuZXJhdGVk"
    # PNG, not JPEG: fal returns PNG by default, and the app names and shares
    # the file by whatever comes back rather than assuming.
    assert body["mimeType"] == "image/png"


def test_missing_api_key_is_a_503(monkeypatch):
    def unavailable(**_):
        raise VisionUnavailable("FAL_KEY is not set.")

    monkeypatch.setattr("main.generate_try_on", unavailable)
    response = post_try_on()

    assert response.status_code == 503
    assert "FAL_KEY" in response.json()["detail"]


def test_rate_limiting_is_a_429(monkeypatch):
    def limited(**_):
        raise VisionRateLimited("busy")

    monkeypatch.setattr("main.generate_try_on", limited)
    assert post_try_on().status_code == 429


def test_an_unwearable_piece_is_a_502_with_something_to_act_on(monkeypatch):
    """The message names the garment. The app shows it verbatim, because "shoes
    cannot be tried on" is actionable and "try-on failed" is not."""

    def refused(**_):
        raise VisionFailed("Try-on cannot fit shoes — pick a different piece.")

    monkeypatch.setattr("main.generate_try_on", refused)
    response = post_try_on(garments=[garment(category="shoes")])

    assert response.status_code == 502
    assert "shoes" in response.json()["detail"]


def test_a_person_is_required():
    response = client.post("/try-on", json={"garments": [garment()]})
    assert response.status_code == 422


def test_the_other_endpoints_are_untouched():
    assert client.get("/health").status_code == 200

