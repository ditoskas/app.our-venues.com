# Public API

Every endpoint under `/api/public/**` is **unauthenticated by design** —
these are the only routes in this repo meant to be called directly by the
public-facing frontend (`frontend.our-venues.com`, see `CLAUDE.md` "What
this is") or by anything else outside the admin session. They sit outside
`[locale]`, so `proxy.ts` doesn't gate them (its matcher excludes `/api`),
and unlike the authenticated `/api/professionals/[id]/logo` and
`/api/celebrations/[id]/timeline/[itemId]/image` routes, they don't call
`getCurrentUser()`/`getCurrentUserId()` at all.

**Every new public endpoint must be documented here when it's added** —
this file is the contract for what the public frontend can rely on, so
treat undocumented behavior as a bug. `CLAUDE.md` points here; keep both
in sync.

## Authorization model

There's no API key or session. The **`guid`** on a `Celebration` (see
`CLAUDE.md` "Celebrations" — `randomUUID()`, generated server-side,
unique-indexed) is the entire access control: whoever has a celebration's
guid (handed to them via a link, e.g. in an invitation) can read its
public data and act as one of its guests.

**`isSitePublic`** (set from the admin's Celebration Info tab) does **not**
gate the read routes below (`GET /api/public/celebration/{guid}` and its
`timeline/{itemId}/image` / `hero-background` / `invitation` sub-routes) — a valid guid
alone is sufficient, regardless of that flag. It's still enforced by
`GET /api/public/reservations/confirm` (see that section below) — RSVPs
aren't accepted for a celebration that hasn't been switched public, even
if you know its guid. Every route below returns a generic 404 for "no such
guid" and (on the confirm endpoint) "not currently eligible", so a caller
can never distinguish those cases from the outside.

## Archived celebrations

Once a celebration is archived (or being archived — see CLAUDE.md
"Archiving"), every write is refused with **409 `{ "error": "archived" }`**:
`POST /api/public/reservations/confirm`, `POST /api/public/live-events` and
`POST /api/public/checkin/{guid}/sync`. Reads keep working until the
celebration's files are deleted (images then 404).

## CORS

`next.config.ts` sets `Access-Control-Allow-Origin: *` (methods `GET, POST,
OPTIONS`, allowed header `Authorization, Content-Type` for the Live Events
upload) on `/api/public/:path*` only (not the rest of `/api/**`) — these routes are meant to be called
cross-origin, directly from the browser, by `frontend.our-venues.com`
running on a different port/domain, and since there's no session to leak
(see "Authorization model" above) a wildcard origin doesn't widen access to
anything. The frontend's `apiClient` (`src/lib/apiClient.ts` there) doesn't
send credentials — keep it that way, since `Access-Control-Allow-Origin: *`
is invalid together with credentialed requests.

## `GET /api/public/celebration/{guid}`

Returns the public-facing content for one celebration.

**Path param**: `guid` — the celebration's `guid`.

**200 response body**:

```json
{
  "guid": "3fe69f43-ef7c-4aef-9ba1-0e68275e0d98",
  "type": "Marriage",
  "theme": {
    "base": "#7c7c5c",
    "bg": "#fafaf8",
    "text": "#44443c",
    "accent": "#7c7c5c",
    "border": "#eaeae3",
    "muted": "#737368",
    "soft": "#f3f3ef",
    "dashed": "#dadacd"
  },
  "childGender": null,
  "childName": null,
  "activeLanguages": ["el", "en", "ru"],
  "celebrationInfo": {
    "title": "Dimitris & Maria Marriage",
    "celebrationDate": "2032-09-12T00:00:00.000Z",
    "headline": { "el": "...", "en": "...", "ru": null },
    "quote": { "el": "...", "en": "...", "ru": null },
    "countdownParagraph": { "el": "...", "en": "...", "ru": null },
    "heroDateColor": null,
    "heroInfoColor": "#ffffff",
    "heroBackgroundUrl": "/api/public/celebration/{guid}/hero-background",
    "invitationUrl": "/api/public/celebration/{guid}/invitation",
    "maxGuestsPerInvitation": 5,
    "showMaxGuests": false,
    "showSeating": false,
    "showLive": false,
    "showReservation": false,
    "isSitePublic": false
  },
  "coupleInfo": {
    "husband": { "firstName": "...", "lastName": "...", "email": "...", "mobile": "..." },
    "wife": { "firstName": "...", "lastName": "...", "email": "...", "mobile": "..." }
  },
  "story": {
    "title": { "el": "...", "en": "...", "ru": null },
    "subtitle": { "el": "...", "en": "...", "ru": null },
    "paragraph": { "el": "...", "en": "...", "ru": null }
  },
  "timeline": [
    {
      "id": "...",
      "title": { "el": "...", "en": "...", "ru": null },
      "description": { "el": "...", "en": "...", "ru": null },
      "date": "2019-01-01T00:00:00.000Z",
      "imageUrl": "/api/public/celebration/{guid}/timeline/{itemId}/image"
    }
  ],
  "events": [
    {
      "id": "...",
      "title": { "el": "...", "en": "...", "ru": null },
      "description": { "el": "...", "en": "...", "ru": null },
      "area": "...",
      "date": "...",
      "city": "...",
      "address": "...",
      "postCode": "...",
      "country": "...",
      "mapLat": 43.7746,
      "mapLng": 11.2492
    }
  ]
}
```

Any field that isn't set on the underlying document is returned as
`null` (not omitted) so the frontend can rely on every key always being
present. This applies per-language too: `headline`/`quote`/
`countdownParagraph` (on `celebrationInfo`), `title`/`subtitle`/
`paragraph` (on `story`), and `title`/`description` (on `timeline` and
`events` items) are **translatable** — see `CLAUDE.md` "Celebrations" →
"Translatable fields" — so each is always an object with one key per
locale in `i18n/routing.ts` (currently `el`/`en`/`ru`), `null` for any
language that hasn't been filled in yet on the admin side. `el` is the
primary language and, in practice, the one most likely to be set.
Everything else on this response (including `celebrationInfo.title`) is
single-language, as entered in the admin.

**`theme`** (top-level, always present): the site palette, every value
`#rrggbb`. `base` is the celebration's picked "Site color" (admin Celebration
Info tab) or, when none is picked, the default for its type/gender; the other
keys are generated from it server-side (`lib/theme.ts`, CLAUDE.md "Site
theme") and map 1:1 onto the frontend's `--color-natural-*` tokens.

**`celebrationInfo.heroDateColor` / `heroInfoColor`**: the cover (hero)
text colors picked in the admin's Celebration Info tab, `#rrggbb` or `null`
(= the hero's usual colors). `heroDateColor` is for the heart/sparkles icon
and the date line; `heroInfoColor` for every other text on the cover image
(names, headline, quote, scroll hint). Independent of `theme`.

**`childGender`** (top-level): `"Boy"`, `"Girl"` or `null` — only ever set for
a Christening (the admin's Celebration Info tab); always `null` for a
Marriage. Only affects which default `theme` a Christening gets when no site
color is picked.

**`childName`** (top-level): the baby's name for a Christening (the admin's
Celebration Info tab), `null` for a Marriage or when unset. When set, the site
shows it instead of the parents' names (`coupleInfo` still has the parents).

**`celebrationInfo.godparentInfo`**: Christening only — free text about the
godparent(s), a `LocalizedText` like `headline` (all locales `null` for a
Marriage or when unset). May contain line breaks; the invitation page shows
it in its own section.

**`activeLanguages`** (top-level, next to `guid`/`type`) is the
celebration's own "Active Languages" setting (see `CLAUDE.md`
"Celebrations" → "Translatable fields" → "Active Languages") — the list of
locales the admin is actually maintaining translations in for this
celebration, e.g. `["el", "en"]` if Russian was never turned on. It does
**not** filter anything else in this response — every `LocalizedText`
field above still returns all locales regardless, `null` for whichever
weren't filled in — this is purely a hint for the frontend's own language
switcher (e.g. don't offer a language tab the admin hasn't opted this
celebration into). A language deactivated in the admin still returns
whatever text was last saved for it elsewhere in this response; nothing
here is deleted or hidden by deactivating a language, only by never having
filled it in.

`celebrationInfo.showSeating`/`showLive`/`showReservation` (also `?? false`,
same as `showMaxGuests`) are plain per-celebration feature toggles for the
frontend's "Reception Seating", "Happening Now", and "Reservation" nav
items/pages — show that nav item and its page only when the corresponding
flag is `true` (with `showReservation` off the frontend's `/reservation`
route is a 404; the Events nav item is likewise hidden while `events` is
empty). Nothing on the backend enforces this; it's the frontend's
responsibility to
read the flag and hide the nav item/route accordingly.

`celebrationInfo.isSitePublic` **is** included (unlike most fields on this
response, this one isn't defaulted through `?? null` — it's `?? false`,
since it's a boolean the frontend branches on, not display content). It
does **not** gate this route (see "Authorization model" above) — it's
informational, for the frontend's own access-gate logic: `false` means the
frontend shows a contact/code gate (see `/api/public/access/confirm`
below) instead of the real site until the visitor verifies, even though
the data in this very response is already sitting in their browser. That's
a client-side-only gate, not a real security boundary — see the note on
that endpoint below.

**Deliberately excluded**:
- `guests` — the guest list is never exposed publicly, on any route. Only
  the confirm endpoints touch guest data, and only one guest record at a
  time, scoped by the phone/email the caller already supplied.
- The celebration's Mongo `_id` and `professionalId` — internal-only,
  `guid` is the public identifier.

**Errors**: `404` if the guid doesn't exist (`{ "error": "Not found" }`).
`isSitePublic` is not checked — see "Authorization model" above.

### `GET /api/public/celebration/{guid}/timeline/{itemId}/image`

Serves one timeline item's image — the public counterpart to
`/api/celebrations/[id]/timeline/[itemId]/image` (see `CLAUDE.md`
"Celebrations" → "Story tab"), added alongside the route above purely so
`timeline[].imageUrl` in that response is actually loadable from a
visitor's browser (the authenticated route 401s for anyone not logged
into the admin). Same access model as the route above (guid alone, no
`isSitePublic` check): 404 if the guid doesn't exist, or if the item has
no image.

### `GET /api/public/celebration/{guid}/hero-background`

Serves the celebration's hero background image — the public counterpart
to `/api/celebrations/[id]/hero-background` (see `CLAUDE.md`
"Celebrations" → "View page"), the same way the timeline-image route
above is the public counterpart to its authenticated equivalent. This is
what `celebrationInfo.heroBackgroundUrl` in the celebration route's
response points at. Same access model as the route above (guid alone, no
`isSitePublic` check): 404 if the guid doesn't exist, or if no hero
background has been uploaded.

### `GET /api/public/celebration/{guid}/invitation`

Serves the celebration's invitation image — the public counterpart to
`/api/celebrations/[id]/invitation` (see `CLAUDE.md` "Celebrations" →
"View page"), the same way the hero-background route above is the public
counterpart to its authenticated equivalent, and stored alongside it (same
`celebrationImagesDir()`, different fixed filename). This is what
`celebrationInfo.invitationUrl` in the celebration route's response points
at. Same access model as the route above (guid alone, no `isSitePublic`
check): 404 if the guid doesn't exist, or if no invitation has been
uploaded.

## `POST /api/public/access/confirm`

Guest sign-in, used by the frontend's `GuestLoginForm` (reservation page,
private-site access gate, Live Events upload). The 6-digit code is **emailed**
(our mail server over SMTP, `lib/email/`). Implemented in `app/api/public/access/confirm/route.ts`
+ `lib/guestAccess.ts`. JSON body, `Cache-Control: no-store` responses.

