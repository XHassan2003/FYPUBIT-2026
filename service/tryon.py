"""Put the user in the clothes: virtual try-on on fal.

The model is **Nano Banana 3**, a general image editing model, because it takes
the whole outfit, shoes included, in one call. The price of that is the thing to
watch: it redraws the whole photograph, so nothing in the method *guarantees*
the same face or the same print comes out. The prompt asks for it, and only
looking at results can confirm it.

It replaced Gemini, then CatVTON, then a dedicated try-on model that could not
fit shoes, then Nano Banana Pro at about twice the price per picture.

It is one HTTPS call to fal: no GPU, no CUDA.
"""

import base64
import io
import logging
import math
import os
import re
import time
from typing import Callable, NoReturn, Optional

import fal_client
import httpx
from PIL import Image, ImageOps

from errors import VisionFailed, VisionRateLimited, VisionUnavailable, status_of

# Every generation is billed, so how long they take and what they cost are worth
# having in the terminal rather than guessing at. uvicorn's own logger picks this
# up, so it appears alongside the request line it belongs to.
log = logging.getLogger("stylist.tryon")

# The one line to change to swap models. tools/check_keys.py reads it too.
MODEL = "google/nano-banana-3/edit"

# fal bills this model by tokens, so 2K costs more than 1K (about $0.06 against
# $0.04 for the picture itself). 2K for the detail; JPEG keeps it small enough
# to hand back to a phone.
RESOLUTION = "2K"

# The shapes the model can be asked for. Left to itself with several input
# pictures it may copy the shape of a garment photo instead of the person's.
ASPECT_RATIOS = ("21:9", "16:9", "3:2", "4:3", "5:4", "1:1", "4:5", "3:4", "2:3", "9:16")

# What each category is to the model, so it knows what to take from a picture
# and what the picture replaces.
ROLES = {
    "tops": "the top they will wear",
    # Draped garments are named, or the model tends to tailor them into trousers.
    "bottoms": (
        "the lower garment they will wear (trousers, jeans, shorts, skirt, dhoti, "
        "lungi or shalwar), keeping its own drape, folds and length"
    ),
    "dresses": "a one-piece outfit they will wear, replacing both their top and their bottoms",
    "outerwear": "the jacket, coat or waistcoat they will wear as their outer layer",
    "shoes": "the shoes they will wear, as a pair, replacing whatever is on their feet",
    "accessories": (
        "an accessory they will add, placed where that kind of item is normally worn: "
        "a hat or cap on the head, glasses on the face, a bag in the hand or on the "
        "shoulder, a belt at the waist, a watch or jewellery on the body"
    ),
}

# A full outfit: a bottom, a top, a jacket, shoes and three accessories (head,
# face and one other).
MAX_GARMENTS = 7

# Which part of the body a piece occupies, for deciding what can be worn
# together. Keyed by the app's own categories. Outerwear is a layer of its own,
# worn over a top or a one-piece.
BODY_SLOTS = {
    "tops": "upper",
    "outerwear": "layer",
    "bottoms": "lower",
    # Covers both halves at once, which is why it cannot be combined with
    # anything: a kameez and a pair of trousers is not a two-piece outfit, it is
    # one garment fighting another for the same pixels.
    "dresses": "whole",
    "shoes": "feet",
    # Unless the name says it goes on the head or face, see `_slot`.
    "accessories": "extra",
}

# There is no field for where an accessory is worn, so its name says. The same
# two patterns are in data/wardrobe.ts.
HEADWEAR = re.compile(r"\b(cap|hat|beanie|beret|fedora|turban|topi|snapback)s?\b", re.IGNORECASE)
EYEWEAR = re.compile(
    r"\b(sunglass(es)?|eyeglass(es)?|glasses|spectacles|shades|goggles|aviators?|wayfarers?)\b",
    re.IGNORECASE,
)

# The order the pictures are numbered in the prompt: lower body first, so the
# same outfit is always described the same way.
SLOT_ORDER = ["lower", "upper", "whole", "layer", "feet", "head", "face", "extra"]

# A ceiling for a queue that never drains, not a target. It sits inside the app's
# own budget (TRY_ON_TIMEOUT_MS) so the service is the one that gives up first
# and can say why, instead of the phone timing out on silence.
#
# Generous on purpose: timing out here does not cancel anything. The job carries
# on running on fal and is billed whether or not we are still listening, so a
# tight ceiling does not save money, it spends it and throws the result away.
CLIENT_TIMEOUT_S = 240.0

