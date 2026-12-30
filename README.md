# AI Personal Stylist

Two halves. A React Native app — five tabs (Home, Wardrobe, Try-on, Looks,
Profile), seven modals (Add Piece, Colour Quiz, Colour DNA, Saved Looks, Measurements, Shopping Assistant, Explore), the stylist chat sheet and
the virtual try-on flow, all reading from one shared store, behind Clerk sign-in
with email or Google. And a Python
service behind it at nine endpoints: it reads a garment out of a photograph,
answers questions about what to wear from your own wardrobe, scores whole
outfits on measured colour relationships, and puts the wearer in clothes they
have not put on.

**The wardrobe now belongs to the account, not just the device.** A Postgres
database (hosted on Supabase) and three new endpoints sync `items`, `outfits`
and `profile` to whoever is signed in, offline-first — the on-device copy
stays the fallback exactly as before, and a laptop that is asleep degrades the
app to local storage rather than breaking it. It needs your own Supabase
project's credentials in `service/.env` to actually run; see
[Account sync](#account-sync) and [Status](#status) for what that leaves.

Built with Expo SDK 58, expo-router, TypeScript, zustand and Clerk; the service
is Python, FastAPI and SQLModel. See [service/README.md](service/README.md).

---

## Run it

Two terminals, both in this folder. Start the service first — if the app asks
for a look before it is listening, you get a four-second pause and the on-device
fallback instead.

```bash
npm run service
```

```bash
npm start
```

Then scan the QR code with Expo Go, or enter the `exp://` address it prints.
Press `a` for an Android emulator.

First time only, or after a fresh clone:

```bash
npm install
```

then the Clerk key below, and the Python environment — see
[service/README.md](service/README.md).

## Authentication

Sign-up, sign-in and sign-out run through [Clerk](https://clerk.com). The app
will not start without a key.

1. Create a free application at [dashboard.clerk.com](https://dashboard.clerk.com).
2. Under **User & authentication**, enable **Email address**, **Username** and
   **Password**, with email verification by **code**. Turn **Phone number**
   off — anything left marked *required* that the sign-up form does not collect
   will stop an account from ever completing, and the failure only shows up
   after the emailed code has been accepted.
3. Leave **Username** enabled but **not required**. Google returns an email and
   a name, never a username, so a required username stops every Google sign-up
   from completing — see the warning under "Continue with Google" below.
4. Under **SSO connections**, enable **Google**. Development instances use
   Clerk's shared OAuth credentials, so there is nothing to set up on the Google
   side to test. Production needs your own Google OAuth client.
5. Copy `.env.example` to `.env` and paste the **publishable key** into
   `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY`.
6. Restart the dev server — env values are inlined at bundle time.

The publishable key is public by design and ends up in the app bundle either
way, so it is safe to share within the team. `.env` is gitignored so nobody
commits one by accident; the secret key (`sk_…`) must never go in this project.

```
app/(auth)/welcome.tsx      first screen when signed out: Create account or Sign in
app/(auth)/onboarding.tsx   the introduction, replayed from Welcome
app/(auth)/sign-in.tsx      email or username, + password, + Continue with Google
app/(auth)/sign-up.tsx      email, username, password, then the emailed code
app/(auth)/reset-password.tsx  forgot password: emailed code, then a new one
app/sso-callback.tsx        where the Google redirect lands
components/AuthLayout.tsx   the shell, field and submit button both screens are built from
components/GoogleButton.tsx the Google mark and the SSO call
constants/auth.ts           reads the key, and turns Clerk errors into readable text
hooks/useDisplayName.ts     the name Style and Profile greet you by
```

Sign-in takes either identifier, so nobody has to remember which one they used.

### Continue with Google

Both screens offer Google below the email form. It runs Clerk's browser-based
SSO — `useSSO` from `@clerk/expo/experimental`, which needs `expo-auth-session`
(already a dependency). The native Google SDK would be faster but needs a custom
dev client, and this project is demoed through Expo Go.

The experimental import is the right one, not an oversight: it is the Core 3
API, matching the `signIn.password()` / `finalize()` calls the email flow
already uses. It activates the session itself, so nothing navigates from the
button — `app/_layout.tsx` is watching `isSignedIn` and moves on its own.

**Expo Go on SDK 58 needs two workarounds,** both in place. The return address
is set to Expo Go's own `exp://` one, because `makeRedirectUri` now gives the
installed app's `stylistapp://`, which Expo Go cannot open. And the Android
browser does not always report back, so `hooks/watchForSession.ts` asks Clerk
every few seconds until the session appears.

Two things will bite whoever sets this up fresh:

- **Username must not be required.** Google never supplies one, so a required
  username leaves the transferred sign-up at `missing_requirements` and no
  session is ever created. What you see is a blank screen, not an error.
  `components/GoogleButton.tsx` logs `missingFields` to Metro when this happens,
  which names the offending field outright.
- **`app/sso-callback.tsx` has to exist, outside both route guards.** The flow
  redirects to `…/--/sso-callback`; Android delivers that URL to the app as a
  deep link as well as to the auth session, and expo-router answers it by
  looking for a matching route. Without the file you get "Unmatched Route" over
  the top of a sign-in that is otherwise working. It sits outside
  `Stack.Protected` because the redirect arrives in the moment between signed
  out and signed in, and has to be routable in both.

The display name follows from this. `hooks/useDisplayName.ts` prefers Clerk's
`fullName`, then `firstName`, `username`, and the email's local part, falling
back to the seeded profile name last. It is derived on each render rather than
copied into the store — the store is persisted, so a copy would outlive the
session and greet the next person by the last person's name.

Profile's cover works on a simpler rule: a portrait picked in the app, otherwise
the bundled editorial photograph. The Google account's picture is deliberately
not used — it is a few hundred pixels across, fine in a small circle and soft
stretched over a 520pt cover. (If it is ever used again, test `user.hasImage`
rather than `user.imageUrl`: `imageUrl` is *always* populated, because Clerk
generates an initials avatar when there is no real photo.)

Routing is gated in `app/_layout.tsx` with `Stack.Protected`: the tabs, try-on
and the modals are unreachable while signed out, and the auth screens are unreachable
while signed in. expo-router clears the history on each switch, so the back
gesture cannot cross the boundary. Sign out lives at the bottom of Profile.

Each account has its own wardrobe — see [Account sync](#account-sync).

⚠️ **Fast Refresh does not reliably pick up changes to `components/ItemSheet.tsx`.**
It is handed to `Screen` as the `overlay` prop rather than rendered inline, and
React Refresh quietly keeps the old version — the app looks like it ignored your
edit. This has already cost one debugging session chasing a bug that was not
there. After editing it, reload properly (`r` in the Metro terminal, or restart
with `npx expo start --clear`) before concluding anything.

Before pushing, check all three of these pass:

```bash
npx tsc --noEmit
npx expo lint
npm test
```

`npm test` is Jest, through the `jest-expo` preset so React Native and Expo
modules resolve the way they do on a device. Twelve suites:
`store/__tests__/useTryOn.test.ts` covers the photo check on step three of the
try-on flow; `store/__tests__/tryOnSession.test.ts` covers a try-on being
cleared when the account changes; `store/__tests__/useWardrobe.test.ts` covers
the migrations that strip the old seed wardrobe's ids and the old made-up
profile values off an already-installed device; `store/__tests__/wardrobeSync.test.ts` covers the sync layer
degrading to a fallback rather than throwing when the service or Supabase is
unreachable; `store/__tests__/wardrobeAccounts.test.ts` covers accounts,
offline changes and uploads against a fake server; `store/__tests__/shuffleOutfit.test.ts`
covers a random look never mixing a one-piece with separates; `store/__tests__/harmony.test.ts`
holds the app's colour score to the service's numbers; `store/__tests__/shopping.test.ts` covers what
counts for and against a purchase; `store/__tests__/offlineOutfit.test.ts` covers when the on-device rule
wears a one-piece; `store/__tests__/explore.test.ts` covers reading a product off a shop's page
and keeping unbought pieces out of the styling; `data/__tests__/colorDna.test.ts` runs every
possible set of quiz answers and holds the season match to the service's numbers. Most are logic sitting in front of a paid API call or a
network round trip, and exactly the kind of thing that breaks quietly. The
Python service has its own suite; see
[service/README.md](service/README.md#tests).

`jest.setup.js` stands in for the native modules that only exist on a device —
AsyncStorage and expo-media-library. Without it, anything importing a store
fails at *import*, which is worth knowing because of how it looks: not a red
failure naming the cause, but a suite quietly vanishing from the run. Adding
"save to photos" took the count from 16 tests to 5 that way. If a number here
drops without a matching failure, suspect a new native import first.

If you touched anything under `service/`, run its suite too — from that folder,
which takes about half a minute:

```bash
pytest
```

---

## What is where

```
app/_layout.tsx          fonts, storage, Clerk, and the signed-in/signed-out route split
app/(auth)/              welcome, introduction, sign-in and sign-up — only while signed out
app/sso-callback.tsx     the Google redirect's landing route — outside both guards
app/try-on.tsx           Virtual try-on — the five steps, in order
app/(tabs)/_layout.tsx   tab bar — a floating pill with try-on raised from its middle
app/(tabs)/index.tsx     Home     — what "/" opens, so the first screen after sign-in: hero, occasion chips, look rail, Colour DNA, stats
app/(tabs)/wardrobe.tsx  Wardrobe — filters (with Favourites and From brands), Shopping Assistant and Explore tiles, 2-col masonry, add button, long-press delete
app/(tabs)/tryon.tsx     Try-on   — the raised middle button's landing: hero, the two steps, piece rail, last look
app/(tabs)/builder.tsx   Looks    — occasion, Style me, the look as a collage, a row per category, Saved looks
app/(tabs)/profile.tsx   Profile  — magazine cover, stats, most loved, Colour DNA, style signature, fit card
app/add-item.tsx         Add Piece modal  — photo picker, category, colour, occasions
app/color-quiz.tsx       Colour Quiz modal — seven taps, colours held up to a selfie
app/color-dna.tsx        Colour DNA modal — your type, its colours tried on, share card, matching pieces
app/saved-looks.tsx      Saved Looks modal — every saved look, try it on again or delete it
app/measurements.tsx     Measurements modal — edit height, chest, waist, hips, shoe size
app/chat.tsx             Stylist chat sheet — slides up over any screen, drag down to close
app/shop.tsx             Shopping Assistant modal — photograph an item in a shop, get advice
app/explore.tsx          Explore modal — a brand's own website in the app, with Save to Atelier

constants/theme.ts       colours, type scale, spacing — the ONLY place for hexes
constants/api.ts         the recommendation service's address and timeout
constants/auth.ts        the Clerk key, and Clerk errors turned into readable text
data/wardrobe.ts         Category/Occasion/WardrobeItem, try-on body-slot rules
data/myWardrobe.ts       placeholder for the bulk-import tool's output — not currently wired in
data/colorSeasons.ts     the twelve seasons, the quiz questions, computeSeason()
data/seasonMatch.ts      CIEDE2000 on the phone: how well a colour suits a season
data/shopping.ts         the buy / think twice / skip rules behind the Shopping Assistant
data/brands.ts           the shops Explore opens; adding one is one entry here
data/product.ts          reads the product on a shop's page when Save is tapped
store/useWardrobe.ts     zustand + persist — items, outfits, profile, suggestOutfit()
store/useTryOn.ts        the try-on in progress — shared by Home and the flow, not persisted
store/useSelfie.ts       the face colours are held up to; memory only, never saved or sent
store/useChat.ts         the conversation with the stylist, not persisted
store/useStylistButton.ts  where the floating chat button was dragged to, remembered on the phone
store/useOnboarding.ts   whether this phone has seen the introduction
data/onboarding.ts       the three introduction slides: copy and photographs
store/wardrobeSync.ts    pulls the account's wardrobe on sign-in, pushes local changes — see Account sync
store/wardrobeMerge.ts   the three-way merge between this phone and the server
store/__tests__/useTryOn.test.ts  the photo check on step three, both sides of every threshold
store/__tests__/tryOnSession.test.ts  nothing of a try-on survives sign-out
store/__tests__/useChat.test.ts  what the chat sends, retry, and no carry-over between accounts
store/__tests__/useWardrobe.test.ts  the migrations for old seed ids and made-up profile values
store/__tests__/wardrobeSync.test.ts  pull/push degrading to a fallback rather than throwing
store/__tests__/wardrobeAccounts.test.ts  accounts, offline changes and uploads never lose or mix data
store/__tests__/shopping.test.ts  what counts for and against a purchase
store/__tests__/offlineOutfit.test.ts  when the on-device rule wears a one-piece
store/__tests__/explore.test.ts  reading a shop's product page, and unbought pieces staying out of styling
jest.setup.js            stands in for the native modules Jest has no device for
hooks/useDisplayName.ts  Clerk's name for the Style greeting and the Profile heading
hooks/useGarmentAnalysis.ts  pick, resize and read a garment photo

components/Onboarding.tsx       the three swipeable introduction slides
components/AuthLayout.tsx       the signed-out screens' field, submit button, divider and notice
components/Questions.tsx        one question to a screen, for Create account and Reset password
components/PhotoWall.tsx        the drifting columns of looks on Sign In and Create account
components/FitName.tsx          a name that shrinks to fit its line
components/CodeBoxes.tsx        the emailed code as six boxes
components/BackButton.tsx       the round back button on the signed-out screens
components/GoogleButton.tsx     the Google mark, and the SSO call behind it
components/PhotoAnalysis.tsx    what the analyser read off the photo, and that it is editable
components/TryOnSteps.tsx       the try-on's five steps, kept together like AuthLayout
components/Screen.tsx           screen shell: safe area, scroll, sticky headers, entry fade, stylist button
components/StylistButton.tsx    the floating stylist bubble; tap to chat, drag it and it snaps to a side
components/StylistChat.tsx      the conversation inside the sheet: prompts, look cards, try on and save
components/StylistMark.tsx      the chat icon in a circle, used by the bubble and the chat
components/Sheet.tsx            bottom sheet with drag-to-dismiss
components/Aura.tsx             the Colour DNA glow
components/DnaCard.tsx          the way into Colour DNA, on Home and Profile
components/MatchBadge.tsx       "94% you", on wardrobe tiles and saved looks
components/ShareDna.tsx         the story-sized card, drawn as SVG and shared as a picture
components/ItemSheet.tsx        garment detail, colour match and colour correction, built on Sheet
components/ItemTile.tsx         masonry tile with favourite toggle
components/PhotoCard.tsx        a photo with a title over it, as a button — the tiles on Wardrobe and Try-on
components/BrandTile.tsx        a shop's logo in a square, on Explore
components/GarmentThumb.tsx     photo, or the silhouette fallback
components/GarmentSilhouette.tsx flat per-category garment shapes
components/Button.tsx           primary / secondary / ghost
components/Chip.tsx             filter and multi-select chip
components/SectionHeader.tsx    eyebrow + hairline rule + optional action
components/EmptyState.tsx       image, headline, message, action
components/Toggle.tsx           square switch for preferences
components/LookCanvas.tsx       the Looks collage and its colour-harmony score
components/PhotoViewer.tsx      a try-on result or photo, whole and full screen

assets/images/onboarding/ four photographs (Magic Patterns): three slides and Welcome
assets/images/editorial/  photographs used by Home, the try-on screen, Wardrobe, Profile,
                          the quiz result, the sign-in cards and the try-on sample
                          (`builder-stage.jpg` is unused)

service/                 the Python service — nine endpoints: /recommend, /match,
                         /analyse, /chat, /try-on (+ /allowance), /wardrobe (GET/PUT),
                         /wardrobe/images, /health; see service/README.md
```

## Splitting the work across four people

Every screen imports from the same store and the same theme, so you can work in
parallel without stepping on each other:

| Person | Owns | Files |
| --- | --- | --- |
| A | Home + Try-on landing | `app/(tabs)/index.tsx`, `app/(tabs)/tryon.tsx` |
| B | Wardrobe + Add Piece | `app/(tabs)/wardrobe.tsx`, `app/add-item.tsx` |
| C | Looks + Virtual try-on | `app/(tabs)/builder.tsx`, `app/saved-looks.tsx`, `app/try-on.tsx`, `components/TryOnSteps.tsx` |
| D | Profile, Colour Quiz + shared components | `app/(tabs)/profile.tsx`, `app/color-quiz.tsx`, `app/measurements.tsx`, `components/`, `constants/` |

One rule: nobody edits `constants/theme.ts` or `store/useWardrobe.ts` on a feature
branch without telling the group. Those two files are the shared contract.

## Design notes (so it stays coherent)

- **Palette** — warm paper (`#F3F0EA`) and sand (`#E9E3D9`) grounds, near-black
  ink for every action, and muted accents (ember, forest) used only to signal
  results. Garment colours are the only other colours on screen; the UI stays
  quiet so the clothes carry the visual weight.
- **Type** — Bodoni Moda for display, Jost for everything else. Headlines are set
  tight; a Didone at 42pt needs the line box pulled in to read as a masthead.
- **Corners** — nothing is rounded, with one deliberate exception. The layout
  leans on hairline rules, generous whitespace and small uppercase labels
  instead of cards and pills. The two auth screens are the exception: rounded
  fields, pill buttons and a warmer, browner ink, kept in the `auth` block at
  the bottom of `constants/theme.ts` so the rest of the app cannot drift into
  them by accident. Nothing outside `app/(auth)`, `components/AuthLayout.tsx`
  and `components/GoogleButton.tsx` should import from that block.
- **Heroes are one file each**, named for the screen they serve. Swapping one is
  a file replacement, not a code change. What the slot on the try-on screen wants, if it is
  ever changed again: portrait, a person full length, room at the top for the
  wordmark. The ink gradient covers the lower 78%, so anything below the waist
  reads as texture behind the headline rather than as subject.
- **Signature** — the flat garment silhouettes. They mean the app looks like a
  stylist app with zero photo assets, and they degrade gracefully: the moment an
  item has a real `image`, `GarmentThumb` renders the photo instead.
- **Structure** — the small uppercase eyebrow labels ("Today's look", "Tops") are
  garment-tag language, used only where they name a real category.
- **Motion** — Reanimated throughout: staggered grid entrances, the hero's slow
  scale-in, the animated match score, and a real drag-to-dismiss sheet. Every
  transition shares one easing curve, defined in `constants/theme.ts`.

## Photographs

The pictures in `assets/images/onboarding/` and `assets/images/editorial/` are
the ones from the Magic Patterns design (v18): AI-generated, Gen Z and unisex,
with a Pakistani fashion touch (kurtas, Lahore streets, Eid). They are kept at
their original sizes. Each lives at
`https://cdn.magicpatterns.com/patterns/generated-images/<id>.jpg`:

| File | Magic Patterns image id |
|---|---|
| onboarding/welcome.jpg | 98026c5b-ba49-4331-a8b8-e0c5a7acdc66 |
| onboarding/discover.jpg | 815b500d-5c93-495d-9645-7a94a4ba230f |
| onboarding/personal.jpg | a74bd8c0-a9c5-48b9-b769-7bf46a92cb78 |
| onboarding/elevate.jpg | c39ff8f6-8c85-4a77-aeed-a0c8707fe49a |
| editorial/today-hero.jpg | 1b386458-8c64-42dd-bafa-9dd922e5c4c1 |
| editorial/home-hero.jpg | b4320bdc-e6fd-4918-bd34-2cb208471d9e |
| editorial/profile-cover.jpg | f80a4b00-d10f-4d4c-8692-f7943d2b859b |
| editorial/quiz-result.jpg | 524b02bb-8797-41ad-9e16-6802ee347fc3 |
| editorial/wardrobe-empty.jpg | b0ba6f5e-5d61-4aad-a9b1-f89966268c18 |
| editorial/auth-look.jpg | c0e4bc52-018f-414b-bc00-6295c0a673bf |
| editorial/auth-fabric.jpg | dc22be71-ab82-4607-add5-d5b427e49324 |

`editorial/try-on-sample.jpg` is different on purpose: a real studio photograph
from Unsplash (free to use, no credit required), because it is the input to the
paid try-on model and a real body works better there than a generated one.
`editorial/explore-hero.jpg` is a real one too: a clothes shop, by Declan Sun on
[Unsplash](https://unsplash.com/photos/a-rack-of-shirts-and-pants-in-a-store-6D_1ODPb7Os).
Retailer product photography must still never be scraped or bundled.

## Where the real AI plugs in

`suggestOutfit()` is **wired**. It POSTs the wardrobe to the Python service at
`/recommend` and returns whatever comes back. If the service cannot be reached
within `API_TIMEOUT_MS`, it logs a warning and styles the look on-device with the
old rule instead — so a sleeping laptop or a dropped network degrades the
suggestion rather than breaking the screen.

The address is worked out at runtime in `constants/api.ts` — no IP to edit. In
development the app takes the host Metro is serving it from, which is the same
machine running the service, and points at port 8000 there. Change network,
change laptop, hand the repo to a teammate: it follows.

To point somewhere else — a deployed service, or one hosted by someone else on
the team — set `EXPO_PUBLIC_API_URL` in a `.env` file and it wins:

```
EXPO_PUBLIC_API_URL=http://10.0.0.5:8000
```

Two cases resolve to no address: a production build with no override, and
`--tunnel` (where the service is not reachable at Metro's host anyway). Both fall
back to on-device styling rather than failing.

`build_outfit` is no longer a placeholder either. It shortlists per category,
scores candidate outfits on colour harmony between the pieces, fit to the
user's season and occasion suitability, and returns one of the best few — the
shortlist rather than the single winner, so "Surprise me" still surprises. The
user's season is sent with every `/recommend` call and feeds the second of
those terms. See [service/README.md](service/README.md) for the weights and the
reasoning.

**The offline fallback is the weak half, and says so.** `buildLocalOutfit()` in
the store picks at random within each category, among colours that go with the lead
piece, when the service cannot be reached, which is not equivalent to what the service does. It chooses
between a one-piece and a top and bottom as the service does, but scores
nothing. `suggestOutfit()` therefore returns `{ items, styledOffline }` rather
than a bare array, and Style shows a "Styled offline" note above the look when
the flag is set. The flag travels with the result instead of living in the store,
so it cannot go stale against the look on screen.

**The colour match is measured on the phone.** `data/seasonMatch.ts` converts a
garment and the season's palette to CIE Lab and takes the CIEDE2000 distance to the
nearest colour, so every tile, saved look and shop scan has its score at once, offline
included. It is a port of `score_item_against_season` in `service/color.py`, which the
recommender uses, and the tests hold the two to the same numbers. `/match` still
answers but the app no longer calls it. The season travels with `/recommend` rather
than being duplicated in Python, so `data/colorSeasons.ts` stays the only definition
of the palettes. See [service/README.md](service/README.md) for how the score is
derived — it is the part of this project most worth being able to explain out loud.

**The season is a nearest-point rule.** Each answer moves you along cool to warm, light
to deep and soft to bright; each of the twelve seasons is a point on the same three
scales, and the nearest wins. The first quiz scored hair and eye colour instead, and
black hair with dark eyes came out as winter whatever else was answered.

**Photo analysis is wired too**, through Gemini rather than the OpenCV and YOLO
the project eventually wants. Pick a photo in Add Piece and the form fills
itself in: name, brand, category, occasions and colour. Gemini identifies the
garment and its true colour; `service/color.py` decides which of the app's
swatches that colour is, so the one part of the answer that has to match the
rest of the wardrobe is measured rather than named by a model.

It needs a Gemini API key in `service/.env` — see
[service/README.md](service/README.md). The key stays on the service for a
reason: anything `EXPO_PUBLIC_*` is inlined into the app bundle, and this one is
billable.

Three rules it follows, all worth keeping if the model behind it changes:

- **It only fills fields the user has not answered.** A suggestion never
  overwrites a deliberate choice.
- **It leaves out what it could not determine.** Every field is optional; an
  empty picker costs one tap, a confidently wrong one costs trust.
- **There is no fallback.** Nothing on the device can read a photograph, so a
  failure is reported and the form is filled in by hand, exactly as before.

Swapping in OpenCV and YOLO later is a change to `service/vision.py` alone —
the endpoint, the shapes and the app wiring stay as they are.

**Virtual try-on is built too**, on **Nano Banana 3**, hosted on fal. "Try it
on" in the Builder opens a five-step flow: your photograph, the pieces you want
to see, a last look at both, the wait, and the result. `app/try-on.tsx` holds
the order things happen in, `components/TryOnSteps.tsx` the drawing,
`store/useTryOn.ts` the work — picking, resizing, encoding, and writing the
result to a file so it can be shared and saved against the look.

"Try it on" in Looks, or on a saved look, carries those pieces in as the
starting selection, and the choice can still be changed.
The photograph, the selection and the result are all cleared on sign-out, so
the next person on the same phone does not see them.

**It is an image generation model doing try-on, not a try-on model.** That is
what lets a top, a bottom and shoes go on together in one call, from any kind of
product picture. The price is that it redraws the whole photograph: the prompt
tells it to keep the face, body, pose and background and to copy each item
exactly, but nothing guarantees it. Compare the result with the original before
trusting it.

It needs a `FAL_KEY` in `service/.env` and no GPU, and costs about $0.07 a
picture (fal bills this model by tokens). Setting `ENGINE = "fashn"` in `service/tryon.py` goes back to FASHN
v1.6, a dedicated try-on model that leaves the rest of the photograph untouched
but cannot fit shoes. See
[service/README.md](service/README.md#how-the-try-on-works).

The result screen offers **two different saves**, and the difference matters:
The result fills the screen, so it is cropped; tapping it, or the expand button,
shows the whole picture, with the same Look / You switch.

*Save look* keeps the picture with the look, inside the app, where it shows up
under **Saved looks** (reached from Looks, or the count on Style); *To photos*
copies it into the phone's photo library, which is the copy that outlives the
app. The generated file starts in the cache directory, which the OS empties
whenever it likes, so *Save look* copies it out first. That picture stays on the
phone that made it: on another device the look lists its pieces without it.
Saving to photos asks for add-only permission, so the prompt is the small one
and declining full library access still works.

**Whole outfits work** — pick a top, a bottom, shoes and accessories (a cap,
glasses, a bag) and they all go on in one generation. One piece per part of the body, so a shirt and a coat cannot
both be picked; a one-piece such as a kameez takes the place of top and bottom
and can still be worn with shoes. One accessory each for the head, the face and
anywhere else, told apart by the piece's name ("Cap", "Sunglasses"); small ones
such as glasses are the likeliest to come out vague in a full-length photo. A
piece also needs **a photograph**: a silhouette tells the model nothing.

The fit it shows is plausible drape rather than a measurement. It is not a
fitting room, and saying so first is much better than being caught out.

## Account sync

The wardrobe used to live only in AsyncStorage — persisted on the device, not
against anyone's account, so two accounts on one phone shared a wardrobe and
nothing followed a user to a second device. `store/wardrobeSync.ts` fixes that
without touching how AsyncStorage persistence already works: `useWardrobeSync()`
(called once, from `app/_layout.tsx`) pulls the signed-in account's wardrobe
from the service on sign-in and pushes local changes back afterward, debounced.

**Offline-first, deliberately.** The app always works from AsyncStorage. A sync
that cannot reach the service changes nothing and is tried again at the next
change or launch (not the moment the service comes back).

**Every sync pulls before it pushes, and merges three ways.** The device keeps
the last version it and the server agreed on. Comparing both sides with it
tells "added here" from "deleted there", so changes made offline, including
deletions, survive, as do another device's (`store/wardrobeMerge.ts`). If both
changed the same entry, this device wins. A `404` means there is no server
record, and the local wardrobe is pushed.

**Each account has its own copy on the phone.** Signing out puts the wardrobe
aside, unsynced changes included, and the next account starts from its own. Any
try-on in progress is discarded at the same moment.

Two limits, both one-time and only on an install that predates this: the first
account to sign in claims whatever wardrobe was already on the phone, and its
first sync keeps entries from both sides, so something deleted elsewhere can
reappear once.

**Garment photos sync too.** A photo added on-device starts as a local
`file://` path, same as always. `wardrobeSync.ts` uploads any such image to
Supabase Storage before a push and rewrites the item to point at the
result — anything already remote is left untouched, since only `file://`
values are ones the backfill recognises as its job.

Server-side: one table, `wardrobes`, one JSON blob per account
(`items`/`outfits`/`profile` together, mirroring exactly what `persist`
already treats as one unit) — see `service/db_models.py`. Requests are
authenticated by verifying the Clerk session token's signature against
Clerk's public JWKS (`service/auth.py`); nothing in the service ever sees or
needs Clerk's secret key.

**This needs your own Supabase project to actually run.** `DATABASE_URL`,
`CLERK_JWKS_URL`, `CLERK_ISSUER`, `SUPABASE_URL` and
`SUPABASE_SERVICE_ROLE_KEY` all go in `service/.env` — see the comments in
`service/.env.example` for exactly where each one comes from in the Supabase
and Clerk dashboards. Missing any of them returns 503 from `/wardrobe` and
`/wardrobe/images` alone; `/recommend` and `/match` keep working either way.
`/analyse`, `/chat` and `/try-on` spend model credit or quota, so they also require a signed-in
caller: they need `CLERK_JWKS_URL` and `CLERK_ISSUER`, but not the database.

## Status

Done:

- The five tabs, seven modals, the stylist chat and the try-on flow, wired to the shared store
- **A Shopping Assistant.** "Should I buy this?" at the top of Wardrobe takes a photo of an item
  in a shop and says whether the colour suits your season, which of your pieces it
  goes with, and whether you already own one of the same kind and colour, then
  gives a verdict. Gemini only reads the photo; the advice is calculated
  (`data/shopping.ts`, `data/seasonMatch.ts`). You can try the item on before buying, or add it
  to the wardrobe after. Checked in a browser with stand-in service replies; not
  yet tried on a phone.
- **Explore brands.** Opens a brand's own website inside the app: Khaadi, Outfitters, J.,
  Sapphire, Breakout, Ndure, Limelight and Servis, filtered by women, men, desi, western or shoes.
  Save to Atelier takes the product's name, link and photo address into Add Piece
  to be checked. The piece waits under From brands, where it can be tried on;
  Home, Style me and the chat leave it out until "I bought it" is tapped. The
  product reader was checked against a real product page of each brand and the screens in a
  browser; saving from inside the app has not been confirmed on a phone yet.
- **A stylist you can ask.** A round bubble floats on every signed-in screen
  (tabs, modals and try-on), can be dragged to either side, and opens a chat sheet
  that answers from your own wardrobe and colour season, in English or Roman Urdu,
  shows the pieces it suggests as a look you can save or send to try-on
  (`service/chat.py`). Checked against the real model with a made-up wardrobe;
  not yet tried on a phone.
- An introduction on first launch and a Welcome screen before sign-in
- Saved looks can be browsed, tried on again and deleted
- Style tags and measurements are edited by their owner; new accounts start with
  neither, and the made-up values older installs carried are removed
- Virtual try-on sits at the centre of the app: the raised middle button opens
  its landing screen from anywhere. Home, first in the tab bar, is the first
  screen after sign-in
- Virtual try-on fits a top, a bottom, shoes and accessories in one call on
  **Nano Banana 3** (Nano Banana Pro before it). FASHN v1.6, earlier still, is in the code: run end to end on
  real photographs it took **19–22s** for one garment and **45–57s** for two.
- **Looks is a styled collage.** Pieces sit in a head-to-toe layout rather than a
  list; **Style me** shuffles the cards and settles them on the recommender's
  pick for the chosen occasion, a tap swaps a piece and a long press removes it,
  and the look carries a colour-harmony score out of 100
  (`data/harmony.ts`, a port of the service's `color.py`). A dress takes the top
  and bottom's place, and a cap, glasses and a bag can be worn together.
- **Virtual try-on takes up to six pieces in one call**, one per body slot: a
  top, a bottom (or a dress), shoes, and a cap, glasses and a bag. Draped
  lower garments are named in the instruction so a dhoti keeps its pleats and
  is not tailored into trousers; run end to end on a real dhoti with an
  embroidered kurta.
- **The try-on result can be viewed whole.** The result screen crops to fill the
  phone, so tapping the picture, or the expand button, opens it full screen
  and uncropped, with the same **Look / You** switch (`components/PhotoViewer.tsx`).
- **The paid endpoints need a signed-in user.** `/analyse`, `/chat` and `/try-on` verify
  the Clerk token like the wardrobe endpoints do (an unsigned or forged token
  gets a 401), so a stranger who finds the address cannot spend the Gemini and
  fal credit.
- **A daily try-on limit per account.** Each account can start 5 try-ons in any
  24 hours (`TRYON_LIMIT_PER_DAY`, `service/limits.py`), so one account or a stuck
  retry cannot run down the fal balance. A try-on counts only once it is really
  sent to the model. Using the fifth starts a 24-hour wait; the app asks
  `GET /try-on/allowance`, greys out **Try it on** and shows how long is left.
- **Password reset.** "Forgot password?" on sign-in sends an emailed code, then
  takes a new password and signs the user in.
- **Photo analysis falls back to a second model.** If the first Gemini model is
  overloaded or silent it tries another, and the app waits up to 60s for it,
  rather than failing on a busy moment. The chat does not wait on a slow model:
  after 4 s it asks another as well and takes the first answer.
- **Colour DNA.** Seven taps, with colours held up to a selfie that never leaves the phone,
  place you in one of the twelve professional seasons, each with a name worth posting. Its page lets you try
  the colours on, and shares a story-sized card. Wardrobe pieces, saved brand pieces and
  saved looks carry a match score, and My colours sorts by it. Checked in a browser; the
  selfie and the share picture are not yet confirmed on a phone
- Full design system and eighteen shared components
- Email and Google sign-in, both verified on a device
- Real colour matching — CIEDE2000 in CIE Lab, measured on the phone and held
  by tests to the service's figures
- Outfit selection by scoring rather than sampling — harmony, season and
  occasion, served from `/recommend`
- Garment photo analysis through Gemini, checked against real photographs: a
  cream wool coat shot against a cream wall came back "Wool Overcoat",
  outerwear, cream, with the detected colour 1.6 from the swatch it was
  snapped to
- Both offline fallbacks say so on screen, checked on a device with the service
  stopped: Style shows "Styled offline", and the match checker drops the
  percentage entirely rather than showing a hashed one
- Local persistence — the wardrobe survives an app restart
- Typecheck, lint and a production bundle all pass
- Verified on a physical device in Expo Go: added pieces, deletions and the quiz
  result all survive a force-quit
- **A backend and a database** — Postgres on Supabase, one row per account, and
  three new endpoints (`GET`/`PUT /wardrobe`, `POST /wardrobe/images`) behind
  Clerk-token verification. `store/wardrobeSync.ts` pulls on sign-in and pushes
  on every change, offline-first, with AsyncStorage still the fallback. **The
  data layer is genuinely hosted** — the Postgres database and the Storage
  bucket both live on Supabase's infrastructure, not this laptop, so the
  account's wardrobe and photos persist independent of whether this machine
  is even on. (The API layer that reads and writes them is a separate
  question — see "Left".) Wired and covered by both test suites (253 passing
  in `service/`, 114 in the app), and **verified end to end on a physical
  device in Expo Go**: signed in,
  added a garment with its own photo, and watched both the item and the
  uploaded photo show up in Supabase's table editor and Storage browser —
  the account's real wardrobe, not a fixture. See
  [Account sync](#account-sync).

  Two real bugs surfaced only by that device test, neither of which any
  amount of `pytest`/Jest could have caught, because both are specific to a
  physical device talking to a live Clerk/Supabase pair rather than a mock:
  a few seconds of clock drift between this laptop and Clerk's server made
  every session token look "not yet valid" (`auth.py` now allows 30s of
  leeway, standard practice for exactly this); and this RN version's
  `FormData` rejects the classic `{uri, name, type}` file descriptor outright
  with `"Unsupported FormDataPart implementation"` — `wardrobeSync.ts` uses
  `expo-file-system`'s own `File.upload()` instead, which sidesteps `FormData`
  entirely and is what `store/useTryOn.ts` already relies on for the same
  reason.
- **No more seeded demo wardrobe.** The 22 stock/editorial placeholder items
  every account used to see are gone; a fresh install now starts genuinely
  empty, and what shows up is only ever what the signed-in account actually
  owns — the point per-account sync exists for in the first place. A
  migration (`store/useWardrobe.ts`'s `migrate`, persist version 4) strips
  the old seed ids off any device that already had them persisted, and the
  one already-tested account's Supabase row was cleaned the same way, by
  hand — see [Account sync](#account-sync).

Left:

- **Judging Nano Banana 3 on real photos.** It replaced Nano Banana Pro and has
  not been run on a real photograph yet. The earlier runs (a three-piece outfit
  in 29s, a dhoti with a kurta) were on Pro. How well it keeps a face and copies
  a print has to be checked by eye, because it redraws the whole photograph.
- **A phone check of the newest changes.** The Looks collage and Style me
  animation, full-screen viewing and password reset pass the typecheck, tests
  and an Android bundle, and the collage was checked in a browser, but the
  shuffle animation, haptics and full-screen view have not been confirmed
  on a device. Clearing a try-on on sign-out is covered by tests only.
- **A recorded demo.** The demo script is up to date; the video itself has to be
  re-recorded to show the features above (the one on file predates them).
- **Somewhere to host the FastAPI service itself.** The database and photo
  storage are hosted on Supabase (see above) — this is specifically about the
  Python process that reads and writes them. It still runs on a laptop on the
  same Wi-Fi as the phone, so a sleeping laptop or a guest network takes every
  AI feature — sync included, now — down to its fallback.
  `EXPO_PUBLIC_API_URL` already exists to point the app at a hosted instance
  (Railway, Render, Fly.io, etc.), so this is hosting work rather than code.
- **Content for a fresh demo device.** There is no bundled wardrobe to fall
  back on anymore, seeded or otherwise — a brand-new account has nothing
  until real clothes are added, so every other feature (recommend, match,
  try-on, Looks) has nothing to work with either. Add a handful of real
  garments before demoing on a fresh install; see "Putting your own clothes
  in" below.
- **The offline fallback.** `buildLocalOutfit()` is still the original
  random-within-category rule, and is now the last placeholder in the codebase.
  It says so on screen, which is why it has survived this long.
- **The report.** The written report predates the account sync, Nano Banana,
  Looks and the sign-in lock, and needs those sections.

Optional, if time allows: a development build (removes the Expo Go ceiling),
OpenCV and YOLO in place of Gemini for garment analysis, and fitting the
recommender's weights to recorded preferences rather than reasoning about them.

## Persistence

The store is wrapped in zustand's `persist` middleware, writing to AsyncStorage
under the key `stylist-wardrobe`. Only `items`, `outfits` and `profile` are
saved — the actions are rebuilt on each launch.

`app/_layout.tsx` holds the splash screen until both the fonts and the store have
loaded, so the app never flashes an empty wardrobe before the saved one arrives.

If you change the shape of the persisted data, bump `version` (currently 5) in
the persist options and add a `migrate` function. Otherwise an already-installed app will
rehydrate into a state the new code does not expect. To wipe storage during
development, uninstall the app or call `useWardrobe.persist.clearStorage()`.

## Putting your own clothes in

There is no seeded wardrobe anymore — every account starts empty, and what
shows up is only ever what that account actually added. The normal way in is
**Add Piece**, in the app: pick a photo, `/analyse` fills in the name,
category, colour and occasions, and it syncs to the account automatically
(see [Account sync](#account-sync)). One piece at a time, but real, and
already wired end to end.

A garment laid flat or hung against a plain wall is the cleanest reference
the model can get — better than a photo of someone wearing it, which is why
that's worth doing even for pieces a phone's camera roll already has from
somewhere else.

**`service/tools/import_wardrobe.py` exists for doing many at once, but it is
not currently wired into the app.** Point it at a folder and it still
analyses every photo through `/analyse` and writes the result to
`data/myWardrobe.ts` plus resized images into `assets/images/wardrobe/` —
useful for previewing what a batch would look like — but nothing reads that
file anymore. Wardrobes are per-account now, and a file bundled into the app
ships to every account, which defeats the point. Pushing straight to one
account's database is the intended replacement; it needs its own design pass
around a Clerk session token expiring (~60s) well inside a long per-photo
analysis batch. Until then, `--dry-run` shows what it would produce without
writing anything, and one-at-a-time through Add Piece is the way that
actually reaches an account today.

How to shoot them, in order of how much each matters:

1. One garment per photo, filling most of the frame.
2. Flat on the floor or hung against a plain wall. A door is fine.
3. Front on, not at an angle, and not crumpled.
4. Even light — daylight indoors, away from direct sun, beats a flash.

**Whichever way a piece is added, check its category before demoing try-on.**
A shalwar kameez or kurta must be `dresses`; filed as `tops`, try-on fits its
upper half and leaves your own trousers showing underneath. `/analyse` gets
this right most of the time, but Add Piece's category picker is there for
the rest.

## Console noise you can ignore

Two messages appear on every launch. Neither is a bug in this project, and
neither should be "fixed" — worth knowing before one of them derails a demo.

**`Clerk has been loaded with development keys`** — a `WARN`, and correct. The
key is `pk_test_…`, a Clerk development instance, which is what the setup above
asks for. Silencing it means a production instance with a verified domain, which
would also mean supplying your own Google OAuth client instead of using Clerk's
shared development credentials. That is a deployment step, not a repair.

**`Can't perform a React state update on a component that hasn't mounted yet`** —
upstream in expo-router, not in this app. The state update is
`onUnhandledLinking` in expo-router's `useLinking`, where the promise from
`getInitialURL()` resolves before the navigator has mounted. That provider sits
*above* `app/_layout.tsx`, so nothing here causes it and nothing here can prevent
it. It is **development-only** and nothing misbehaves. Tracked as
[expo/expo#35224](https://github.com/expo/expo/issues/35224). Seen on SDK 57 and
not rechecked since the move to 58.

## Known gaps (say these out loud in the demo)

- **The Shopping Assistant judges type and colour only.** Not fit, fabric,
  pattern or price, and colours are first rounded to the wardrobe's swatches. A
  wrong reading can be corrected by tapping. It works from your own photo; it
  does not search shops or websites.
- **Explore shows brands' photos, and does not own them.** The app and this
  repository contain none, nor any logo (those load from each brand's site too): a saved piece keeps the address of the photo on the
  brand's site, so it disappears if the brand removes it. Reading its colour
  sends the photo to Google, and trying it on sends it to fal. That is for a
  student project; a public launch would need the brands' permission. A brand
  redesigning its site could stop Save from working there (a screenshot added
  through Add Piece still would). Levi's is missing: levi.com.pk did not answer.
- **The stylist chat can be wrong, and is not saved.** It is a language model
  answering from a list of names, colours and occasions, not from the photos.
  It has no daily limit of its own and shares the Gemini quota with photo
  reading, so heavy chatting can make Add Piece report "busy". Your message and
  that list go to Google to be answered.
- **A saved look's picture does not sync.** The look and its pieces follow the
  account; the try-on image stays on the phone that generated it.
- Virtual try-on **redraws the whole photograph**, so a face, a body shape or a
  print can come out slightly different. It tells a cap from glasses only by
  the piece's name, and
  the fit it shows is plausible drape, not a measurement.
- The outfit recommender **weighs a dress against separates by variance, not
  just by merit.** `build_outfit` scores a dress-and-shoes core against a
  top-bottom-shoes one, and harmony is the mean over every *pair* of pieces — so
  a two-piece core has one pair where a three-piece has three. One pair does not
  regress toward the middle the way three do, so dress cores land at the
  extremes slightly more often. It is variance rather than bias, and it is the
  behaviour the two-piece shape has always had, but it does mean a dress wins
  the top slot a little more often than its average quality alone would earn.
- **A fresh account has nothing at all.** There is no seeded wardrobe
  anymore — no stock tops, bottoms, shoes, or the South Asian formalwear that
  used to fill out the demo. `build_outfit` returns an empty look and the
  Wardrobe/Style/Looks screens show their own empty states (see "Putting your
  own clothes in" above) until real clothes are added. This is a stronger
  demo once populated — every photo is real, not a retailer's copyrighted
  stock — but it means **add a handful of pieces before demoing on any
  account that has never had clothes added.**
- Virtual try-on is **sensitive to the input photograph**, more than anything
  else in the app. One person, head to foot, front on, plain background, no
  bulky coat — that is what the model expects of the wearer, and a photo that breaks
  those rules produces a shapeless smear rather than a garment. The bundled
  sample obeys them and step one of the flow spells them out. Step three warns
  before generating, but **only about what the pixel dimensions give away** — a
  landscape photo, a near-square crop, a thumbnail. It reads width and height
  and nothing else, so it cannot see how much of the frame the person fills, or
  whether they are facing the camera, or what they are already wearing, which
  are the things that actually spoil a result. The 928x1152 editorial photo that
  produced the smeared coat passes every check silently. **No warning is not a
  verdict that the photo is good**, and the UI is careful not to imply it is.
- **A loud all-over print is the failure case for a two-piece outfit.** Chaining
  means the second pass paints onto the first pass's *output*, so a mistake has
  nothing downstream to correct it — errors accumulate rather than average out.
  A dip-dye shirt tried with jeans put the shirt's print down the trouser legs;
  the same photograph with a plain polo and plain trousers came back clean. Demo
  full outfits with ordinary clothes, and single garments for anything loud.
- Garment **fine detail does not fully survive**. An Oxford shirt comes back the
  right colour and roughly the right shape, but the collar and buttons are lost.
  Colour and silhouette transfer well; structure does not. Say "see how it
  looks on you", not "see how it fits".
- Outfit selection is a scoring function, not a learned model. It measures real
  colour relationships, but the weights behind it were reasoned about and
  sanity-checked by hand during development, not fitted to anyone's
  preferences. Say "rule-based, but measured" rather than letting it be heard
  as "AI".
- The seasonal palettes themselves are still authored by hand. The scoring
  against them is measured, but which colours make up "True Winter" is a
  designer's list, and the quiz goes by what people say about themselves: nothing
  reads the selfie.
- **The synced photo bucket is public.** `service/storage.py` uploads garment
  photos to a public Supabase Storage bucket with an unguessable uuid4
  filename — nothing enforces that only the owner can view one, only that a
  stranger cannot guess its URL. The same trade this project already makes
  elsewhere (wide-open dev CORS, the `.env`-file secrets) for the sake of
  staying a two-terminal student project rather than one with its own secrets
  manager and row-level security policies. Fine for a submitted project, not
  for real people's photos in production.
- **Web is not a target.** `npx expo export --platform web` builds and the
  screens render in a browser, but the app as a whole has not been tested there,
  sign-in included. iOS and Android are what this project is for.
- **`npm audit` reports 27 moderate vulnerabilities, none high or critical, and
  they are being left alone.** See below.

Being upfront about these reads far better than being caught out.

### The `npm audit` findings

Checked 14 December 2026, on Expo SDK 58.1.3. This picture will change as
packages update — re-run `npm audit` before relying on it.

The 27 flagged packages trace back to advisories in just three:

| package | what the advisories describe | reaches us through |
| --- | --- | --- |
| `css-what` | a selector parser that can be crashed or confused by crafted CSS selectors | `react-native-svg` → `css-select`. The app draws its own shapes and parses no outside CSS; the parser's code is not in the web bundle |
| `glob` | file-matching flaws (cancellation and ignore-pattern handling) | `jest`, `jest-expo` — test tooling on the developer's computer |
| `minimatch` | slow or incorrect pattern matching | `expo` → `@expo/fingerprint`, plus `jest` and `eslint` tooling — build and development tools |

**⚠️ Do not run `npm audit fix --force`.** The fixes npm offers are major version
changes, including going *back* to `expo@52`, which would break the app.

So the position is: accept them, and let them clear when Expo,
`react-native-svg` and the tooling update their own dependencies.
