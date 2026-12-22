"""Read a garment from a photograph, so nobody has to type it in.

Add Piece currently asks for a name, a category, a colour swatch and a list of
occasions, by hand, for every item. This looks at the photo and fills them in.

Two halves, deliberately split:

*Gemini* answers the questions only a model can — what garment is this, what
would you call it, when would you wear it, and what colour is it actually. It
is asked for a free hex, not a colour name.

*Our own colour maths* then decides which of the app's swatches that hex is,
using the CIEDE2000 distance in `color.py`. That keeps the vocabulary exactly
what the wardrobe already speaks, makes the mapping deterministic and
explainable, and means the one part of the answer that has to line up with the
rest of the app is not left to a model's choice of adjective.

The app's categories, occasions and swatches travel in the request rather than
being duplicated here, for the same reason the seasonal palettes do.
"""

import json
import logging
import os
import time
from concurrent.futures import FIRST_COMPLETED, ThreadPoolExecutor, wait
from typing import Optional

from typing import NoReturn

from google import genai
from google.genai import types

from color import nearest_palette_color
from errors import VisionFailed, VisionRateLimited, VisionUnavailable, status_of

# Fast and cheap, and this is a single image with a small structured answer.
MODEL = "gemini-3.5-flash-lite"
# Asked when MODEL is overloaded or silent, which it has been for minutes at a
# time while this one still answered.
FALLBACK_MODEL = "gemini-3.6-flash"
# Seconds each gets. Together they stay under ANALYSIS_TIMEOUT_MS in
# constants/api.ts, so the app is still listening when the answer comes.
ATTEMPTS = ((MODEL, 20), (FALLBACK_MODEL, 35))
# Failures another model might not share. None is a timeout or dropped connection.
TRY_ANOTHER = (None, 429, 500, 502, 503, 504)

log = logging.getLogger("stylist.vision")

# Where calls run when two may be in flight at once; see _race.
_calls = ThreadPoolExecutor(max_workers=16, thread_name_prefix="gemini")

# Gemini bills images in 768px tiles, so there is nothing to gain from a larger
# photo and a lot of latency to lose. The app resizes before sending; this is
# the ceiling the prompt is written for.
PROMPT = """You are cataloguing a single item of clothing for a personal wardrobe app.

Look at the photograph and identify the one garment it is showing. Ignore the
background, the hanger, the model's other clothes, and any packaging.

- name: a short, natural retail name for the garment, in title case, two or
  three words. "Wool Overcoat", "Striped Cotton Tee", "Ankle Boots". Do not
  include the colour in the name.
- brand: the maker, when the photo shows it: a brand name on the garment, a
  label or a tag, or a trademark that identifies one brand by itself, such as
  the Nike swoosh, the Adidas three stripes or the Lacoste crocodile. Look at
  the chest, collar, neck label, waistband, pocket, shoe tongue and sole. Omit
  it when none of these is visible. Never guess from the style, cut or colour.
- category: which of the allowed categories the garment belongs to.
- dominantColor: the garment's main colour as a #RRGGBB hex. Judge the fabric
  itself in neutral light — not the shadow, the highlight, or the background.
  For a patterned garment, give the colour that reads from a distance.
- occasions: every allowed occasion the garment genuinely suits. Most garments
  suit more than one. Do not include an occasion just because it is possible."""


# The three exception types now live in errors.py, because /try-on raises them
# too and no longer has any reason to import this module — it does not call
# Gemini. Re-exported here so `from vision import VisionFailed` keeps working.
#
# Worth knowing about the rate limit specifically: Gemini's free tier is small
# enough that a demo can reach it, and the SDK retries internally with backoff
# before giving up, which is why a rate-limited call can take a minute or more
# to fail rather than failing at once.


def _raise_for(err: Exception) -> NoReturn:
    """Turn a Gemini SDK exception into one of ours, by HTTP status.

    `errors.status_of` does the reading, and its docstring explains why this is
    duck-typed rather than matched on class — the short version is that the
    Interactions API's exceptions do not inherit from the `APIError` you would
    reasonably import, so `isinstance` against it is simply False. Getting that
    wrong once sent every quota error through as a generic failure, and the app
    then told the user their photograph was the problem.
    """
    status = status_of(err)

    if isinstance(err, TimeoutError):
        raise VisionFailed("Gemini took too long to answer. Try again.") from err

    if status == 429:
        raise VisionRateLimited(
            "Gemini is rate limiting this key — the free tier has a small quota. "
            "Wait a minute and try again."
        ) from err

    if status == 503:
        # Not a rate limit, so not a 429 to the app, but the same thing to do
        # about it. Worth saying so rather than blaming the photograph.
        raise VisionFailed("Gemini is overloaded right now. Wait a moment and try again.") from err

    raise VisionFailed(f"Gemini did not answer: {err}") from err


def _client(timeout_s: int) -> genai.Client:
    if not os.environ.get("GEMINI_API_KEY"):
        raise VisionUnavailable(
            "GEMINI_API_KEY is not set. Add it to service/.env — see service/.env.example."
        )
    # No retries: the library's own five attempts outlast the app's patience.
    return genai.Client(
        http_options=types.HttpOptions(
            timeout=timeout_s * 1000,
            retry_options=types.HttpRetryOptions(attempts=0),
        )
    )