# Fetching a finished image off fal's CDN is quick or broken.
DOWNLOAD_TIMEOUT_S = 30.0


def _require_key() -> None:
    """Fail before the request, not during it.

    fal reads FAL_KEY from the environment itself and would raise mid-call. A
    missing key is a setup problem and deserves a 503 that says so, not a 502
    that reads like the model refused the photograph.
    """
    if not os.environ.get("FAL_KEY"):
        raise VisionUnavailable(
            "FAL_KEY is not set. Add it to service/.env — see service/.env.example."
        )


def _check_wearable(category: Optional[str]) -> None:
    """Refuse, by name, a piece that cannot be put on someone.

    A whitelist rather than a default: guessing where an unknown piece goes would
    put a pair of trousers on someone's chest, and finding that out costs a
    generation. Refusing costs nothing.
    """
    if not category:
        raise VisionFailed(
            "That piece has no category, so there is nothing to say where it "
            "should sit on the body."
        )

    if category not in BODY_SLOTS:
        raise VisionFailed(
            f"Try-on cannot fit {category} — it dresses {', '.join(BODY_SLOTS)} only. "
            "Pick a different piece."
        )


def _slot(garment: dict) -> str:
    """Which part of the body this piece takes up."""
    if garment["category"] == "accessories":
        name = garment.get("name") or ""
        if HEADWEAR.search(name):
            return "head"
        if EYEWEAR.search(name):
            return "face"
    return BODY_SLOTS[garment["category"]]


def _ordered_outfit(garments: list[dict]) -> list[dict]:
    """Check the outfit is wearable, and put it in a fixed order.

    Every refusal here happens before the network is touched, so an impossible
    combination costs nothing rather than one generation per pass.

    Two rules, and both exist because breaking them still produces an image —
    just a wrong one, paid for, with nothing raising to say so:

    - **One garment per part of the body.** Two tops cannot both be seen, so one
      would be paid for and not shown. A jacket is not a second top: it goes
      over one.
    - **A one-piece is worn alone.** A kameez already covers the body a pair of
      trousers wants, so the two cannot both survive.
    """
    seen: dict[str, str] = {}

    for garment in garments:
        category = garment.get("category")
        # Raises for an unknown or unwearable category, and names it.
        _check_wearable(category)

        slot = _slot(garment)
        if slot in seen:
            raise VisionFailed(
                f"You have picked two things for the same part of the outfit — "
                f"{seen[slot]} and {category}. Choose one of them."
            )
        seen[slot] = category

    if "whole" in seen and ("upper" in seen or "lower" in seen):
        others = ", ".join(name for slot, name in seen.items() if slot in ("upper", "lower"))
        raise VisionFailed(
            f"A {seen['whole'][:-2]} is a whole outfit on its own, so it cannot "
            f"be worn with {others}. Try it by itself."
        )

    return sorted(garments, key=lambda g: SLOT_ORDER.index(_slot(g)))


def _data_uri(image_base64: str, mime_type: str) -> str:
    """Inline the image into the request.

    fal accepts data URIs as well as hosted URLs, which is worth the few extra
    kilobytes on the wire: the alternative is uploading both images to storage
    first, which is two more round trips, two more things to fail, and the
    user's photograph left sitting in a bucket.

    The base64 is checked here because a payload the app could not encode should
    fail now, for free, rather than after a generation has been paid for.
    """
    try:
        base64.b64decode(image_base64, validate=True)
    except Exception as err:  # noqa: BLE001 — any decode failure means the same thing
        raise VisionFailed("One of those images could not be read") from err

    return f"data:{mime_type};base64,{image_base64}"