| Field | Notes |
| --- | --- |
| `guid` | The celebration's `guid`. |
| `contact` | The guest's **email** (case-insensitive) or **phone**: digits with an optional leading `+`, **no spaces** (`+306938699188`, `00306938699188`, `6938699188` — all find the same guest). Matched with `samePhone()`: same digits once separators/`00` are dropped, or the same last 10 digits (number with or without country code). |
| `email` | Only after `step: "email"` — where to send the code for a guest who has no email. |
| `code` | The 6-digit code (verify step). |
| `lang` | `el`/`en`/`ru` — language of the email (default: the guest's `locale`, then `el`). |

**Flow**

1. `{guid, contact}` — guest has an email → a code is emailed to it:
   `{"success": true, "step": "code", "sentTo": "n••e@example.com"}`.
   Guest has **no** email → `{"success": true, "step": "email"}` (nothing sent).
2. `{guid, contact, email}` — the code is emailed to `email` → `step: "code"`.
   The address is saved on the guest **only when that code is verified**
   (`GuestAccessCodes.pendingEmail` → `setGuestEmailIfMissing`), never replaces
   an existing email, and must not belong to another guest of the celebration.
   A guest who already has an email always gets the code there (a typed
   `email` is ignored).
3. `{guid, contact, code}` →
   `{"success": true, "displayName", "maxAttendees", "token", "expiresAt"}` — the
   signed guest token (see Live Events) expiring at `celebrationDate + 1 day`.

Codes: single-use, 10 minutes, 5 wrong attempts, only the hash stored, a new
one replaces the old; another code can't be requested within **30 s** of the
last one.

**Errors** (`{"success": false, "error"?}`):

| Status | When |
| --- | --- |
| 400 `invalidContact` | Missing/malformed contact (phone with spaces or non-digits). |
| 400 `invalidEmail` | Malformed `email`, or used by another guest of this celebration. |
| 404 | Unknown guid, sign-in closed (no `celebrationDate`, or past `celebrationDate + 1 day`), no such guest, wrong/expired code — indistinguishable on purpose. |
| 429 `tooSoon` | A code was sent less than 30 s ago. |
| 502 `emailFailed` | The mail server refused or was unreachable (the code is discarded). |
| 503 `emailUnavailable` | Production without `SMTP_HOST` / `SMTP_FROM_EMAIL`. |

**Local dev**: with no `SMTP_HOST` (and not production), nothing is
emailed and the response carries the code as `devCode`; the form shows it.

## `GET /api/public/access/invite`

Personal invitation link sign-in. Each guest has a secret `inviteToken`; the
link sent to them is `/celebrations/{guid}/i/{inviteToken}` (permanent link),
which the server redirects (302) to `/celebrations/{guid}?invite={inviteToken}`
— old links in that form, and copies a messenger percent-encoded
(`…%3Finvite%3D…`), are redirected the same way. The frontend calls this endpoint when a page opens with `?invite=`:

**Query params**: `guid`, `invite` (both required).

**`200`** — the same result as `access/confirm` step 3 (verify), plus the guest's
`contact` (their email, or phone when there's no email), which the RSVP
endpoint matches on:

```json
{
  "success": true,
  "contact": "marco.rossi@example.com",
  "displayName": "Marco Rossi",
  "maxAttendees": 2,
  "token": "<signed guest token>",
  "expiresAt": "2032-09-13T00:00:00.000Z"
}
```

The first successful call records `inviteOpenedAt` on the guest (shown as
"Opened {date}" in the admin). Same window as `access/confirm` (until
`celebrationDate + 1 day`). Anyone holding a guest's link acts as that guest
— the admin can issue a new link (the old one stops working). Every failure
is `404 {"success": false}`.

**Link previews**: the page served for `/celebrations/{guid}` (and for a
celebration subdomain) carries Open Graph tags — `og:title` (the couple's
names), `og:description` (date · headline), `og:image` (the invitation
image, else the hero background) — so WhatsApp/Viber show a card.

## `GET /api/public/checkin/{guid}` and `POST /api/public/checkin/{guid}/sync`

Door check-in (frontend `checkin` page, works offline). **Access**: a
logged-in admin-app user with access to the celebration (session cookie —
the page runs on the same host), or the celebration's secret check-in key as
`X-Checkin-Key` (or `?key=`). `401` otherwise, `404` for an unknown guid.

**GET** → the snapshot the device stores:

```json
{
  "guid": "…", "title": "Nikos & Eleni Wedding",
  "events": [{ "id": "…", "title": { "el": "…", "en": "…" }, "date": "…", "hasSeating": true, "seatingLayout": [] }],
  "guests": [{
    "id": "…", "name": "Yannis Doukas", "expectedAttendees": 2, "confirmedAttendees": null,
    "declined": false, "tableAssignments": [{ "eventId": "…", "tableId": "…" }],
    "attendance": { "<eventId>": { "attendedAt": "…", "actualParticipants": 2 } }
  }],
  "serverTime": "…"
}
```

No phones or emails. **POST** body `{"records": [{"guestId", "eventId",
"actualParticipants" (integer 0–100), "attendedAt" (ISO, ≤ 1 day ahead)}]}`
(≤ 2000; unknown guests/events dropped, malformed → `400`). For each
guest+event the latest `attendedAt` wins. Response:
`{"applied": n, "snapshot": {…same as GET…}}` so the device sees every
device's check-ins.

## `GET /api/public/celebration/{guid}/seating`

Reception Seating. Who sits at which table, for the "click a table, see
who's there" panel. **Requires `isSitePublic`** (it returns guest names —
unlike the floor plan itself, which is on the main celebration route as each
event's `hasSeating` + `seatingLayout`). `404` otherwise.

Optional `Authorization: Bearer <guest token>` (from `access/confirm` or
`access/invite`) adds that guest's own table(s) as `myAssignments`.

```json
{
  "tables": [
    { "eventId": "…", "tableId": "…", "guests": [{ "name": "Andreas Michailidis", "attendees": 2 }] }
  ],
  "myAssignments": [{ "eventId": "…", "tableId": "…" }]
}
```

Only tables with someone assigned are listed. `attendees` is the party size
(confirmed, else expected, else 1). `tableId` is a `seatingLayout` element id
of that event; resolve its `code`/`maxPeople` from the celebration route.

## `GET /api/public/celebration/{guid}/live-events`

The celebration's Live Events photo feed (frontend "Happening Now"), newest
first — **published photos only** (pending and denied ones are left out; see
CLAUDE.md "Live photo moderation"). Gated by `guid` alone, like the other public reads. `404` for an
unknown guid.

```json
{
  "liveEvents": [
    {
      "id": "6b0ac72047dc041b1787cc5c",
      "eventId": "6b0ac72047dc041b1787cc51",
      "title": "First Dance",
      "description": "Everyone rushed the dance floor…",
      "uploadedAt": "2032-09-12T21:30:00.000Z",
      "imageUrl": "/api/public/celebration/{guid}/live-events/{id}/image",
      "status": "published"
    }
  ]
}
```

`eventId` is one of the celebration's `events[].id` (the "location").
`description` is `null` when empty. The poster is never included (the guest
list is never public). `status` is always `"published"` here; `"pending"`
only appears in the `POST` response below.

### `GET /api/public/celebration/{guid}/live-events/{itemId}/image`

The photo bytes (`imageUrl` above), `Cache-Control: public, max-age=300`,
`X-Content-Type-Options: nosniff`. `404` if the guid/item/file is missing,
or the photo isn't published (pending or denied photos are never served
publicly).

## `POST /api/public/live-events`

A signed-in guest posts a Live Events photo.

- **Auth**: `Authorization: Bearer <token>` from `access/confirm` step 3 (verify).
  The celebration and the guest come **only** from the token (no `guid` or
  `contact` in the request). `401` if the token is missing, invalid,
  expired, or its guest is no longer on the celebration's guest list.
- **Body**: `multipart/form-data` — `eventId` (one of the celebration's
  events, else `400`), `title` (required, ≤ 120 chars, else `400`),
  `description` (optional, ≤ 1000 chars), `image` (required; JPEG, PNG,
  WebP or GIF — **no SVG** — else `415`; ≤ 10 MB, else `413`).
- Counts against the owning professional's storage quota (`413` when full).
- **`201`** → the created item, same shape as one feed entry above. Its
  `status` is `"pending"` when the celebration requires approval (the
  default): it is not in the feed until the couple/professional publishes
  it, so the frontend tells the guest it's waiting for approval instead of
  adding it. Otherwise `"published"`.
- Appended with an atomic `$push` (`addLiveEventItem()`), so simultaneous
  uploads from many guests never overwrite each other.
- Logged to `LogActions` as `guest:{guestId}`.

## `GET /api/public/reservations/confirm`

Records a guest's RSVP. **GET, not POST, on purpose** — this is designed
to work as a one-click link in an RSVP email or SMS (the same pattern
"confirm your email" links use), not to be called from a form submit.

**Query params**:

| Param | Required | Notes |
| --- | --- | --- |
| `guid` | yes | The celebration's `guid`. |
| `phone` | one of `phone`/`email` | Matched against a guest's `phone` (exact string match). |
| `email` | one of `phone`/`email` | Matched against a guest's `email` (case-insensitive). |
| `confirmationAttendies` | no | A positive integer. Only applied when `action=confirm` — see below. (Spelling matches this field as specified; not a typo to "fix".) |
| `action` | yes | Exactly `confirm` or `denied` — no other values accepted. |

At least one of `phone`/`email` must be given; both empty is a `400`.

**What it checks, in order**:
1. `guid` resolves to a celebration, and that celebration's
   `isSitePublic` is `true` — otherwise `404`.
2. The celebration has a `celebrationDate` **in the future** (strictly
   after the current time) — a past or missing `celebrationDate` also
   yields `404`. RSVPs aren't accepted for a celebration that isn't
   upcoming.
3. Exactly one guest in that celebration's guest list matches the given
   `phone` and/or `email` — no match is `404`.

**On `action=confirm`**:
- Sets that guest's `confirmationDate` to the current time (UTC).
- If `confirmationAttendies` was given, is a valid number, and is `> 0`,
  also sets `confirmedAttendees` to that number. Otherwise
  `confirmedAttendees` is left as whatever it already was.
- Clears any earlier `deniedDate` on the same guest.

**On `action=denied`**:
- Sets that guest's `deniedDate` to the current time (UTC).
- Clears any earlier `confirmationDate` on the same guest.
- `confirmedAttendees` is untouched either way — `confirmationAttendies`
  is only read when `action=confirm`.

A guest's `confirmationDate` and `deniedDate` are **mutually
exclusive** — whichever action ran most recently wins, by construction
(see `lib/celebrations.ts`'s `updateGuestItem()`, which replaces the
whole guest record rather than patching individual fields — the field
that isn't set on this call simply isn't carried over). This is what lets
the admin Guests table show a guest as confirmed (green) or denied (red),
never both.

**200 response body**: `{ "success": true, "action": "confirm" }` (or
`"denied"`). No guest data is echoed back.

**Errors**: `400` for a missing `guid`, missing both `phone` and `email`,
or an `action` that isn't `confirm`/`denied`. `404` per the checks above.

Every confirm/deny call writes a `LogActions` entry (`category:
"Celebrations"`, `userId: "public"` — the same synthetic-actor convention
`"system"` uses for the seeder, see `CLAUDE.md` "Action logging") so
there's an audit trail for public RSVP activity alongside admin-driven
changes.
