"""AI Personal Stylist — recommendation service.

One endpoint, deliberately. `POST /recommend` accepts the user's wardrobe and an
occasion, and returns the pieces that make up a look. The response shape is
exactly what `suggestOutfit()` in store/useWardrobe.ts already returns, so
swapping the app over is a one-function change.

Run it:  uvicorn main:app --reload --host 0.0.0.0 --port 8000
"""

import logging
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from sqlmodel import Session

import storage
from auth import get_current_user_id
from chat import stylist_reply
from color import score_item_against_season
from db import get_session, init_db
from db_models import Wardrobe
from errors import VisionFailed, VisionRateLimited, VisionUnavailable
from models import (
    AnalyseRequest,
    AnalyseResponse,
    ChatRequest,
    ChatResponse,
    ImageUploadResponse,
    MatchRequest,
    MatchResponse,
    RecommendRequest,
    TryOnAllowance,
    TryOnRequest,
    TryOnResponse,
    WardrobeItem,
    WardrobeSync,
)
from rules import build_outfit
from limits import TryOnLimitReached, try_on_limiter
from tryon import generate_try_on
from vision import analyse_garment

# Before anything reads GEMINI_API_KEY (photo analysis) or FAL_KEY (try-on).
# The path is explicit because npm runs the service from the project root, so
# the working directory is not this one.
load_dotenv(Path(__file__).parent / ".env")

# Give our own loggers somewhere to go.
#
# Not optional, and it was missing. uvicorn configures handlers for its own
# `uvicorn.*` loggers and leaves the root logger bare, so anything logged from
# `tryon.py` propagated up to a root with no handler and was silently dropped.
# The effect was worse than no logging: `/try-on` had timing and per-pass
# instrumentation written into it, the README told people to watch the terminal
# for it, and none of it ever appeared. Discovered by looking for a line that
# should have been there and was not.
#
# `basicConfig` is a no-op if the root logger already has handlers, so this
# cannot fight a host that configured logging itself.
logging.basicConfig(level=logging.INFO, format="%(levelname)s:     %(message)s")

# ...and immediately quieten httpx, which turning on INFO logging also switched
# on. It logs a line per request, and fal's client polls the queue roughly twice
# a second, so a single try-on buried its own two timing lines under a hundred
# identical status polls. The point of the logging is that the useful lines are
# findable.
logging.getLogger("httpx").setLevel(logging.WARNING)
logging.getLogger("httpcore").setLevel(logging.WARNING)

@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="AI Personal Stylist",
    description="Outfit recommendation service for the stylist app.",
    version="0.1.0",
    lifespan=lifespan,
)

# Wide open because this only ever runs on a laptop during development. Lock the
# origins down before this is deployed anywhere reachable.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict[str, str]:
    """Cheap endpoint to confirm the phone can actually reach this machine."""
    return {"status": "ok"}


@app.post("/recommend", response_model=list[WardrobeItem])
def recommend(request: RecommendRequest) -> list[WardrobeItem]:
    """Return a head-to-toe look drawn from the user's own wardrobe.

    Currently rule-based (see rules.py). The contract is what matters: whatever
    replaces the body must keep returning a list of the items it was given.
    """
    return build_outfit(
        items=request.items,
        occasion=request.occasion,
        include_accessories=request.include_accessories,
        season=request.season,
    )


@app.post("/match", response_model=MatchResponse)
def match(request: MatchRequest) -> MatchResponse:
    """Score one garment against the user's seasonal palette.

    Unlike /recommend, this is not a placeholder: the score is a real CIEDE2000
    measurement in CIE Lab (see color.py), not the hash of an item id the app
    used to show.
    """
    try:
        outcome = score_item_against_season(
            item_hex=request.item.color,
            item_color_name=request.item.color_name,
            palette=request.season.palette,
            compatible_color_names=request.season.compatible_color_names,
        )
    except ValueError as err:
        # A colour the maths cannot read is a bad request, not a server fault.
        raise HTTPException(status_code=422, detail=str(err)) from err

    return MatchResponse(
        isMatch=outcome.is_match,
        score=outcome.score,
        deltaE=outcome.delta_e,
        nearestColor=outcome.nearest_color,
    )


@app.post("/analyse", response_model=AnalyseResponse, dependencies=[Depends(get_current_user_id)])
def analyse(request: AnalyseRequest) -> AnalyseResponse:
    """Read a garment from a photo so Add Piece can fill itself in.

    Gemini identifies the garment and its true colour; `color.py` decides which
    of the app's swatches that colour is. Fields the model could not determine
    come back null, and the form leaves them for the user.
    """
    try:
        garment = analyse_garment(
            image_base64=request.image,
            mime_type=request.mime_type,
            categories=request.categories,
            occasions=request.occasions,
            swatches=[swatch.model_dump() for swatch in request.swatches],
        )
    except VisionUnavailable as err:
        # Missing configuration, not a failed request — 503 so the app can say
        # "not set up" rather than "try again".
        raise HTTPException(status_code=503, detail=str(err)) from err
    except VisionRateLimited as err:
        # Passed straight through as 429. The photo and the request were both
        # fine, and the same request will work later — telling someone to try a
        # different photo would send them fixing the wrong thing.
        raise HTTPException(status_code=429, detail=str(err)) from err
    except VisionFailed as err:
        raise HTTPException(status_code=502, detail=str(err)) from err

    return AnalyseResponse(
        name=garment["name"],
        brand=garment["brand"],
        category=garment["category"],
        occasions=garment["occasions"],
        color=garment["color"],
        colorName=garment["colorName"],
        detectedColor=garment["detectedColor"],
        deltaE=garment["deltaE"],
    )