def _raise_for(err: Exception) -> NoReturn:
    """Turn a fal exception into one of ours, by HTTP status.

    Duck-typed rather than matched on class — see `errors.status_of` for the
    reasoning, which predates fal and applies to it just as well.
    """
    # fal's own timeout, which is not an HTTP status at all.
    #
    # "Wait a moment and try again" is what this used to say, and it was poor
    # advice: waiting changes nothing, because the delay is the model labouring
    # over a photograph it finds hard rather than a queue that is busy. Retrying
    # the same photo buys another long wait and another charge. Point at the
    # thing that would actually help.
    if isinstance(err, TimeoutError):
        raise VisionFailed(
            "That photograph took too long for the model to work with. This "
            "usually means it is hard to read — try one where you are standing "
            "head to feet, facing the camera, against a plain background."
        ) from err

    status = status_of(err)

    if status in (401, 403):
        # Still a setup problem rather than a failure, so still a 503 — "not set
        # up" is the thing to go and fix, and waiting will not help.
        #
        # But *which* setup problem matters, and fal answers 403 for at least
        # two that need opposite fixes: a key it does not recognise, and an
        # account locked for an exhausted balance. Asserting "bad key" sends
        # someone with an empty balance off re-copying a key that was always
        # fine — the exact trap `errors.status_of` documents for Gemini quota,
        # which is what makes it worth guarding against twice.
        #
        # fal says which in the message, so its words go through verbatim.
        detail = str(err).strip()
        raise VisionUnavailable(
            detail or "fal rejected the API key. Check FAL_KEY in service/.env."
        ) from err

    if status == 429:
        raise VisionRateLimited(
            "fal is rate limiting this key. Wait a minute and try again."
        ) from err

    if status == 422:
        # fal validates the arguments before queueing, so this is our request
        # being wrong, such as a malformed image.
        raise VisionFailed(f"The try-on model would not accept that request: {err}") from err

    if status in (502, 503, 504):
        raise VisionFailed(
            "The try-on model is overloaded right now. Wait a moment and try again."
        ) from err

    raise VisionFailed(f"The try-on model did not answer: {err}") from err


def _download(url: str, fallback_mime: Optional[str]) -> dict:
    """Fetch the finished image and hand it back as base64.

    The service downloads rather than passing fal's URL through to the phone,
    for two reasons. The app already writes base64 straight to a file (see
    `useTryOn.generate`), so returning a URL would mean changing the response
    shape and the app for no gain. And the URL is an unauthenticated public
    link to a photograph of the user — better it never leaves this process.
    """
    try:
        response = httpx.get(url, timeout=DOWNLOAD_TIMEOUT_S, follow_redirects=True)
        response.raise_for_status()
    except Exception as err:  # noqa: BLE001
        raise VisionFailed(
            "The look was generated but could not be fetched back. Try again."
        ) from err

    # Not always the format that was asked for, so it is passed through honestly
    # rather than relabelled — the app uses it to
    # name the file and to share it.
    header = response.headers.get("content-type") or fallback_mime or "image/png"
    mime_type = header.split(";")[0].strip()

    return {
        "image": base64.b64encode(response.content).decode("ascii"),
        "mimeType": mime_type,
    }


def generate_try_on(
    person_base64: str,
    person_mime_type: str,
    garments: list[dict],
    before_spend: Optional[Callable[[], None]] = None,
) -> dict:
    """Dress the person in the outfit. Returns base64 image bytes.

    `garments` is a list of {image, mimeType, name, category}: a top, a bottom
    and shoes, or any part of that, or a one-piece with or without shoes.
    `before_spend`, if given, is called once every check has passed and the
    request is about to be sent, and may raise to stop it — that is where the
    per-account limit counts a try-on, so a request refused above never uses up
    an allowance.

    Raises the same three exception types as the photo analyser, so the endpoint
    treats a missing key, a quota error and a failure exactly as it already does
    for `/analyse`.
    """
    if not garments:
        raise VisionFailed("No garment was sent to try on")

    if len(garments) > MAX_GARMENTS:
        raise VisionFailed(
            f"Try-on fits {MAX_GARMENTS} pieces at most — a top, a jacket, a bottom, "
            "shoes and three accessories."
        )

    # Everything below refuses before the network is touched, so an impossible
    # outfit or an unreadable image costs nothing.
    ordered = _ordered_outfit(garments)
    person = _data_uri(person_base64, person_mime_type)
    pictures = [
        _data_uri(garment["image"], garment.get("mimeType", "image/jpeg")) for garment in ordered
    ]

    _require_key()

    if before_spend is not None:
        before_spend()

    return _compose_outfit(person, _aspect_ratio(person_base64), ordered, pictures)


def _aspect_ratio(image_base64: str) -> str:
    """The offered shape closest to the person's photograph."""
    try:
        picture = Image.open(io.BytesIO(base64.b64decode(image_base64)))
        width, height = ImageOps.exif_transpose(picture).size
    except Exception:  # noqa: BLE001 — not worth failing a try-on over
        return "auto"

    def distance(ratio: str) -> float:
        across, down = ratio.split(":")
        return abs(math.log(width / height) - math.log(int(across) / int(down)))

    return min(ASPECT_RATIOS, key=distance)


