# Architecture

This document explains the principles The Nice List is built on, where each one shows up in the code, and the decisions (and trade-offs) behind the design. It is the place to start before changing anything structural.

**In one sentence:** a static page that does everything on the phone, a tiny stateless Worker that only signs and stores what it cannot read, and a link that *is* the card.

```
 Maker's browser                              Cloudflare Worker (src/)                 Stripe
 ───────────────                              ───────────────────────                  ──────
 builds the card ── fingerprint only ───────▶ POST /api/checkout ─────────────────────▶ payment
                                              (fp + occasion, nothing else)
 back from Stripe ── fingerprint + file id ─▶ POST /api/link ──── is fp paid? ────────▶ check
                  ◀── signature + edit key ── signs fp with SIGNING_KEY
 locks photo/music (AES-GCM, key in link) ──▶ PUT /api/file ──▶ R2 (locked bytes, 90-day delete)
 link = /k/<occasion>#<card>.<signature>

 Recipient's phone
 ─────────────────
 opens link ── GET /k/<occasion> (no card in the request) ──▶ same page for every card + public keys
 checks signature locally · fetches locked files by id · unlocks with key from the link
 keeps everything on the phone → opens offline from the Home Screen, or as a downloaded file
```

## Principles, and where they live

### 1. Privacy by design: the server can't leak what it never receives
The card's names, kind words, greeting, location and clue live after the `#` in its link. Browsers never send that part to any server. The Worker sees a SHA-256 fingerprint of the card at checkout, and a random file id. Stripe sees "Christmas card" and the fingerprint.
*Where:* `linkCard()` / `linkBody()` in `public/index.html`; `/api/checkout` and `/api/link` in `src/index.js` accept only `fp`, `occ`, `id`. Proven by `npm run test:e2e` (step 2).

### 1a. Not even the site owner can learn the special place
The location exists only in the link and on the devices of the maker and recipient. It never travels in a request, in any form:
- **Short map links** (which hide the spot) are never sent to the server to be read. The maker opens them and pastes the full address.
- **Pixel:** Meta's Pixel runs with `autoConfig` off, so it sends only the events we choose and nothing it gathers from the page.
- **Reopening:** once opened, a card is served from the phone and never asks the server again, so reopening it at the place reveals nothing, not even an internet address near it. The trade-off is that a photo changed later won't reach a card that's already been opened.
- **Logs:** request logs are off in `wrangler.toml`.

*Proven by* `npm test` (no map-link route; Pixel settings) and `npm run test:e2e` step 4 (reopening sends nothing).

### 2. Zero-knowledge storage
The only things stored are special-place photos and the buyer's own music, which are too big for a link. They are encrypted in the buyer's browser (AES-256-GCM, random 96-bit IV per upload) with a key that exists only in the link. R2 holds bytes the site owner cannot open. An R2 lifecycle rule deletes them 90 days after the last upload.
*Where:* `lockBytes` / `unlockBytes` in the page; `src/files.js`. Proven by `npm run test:e2e` (step 3).

### 3. Secure by default, fail closed
A link opens only if its signature checks out. If there is no key to check against, or the browser cannot check, the card refuses to open rather than trusting it. The Worker refuses to sign without a configured key (except in explicit local test mode), and refuses to sign anything not paid for.
*Where:* `linkGenuine()` in the page; `src/signing.js`; `isPaid` in `src/payments.js`. Proven by `npm test` and `npm run test:e2e` (step 5).