def _ask(request: dict, label: str = "analyse"):
    """Ask each model in turn, moving on only if the next might fare better."""
    for model, timeout_s in ATTEMPTS:
        # Held in a variable: a client that is collected mid-call closes itself.
        client = _client(timeout_s)
        try:
            return client.interactions.create(model=model, **request)
        except Exception as err:  # noqa: BLE001 — see _raise_for on why not by type
            last = model == ATTEMPTS[-1][0]
            if last or status_of(err) not in TRY_ANOTHER:
                _raise_for(err)
            log.warning("%s: %s failed, trying another — %s", label, model, str(err)[:200])


def _race(request: dict, models: tuple, head_start: float, deadline: float, label: str):
    """Ask the first model, and if it is slow or fails, ask the next one too.

    Whichever answers first wins. For a caller who is watching the screen:
    Gemini has been seen to sit on one request for 48 s while the next, to the
    same model, took 1 s. A call that loses finishes on its own thread and its
    answer is thrown away.
    """
    waiting = list(models)
    running = {}
    error: Exception = TimeoutError()
    end = time.monotonic() + deadline

    while True:
        if waiting:
            model = waiting.pop(0)
            client = _client(deadline)
            # Bound as defaults, so each thread keeps its own client alive.
            call = lambda client=client, model=model: client.interactions.create(model=model, **request)
            running[_calls.submit(call)] = model

        left = end - time.monotonic()
        if left <= 0 or not running:
            break
        done, _ = wait(running, timeout=min(head_start, left) if waiting else left, return_when=FIRST_COMPLETED)

        for future in done:
            model = running.pop(future)
            try:
                return future.result()
            except Exception as err:  # noqa: BLE001 — as above
                if status_of(err) not in TRY_ANOTHER:
                    _raise_for(err)
                error = err
                log.warning("%s: %s failed, trying another — %s", label, model, str(err)[:200])

    # Something still running means time ran out, whatever failed along the way.
    _raise_for(TimeoutError() if running else error)


def _schema(categories: list[str], occasions: list[str]) -> dict:
    """Constrain the answer at generation time rather than validating after.

    The categories and occasions are enums in the schema, so the model cannot
    invent a sixth category that the app has no screen for.
    """
    return {
        "type": "object",
        "properties": {
            "name": {"type": "string"},
            "brand": {"type": "string"},
            "category": {"type": "string", "enum": categories},
            "dominantColor": {
                "type": "string",
                "description": "The garment's main colour as #RRGGBB",
            },
            "occasions": {
                "type": "array",
                "items": {"type": "string", "enum": occasions},
            },
        },
        "required": ["name", "category", "dominantColor", "occasions"],
    }


def analyse_garment(
    image_base64: str,
    mime_type: str,
    categories: list[str],
    occasions: list[str],
    swatches: list[dict],
) -> dict:
    """Describe the garment in a photo, in the app's own vocabulary.

    Returns the fields Add Piece needs. `color`/`colorName` are absent when the
    model's hex could not be read — the form keeps whatever the user had
    selected rather than being given an invented colour.
    """
    interaction = _ask(
        {
            "input": [
                {"type": "text", "text": PROMPT},
                {"type": "image", "data": image_base64, "mime_type": mime_type},
            ],
            "response_format": {
                "type": "text",
                "mime_type": "application/json",
                "schema": _schema(categories, occasions),
            },
        }
    )

    try:
        reading = json.loads(interaction.output_text)
    except (json.JSONDecodeError, AttributeError, TypeError) as err:
        raise VisionFailed("Gemini returned something that was not JSON") from err

    return _to_garment(reading, categories, occasions, swatches)


def _to_garment(
    reading: dict,
    categories: list[str],
    occasions: list[str],
    swatches: list[dict],
) -> dict:
    """Turn the model's answer into a wardrobe item, defensively.

    The schema constrains generation but does not guarantee it, so every field
    is checked against what the app can actually accept. Anything unusable is
    dropped rather than passed on — a form field left for the user to fill is a
    much better outcome than one silently filled with nonsense.
    """
    name = reading.get("name")
    brand = reading.get("brand")
    category = reading.get("category")

    garment: dict = {
        "name": name.strip() if isinstance(name, str) and name.strip() else None,
        "brand": brand.strip() if isinstance(brand, str) and brand.strip() else None,
        "category": category if category in categories else None,
        "occasions": [
            occasion
            for occasion in reading.get("occasions", [])
            if occasion in occasions
        ],
        "detectedColor": None,
        "color": None,
        "colorName": None,
        "deltaE": None,
    }

    detected = reading.get("dominantColor")
    if not isinstance(detected, str):
        return garment

    palette = [swatch["hex"] for swatch in swatches]
    try:
        nearest, distance = nearest_palette_color(detected, palette)
    except ValueError:
        # The model's hex was unreadable. Say nothing about colour rather than
        # snapping an unknown to whichever swatch happens to be first.
        return garment

    if nearest is None:
        return garment

    garment["detectedColor"] = detected
    garment["color"] = nearest
    garment["colorName"] = next(
        (swatch["name"] for swatch in swatches if swatch["hex"] == nearest), None
    )
    garment["deltaE"] = round(distance, 2)
    return garment