@app.post("/chat", response_model=ChatResponse, dependencies=[Depends(get_current_user_id)])
def chat(request: ChatRequest) -> ChatResponse:
    """Answer a question about what to wear, from the caller's own wardrobe.

    Signed-in only, like /analyse: it spends the same Gemini quota. See chat.py.
    """
    if request.messages[-1].role != "user":
        raise HTTPException(status_code=422, detail="The last message must be the user's")

    try:
        answer = stylist_reply(
            messages=[message.model_dump() for message in request.messages],
            wardrobe=[item.model_dump(by_alias=True, exclude_none=True) for item in request.wardrobe],
            season=request.season.model_dump() if request.season else None,
            style_tags=request.style_tags,
        )
    except VisionUnavailable as err:
        raise HTTPException(status_code=503, detail=str(err)) from err
    except VisionRateLimited as err:
        raise HTTPException(status_code=429, detail=str(err)) from err
    except VisionFailed as err:
        raise HTTPException(status_code=502, detail=str(err)) from err

    return ChatResponse(reply=answer["reply"], itemIds=answer["itemIds"])


@app.get("/try-on/allowance", response_model=TryOnAllowance)
def try_on_allowance(user_id: str = Depends(get_current_user_id)) -> TryOnAllowance:
    """So the app can say "come back tomorrow" before anyone taps Try it on."""
    limiter = try_on_limiter()
    return TryOnAllowance(limit=limiter.limit, retryAfter=limiter.wait(user_id))


@app.post("/try-on", response_model=TryOnResponse)
def try_on(request: TryOnRequest, user_id: str = Depends(get_current_user_id)) -> TryOnResponse:
    """Dress the wearer's photograph in the chosen outfit.

    A model on fal — see tryon.py for which, and why. Slower and dearer than
    the other endpoints because it generates an image rather than reading one,
    so the app gives it a much longer budget and says what it is doing while it
    waits.

    `garments` is up to seven pieces: a top, a bottom, shoes and accessories for
    the head, the face and one other place. A
    piece the model cannot wear is refused before anything is spent.

    Each account can start a limited number a day (see limits.py). The count is
    taken as late as possible, once the request has passed every check, so only
    a try-on that is really sent to the model uses one up.
    """
    try:
        result = generate_try_on(
            person_base64=request.person,
            person_mime_type=request.person_mime_type,
            garments=[garment.model_dump(by_alias=True) for garment in request.garments],
            before_spend=lambda: try_on_limiter().claim(user_id),
        )
    except TryOnLimitReached as err:
        raise HTTPException(
            status_code=429,
            detail=str(err),
            headers={"Retry-After": str(err.retry_after)},
        ) from err
    except VisionUnavailable as err:
        raise HTTPException(status_code=503, detail=str(err)) from err
    except VisionRateLimited as err:
        raise HTTPException(status_code=429, detail=str(err)) from err
    except VisionFailed as err:
        raise HTTPException(status_code=502, detail=str(err)) from err

    return TryOnResponse(image=result["image"], mimeType=result["mimeType"])


# ---------------------------------------------------------------------------
# The account's wardrobe. These three are the only endpoints that touch a
# database. Like /analyse and /try-on above they require a signed-in caller (see
# auth.py). See store/wardrobeSync.ts for how the app decides when to call which,
# and why offline-first means a failure here never surfaces as an error the user
# sees.
# ---------------------------------------------------------------------------


@app.get("/wardrobe", response_model=WardrobeSync)
def get_wardrobe(
    user_id: str = Depends(get_current_user_id),
    session: Session = Depends(get_session),
) -> WardrobeSync:
    """Return the signed-in account's synced wardrobe.

    404 means "never synced," not "empty" — the app reads that as permission
    to push its local wardrobe up rather than overwrite it with nothing.
    """
    record = session.get(Wardrobe, user_id)
    if record is None:
        raise HTTPException(status_code=404, detail="No synced wardrobe for this account yet")
    return WardrobeSync(items=record.items, outfits=record.outfits, profile=record.profile)


@app.put("/wardrobe", status_code=204)
def put_wardrobe(
    payload: WardrobeSync,
    user_id: str = Depends(get_current_user_id),
    session: Session = Depends(get_session),
) -> None:
    """Replace the signed-in account's wardrobe, in full.

    Whole-blob, last-write-wins — there is no field-by-field merge here or
    anywhere else in this service. The reasoning lives in
    store/wardrobeSync.ts, where the one place that ever decides "local wins"
    or "server wins" actually is.
    """
    dumped = payload.model_dump(by_alias=True)
    record = session.get(Wardrobe, user_id)
    if record is None:
        record = Wardrobe(user_id=user_id, items=dumped["items"], outfits=dumped["outfits"], profile=dumped["profile"])
    else:
        record.items = dumped["items"]
        record.outfits = dumped["outfits"]
        record.profile = dumped["profile"]
        record.updated_at = datetime.now(timezone.utc)
    session.add(record)
    session.commit()


@app.post("/wardrobe/images", response_model=ImageUploadResponse)
async def upload_wardrobe_image(
    file: UploadFile = File(...),
    user_id: str = Depends(get_current_user_id),
) -> ImageUploadResponse:
    """Store one garment photo so it can follow the wardrobe to another device.

    Every other field on a WardrobeItem is small JSON; the photo is the one
    that starts out local-only — a `file://` path from the picker on the
    device that added it. store/wardrobeSync.ts calls this once per such
    photo and rewrites the item to point here instead.
    """
    data = await file.read()
    url = storage.upload_photo(user_id, data, file.content_type or "image/jpeg")
    return ImageUploadResponse(url=url)