### 4. Defence in depth
No single control carries the whole promise:
- **Integrity:** ECDSA P-256 signatures over the fingerprint; a changed character fails.
- **Payment:** the fingerprint is stored with the Stripe session and must match when signing.
- **Ownership:** each card's files can only be changed with an edit key (HMAC of the file id with `LINK_SECRET`), held only by the buyer's browser.
- **Containment:** a strict Content-Security-Policy means even unexpected script in the page could only talk to this site (and to Meta's Pixel on the shop, after consent). Also `nosniff`, no framing, `no-referrer`, a Permissions-Policy that allows only the camera and location, and HSTS.
- **Input checks:** every value crossing into the Worker is validated (`isFingerprint`, `validId`, `validName`, size caps).

*Where:* `src/security.js` and `public/_headers` (kept identical by `npm test`).

### 4a. Every card is untrusted input
Whoever buys a card controls everything in it, and could hand-craft it instead of using the maker. So the page treats every card, from a link or a file, as hostile:
- Text is only ever shown as text: escaped, or set with `textContent`.
- Control characters and text-direction overrides are stripped (`plain()`), so a name can't be disguised to read differently from what it is.
- Every field is cut to the maker's own limits.
- Occasion and shade must be known names.
- Coordinates must be real numbers within range.
- Pictures must be plain base64 JPEG and sound plain base64 audio, within size limits. Anything else is dropped.
- Links over 12,000 characters, or not in the expected shape, are refused before anything is read.

*Proven by* `npm run test:e2e` step 6: a paid, signed card with code hidden in every field and in its locked photo and music runs nothing.

### 4b. The downloaded file cannot reach the network
A kept `.html` file carries its own Content-Security-Policy (`default-src 'none'`, data and blob only). The browser itself stops the file from contacting any website, server or tracker. Only the camera and GPS, both on the device, are used. Even if something unexpected ran inside a genuine file, it would have nowhere to send anything.

*Proven by* `npm run test:e2e` step 6: fetch, image, beacon and script requests from the file reach a listening server zero times. The camera unlock and the music still work inside the locked-down file.

### 5. Least privilege
The browser only ever gets public keys. The private signing key, the edit-key secret and the Stripe key exist only as Worker secrets. Each edit key unlocks one card's files and nothing else. The Permissions-Policy turns off the microphone, payment and USB APIs the app doesn't use.

### 6. Simplicity: stateless, no database
There is nothing to migrate, back up or breach beyond one bucket of locked files. The Worker holds no session state. The card page is the same for every card of an occasion, so it caches well. Fewer moving parts means fewer ways to fail.

### 7. Local-first and offline-first
Everything the recipient experiences runs on their phone: the lights, the music, GPS distance, camera recognition (MindAR, on-device), and signature checking. After the first open, a service worker and local storage keep the card, so it opens from the Home Screen in flight mode. The downloaded file needs nothing at all.
*Where:* `rememberLink()`, `public/sw.js`. Proven by `npm run test:e2e` (step 4).

### 8. Separation of concerns, ports and adapters
Each Worker module has one job: `signing.js` (keys), `files.js` (locked storage), `payments.js` (the payment port: two functions to swap for another provider), `security.js` (headers), `card.js` (occasions), `index.js` (routing only). The page is organised the same way internally: maker steps, link building, locking, card rendering, offline keeping.

### 9. Evolvability
- **Versioned link format:** every card carries `v: 1`. A future format can be added alongside without breaking sent links.
- **Key rotation:** `PREVIOUS_PUBLIC_KEYS` lets the signing key change while old links keep opening (see Operations).
- **Cache versioning:** one cache name, shared by the page and the service worker; `npm test` fails if they drift.

### 10. One source of truth, guarded where duplication is unavoidable
The page and the Worker both need the list of occasions and the shade colours: the page to draw, the Worker for link previews and Home Screen colours. They can't share a file without a build step, so `npm test` reads the page and fails if they disagree.

### 11. Minimal dependencies
There are no runtime dependencies: the Worker uses only Web Crypto and `fetch`, and the page is vanilla JavaScript with fonts built in. Two libraries are vendored, each loaded only when needed and kept as a separate, unmodified file with its licence: MindAR (MIT) for camera recognition, for cards with a photo; and lamejs (LGPL, a port of LAME) to turn a maker's own music into MP3, so every recipient's phone can play it. Development needs only Wrangler, plus Playwright for the end-to-end test.

### 12. Honest by default
Meta's Pixel loads only on the shop, only after the visitor taps Accept, and never on a card or in a downloaded file. Nothing about the recipient (where they are, what the camera sees, what they tap) is ever sent.

## The page, and how to change it

The whole front end is one self-contained page, `source/index.html`, because a keepsake must open from a single file, offline, with nothing else to fetch. `npm run build` shortens its names into `public/index.html`, the copy that is served. Never edit `public/`; edit `source/`.

Inside the page, each job has one home, found by name:

| Job | Where | Change it by |
|---|---|---|
| The maker's path | `FLOW` and `flow()`, drawn by `renderStep()` | adding a step name to `FLOW` and a branch in `renderStep()` |
| The words and every translation | `I18N`, one generated line | adding a row to the translation table and regenerating the line (all eleven languages together) |
| Occasions, shades, kinds | `OCC`, `THEMES`, `INV_KINDS` | editing the entry; `npm test` checks the Worker still agrees |
| Tunes | `SONGS`, `setSong()`, `tryTune()` | adding a tune to `SONGS` |
| The sky behind the maker | the `SKY` table, then `skyResize()`, `skyEase()`, `drawSpecks()`, `drawStars()` | changing a number in `SKY`; no other code holds one |
| Light, drawn | `palette()`, `drawStar()`, `drawBall()`, `drawFlare()` | the sprites are built once per shade |
| Plans, locking, links | `plan*()`, `lockBytes()`, `shareUrl()` | never put a secret or a card in a request; `tests/e2e.mjs` proves none leaves |

House rules for changes:

- **Numbers live in a table, not in the code.** If a value shapes how something looks or feels, it goes in a named table at the top of its section (`SKY`, `PULSE`, `GROWN`) with a comment saying what it does and in what unit.
- **One rule, one place.** Anything the page and the Worker both need is checked by `npm test`, so the two cannot drift.
- **Things that stop, stop together.** A state that depends on music (the stars pulsing, the little star under the tunes) reads one function, `heardPulse()`, which returns nothing the moment the sound stops. Do not keep a copy of "a tune is playing" anywhere else.
- **Every new behaviour gets a test**, in `tests/` for what a person sees (`pulse.mjs`) or `scripts/check.mjs` for what can be checked without a browser.

Shipping an update: copy the new files over the repository (never over `wrangler.toml`, which holds your own database id and domains), then `npm run ship`. If the update adds a migration, run `npx wrangler d1 migrations apply always-yours --remote` once.

## Trust boundaries and data inventory

| Data | Where it exists | Who can read it |
|---|---|---|
| Names, kind words, greeting, final words, shade | the link (after `#`); maker's browser; recipient's phone | anyone with the link |
| Location and clue | the link (after `#`) | anyone with the link |
| Opening time and repeat | the link (after `#`) | anyone with the link |
| Photo of the place, own music | R2, encrypted; recipient's phone once opened | anyone with the link (the key is in it); **not** the site owner |
| File key | the link (after `#`) | anyone with the link |
| Edit key | maker's browser only | the maker |
| Fingerprint | Stripe metadata, Worker request | Stripe, site owner (it can't be turned back into the card) |
| Payment details | Stripe | Stripe, site owner via the Stripe dashboard |
| Recipient's position, camera | their phone only | nobody else |
| Signing key, `LINK_SECRET`, Stripe key | Worker secrets | the site owner's Cloudflare account |

**The link is the secret.** Anyone who has it can open the card, by design, like a gift card. Treat it as such: the share sheet sends it to one person, and `noindex` plus `no-referrer` keep it from leaking via search engines or referrers.

## Threat model (summary)

| Threat | Mitigation | What's left |
|---|---|---|
| Getting a card without paying | Signature only after Stripe confirms payment for that exact fingerprint | none known |
| Editing a paid link (changing names or words) | Signature over the fingerprint; changed links show "could not be opened" | none known |
| Site owner, or a breach of the site, reading cards | Cards never reach the server; files are encrypted with keys the server never sees | an attacker who controls the site could serve a malicious page that reads future cards in recipients' browsers (true of any web app) |
| Someone replacing another card's photo or music | Edit key per card, only in the buyer's browser | none known |
| A hostile card (code hidden in its words, photo or music) | Strict validation and escaping of every field (4a); CSP as a second wall | none known; tested on every run |
| Injected script sending card data elsewhere | CSP restricts where the page can connect, load scripts or send forms; the offline file can't use the network at all | `'unsafe-inline'` is allowed for scripts (see decisions). A top-level page navigation is not covered by CSP, but it needs code to run first, which 4a prevents |
| A tampered or fake `.html` file sent by someone else | none possible: any `.html` file can be written by anyone, like any document | only open card files from people you trust. The link checks itself, so it's the safer thing to share |
| Opening a timed card early | The time is checked on the phone, against its own clock | someone technical with the link can read the words early, or change their phone's clock: a deliberate trade-off for no server and offline use |
| Someone using owner mode | `OWNER_CODE` of 24+ characters, compared in constant time on the server, never stored in code | whoever has the code can make free cards: keep it in a password manager, and change the secret to revoke it everywhere |
| Clickjacking, MIME sniffing | `frame-ancestors 'none'`, `X-Frame-Options`, `nosniff` | none known |
| Signing key leaks | Rotate: new key plus `PREVIOUS_PUBLIC_KEYS` | links signed with the leaked key stay valid until it's removed from the list |
| Abuse: spamming checkout or uploads | Uploads need a paid edit key and are capped at 6 MB | add a Cloudflare rate-limiting rule on `/api/*` (see Operations) |

## Decisions and trade-offs

**D1. The card lives in the link fragment.** Chosen for privacy and statelessness. *Cost:* links are 1–3k characters; previews can't show the recipient's name; the location can't change after payment.

**D2. ECDSA signatures rather than an HMAC.** An HMAC would need the secret to verify, so verification would have to happen on the server, which would then have to see the card. With public-key signatures the phone verifies locally, even offline.

**D3. No database for cards.** Payments are looked up in Stripe and cards live in links, so there's nothing about a card to store. *Cost:* no admin view of "all cards". That's intentional. A small Cloudflare D1 database (binding `DB`, `migrations/`) holds only the business side: affiliates, visits, sales (Stripe session id, amount, currency, share owed), payouts and contact messages. It never receives a card, a fingerprint or a file id, and the shop works without it (affiliate and contact features simply switch off).

**D10. D1 rather than Supabase for affiliates.** Same platform, same deploy, no second vendor or keys, and the free allowance far exceeds the need. Sales are recorded idempotently (`INSERT OR IGNORE` on the Stripe session id) from two places: the signed Stripe webhook (`/api/stripe/webhook`, HMAC-SHA256 checked with `STRIPE_WEBHOOK_SECRET`, 5-minute tolerance) and `/api/link` as a backup. The share is computed and stored per sale. Affiliate dashboards are reached with a random 128-bit key; the owner's view needs `OWNER_CODE`. Payouts are manual and recorded with **Mark paid**.

**D4. Files encrypted in the browser, deleted after 90 days.** Keeps storage near zero and unreadable. *Cost:* a link that was never opened loses its photo and music after 90 days and falls back to location or no unlock, and the occasion's tune.

**D5. One self-contained page (`public/index.html`).** The same file is the shop, the maker, the card, and the source of the downloaded offline copy, which must be a single file with no network. *Cost:* a large file. If the team grows, split it into modules with a build step that still outputs one file.

**D6. CSP allows inline scripts.** The page and its offline copy are single files with inline scripts, and the Worker injects small config scripts. Moving to per-response nonces or hashes would remove `'unsafe-inline'`. It's on the list below. The policy's `connect-src` restriction already blocks the main risk (sending data out).

**D7. Payments behind a two-function port.** `createCheckout` and `isPaid` in `src/payments.js`. Any provider that can store a fingerprint with a payment can replace Stripe.

**D9. Times float with the recipient.** A time has no time zone, so "07:00 on 25 December" is morning wherever they are, and checks need nothing but the phone's clock. *Cost:* the maker can't pin an exact global moment, and a changed phone clock opens it early.

**D8. The same card page for every card of an occasion.** No per-card server rendering, so nothing about the card can end up in server logs or caches. *Cost:* generic link previews.

## Operations

- **Secrets:** `SIGNING_KEY` (from `npm run keys`), `LINK_SECRET`, `STRIPE_SECRET_KEY`, and optionally `PREVIOUS_PUBLIC_KEYS`. Keep copies of the first two in a password manager. Losing `SIGNING_KEY` means new cards can't be signed and old ones can't be checked; losing `LINK_SECRET` means buyers can no longer change their photo or music.
- **Rotating the signing key:** `npm run keys -- --public '<old SIGNING_KEY>'` prints its public half. Put it in `PREVIOUS_PUBLIC_KEYS` as a JSON list, then set a new `SIGNING_KEY`. Old links keep opening; only the new key signs.
- **Retention:** the R2 lifecycle rule (`files/`, 90 days) must exist; see the README.
- **Logs:** request logs are off (`[observability] enabled = false` in `wrangler.toml`); keep it that way. They would contain no card data anyway, because the card is after the `#`.
- **Rate limiting:** add one Cloudflare WAF rate-limiting rule for `/api/*` (for example, 30 requests per minute per IP). It's available on the free plan.
- **Changing what the offline copy stores:** bump the cache name in both `public/sw.js` and the page (`npm test` checks they match).

## Testing

- **`npm test`:** fast checks in Node:
  - signing, tampering and key rotation
  - fail-closed with no key
  - edit-key ownership and input validation
  - every response carries the security headers, and `public/_headers` matches
  - the page and the Worker agree on occasions, shades and cache name
- **`npm run test:e2e`:** a real browser against Cloudflare's simulator:
  - makes and pays for a card with a photo and music, and proves no request carried the card
  - proves the stored files are unreadable
  - opens it as the recipient, and offline from the Home Screen address
  - proves changed links and key-less pages are refused, and that nothing was blocked by the security rules
  - `tests/pulse.mjs`: the stars pulse with a tune only while it is heard, and rest the moment it stops, in a keepsake and in an invitation
  - `tests/people.mjs`: My people: add, list, keep across a reload, send by hand, the sent and received lists, remove

Run both before every deploy.

## What "can never be hacked" means here

No software can honestly promise that. What this design does is make the usual attacks impossible or pointless:
- There is no card data on the server to steal.
- Stored files are unreadable without the link.
- Links can't be forged or edited.
- Nothing hidden in a card can run.
- A kept file can't talk to the internet.

What's left is outside any app's control:
- **The link itself:** anyone who has it can open the card, like a gift card.
- **The device:** someone with access to the phone or computer can see what's on it.
- **Fake files:** someone could send a fake file pretending to be a card.
- **The site's own accounts, and the site owner:** whoever controls the Cloudflare account controls the page, so a changed page could read cards opened after that. This design means the owner can't learn a location by running the site as it is, not that they couldn't change the code to start collecting. Publishing the source code openly lets customers check. If the Cloudflare account were taken over, the same applies. Protect the Cloudflare, Stripe and GitHub accounts with strong passwords and two-step login.

## Known limits and future work

- Replace `'unsafe-inline'` with CSP nonces or hashes (D6).
- Real-device checks: iPhone Home Screen behaviour (whether it keeps the `#`) and Android install, before launch.
- Optional: a per-card "delete now" for buyers (a `DELETE` with the edit key already exists for each file; it needs a button).
- If the page grows further, split it into modules with a single-file build (D5).

## My people

A list of people and their days, kept in the phone's `localStorage` only (`nl-people`; what was sent is `nl-sent`, what was received `nl-received`). Nothing of it is sent to the server.
- The module in `source/index.html` is headed `My people`: date engine (`ppDays`, `ppBetween`, `ppNext`), storage (`ppLoad`, `ppSave`, `ppList`), views, handlers, reminders. Birthdays, anniversaries and other dates are fixed; Christmas is 25 Dec; Eid comes from the `islamic-umalqura` calendar (a day later can be chosen); Hanukkah from the `hebrew` calendar; Diwali from the `PP_DIWALI` table (extend it each decade).
- A card sent on a plan from a person's day is kept as a copy of the keys the wizard uses (`nl-pcard-<person>.<kind>`, see `PPC_KEYS`). **Update** puts that copy back, reloads, and opens the card for changing through the usual change flow (`doUpdate`), so the short link stays the same. If the phone has no room, nothing is kept and the row says Send.
- Plans: `src/plans.js` `tiers()` (standard plan from `SENDS_PER_YEAR`/`PRICE_PENCE`, more from `PLAN_TIERS`); the page asks `GET /api/plans`; the plan bought travels as `cap` in Stripe metadata and is stored in `plans.cap` (migration 0012).
- Sending is by hand: `ppSendTo` opens the keepsake at its greeting for that person. `ppLogSent` runs after a link is made, `ppLogReceived` when a keepsake is opened and kept.
- Reminders use the star machinery with `who = 'p'` and an id of `p_` plus ten characters. The server stores only that id, the push address and the moments; the words are made on the phone. Mass or automatic sending is not built, and would be Business only and labelled as automatic on the card.