def _prompt(garments: list[dict]) -> str:
    """Say what each picture is, what to do, and above all what to leave alone."""
    lines = ["The first image is a photograph of a person. Each image after it shows one item."]

    for number, garment in enumerate(garments, start=2):
        # The wardrobe's own name helps when a picture shows more than one thing.
        name = " ".join((garment.get("name") or "").replace('"', "").split())[:60]
        label = f' (called "{name}")' if name else ""
        lines.append(f"Image {number}{label} is {ROLES[garment['category']]}.")

    lines.append(
        "Edit the first photograph so that the same person is wearing exactly these items. "
        "Keep their face, hair, skin tone, body shape, height, pose and hands unchanged, and "
        "keep the background, lighting and framing unchanged. "
        "Copy each item's colour, pattern, print, logo, collar, buttons and other details "
        "exactly as shown. "
        "If an item image shows a person or a mannequin, take only the item and ignore them. "
        "Leave any clothing that is not being replaced as it is. Do not add anything else. "
        "Return one photograph of one person, not a collage."
    )
    # Without this a loose garment tends to come out tailored to the body.
    lines.append(
        "Keep each item's own cut and fit, as its picture and its name show it. Baggy, "
        "oversized, wide-leg and relaxed clothes stay that loose: the extra width, dropped "
        "shoulders, long sleeves and stacked hems are part of the item. Do not slim, taper, "
        "shorten or tuck in anything to make it follow the body. Slim and fitted items stay "
        "fitted. A loose item may cover more of the body and background than the clothing "
        "it replaces."
    )
    slots = {_slot(garment) for garment in garments}
    if "layer" in slots and slots & {"upper", "whole"}:
        lines.append(
            "Put the outer layer on over the other item, which stays on underneath and must "
            "still be seen. Wear a jacket or coat open unless it is a kind worn closed."
        )
    if any(garment["category"] == "accessories" for garment in garments):
        lines.append(
            "An accessory may cover part of the face, hair or clothing, as it would in "
            "real life. Everything it does not cover stays exactly as it was."
        )
    return "\n".join(lines)


def _compose_outfit(person: str, aspect_ratio: str, garments: list[dict], pictures: list[str]) -> dict:
    """The whole outfit in one call."""
    log.info("try-on: %d piece(s) with %s", len(garments), MODEL)
    started = time.monotonic()

    try:
        result = fal_client.subscribe(
            MODEL,
            arguments={
                "prompt": _prompt(garments),
                "image_urls": [person, *pictures],
                "num_images": 1,
                "aspect_ratio": aspect_ratio,
                "resolution": RESOLUTION,
                "output_format": "jpeg",
                # The picture comes back in the response itself, and fal does
                # not keep it in the request history.
                "sync_mode": True,
            },
            client_timeout=CLIENT_TIMEOUT_S,
        )
    except Exception as err:  # noqa: BLE001 — see _raise_for on why not by type
        log.warning("try-on: failed after %.1fs — %s", time.monotonic() - started, str(err)[:500])
        _raise_for(err)

    images = (result or {}).get("images") or []
    image = images[0] if images and isinstance(images[0], dict) else {}
    url = image.get("url")

    if not url:
        # Usually the model declining the request, and it says why in words.
        log.warning("try-on: no image — %s", str((result or {}).get("description"))[:500])
        raise VisionFailed("The try-on model finished without producing an image. Try again.")

    # fal reports what the request cost, so the terminal shows the real spend.
    cost = ((result or {}).get("usage") or {}).get("cost")
    log.info(
        "try-on: done in %.1fs%s",
        time.monotonic() - started,
        f", cost ${cost:.3f}" if isinstance(cost, (int, float)) else "",
    )

    if url.startswith("data:"):
        header, _, data = url.partition(",")
        return {"image": data, "mimeType": header[len("data:") :].split(";")[0] or "image/jpeg"}

    return _download(url, fallback_mime=image.get("content_type"))


__all__ = [
    "generate_try_on",
    "VisionFailed",
    "VisionRateLimited",
    "VisionUnavailable",
    "MAX_GARMENTS",
    "BODY_SLOTS",
]
