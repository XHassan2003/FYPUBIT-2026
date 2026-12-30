# Recommendation service

The Python half of the project. Eight endpoints. Five are stateless, all doing
real work: `/match` scores one garment against the user's seasonal palette and
`/recommend` assembles a whole outfit, both measuring colour in CIE Lab rather
than looking it up in a table; `/analyse` reads a garment out of a photograph;
`/try-on` puts an outfit on the wearer with Nano Banana 3; `/health` proves the phone
can reach this machine. The other three are the only ones that touch a
database: `GET`/`PUT /wardrobe` sync an authenticated account's wardrobe to
Postgres, and `POST /wardrobe/images` uploads a garment photo to Supabase
Storage so it follows the wardrobe to another device — see "Wardrobe sync"
below and the main [README](../README.md#account-sync) for the app-side half
of the design.

## Setup

Needs Python 3.10 or newer. From this folder:

```bash
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
```

On macOS or Linux the activate line is `source .venv/bin/activate`.

To run the tests as well, add the dev dependencies:

```bash
pip install -r requirements-dev.txt
```

### The API keys

Seven values now, each scoped to the endpoint(s) that need it. `/recommend`
and `/match` need none of them — they are our own maths and work offline.

```bash
cp .env.example .env
```

| Key | Endpoint(s) | Where from |
| --- | --- | --- |
| `GEMINI_API_KEY` | `POST /analyse` — reading a garment from a photo; `POST /chat` — the stylist chat | [aistudio.google.com/apikey](https://aistudio.google.com/apikey) |
| `FAL_KEY` | `POST /try-on` — Nano Banana 3 | [fal.ai/dashboard/keys](https://fal.ai/dashboard/keys) |
| `DATABASE_URL` | `GET`/`PUT /wardrobe` | Supabase → Settings → Database → Connection string (pooled, `postgresql+psycopg://`) |
| `CLERK_JWKS_URL` | `GET`/`PUT /wardrobe`, `POST /wardrobe/images` | Clerk dashboard → API Keys → Advanced |
| `CLERK_ISSUER` | same three | Your Clerk Frontend API domain, no path |
| `SUPABASE_URL` | `POST /wardrobe/images` | Supabase → Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | `POST /wardrobe/images` | Supabase → Settings → API — the **service role** key, not anon |

All seven are **secrets**, unlike the app's Clerk publishable key. That is why
these calls live here rather than in the app: anything named `EXPO_PUBLIC_*` is
inlined into the bundle at build time and can be read out of a shipped app, and
every one of the first two is billable — the last five gate infrastructure a
leaked value could read or write wholesale. `service/.env` is gitignored.

Missing any one returns **503** from the endpoint(s) it gates, rather than 500
— it is a setup problem, not a failure, so the app says "not set up yet"
instead of asking the user to try again. Every other endpoint keeps working;
none of these seven values are read at import time or at startup, only when a
request actually needs one (see `db.py`, `auth.py`, `storage.py`), so a
service missing all five of the wardrobe-sync values still serves `/recommend`
and `/match`. `/analyse`, `/chat` and `/try-on` also need `CLERK_JWKS_URL` and
`CLERK_ISSUER`, because they only answer a signed-in caller.

To check them without running a model or spending anything:

```bash
python tools/check_keys.py
```

Worth it because a missing key, a key fal does not recognise, and an account
with no balance left all arrive as the same 503, and they need different fixes.
That tool tells them apart and prints no part of a key, so its output is safe to
share.

⚠️ **Put keys in `.env`, never in `.env.example`.** Only `.env` is gitignored.
The template is committed, so a key pasted there is a key that ships with the
project — and the fix then is to rotate it, not just delete the line.

⚠️ **The free tier's quota is small enough to hit while demoing.** Analysing a
handful of photos in quick succession earns a `429`, which `/analyse` passes
through as `429` so the app can say "wait a moment" rather than blaming the
photo. Two things make this confusing if you do not know to expect it:

- The SDK retries internally with backoff before surfacing the error, so a
  rate-limited call can take **60-90 seconds to fail** rather than failing at
  once. A healthy call takes about **6 seconds**.
- Once the quota is gone, every call fails fast with 429 until it resets.

If analysis is suddenly slow and then fails, check the quota before suspecting
the photo or the code.

**A trap if you ever touch the error handling.** The Interactions API raises
from `google.genai._gaos.lib.compat_errors`, and those exceptions do **not**
inherit from `google.genai.errors.APIError` — there are two unrelated classes
of that name, so `isinstance` against the one you would naturally import is
simply `False`. They also carry the status on `status_code`, where the older
hierarchy uses `code`. Getting either wrong sends every quota error through as
a generic failure, and the app then tells the user their photograph is the
problem. `_raise_for` in `vision.py` reads both attributes and matches on
neither class; `test_vision.py` pins the behaviour with fakes for both shapes.

## Run

From the project root, once the environment above exists:

```bash
npm run service
```

That wrapper exists so nobody has to remember `--host 0.0.0.0`, which is not
optional — the default binds to localhost only, and your phone is a different
machine, so it will simply time out. It is the single most common thing to get
stuck on.

To run uvicorn directly instead, from this folder:

```bash
.venv/Scripts/python.exe -m uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

On macOS or Linux that path is `.venv/bin/python`.

Interactive API docs are at `http://localhost:8000/docs` once it is running. You
can fire a test request from there without touching the app.

## Check the phone can reach it

Find this machine's LAN address (`ipconfig` on Windows, `ifconfig` on macOS),
then open `http://<that-ip>:8000/health` in your phone's browser. You should see
`{"status":"ok"}`.

If it hangs, in order of likelihood: Windows Firewall is blocking inbound
connections to Python, the phone is on a different network (guest Wi-Fi is a
common culprit), or you forgot `--host 0.0.0.0`.

## Endpoints

`GET /health` — returns `{"status": "ok"}`. Use it to prove connectivity.

`POST /recommend` — takes the wardrobe and an occasion, returns the look:

```json
{
  "items": [ /* WardrobeItem[], exactly as the app stores them */ ],
  "occasion": "work",
  "includeAccessories": true,
  "season": { /* the same shape /match takes, or null */ }
}
```

`season` is optional — the user may not have taken the colour quiz, and an
older build of the app will not send it. When it is absent the season term
abstains and the outfit is chosen on harmony and occasion alone.

**`/analyse`, `/chat` and `/try-on` require sign-in**: `Authorization: Bearer <Clerk
session token>`, checked the same way as the wardrobe endpoints (see
[Wardrobe sync](#wardrobe-sync)). Each call costs money and the service listens
to the whole network, so a request without a valid token gets **401** before
anything is spent. This stops anonymous callers, not someone who creates an
account in your Clerk app.

`POST /chat` — answers a question about what to wear. The app sends the recent
conversation and the wardrobe as words (no photographs, no measurements):

```json
{
  "messages": [{ "role": "user", "text": "What should I wear to a dawat?" }],
  "wardrobe": [{ "id": "a1", "name": "White Kurta", "category": "tops", "colorName": "white", "occasions": ["formal"] }],
  "season": { "name": "True Winter", "suits": ["black", "white"] },
  "styleTags": ["minimal"]
}
```

It returns `{"reply": "...", "itemIds": ["a1"]}`. An id that is not in the
wardrobe sent is dropped, so the app never shows a piece the person does not
own. Only the last 12 messages reach the model, nothing is stored here, and
Gemini is asked not to store it (`store=False`). There is no daily limit on it.

The chat asks `gemini-3.1-flash-lite` first. If that is busy, or has not answered
in 4 s, `gemini-3.5-flash-lite` is asked as well, then `gemini-3.6-flash`, then
the first again, and whichever answers first is used. It gives up after 40 s.
See `MODELS` in `chat.py`.

`POST /analyse` — reads a garment from a photograph:

```json
{
  "image": "<base64, no data: prefix>",
  "mimeType": "image/jpeg",
  "categories": ["tops", "bottoms", "dresses", "outerwear", "shoes", "accessories"],
  "occasions": ["work", "casual", "date night", "workout", "formal"],
  "swatches": [{ "hex": "#B08968", "name": "camel" }]
}
```

```json
{
  "name": "Wool Overcoat", "brand": "Hartley Row", "category": "outerwear",
  "occasions": ["work", "formal"],
  "color": "#B08968", "colorName": "camel",
  "detectedColor": "#AD8564", "deltaE": 3.4
}
```

**Every field is optional.** A model that cannot tell what colour something is
should leave the picker alone rather than guess — an empty field costs one tap,
a confidently wrong one costs trust. The app only fills in fields the user has
not already answered.

`POST /try-on` — puts the chosen pieces on the wearer's photograph:

```json
{
  "person": "<base64>",
  "personMimeType": "image/jpeg",
  "garments": [
    { "image": "<base64>", "mimeType": "image/jpeg", "name": "Wool Overcoat", "category": "outerwear" }
  ]
}
```

```json
{ "image": "<base64>", "mimeType": "image/jpeg" }
```

`garments` is up to **six** pieces (`MAX_GARMENTS`): a top, a bottom, shoes and
accessories for the head, the face and one other place, with a one-piece able to
take the place of top and bottom.
`category` is **required**: it says what each picture is and what it replaces. A
category with no place on the body is refused by name, before anything is spent.

⚠️ **This is the expensive endpoint** — a diffusion model, not a read. The app
allows it 270 seconds (`TRY_ON_TIMEOUT_MS`) against roughly 25 for analysis, and
the service gives up at 240 (`CLIENT_TIMEOUT_S`) so that it is the one that
explains why rather than the phone timing out on silence. Both are generous on
purpose: giving up does not cancel the job, which keeps running on fal and is
billed either way, so a tight ceiling spends the money and discards the result.

Nano Banana answers with a JPEG and FASHN with a PNG. The app reads `mimeType`
rather than assuming.

**Each account can start 5 try-ons in any 24 hours** (`limits.py`), because every
one is billed and signing in stops strangers but not one account running up the
balance. Past it the service answers **429** with a `Retry-After` header and a
message saying how long to wait. Using the fifth starts a 24-hour wait, after
which all five are back. `GET /try-on/allowance` answers `{ limit, retryAfter }`
without using one up, so the app can grey out **Try it on** and show the wait
before anyone taps it. Set `TRYON_LIMIT_PER_DAY` in `.env` to
change it, or to `0` to switch it off. A try-on counts only once it is about to be
sent to the model: a request refused for a missing key, an impossible outfit or an
unreadable image costs nothing and is not counted, while one that was sent and then
failed is, because a timeout does not cancel the job on fal. The count lives in
`service/.tryon-usage.json` (gitignored: account ids and times), so a restart does
not hand everyone a fresh allowance. It assumes one service process; a hosted,
multi-process service would keep the count in the database instead.

### How the try-on works

`tryon.py`. `ENGINE` picks between two models on fal.

**In use: Nano Banana 3** (`google/nano-banana-3/edit`), a general image
editing model. The wearer's photo and one picture per piece go in a single call,
with a prompt that numbers the pictures, says what each replaces, and asks for
everything else to be left alone. The output shape is matched to the wearer's
photo, the resolution is 2K (fal bills by tokens, so about $0.06 for the
picture; 1K is about $0.04), and `sync_mode` returns the
picture in the response so fal does not keep it in its request history. It
redraws the whole image, so the same face is asked for rather than guaranteed.

**Switchable: FASHN Virtual Try-On v1.6** (`fal-ai/fashn/tryon/v1.6`,
`ENGINE = "fashn"`). Everything from here to the end of this section describes
FASHN. It cannot fit shoes or accessories, and they are refused before anything
is spent.

### Why this model, and what it replaced

Three models have held this endpoint, and each swap fixed a specific failure.

**Gemini** composed a new photograph from references — plausible rather than
accurate, and faces drifted, because nothing in the method required the output
to contain the same person as the input.

**CatVTON** ([ICLR 2025](https://arxiv.org/abs/2407.15886)) fixed that by
treating try-on as inpainting: only the masked garment region is regenerated, so
face, hair, pose and background survive untouched. A real try-on model and a
large step up. Two things kept biting:

- It wants the garment as a **flat product shot**. Handed a photograph of a
  *person wearing* the item it has to separate garment from wearer first, and
  the result came back smeared. That ruled out most garment pictures on the
  internet, and it is why the South Asian formalwear in the seed wardrobe read
  worse than the hanger-shot shirts beside it.
- 768x1024, and fine detail did not survive — an Oxford shirt came back the
  right colour and shape with no collar and no buttons.

**FASHN v1.6** targets both. It is trained to preserve garment text and print,
and it takes a `garment_photo_type` control that accepts **on-model photographs
as well as flat-lay** ones. That second point is the reason for the swap: a
garment picture from a retailer's site or a search result now works as a
reference, instead of only clothes photographed on a hanger.

Measured on the same lilac shalwar kameez — an editorial photo of a model
wearing it, the exact case CatVTON was worst at:

| | CatVTON | FASHN v1.6 |
| --- | --- | --- |
| result | shapeless drape, hand smeared | correct colour, embroidery legible, full-length one-piece |
| time | 64s | 19s |
| output | 768x1024 | 1024x1280 |

**⚠️ The documented output size is wrong.** fal says 864x1296. Measured, two
runs against a 1024-wide person photograph both returned **1024x1280** — the
person image's own size. The output tracks the input, so `PERSON_EDGE` in
`store/useTryOn.ts` is what actually sets the resolution. The lever is on the
app side, not here.

**Hosted, not local.** One HTTPS call, no GPU, no CUDA. The trade is a
per-generation cost and a network dependency, which is the trade this endpoint
already made with Gemini, so nothing about the deployment changed.

### The knobs that are set, and why

| argument | value | reasoning |
| --- | --- | --- |
| `mode` | `quality` | fal defaults to `balanced`. Accuracy is the reason for being on this model at all, so the slower path is the point. Drop to `balanced` if generations feel long; `performance` gives up most of what was gained. |
| `garment_photo_type` | `auto` | Both kinds are in play and the app cannot tell them apart — the seed mixes hanger shots with editorial photos, imported clothes are flat-lays, and anything saved off a shop's site is on a model. Pinning either value would ruin the other half. |
| `category` | from the wardrobe | FASHN offers `auto`, which infers from the image. Deliberately unused: the wardrobe already *knows* what each piece is, and letting the model re-guess trades a fact for a prediction that is wrong expensively and silently. |
| `output_format` | `png` | Lossless. The point of this model is that fine detail survives; re-encoding to JPEG would spend the quality just paid for. |

### Whole outfits, by chaining

A top **and** a bottom, which the model cannot do in one call. Two passes: the
bottom half first, then the top, with the first pass's output becoming the
second pass's person. The intermediate travels as fal's own URL rather than
being downloaded and re-uploaded — it is already on their CDN.

Bottoms first is not arbitrary. The last pass is drawn freshest, and at the
waist the top overlaps the bottom; running tops last lets a shirt fall over a
waistband instead of having trousers drawn on top of a placed shirt.

**This reverses an earlier decision.** Under CatVTON chaining was rejected
outright — its output was rough enough that feeding it back in compounded every
artifact. FASHN's is clean enough to survive the round trip, which is what makes
it viable now and did not before.

**Measured, on the same photograph:**

| outfit | time | result |
| --- | --- | --- |
| plain polo + tailored trousers | 45s | both garments clean, nothing bled |
| dip-dye shirt + jeans | 57s | the shirt's print ran down the legs |
| the same, `segmentation_free` off | 46s | worse — the trousers became a skirt |

The variable is the garment, not the chaining. A loud all-over print gives pass
two something to smear, and because pass two's canvas *is* pass one's output,
nothing downstream can correct it — errors accumulate rather than average out.
Ordinary clothes chain fine.

`segmentation_free` was tried at `false` on exactly that reasoning: an explicit
mask should confine each pass to its own half. It did not, and cost shape
accuracy as well, so it is left at fal's default. Recorded so nobody spends the
same two generations rediscovering it.

**Two passes are two generations**, billed and waited for. The confirm step says
so before the user spends it.

**What it cannot do**, all enforced before a request is sent:

- **One garment per body region.** A shirt and a coat both want the upper body,
  and FASHN has one upper-body category — the second pass would paint over the
  first and the generation spent on it would vanish. A one-piece cannot be
  combined at all, since it already covers what a pair of trousers wants.
- **Clothes only, in three categories.** Shoes, bags and jewellery are not
  categories it has, so there is no setting that would make it try.
  `FASHN_CATEGORIES` is a whitelist:

  | wardrobe category | FASHN `category` |
  | --- | --- |
  | `tops` | `tops` |
  | `bottoms` | `bottoms` |
  | `dresses` | `one-pieces` — one pass over the whole body |
  | `outerwear` | `tops` — **see the regression below** |
  | `shoes`, `accessories` | *refused* |

  `dresses` covers anything worn as a single piece from shoulder to hem — a
  shalwar kameez, a kurta, a sari, a lehenga, a western dress. `one-pieces` is
  not a nicety: mapping one of these to `tops` fits the upper half of the
  garment and leaves the wearer's own trousers showing underneath.

- **⚠️ No outerwear category, and this is a regression.** CatVTON had an `outer`
  cloth type that layered a coat *over* what the person already wore. FASHN has
  three categories and none of them is outerwear, so a coat maps to `tops` and
  **replaces** the top instead of going over it. It is the only thing this swap
  made worse, and it is worth knowing before demoing a blazer over a shirt and
  wondering where the shirt went.

  An unknown category is refused too rather than defaulted to `upper`, which
  would put trousers on someone's chest — and finding that out costs a
  generation. The app knows the same list (`TRY_ON_CATEGORIES` in
  `data/wardrobe.ts`) so the picker never offers a piece that would be
  refused; the service's check is the backstop, not the only line of defence.

**The input photograph decides the result**, more than any setting here. This
was measured, not guessed — the same Oxford Shirt, the same model, the same
code, two photographs:

| person photo | time | result |
| --- | --- | --- |
| editorial crop — subject small in frame, chest-up, heavy coat | 64s | shapeless drape, hand smeared, no collar |
| studio shot — full length, front on, plain wall, fitted top | 11s | clean white top, face/hair/trousers/shoes/background all intact |

The rule is whatever VITON-HD and DressCode look like: **one person, head to
foot, front on, plain background, not already in something bulky.** Break it and
the human parser produces a poor mask, and a poor mask is what turns a shirt
into a blob. `TRY_ON_DEMO_PHOTO` in `store/useTryOn.ts` obeys it deliberately —
read the comment there before swapping that image for a prettier one.

Even at its best, **fine garment detail does not survive**: colour and
silhouette transfer, collars and buttons do not. That is worth being straight
about — "see how it looks on you", not "see how it fits".

**Images go up as data URIs** rather than being uploaded to storage first. That
is two fewer round trips, two fewer things to fail, and the user's photograph is
not left sitting in a bucket. The result comes back as a public URL, which the
service **downloads and re-encodes** rather than passing through: the app
already writes base64 straight to a file, and an unauthenticated link to a
photograph of the user is better not leaving this process.

### How the photo is read

`vision.py`, and the split is the point:

- **Gemini** answers what only a model can — what garment is this, what would
  you call it, when would you wear it, and what colour is it *actually*. It is
  asked for a free `#RRGGBB` hex, never for a colour name.
- **`color.py`** then decides which of the app's swatches that hex is, by
  CIEDE2000 distance. The one part of the answer that has to line up with the
  rest of the wardrobe is therefore deterministic, explainable, and not left to
  a model's choice of adjective. `detectedColor` and `deltaE` come back too, so
  "camel" is checkable against what was actually seen.

Categories and occasions are **enums in the response schema**, so the model
cannot invent a sixth category the app has no screen for. Generation is
constrained; the answer is then checked again in `_to_garment` anyway, because
a schema constrains but does not guarantee, and this is the boundary where a
wrong value would become a wardrobe item.

The app resizes to 1024px before sending. Gemini bills images in 768px tiles,
so a 4000px phone photo costs more, uploads slower, and says nothing extra
about what a garment is.

### How the outfit is chosen

`rules.py`. Candidate outfits are built and scored; one of the best is
returned.

1. **Shortlist per category.** Garments meant for the occasion always beat
   garments that merely could be worn — running shoes are not office shoes
   because they happen to be the right grey. The rest of a category is only
   reached when nothing in it suits, so a sparse wardrobe still produces a
   complete outfit rather than a gap. Ten per category survive.

   **Ties are broken at random, and that is a fix rather than a flourish.** They
   used to be broken by `item.id`, which sounds harmless until you notice ties
   are the normal case: with no colour season recorded every garment scores
   NEUTRAL, so merit collapses to the occasion term and everything suitable ties
   exactly. The cap then meant "the ten alphabetically first" — the same ten
   forever. Seed pieces are `top-1`; the app names a user's piece
   `${category}-${Date.now()}`, so `tops-1757…`, and `-` sorts before `s`. Past
   ten seeded tops, **a user's own clothes could never be recommended at all.**
   Shuffle then stable-sort keeps the ranking and removes the arbitrary cut.

   **`dresses` is the exception: it is shortlisted strictly.** A wardrobe with
   no workout trousers still needs trousers, so `bottoms` falls back to whatever
   exists. A one-piece garment is not a slot that must be filled — it is an
   alternative shape — so when none suits the occasion the right answer is to
   offer no dress core and let separates carry the outfit. Without that a
   lehenga turns up at the gym purely for being the only thing in its category.
   The fallback still applies when there are no separates at all: an unsuitable
   dress beats no outfit.
2. **Build cores in both shapes.** Either **top + bottom + shoes**, or
   **dress + shoes** — where "dress" is any one-piece garment: a shalwar kameez,
   a kurta, a sari, a lehenga, a western dress. Both shapes go into one ranking
   and compete directly, which is the only honest comparison: a dress is not a
   better top, it is a different answer to the same question.

   Cores made of nothing but shoes are dropped. The separates shape produces one
   whenever the wardrobe has shoes and no top or bottom, and while that was the
   only core available it was harmless — but with a dress core beside it, a lone
   pair of shoes can score inside the tolerance band and be recommended
   *instead* of the dress.
3. **Score each core** on three terms:
   - **colour harmony**, 45% — every piece against every other, not everything
     against the top
   - **season fit**, 35% — the same measurement `/match` returns
   - **occasion fit**, 20% — close to a hard filter already, so it trails
3. **Choose from the best few.** Not the single best: that would make the same
   wardrobe and occasion produce the same answer forever, and "Surprise me"
   static. Cores within two points of the leader share the choice, so variety
   only ever comes from outfits that are genuinely close.
5. **Add outerwear and an accessory** only if they earn a place against the
   chosen core, and only from garments meant for the occasion. A coat that
   merely does not clash is not a reason to carry a coat, and a blazer has no
   business over gym clothes however well it matches them. Both layer over a
   dress core exactly as they do over separates — a coat over a kameez is an
   ordinary thing to wear.

Scoring the core as a set is what fixes the old anchoring bug, where a shirt
could suit both the trousers and the shoes while those two clashed with each
other.

**One quirk of comparing the two shapes**, worth knowing before defending the
output. Harmony is the mean over every *pair* of pieces, and a dress-and-shoes
core has one pair where a three-piece core has three. A single pair does not
regress toward the middle the way three do, so dress cores land at the extremes
more often — excellent when those two colours sing, poor when they clash. That
is variance rather than bias; the averaging in `_score_set` already stops a
shorter core from being rewarded merely for being short.

**Harmony is not "closer is better".** Matching a garment to a palette wants
distance minimised; two garments worn together do not. An outfit in one flat
colour is not the best possible outfit and the most distant colour is usually a
clash. `color.py#harmony_score` works in LCh: below a chroma threshold a colour
behaves as a neutral and goes with anything, and above it, hues that are
close (within 30°) or near-opposite (beyond 150°) read well while the middle is
the clash zone. Lightness separation is worth the remaining 35%.

**Speed.** Brute force over the shortlists, with the two expensive measurements
memoised per call. A 200-item wardrobe takes about 13ms per outfit — nowhere
near the app's 4-second timeout. The cache matters: without it the same call
took 192ms, because the season score was being recomputed for every candidate.

The response is a JSON array of the items that make up the outfit — a subset of
what was sent in, in wearing order: either top, bottom, shoes or a one-piece
garment and shoes, then optionally outerwear and an accessory.

`POST /match` — scores one garment against the user's colour season:

```json
{
  "item": { /* a single WardrobeItem */ },
  "season": {
    "id": "winter",
    "name": "True Winter",
    "palette": ["#1C1B19", "#FFFFFF", "#3B4A6B", "#3A3A3A", "#6B2545", "#6E6A62"],
    "compatibleColorNames": ["black", "white", "indigo", "charcoal", "plum", "grey"]
  }
}
```

```json
{ "isMatch": false, "score": 45, "deltaE": 25.16, "nearestColor": "#6E6A62" }
```

The season is sent with the request rather than stored here, so
`data/colorSeasons.ts` stays the single definition of the palettes. An
unreadable colour or an empty palette returns 422, not 500 — that is a bad
request, not a server fault.

### How the score is worked out

`color.py`, and it is worth being able to explain in a viva:

1. Both the garment's hex and every palette hex are converted sRGB → linear RGB
   → CIE XYZ (D65) → **CIE Lab**. Lab exists because RGB distance does not match
   human vision — the same numeric gap is glaring in one part of the space and
   invisible in another.
2. The distance from the garment to each palette colour is measured with
   **CIEDE2000**, which corrects Lab's own remaining unevenness around hue,
   chroma and the blues. The nearest palette colour wins.
3. That distance maps onto 0–100 through the metric's usual perceptual bands:
   0 → 100, 2 → 92, 10 → 70, 25 → 45, 50 → 20, interpolated linearly.
4. If the garment's `colorName` also appears in the season's
   `compatibleColorNames`, the score gains 6 points, capped at 99. The names
   carry stylist intent the raw distance cannot see, so they nudge the answer —
   they do not decide it. The cap never pulls a measured score down.
5. `isMatch` is score ≥ 70, i.e. the "clearly different but still related" band.

The CIEDE2000 implementation is verified against the 31 reference pairs from
Sharma, Wu & Dalal (2005), matching to within 1×10⁻⁴. That check is
`tests/test_color.py`, not a claim in a README — run it yourself.

## Wardrobe sync

The only three endpoints with a database behind them, and the only three that
require a signed-in caller. See the main
[README's Account sync section](../README.md#account-sync) for the app-side
half — `store/wardrobeSync.ts` decides when each of these gets called and why.

`GET /wardrobe` — returns the signed-in account's wardrobe, or **404** if it
has never synced. The app reads that 404 as "push local up," not "empty" —
returning an empty `{items: [], outfits: [], profile: {...}}` instead would
make a first sync indistinguishable from an account whose wardrobe really was
wiped, which is exactly the ambiguity this design avoids.

`PUT /wardrobe` — replaces the account's wardrobe with the body, in full:

```json
{
  "items": [ /* WardrobeItem[] */ ],
  "outfits": [ /* Outfit[] */ ],
  "profile": { /* Profile */ }
}
```

Whole-blob, last-write-wins. There is no field-by-field merge anywhere in this
service — the one place that ever decides "keep local" or "adopt the server's"
is the app's own reconciliation step, once, right after sign-in. By the time a
`PUT` reaches here, that decision has already been made.

`POST /wardrobe/images` — multipart, one `file` field. Stores the photo in
Supabase Storage under `{user_id}/{uuid4()}.{ext}` and returns
`{"url": "..."}`. The app calls this once per garment photo that is still a
local `file://` path, then rewrites that item's `image` field to the URL this
returns, so the photo — not just the item's name and colour — follows the
wardrobe to another device.

**Auth for all three**: `Authorization: Bearer <Clerk session token>`,
verified in `auth.py` against Clerk's public JWKS — signature, expiry and
issuer, never the request body. No Clerk secret key is involved; a request
with no bearer token, or one that fails verification, gets **401** before
touching the database. `user_id` always comes from the verified token, never
from anything the client sent — a request cannot read or write another
account's row by naming a different id anywhere in the body.

**Schema**: one table, `wardrobes`, one row per account —

| column | type |
| --- | --- |
| `user_id` | primary key, the Clerk `sub` claim |
| `items` | JSON |
| `outfits` | JSON |
| `profile` | JSON |
| `updated_at` | set on every write, not read by anything |

Deliberately a JSON blob rather than normalized tables: the client's shape is
still evolving additively (`Outfit.previewImage` shipped with no version
bump), and a JSON column absorbs that with zero migrations — matching how
`store/useWardrobe.ts`'s own `persist` already treats `items`/`outfits`/
`profile` as one unit written and read together. No Alembic;
`SQLModel.metadata.create_all()` at startup is enough for one table this
stable. See `db.py`, `db_models.py`.

## Tests

```bash
pytest
```

From this folder, with the dev dependencies installed. 242 tests in under half a
minute — there is no reason not to run them before pushing.
`tests/test_wardrobe.py` runs against an in-memory SQLite database, not
Supabase, so the suite needs no `DATABASE_URL` and spends nothing.

### Testing the try-on without spending anything

`/try-on` only answers a signed-in caller, so an unsigned request is a quick
check that the lock is on. With the service running:

```bash
curl -s -X POST localhost:8000/try-on -H "Content-Type: application/json" -d "{}"
```

That should be a **401**, `Missing bearer token`. The guards behind it (refused
pieces, the request sent to fal) are covered by `tests/test_tryon.py`, with fal
stubbed out.

For a real generation, once `FAL_KEY` is in `.env`:

```bash
python tools/try_one.py
```

One generation, the sample photograph, a stock garment, result written to
the current folder. It calls the code directly, so the service need not be
running. `--dry-run` builds the request and sends nothing.

`tests/test_color.py` is the one that matters. CIEDE2000 is long enough to get
subtly wrong, and a subtly wrong version still returns plausible numbers: it
would score garments confidently and incorrectly with nothing on screen to
suggest a problem. So it is pinned to the formula authors' own published pairs,
including the ones either side of the hue discontinuity that catch a naive
implementation. The rest covers the sRGB→Lab conversion against textbook values,
the score curve's anchors and monotonicity, and hex parsing.

`tests/test_match.py` drives the endpoint through FastAPI's `TestClient`, using
real garments and the real seasons. It asserts the response keys are camelCase,
so a change that would break the app on a phone fails here instead.

**What this replaced.** The old score was `pseudoScore()` — a hash of the item's
id, scaled into a flattering range. It was stable per garment and completely
meaningless. That function still exists in the store as the offline fallback,
and is still meaningless; it is only there so the sheet shows something when the
service is unreachable.

## How the app calls it

Already wired. `suggestOutfit()` in `store/useWardrobe.ts` POSTs here every time
the user picks an occasion on the Today screen.

There is no IP to configure. `constants/api.ts` reads the host Metro is serving
the app from — which in development is this machine — and points at port 8000
there. So as long as you run the app and this service on the same laptop, it
finds you.

To point the app at a service somewhere else, set `EXPO_PUBLIC_API_URL` in a
`.env` file at the project root.

If the service does not answer within `API_TIMEOUT_MS` (4 seconds), the app logs
a warning and falls back to its own copy of these rules. That means a demo
survives a dead laptop, but it also means **a silent fallback looks like
success**. If you are testing a change here, watch this window for the request —
no log line means the app never reached you.

## What is where

```
main.py                  FastAPI app, CORS, lifespan, the nine endpoints
chat.py                  the stylist chat — Gemini, answering from the wardrobe it is sent
vision.py                garment photo analysis — Gemini, then our own colour snapping
tryon.py                 virtual try-on — FASHN v1.6, hosted on fal
errors.py                the three failure types, and reading a status off any provider
models.py                request/response shapes; camelCase aliases for the RN client
rules.py                 outfit assembly — shortlist, score, choose
color.py                 Lab conversion, CIEDE2000, palette scoring, garment harmony
db.py                    the SQLModel engine and session — see "Wardrobe sync"
db_models.py             the one database table, `wardrobes`
auth.py                  verifies a Clerk session token against Clerk's JWKS
storage.py               uploads a garment photo to Supabase Storage
limits.py                the per-account daily cap on try-ons, kept in a small file
conftest.py              puts this folder on the import path for the suite;
                         the throwaway RSA keypair fixture auth tests share
tools/try_one.py         one real try-on generation, from the command line.
                         The only thing here that spends money when you run it
                         — which is why it is a tool and not a test
tools/check_keys.py      are the keys in .env going to work? Free, and prints
                         no part of a key, so it is safe to run on a shared
                         screen or paste into a chat
tools/import_wardrobe.py a folder of garment photographs -> data/myWardrobe.ts,
                         named and categorised by /analyse. Not currently
                         wired into the app (wardrobes are per-account now) —
                         see "Putting your own clothes in" in the main README
tests/test_color.py      the colour maths, against published reference data
tests/test_match.py      the /match endpoint, over the real request shapes
tests/test_recommend.py  the /recommend contract — shapes and ordering
tests/test_rules.py      the scorer's judgement — season, occasion, and what it leaves off
tests/test_vision.py     the checking around Gemini — no test here calls it
tests/test_limits.py     the per-account try-on limit — the window, the file, and the endpoint
tests/test_tryon.py      the guards around the try-on model, and the request sent —
                         no test here calls fal; the happy path is stubbed
                         because a suite that spent money per run would be a trap
tests/test_db.py         an unreachable database gives 503, not a dead service
tests/test_auth.py       Clerk token verification, against a throwaway keypair —
                         no test here touches a real JWKS endpoint
tests/test_wardrobe.py   the /wardrobe contract, over an in-memory SQLite
                         database and a faked identity — no test here needs
                         real Supabase credentials
requirements.txt         pinned to major versions
requirements-dev.txt     pytest and httpx2, needed only to run the suite
```

`color.py` needs nothing beyond the standard library. The maths is a few dozen
lines and adding numpy to a service this size would cost more than it saves.

## Where the real work goes

**Photo analysis is Gemini for now, by choice.** `/analyse` is a stand-in for
the OpenCV colour extraction and YOLO categorisation the project intends: it
proves the round-trip, the request and response shapes, and the app wiring,
so swapping the model later is a change to `vision.py` alone. When OpenCV and
YOLO land they replace `analyse_garment`; nothing else moves.

**Virtual try-on is done**, on Nano Banana 3. See "How the try-on works" above
for why, and for how to go back to FASHN.

Swapping the model has stayed a change to `tryon.py`, as this section predicts:
the request the app sends is the same for both engines. Shoes and accessories
needed one change on the app side, so that the picker offers them.

**Accessories are told apart by name.** There is no field for where one is worn,
so "Cap" or "Hat" means the head, "Glasses" or "Shades" the face, and anything
else one shared place. A cap named something unusual lands in that last one.

**Tuning, if you want it.** The weights, the shortlist size and the tolerance
are constants at the top of `rules.py`, chosen by reasoning and then checked
by hand during development rather than fitted to data. If you ever collect
real preferences — even a handful of "liked this outfit" taps — those
constants are what you would fit. That is a genuine extension, not a repair.

**Learned compatibility.** A Polyvore-style model that learns which garments go
together from image features is the ambitious version. It needs a labelled
dataset and is a substantially bigger project than the scoring approach, which
reuses the colour maths already here and can be explained in a viva without
hand-waving.

**The app's offline fallback is worse than this, and admits it.**
`COLOR_PAIRINGS` no longer exists here — the scorer does not need a lookup
table — but `data/wardrobe.ts` still has its copy, and `buildLocalOutfit()`
in the store still runs the old sampling when this service cannot be reached.
That was harmless while both sides ran identical rules; it is not any more. So
`suggestOutfit()` returns `{ items, styledOffline }` and the Today screen shows
a "Styled offline" note when the look did not come from here. If you are
testing a change and expecting to see it, that note is the quickest way to tell
the request never arrived.

The match checker does the same and then some: with this service unreachable it
shows the verdict but **no percentage**, because the offline number is a hash
of the item's id rather than a measurement. If you are watching for a `/match`
request and the sheet shows a score, it reached you.
