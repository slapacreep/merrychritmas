# The Nice List

A Christmas, birthday, Hanukkah or any-occasion card made of drifting gold lights. Each light holds a kind word. The person it's for touches a light and it flares open like a burning star, while slow lo-fi music plays and every light shines on each note.

Buyers make a card in eight short steps, pay, and get **a private link to send**. It shows up in WhatsApp, iMessage and email as "A Christmas card for you ✨" with a picture, and opens straight onto the card. The person who receives it can tap the **save icon** at the top to add it to their Home Screen (it sits there like an app) or download it as a file. Either way it then works with no internet, for ever, and the link keeps working too.

**When it opens:** straight away, at a place, at a time (once, or every day, week or year, on the recipient's own clock), or a time *and* a place. The card arrives as a black card with one gold star above "For Grace". When it's time, the star sparkles, and a tap opens it.

**Private by design:** the card's names, words and location live inside the link, after the `#`, which browsers never send to any server. Your server only ever sees a fingerprint of the card. Photos, music and voices are locked in the buyer's browser before upload, so you can't open them, and they're deleted after 90 days. See [Privacy](#privacy), and [ARCHITECTURE.md](ARCHITECTURE.md) for the principles and decisions behind the design.

## What the buyer sees

1. What are we celebrating? (Christmas, Birthday, Hanukkah or Something else), and the greeting itself. It's filled in ("Merry Christmas") but can be changed to anything, up to 28 characters. For Something else, the maker writes their own, like "Happy Anniversary".
2. Who is this for?
3. And who is it from?
4. Pick a shade (nine to choose from)
5. A few kind words (choose 1 to 30, edit any of them)
6. Your final words (shown at the very end)
7. Music: the occasion's own tune, or their own song, voice note or a video's sound (any common file, made into an MP3 of up to 6 MB, on a loop)
8. A special place (optional): where it is ("Pick location": where I am now, or a pasted map link or coordinates), and/or a photo or short video of the exact spot. The lights fade in as the receiver gets near, and open when their camera sees the spot.

Then **All wrapped**, with a free preview, and **Get your link / Download**. That goes to a Stripe payment page and comes back to **Ready to send**, which has:

- **Send it:** the phone's own share sheet, with the title filled in.
- **Copy link:** copies a titled hyperlink where the app supports one (email, Notes, Docs), and the plain address everywhere else.
- **Download:** the offline file.
- **Change the special place / Change the music:** swaps the photo or music behind the same link (or adds one).

The card file only appears after payment; the free preview doesn't have it. An **About** button, at the top of every setup screen and of the card itself, explains all this.


## How it fits together

It runs on **Cloudflare**: one Worker, the files in `public/`, and one R2 storage bucket. No database.

```
public/index.html      the whole app: maker, payment screens, share screen and the card itself
public/mindar.js       the camera finder (MindAR 1.2.5, MIT licence), loaded only for cards with a place
public/lame.min.js     the MP3 encoder for makers' own music (lamejs, LGPL, unmodified), loaded only when it's needed
public/sw.js           keeps a card kept on a Home Screen working with no internet
public/_headers        tells Cloudflare never to cache sw.js
public/icon-*.png      the app icon (a gold star of light); preview-*.png: link-preview pictures
src/index.js           the Worker: every route below
src/payments.js        THE PAYWALL (Stripe). Swap these two functions for another provider.
src/signing.js         signs a paid card's fingerprint (SIGNING_KEY)
src/files.js           locked photos, music and voices in R2, and the buyer's edit key
src/card.js            occasions and their link-preview titles
src/security.js        security headers for every response (also in public/_headers)
src/token.js           small helpers (base64url, HMAC with LINK_SECRET)
wrangler.toml          Cloudflare settings: the Worker, public/, the R2 bucket, the price
scripts/check.mjs      npm test: the self-checks
scripts/keys.mjs       npm run keys: makes your SIGNING_KEY (and prints an old key's public half)
tests/e2e.mjs          npm run test:e2e: the privacy promise, checked in a real browser
ARCHITECTURE.md        principles, trust boundaries, threat model and design decisions
```

| Route | What it does | What the server sees |
|---|---|---|
| `POST /api/checkout` | starts a Stripe payment | the card's fingerprint and occasion |
| `POST /api/link` | once paid, signs that fingerprint and returns the buyer's edit key | the fingerprint and a random file id |
| `GET`/`PUT`/`DELETE /api/file?id=&n=place\|audio` | the card's locked photos or music (changes need the edit key) | locked bytes it cannot open |
| `GET /k/<occasion>` | the card page, the same for every card of that occasion | nothing about the card |
| `GET /k/app.webmanifest` | lets an Android phone keep the card on its Home Screen | occasion, shade and a short local id |

Everything else (the home page, the camera finder, icons) is served straight from Cloudflare's network as plain files.

**How a link works:** `https://yoursite/k/christmas#<card>.<signature>`. The card (names, words, greeting, shade, location, clue, and the id and key of its locked files) is after the `#`. Before payment, the browser sends only a SHA-256 fingerprint of it. Once Stripe confirms payment for that fingerprint, the Worker signs it with your private `SIGNING_KEY`. The recipient's phone checks that signature with the matching public key, so a link only opens if it was paid for and not changed by a single character. That check works offline too.

## Run it on your computer

You need Node 18 or newer.

```bash
npm install
cp .dev.vars.example .dev.vars      # then put a long random LINK_SECRET in it (no SIGNING_KEY needed for testing)
npm run dev
```

Open http://localhost:8787. This runs Cloudflare's own simulator, with a local R2 bucket. With `ALLOW_FREE=1` and no Stripe key in `.dev.vars`, the payment step is skipped, so you can try the whole journey.

**Tests (run both before every deploy):**
- `npm test`: fast self-checks of the Worker, the headers, and that the page and Worker agree.
- `npm run test:e2e`: makes, pays for and opens a real card in a browser, and proves no request carried the card. Needs `npx playwright install chromium` once.

**Opening `public/index.html` straight from the folder**, without the Worker, gives a free try-out: there's nothing to take payment, so the last screen offers a preview and a download instead of "Get your link".

## Put it live (Cloudflare)

You need a Cloudflare account and a Stripe account. Run these from this folder.

1. **Sign in:** `npx wrangler login` (opens your browser once).
2. **Create the storage bucket, and the one-year auto-delete** (a file's clock restarts each time its card is opened, so it only goes if nobody opens or changes the card for a year):
   ```bash
   npx wrangler r2 bucket create always-yours
   npx wrangler r2 bucket lifecycle add always-yours delete-after-1-year files/ --expire-days 365 -y
   ```
3. **Make your signing key:** `npm run keys`. It prints one line. Copy it, and keep a copy somewhere safe (a password manager). **If it is lost or changed, every link already sent stops opening.**
4. **Set the secrets** (each asks you to paste the value; nothing is saved in the code):
   ```bash
   npx wrangler secret put SIGNING_KEY          # the line from step 3
   npx wrangler secret put LINK_SECRET          # a long random string: openssl rand -base64 48 (keep a copy too)
   npx wrangler secret put STRIPE_SECRET_KEY    # start with sk_test_..., later sk_live_...
   npx wrangler secret put OWNER_CODE           # optional: from  npm run keys -- --owner  (lets you send cards free)
   npx wrangler secret put BANK_KEY             # locks affiliates' bank details: openssl rand -base64 32 (keep a copy; without it saved details can't be read)
   ```
5. **Create the database** (affiliates, sales, payouts and contact messages; nothing about cards):
   ```bash
   npx wrangler d1 create always-yours
   ```
   It prints a `database_id`. Paste it into `wrangler.toml` in place of `00000000-0000-0000-0000-000000000000`, then create the tables:
   ```bash
   npx wrangler d1 migrations apply always-yours --remote
   ```
6. **Deploy:** `npm run deploy`. It prints your address, like `https://always-yours.<you>.workers.dev`.
7. **Your own domain:** in the Cloudflare dashboard, open **Workers & Pages → always-yours → Settings → Domains & Routes → Add → Custom domain**, and enter it. If the domain is on Cloudflare, that's all.
8. **Stripe webhook** (so affiliate sales are always counted, even if a buyer closes the page straight after paying): in Stripe, **Developers → Webhooks → Add endpoint**, URL `https://yourdomain/api/stripe/webhook`, events `checkout.session.completed` and `checkout.session.async_payment_succeeded`. Copy its signing secret (`whsec_…`) and run `npx wrangler secret put STRIPE_WEBHOOK_SECRET`. Do this again for live mode when you go live.
9. **Test** with Stripe's test card `4242 4242 4242 4242`, on a real iPhone and Android: the link and its preview in WhatsApp, the save icon (Add to Home Screen, and Download on Android), opening it from the Home Screen in flight mode, a special place, and your own music.
10. **Go live:** `npx wrangler secret put STRIPE_SECRET_KEY` again with your live key (`sk_live_…`), and the live webhook's `STRIPE_WEBHOOK_SECRET`. It takes effect straight away. Make one real purchase, then refund it in Stripe.

**Changing the signing key later** (for example if it may have leaked): `npm run keys -- --public '<old SIGNING_KEY line>'` prints its public half; set that, inside `[ ]`, as the `PREVIOUS_PUBLIC_KEYS` secret, then set a new `SIGNING_KEY`. Old links keep opening.

**Add a rate limit:** in the Cloudflare dashboard, **Security → WAF → Rate limiting rules**, add one for URI path starting with `/api/` (for example 30 requests per minute per IP). The free plan includes one rule.

**Keep request logs off.** Cloudflare's Workers logs are off unless you switch them on. They wouldn't show the card anyway (it's after the `#`), but there's no need for them.

**Deploy on every push instead:** in the dashboard, **Workers & Pages → Create → Import a repository**, pick this repo, and set the deploy command to `npx wrangler deploy`. The secrets you set above stay in place.

**Plans:** D1's free allowance (5 GB, 5 million reads a day) is far more than affiliates and messages need. The free Workers plan allows 100,000 requests a day, which suits a launch. Move to the **Workers Paid plan ($5 a month)** once you're selling, for headroom. R2 includes 10 GB of storage a month free, with no charge for serving it; with the 90-day delete, storage stays tiny.

**Change the price in two places:** in `wrangler.toml` (`QUARTER_PENCE` and `WEEK_PENCE`), and the label shown before prices load, in `public/index.html`:

```html
<script id="nl-config">window.NL_SHOP = { price: '£21.99', api: '/api', ar: '/mindar.js', pixel: '' };</script>
```

## How long a card lasts

About has a **How long it lasts** topic. In short: no subscription; a downloaded copy works for as long as the file is kept (it needs nothing from the site); a Home Screen copy stays until it is removed, the phone is reset or the browser data is cleared; the link opens while the site runs, and a photo or own music sent only by link is kept for a year after the card was last opened or changed. A sender can save a backup file (on the share page) and restore it on any phone from the pricing page, so a lost phone does not lose the ability to change a card. Say "theirs to keep" rather than "forever" in adverts.

**Link previews:** a card's link names its shade (`?t=wine`), so in WhatsApp, Telegram, iMessage or email it previews as that shade with one star in the middle (`public/star-<shade>.png`). Nothing else about the card is in the link's visible part.

## Invitations

Alongside cards, the maker has **Invitation**: Birthday, Christening, Date, Dinner, Funeral, Interview, Party, Save the date, Wedding or anything else. Each has its own emblem, which stays at the top of the invitation, and each with its own ready-made reminders (all editable, and none is fine).

- **What guests see:** "You are invited to", the event, its day and place, then **Open in Maps** (Google Maps, Apple Maps, Waze, or the host's own pin) and **Add to calendar** (Apple, Google, Outlook; with a reminder the day before).
- **Reminders:** each one is a star in a fixed spot, so the same detail is always in the same place. They never drift, and can be touched again and again.
- **Sign-off:** three to choose from, or the host's own words.
- **Music:** Canon in D for every invitation; weddings and birthdays can have the duff instead.
- **One link for every guest.** Like a card, the whole invitation lives after the `#` in the link, so the server never sees the event, the address or the reminders. An invitation's link is `/k/invite#…`.
- **Photo:** an invitation can carry one small photo, shown softly edged under the name of the event. It is stored locked, like a card's final photo.
- **RSVP:** every invitation has an RSVP button. In **Guests** (on the "Ready to send" screen) the host can add each guest's name and copy a link just for them, so the reply carries that name; anyone using the shared link types their name. **See replies** shows who is coming, who is not, and who has not replied. **Copy replies link** gives the host a private link that shows the replies on any phone.
- **RSVP privacy:** a reply is locked in the guest's browser with a key made from the invitation itself, so the database (`rsvps`) holds only locked text. Replying needs the invitation's real signature; reading the list needs the host's key.

**After updating:** run `npx wrangler d1 migrations apply always-yours --remote` (adds `0004_rsvps.sql`).

**Piano:** every tune is played on a recorded Steinway grand piano (`public/piano.js`: eighteen notes from the Splendid Grand Piano by AKAI, released into the public domain, as prepared by sfzinstruments; details in `public/piano.LICENSE.txt`, credited in About as a courtesy). The piano has its own path: the instrument untouched, plus a concert-hall reverb built in the page (a short pause, early reflections, then a 2.5-second tail that darkens as it fades). The file (about 1.3 MB) is fetched once sound starts; only if it cannot be had does a drawn piano stand in.

**Duff:** every duff tune (Eid, and the duff choice on invitations) is played on recorded strokes of a real frame drum (`public/duff.js`, seven strokes from the Versilian Community Sample Library, public domain CC0, credited in About and in `public/duff.LICENSE.txt`). It loads only when a duff tune plays, and is carried inside any kept file that needs it.

**Gifts:** "Choose to add a gift" is its own step for cards and invitations, and Gift is also a kind of card. On a card the sender pastes a gift-card or bank gift link, and or a code; the one who opens the card finds it under the closing words, and the ending waits while it is open. On invitations: a host may add their own payment link and or bank details, under a label of their choosing. A guest who has replied is shown it: the link opens the host's own payment page in the guest's browser, the details can be copied, and the guest may tick "I have sent a gift", which shows in the replies table and its download. No money passes through this site and nothing about a payment comes back to it; only a plain https link is accepted, and it travels inside the signed invitation so it cannot be swapped. Whether a host may ask for money this way, and any tax on what they receive, is for the host and the law where they live.

## The shipped page is scrambled

`source/index.html` is the readable page and is never served. `npm run build` writes `public/index.html` from it with the script squeezed, its names replaced by single letters, and every comment removed. Edit `source/index.html`, then run `npm run build` before `npm run deploy`. This makes the page far harder to read or copy; it cannot make it impossible, because a browser must be given the code to run it. What is truly private (keys, payments, affiliates, replies) lives on the server and is never sent to anyone.

## Owner mode: sending cards free

As the owner, you can make cards without paying. Run `npm run keys -- --owner`, set what it prints as the `OWNER_CODE` secret, then open your site and tap the © by "Always Yours," five times quickly (there is no address that opens it) and enter the code. That device now shows **Get your link (owner, free)**. Tap the © five times again to turn it off. The code is checked by the server every time, so changing the secret switches owner mode off everywhere. It must be at least 24 characters, or owner mode stays off.

## Affiliates (50% revenue share)

**About → Affiliates**, at the top: anyone can type a name and get a link like `https://yoursite.com/?r=sam-x7k2`. Their dashboard (same place, on that device; they can save its private address to open it elsewhere) shows visits, sales, what they've earned, what's been paid and what they're owed.

- **What they earn:** `AFFILIATE_SHARE` (0.5 in `wrangler.toml`) × what the customer actually paid, after any discount, before Stripe's fee. At 0.5, a £21.99 quarterly plan earns them £11.00 (rounded), on the first payment only.
- **How a sale is counted:** the code travels with the checkout in Stripe's metadata, and is recorded once per Stripe payment (by the webhook, and by the page as a backup). The amount owed is stored with each sale, so changing the share later doesn't change past sales.
- **The referral is remembered** for that visit; with the visitor's Accept on the cookie bar, for 30 days on that device. It never goes into a card, a link or a download, so what the recipient gets is unchanged.
- **You pay them yourself:** tap the © twice (owner mode on). Each affiliate shows what they're owed. Pay them (bank transfer, PayPal), then tap **Mark paid** twice; it records the amount and date. Refunds: if you refund a sale in Stripe, subtract it from the next payout (the dashboard doesn't take it off on its own).
- **Accounts:** affiliates log in with an email and password (12+ characters), and stay logged in on that device. In your owner dashboard each affiliate has **Open dashboard** (see it, or update their bank details for them) and **Copy log-in link** (send it if they forget their password; it logs them straight in, then they can set a new one under **Change password**). Passwords are stored as PBKDF2 hashes; five wrong tries lock the account for 15 minutes. Run `npx wrangler d1 migrations apply always-yours --remote` once after updating.
- **Bank details:** each affiliate adds a UK name, sort code and account number in their dashboard. They are encrypted (AES-GCM, `BANK_KEY`) and shown back to them only in part.
- **Payments report:** in your owner dashboard, **Download payments report** gives a CSV of everyone you owe: name, email, account name, sort code, account number, amount and a payment reference. Pay them, then press **Mark paid** on each so they drop off the next report.
- **Good rules to publish:** no self-referrals, no paid ads on your brand name, pay out once a month above a small minimum (for example £20). For UK tax, affiliates are responsible for declaring their own income; keep the payout records.

## Contact & suggestions

**Call and WhatsApp buttons:** put your number, in international form, in the page's settings line: `window.NL_SHOP = { …, whatsapp: '447700900123' }`. **Call us free** opens a FaceTime audio call on iPhone, iPad and Mac (so that number needs FaceTime on your iPhone), and WhatsApp everywhere else (they tap the phone icon there). **WhatsApp us** opens a chat with "Hi Always Yours," ready to type. With no number set, the buttons are hidden.

**About → Contact & suggestions** sends a message (with an optional email for a reply) to your database. Read and delete them in the owner dashboard. A hidden field catches simple spam bots; add the rate-limit rule below for the rest.

## When it opens: a time

On the last step, **Pick a time** offers Once, Daily, Weekly or Yearly, with the phone's own date and time pickers, and one sentence that says exactly what will happen ("Opens every Thursday at 18:00, their time, at the special place.").
- **Their time:** the time has no time zone. 07:00 on 25 December means 07:00 wherever the card is opened.
- **Repeats** (daily, weekly, yearly) open for a window you choose: **15 min, 1 hour, 3 hours or till midnight**. A window can run past midnight. The cover shows "Open until 21:00 · 42 min left" while it's open.
- **Before the time,** the cover shows a dim star, "Opens tomorrow at 07:00", a countdown, and **Remind me**, which adds a calendar reminder on their phone. The reminder doesn't contain names or words.
- **At the time,** the star sparkles (and an Android phone gives a little buzz), and a tap opens the card. A card with no time opens by itself, as before.
- **The time lock is a gentle one:** it's checked on the phone, so someone technical with the link could read the words early. For a gift, that's the right trade-off: it needs no server and works offline.

## Privacy

**How strong the locks are:** a time, a place or a password decides when the card *opens*; it is a gentle ceremony, not a safe. The words and lights travel inside the link, so someone technical who has the link could read them early. Photos, music and voices are properly encrypted, with the key inside the link. Treat the link itself as the secret.

**Affiliate links you make:** an **Open dashboard** or **Copy log-in link** link works for 7 days. A new password signs out every other device. The owner dashboard and payments report show when each affiliate's bank details last changed; check a recent change with them before paying.

**After updating:** run `npx wrangler d1 migrations apply always-yours --remote` (adds `0003_session_kinds.sql`).

What you, the site's owner, can and can't see:

| | Can you see it? |
|---|---|
| When it opens (a time) | **No.** After the `#`, with the rest of the card. |
| Names, kind words, greeting, final words | **No.** They're after the `#` in the link, which never reaches any server. Not even in logs. |
| The special place's location and clue | **No.** Also after the `#`. Short map links are never sent to the server; a kept card never contacts the server again, so reopening it at the spot reveals nothing; request logs are switched off in `wrangler.toml`. |
| Photos of the special place, the final photo, uploaded music, recorded voices | **No.** Locked (AES-256-GCM) in the buyer's browser with a key that exists only in the link. Your storage holds locked bytes, deleted 90 days after the last upload. |
| Where the recipient is, what their camera sees | **No.** Checked on their phone; never sent. |
| The buyer's payment | **In Stripe:** email, name, billing country, card brand and last 4 digits, amount. The item is just "Christmas card"; no names. |
| Affiliates and messages | **Yes, only these:** an affiliate's name and email, a slow salted hash of their password (never the password), their bank details (locked with `BANK_KEY`, readable only in your payments report), their visit and sale counts and amounts; messages people send you through Contact. Stored in your D1 database. Nothing about any card. |
| Visits | Cloudflare's basic traffic counts. Meta ad results only for shop visitors who tapped Accept, never on cards. |

After 90 days, a card that was opened and kept (Home Screen or downloaded) keeps its photos, music and voices on that phone. A link that was never opened still opens, with its words, lights and location, but without the photo or its own music: it opens without the camera and plays the occasion's tune instead.

Your privacy page should say this in plain words: payments by Stripe, the locked photos, music and voices and their 90-day deletion, the Meta Pixel and the 30-day referral memory with consent, what affiliates and contact messages store, and that buyers may only upload music they have the right to share.

## Meta Pixel (Facebook and Instagram ads)

Add your Pixel ID (from Meta Events Manager → Data sources → your Pixel) in `public/index.html`:

```html
<script id="nl-config">window.NL_SHOP = { price: '£21.99', api: '/api', ar: '/mindar.js', pixel: '123456789012345' };</script>
```

Then deploy. With no ID it stays off. What it does:

- **Asks first.** A small bar says "We use cookies to see which of our ads work." with **No thanks** and **Accept**. Nothing from Meta loads until Accept, as UK and EU law requires for advertising cookies. The choice is remembered.
- **PageView** when someone opens the shop, **InitiateCheckout** when they press "Get your link / Download", and **Purchase** (value 20, currency GBP) when they come back from a real Stripe payment. The Purchase carries the Stripe payment id as its event id, so it can't be counted twice.
- **Never on cards.** It doesn't run on the `/k/` pages people are sent, nor in downloaded files, nor in the Claude preview. The person receiving a card is never tracked.
- **Your privacy page** should mention the Meta Pixel and how to change the choice (clearing the site's data shows the bar again).
- **Later, if ad blockers hide sales:** Meta's Conversions API can send the Purchase from the Worker as well, using the same event id so Meta counts it once.

## Using a different payment provider

Everything about payment is in `src/payments.js`:

- `createCheckout(env, { fingerprint, title, origin })` returns `{ url }`, the payment page. After paying, the buyer must come back to `origin + '/?paid=<payment id>'`.
- `isPaid(env, { sessionId, fingerprint })` returns `true` only when that payment went through **for that card**. Store the `fingerprint` with the payment when you create it, and compare it here, so one payment can't be reused for a different card.

Nothing else needs to change.

## A voice on a star

In **Kind words**, the microphone next to any line records the sender saying it (up to 15 seconds), turned into a small MP3 on their phone. It is locked and stored like the music (`files/<id>/voices`), and carried inside a downloaded card. When that star opens, the voice plays and the music dips to about a seventh of its volume so every word is clear, then comes back up. If the microphone is not allowed (or the browser cannot record), they can choose a recording instead. The site allows the microphone for itself only (`Permissions-Policy: microphone=(self)`).

## Music: the tune, or your own

Each occasion plays its own soft tune, made in the page itself. In step 7 the maker can choose **Your own** instead: a song, voice note or the sound from a video. It plays on a loop for as long as the card is open. It can be picked, or dropped onto the screen on a computer. Phones disagree about which sound files they can play (Opus, Ogg and WebM fail on older iPhones), so the maker's own device reads the file and turns it into an MP3 (128 kbps, using LAME), the one format every phone and browser plays. The MP3 is never more than 6 MB: full quality (128 kbps) for about 6 minutes, a little lighter for longer pieces, up to 12 minutes. An MP3 already under 6 MB is kept as it is. The card doesn't wait for the music: it opens with the occasion's tune, and the maker's own music takes over the moment it arrives (saving the card waits for it). Files it reads: AAC, AIFF (iPhone, iPad and Mac), FLAC, M4A, MOV, MP3, MP4, OGG, Opus, WAV, WebM. If the maker's device can't read a file, it says so straight away. A 5-minute recording takes about 20 seconds to prepare on a computer, longer on a phone, with a progress figure.

- **On the card** it loops in place of the tune, gently evened out in volume. The lights flare on each strong moment in it (a beat, a word, a note), found once as it loads, just as they flare on the tune's notes.
- **Where it lives:** in the maker's browser until they pay; then it's locked with the link's key and goes up to R2 (deleted after 90 days). A card kept on a Home Screen stores it for offline; a downloaded file carries it inside.
- **Changing it later:** **Change the music** on Ready to send; the same link plays the new one.
- **Rights:** buyers must only upload music they have the right to share (their own recordings, voice notes, licensed tracks). Say so in your terms, and remove anything you're asked to. Popular commercial songs are the main legal risk here.
- **Starting by itself:** browsers don't let any page start sound before the person touches the screen, so the music joins on the first touch. The exception: Chrome on Android plays straight away for a card kept on the Home Screen.

## Getting close: location, then the exact spot

If the maker sets where the place is, the card uses the phone's location while it is open:

- **Far away** (over about 400 m), only the greeting and name show, with the distance ("About 1.2 km away").
- **Getting close**, the lights fade in one by one, and the closer they get, the more there are. They can't be touched yet.
- **At the place** (within about 5 m: 5 m plus up to 3 m for the phone's own uncertainty; a reading rougher than 10 m waits for a better one, and it must be in range twice in a row. The sender's spot is taken from the sharpest reading over up to 15 seconds and stored to about 10 cm. Phones manage 3 to 5 m at best outdoors, so this is as exact as a phone allows; indoors or between tall buildings it may take a moment longer), all the lights are there. With a photo of the spot, the camera turns on and the card says "Find the special spot."; seeing it opens the lights. With no photo, the lights simply open.

Phone location is accurate to the house, not to a room, which is why the exact spot is found by the camera. Location only works while the card is open on screen. The maker can tap **Pick location → Where I am now** at the place, or paste a map link or coordinates (Google Maps, Apple Maps, OpenStreetMap). Coordinates are kept to about a metre, inside the link: anyone with the link can see them, and your server never does. A short share link (maps.app.goo.gl) hides the spot, so the maker is asked to open it and paste the full address: it is never sent to your server to be read. The location can't be changed after paying (it's part of the signed card); the photo and music can. In the maker's preview, **Pretend I am there** acts out the walk up.

## Keeping it on the phone

The card has a **save icon** at the top. On Android it offers **Add to Home Screen** (Chrome's own install prompt, or instructions) and **Download the file**. On iPhone it shows "Tap Share, then Add to Home Screen" (iPhones can't run a downloaded file). On computers, **Download the file**, plus install where the browser supports it.

On the Home Screen it opens from its own gold-star icon, full screen. The first time the card opens, it's kept on the phone: the card itself (in the phone's own storage, never sent anywhere), the page, the camera finder and the unlocked photos and music. From then on it works with **no internet**, even if your site is gone. iPhones can clear a Home Screen app's storage if the phone runs very low on space, so the downloaded file is the most durable copy on Android and computers.

## The special place (camera unlock)

The maker can add a photo, or a short video, of something at a place that matters. Every card opens by itself: a moment on who it's for, then straight into the lights (browsers keep the music silent until the first touch, so it joins in then). Without a place, that's it: the card plays as soon as it's opened. With a place, the camera turns on each time the card is opened, with one small line explaining that the lights only appear when the camera can see the special place, plus the optional clue. If the camera is refused or can't start, a **Try again** button appears. The lights only appear when the camera recognises the picture; then they bloom out from the middle of the screen and the card carries on as normal.

- **How it recognises it:** it matches the pattern of detail in the picture itself (MindAR image tracking, all done on the phone). Lighting, time of day, a slight angle and the years passing don't matter, as long as the thing itself is the same. It works best on flat, detailed things that stay put: a painting, a framed photo, a poster, a shop sign, a tiled wall. Plain walls, sky and faces don't work. The maker gets a warning if their picture looks too plain.
- **Photo or video:** a photo becomes one picture to look for. A video becomes three, taken from its start, middle and end, so any of those views will unlock it.
- **What is stored:** pictures are shrunk to 480 pixels and kept as small JPEGs (about 30 to 60 KB each), locked before upload. The camera finder prepares them on the receiver's phone, which takes a few seconds. Nothing from the camera leaves the phone.
- **Changing it later:** the buyer's browser keeps a private edit key for their card. From **Ready to send**, they can upload a new photo or video, and the same link uses the new one, as long as the recipient hasn't opened it yet. Once opened, a card is kept on their phone and never asks the server again (so reopening it at the special place reveals nothing). Anyone else trying to change it is refused. A file saved earlier keeps the old picture; download it again for the new one.
- **The offline file:** it carries the pictures and the camera finder inside it (about 1.4 MB in all), so it unlocks with no internet. Chrome on Android and computers allows the camera from a saved file. iPhones can't run the file at all, so the link is the way there.
- **No camera or permission refused:** the card explains what to do and offers **Try again**. Only the maker's own preview has **Skip the camera**; the person receiving it can't skip.
- **Rebuilding `public/mindar.js`:** `npm i mind-ar@1.2.5 --ignore-scripts esbuild`, then `npx esbuild node_modules/mind-ar/dist/mindar-image.prod.js --bundle --format=iife --minify --external:buffer --external:fs --external:util --external:crypto --external:path --outfile=public/mindar.js`.

## Adding another occasion

Add it in two places: `OCC` (its name, greeting and emblem) and `SONGS` (its tune) in `public/index.html`, and `OCCASIONS` in `src/card.js` (its preview title). Then add a `public/preview-<occasion>.png` picture, 1200 by 630 pixels.

## Good to know

- **Editing after paying:** changing a card after paying makes it a different card, so it needs a new payment. The share screen keeps the paid link for the card as it was.
- **Link length:** links carry the card inside them, so they're about one to three thousand characters long. Messaging apps handle this fine, and the preview shows the title, not the address. A link cut short when copied won't open, and says so.
- **The offline file on iPhone:** on Android and on computers it opens in the browser with everything working. On iPhone, the Files app can show a still preview without the animation or sound; opening the link is the reliable way there.
- **Refunds and receipts:** these come from your Stripe dashboard.
- **Camera and location** only work on `https://` pages (and `localhost`), which Cloudflare gives you.

## Credits

- **Camera finder:** MindAR by HiuKim Yuen, MIT licence (`public/mindar.LICENSE.txt`).
- **Fonts:** Cormorant Garamond and Mulish, both under the SIL Open Font License, built into the page so nothing is fetched.
- **Music:** Jingle Bells (1857), Happy Birthday to You (from "Good Morning to All", 1893), Oh Hanukkah and Twinkle, Twinkle, Little Star (for Something else) are public domain. Oh Hanukkah is a traditional Yiddish folk tune. All four are played by code in the browser, so there are no audio files.

## Reply reminders for invitations

A host chooses how often guests may be reminded to reply (daily, every 3 hours, hourly, or never). A guest who is not ready to reply taps "Remind me later" and their phone asks permission; from then on the site sends that phone a reminder at the host's pace. Reminders end when the guest replies, when the event has passed, or after 72 reminders.

To switch it on:

1. `node scripts/vapid.mjs` prints two values. Save them with `npx wrangler secret put VAPID_PUBLIC` and `npx wrangler secret put VAPID_PRIVATE`.
2. `npx wrangler d1 migrations apply always-yours --remote` (adds the `push_subs` table, migration 0005).
3. Deploy. The timer in `wrangler.toml` (`[triggers]`) runs every 15 minutes.

Worth knowing:

- Only guests who ask are reminded. A phone cannot be sent notifications without its owner's permission.
- On iPhone, a website can only notify once it has been added to the Home Screen, so the button appears there only for guests who have done that. Android and desktop browsers show it straight away.
- The server stores the phone's push address and nothing about the invitation. What the reminder says, and the link it opens, are kept on the guest's phone.
- Until the two secrets are set, "Remind me later" tells the guest reminders are not switched on yet; everything else works.

## Being found: search engines and AI assistants

The site ships with pages made to be read by search engines and by AI assistants that answer questions:

- An occasion page for every keepsake and every invitation, in all 12 languages (`/keepsake/eid/`, `/ur/keepsake/eid/`, `/invitation/wedding/` …). Each opens the maker already set to that occasion and language.
- A front page per language (`/ar/`, `/ur/` …). English's front page is the maker itself.
- English guides that answer real questions first and plainly (`/guides/how-to-say-sorry/`, `/guides/eid-gift-ideas/` …).
- `sitemap.xml` (every page, with its other languages), `robots.txt`, and `llms.txt` (a plain summary for AI assistants).
- Titles, descriptions, canonical addresses, language links, sharing previews and structured data on every page.

The wording lives in `seo/` (`content.py` for English, `strings.py` for the other languages); the pages are generated from it.

After deploying, three things only you can do:

1. Add the site to Google Search Console and Bing Webmaster Tools, and submit `https://alwaysyours.io/sitemap.xml` in each. Bing also feeds ChatGPT and Copilot.
2. If the price changes, change it in the front page's structured data too (it says £21.99 a quarter and £1.99 a week).
3. Earn links: being mentioned by other sites is what moves a new site up, and no page can do that for itself.

## Replies: a reply-by date, questions, and updates from the host

The invitation maker has a **Replies** step, all optional: a day to reply by, and up to three questions (meal, dietary needs, a song) asked of a guest who says yes. Answers travel inside the locked reply, so this server cannot read them; the host sees them under each name and in the downloaded file.

From their private link the host can **Send an update** ("the venue has moved"). It is locked in the host's browser with the invitation's own key and guests see "Update from the host" at the top of the invitation when they open it. The host is offered a button to share the same words in their chat.

**After updating:** run `npx wrangler d1 migrations apply always-yours --remote` (adds `0007_notes.sql`).

## Short links with a title

Once a keepsake or invitation is made, the page asks the server for a short link such as `/merry-christmas/x7Kq2mPa#key`. The words come from the **Link title** on the last step (the occasion's greeting unless the maker writes their own), and that title is what a message preview shows. The long link's own text is stored locked with a key that lives only after the `#`, so the server cannot read the keepsake; it does see the title, the occasion and the shade. If a short link cannot be made, the long one is used as before.

**After updating:** run `npx wrangler d1 migrations apply always-yours --remote` (adds `0008_shorts.sql`).

## The first page, and what is being made

The first page never arrives with Keepsake or Invitation already chosen, on a first visit or on coming back to it; Next
waits for a choice. What is being made lasts for the visit: going back (or tapping the logo) keeps it, and a fresh load
of the page starts anew. It is brought back only on returning from the payment page, or when a keepsake has already
been sent (so it can be changed). The language chosen is always remembered.

## The plan

People can buy **one card for £2.99** (`ONCE_PENCE`, default 299) or a plan: **quarterly, £21.99 for 60 sends a quarter** (`QUARTER_PENCE`, `QUARTER_SENDS`) or **weekly, £1.99 for 5 sends a week** (`WEEK_PENCE`, `WEEK_SENDS`). The plan is chosen with two buttons (Quarterly first) above the pay button and on the pricing page. Stripe bills weekly, or every 3 months. Sends start again at the start of each week or quarter. There is no free option. Plans bought before this change (monthly, 240 sends a year) carry on as they were.

**Cancelling is always free, in a tap, from the pricing page (Cancel plan).** The sender picks one of two ways:
- **Stop at the end of what is paid.** The plan runs to the end of the week or quarter, then stops. Until then, "Keep my plan" undoes it.
- **Stop today.** The days not yet used are paid back to the card as a Stripe refund; today counts as used.

There is no fee and no question asked. A confirmation email is sent if Resend is set up. This meets the UK rules for subscriptions that start in January 2027: easy online cancellation and confirmation of it. Stripe's own page ("Manage your plan") still works for changing the card.

This needs migration `0015_plan_term.sql`: run `npx wrangler d1 migrations apply always-yours --remote` before deploying. Load the new Stripe prices with `npm run stripe:csv` then `npm run stripe:prices`.

A card sent on a plan from a person's day in **My people** is kept on that phone, so next year the same card can be updated (new words in the stars) from the same row, and the same link shows them.

- **No accounts.** The plan is a random id made on the sender's phone; after the first payment the server hands that
  phone a key. Whoever holds both may send on the plan (`plans` table: Stripe subscription, status, sends this year).
  "Use it on another phone" on the pricing page copies a link that carries the plan across.
- **Paying.** Stripe Checkout in subscription mode, monthly. Affiliates earn their share of the first payment only.
- **Sends.** Each new keepsake or invitation is one send. The count starts again each year from the day the plan began.
- **Changing after sending.** Every keepsake sent on a plan can be changed: "Change it" on the share step reopens
  the maker, "Update" signs the new version (`/api/update`), replaces the locked files, and puts the new version
  behind the same short link (`/api/short/update`). The link the recipient was sent never changes.
- **Staying up to date.** Opening the link always gives the newest. A copy already kept (in the browser or on the
  Home Screen) asks `/api/short/ver` each time it opens with a connection and becomes the newest by itself; it also
  refreshes the stored page, so it runs the newest site. Recipients are asked at the ending to keep it on their
  Home Screen.
- **Cancelling.** "Manage your plan" opens Stripe's customer portal (switch it on in Stripe: Settings, Billing,
  Customer portal). When a plan ends, everything sent still opens for everyone, frozen as it was; nothing new can be
  sent or changed.
- The server still cannot read any of it: versions are stored locked with a key that is only in the link.

Set-up: run migrations `0009_subs.sql` and `0010_plans.sql`, and add `customer.subscription.updated` and
`customer.subscription.deleted` to the Stripe webhook's events. Test with `node tests/sub.mjs`.

## A keepsake that grows

- **Stars to come.** On the words step a sender can choose a rhythm (one a day, a month, a year) or give any star its
  own day. Each star's day travels inside the keepsake (`sd`), and a star stays out of sight on the recipient's phone
  until its day: no server is involved, so it arrives with no signal and even if the plan has ended. Days are fixed
  when the keepsake is sent, so later changes never move a star that has arrived.
- **The day comes round.** A Birthday or Anniversary keepsake can say which day it is (`yd`) and the number it marks
  (`yn`). Each year the greeting counts by itself ("Happy 31st Birthday"; in English only, other languages keep the
  plain greeting), and "One each year" places a star on each coming day.
- **What the recipient sees.** Stars read before are dimmer, so a new one stands out; the cover says "1 new star", or
  "More stars are on their way." Nothing says what or when.
- **Being told.** At the ending a recipient can ask to be told ("Keep it close?"). Their phone leaves its push address
  and the moments (9am on their own clock) beside the short link (`star_subs`); each push is empty and the notice is
  worded on the phone. They are also told when the sender taps "Update". On an iPhone this needs the keepsake on the
  Home Screen first.
- **Reminding the sender.** "Remind me a week before the day" on the share step does the same for the sender's phone.

Set-up: run migration `0011_star_subs.sql`. Uses the same `VAPID_PUBLIC` / `VAPID_PRIVATE` and timer as reply reminders.
Test with `node tests/stars.mjs` and `node tests/starsub.mjs`.

Business prices shown on the pricing page (one Business plan at £99.99 a month for 2,000 sends a month, and Custom, by phone;
two months free when paid yearly, Enterprise by arrangement) are quoted and agreed by message; they are not charged
by the site.


**If you set the old 90-day rule already:** remove it and add the one-year rule, or photos and music on cards nobody opens for three months will go: `npx wrangler r2 bucket lifecycle remove always-yours --name delete-after-90-days` then the `lifecycle add` line in step 2.

## More languages

Eleven languages are built into the page. Twelve more (German, Hebrew, Italian, Japanese, Korean, Dutch, Persian, Polish, Swahili, Tamil, Thai, Vietnamese) are small files in `public/lang/` (`de.json` …), fetched only when someone chooses that language, so the page stays light. Hebrew and Persian open right to left. Polish, Turkish and Vietnamese also fetch `lang/fonts.css` and only the font pieces they need.

These twelve have not yet been read by a native speaker. Have each checked before you promote it.

Add a language (the `.txt` sources and checker are kept with my build tools, not in this package; ask me, or edit the `.json` directly, which is `{"r": {english: translation}, "w": [20 kind words]}`): write one `.txt` (one line per phrase, plus 20 kind words), add its code to `LAZY` and its native name to `LNAMES` in the page, run the build (it checks every phrase is present and every `{placeholder}` and tag matches), and deploy. The tests in `tests/lang.mjs` check loading, direction and the English fallback. Reports stay unified: language is only how the page looks.

## Restore & resend

A sent card is changed from any phone with its backup file. "Restore & resend" is under About and at the bottom of the keepsake and invitation steps; it opens a full how-it-works page with the file chooser. "Edit and resend" is a row in the plan table. The file holds the words, settings, music, voice and edit key, never leaves the phone, and the link alone cannot bring a card back. Tests: `tests/resend.mjs`.

## Your year in stars

A "Year" tab in My people (the sent and received lists already kept on the phone) shows cards sent, people remembered, cards received, the most sent occasion and the busiest month for the year (in January, the year just gone). "Save as picture" draws a 1080 by 1350 image in the browser, one star for each card sent, with no names, and shares or downloads it. Nothing is sent to the server. All nine new strings are in all 23 languages. Tests: `tests/year.mjs`.

## Prices for every country

Anyone, anywhere, sees a price. The site reads the visitor's country from Cloudflare (nothing is asked or kept), and `src/region.js` turns the British price (`QUARTER_PENCE`, `WEEK_PENCE`, `ONCE_PENCE`) into a price in that country's own currency, scaled to what people there can reasonably pay (five bands, from the full UK price down to under a third). Every country and territory (all 250 in ISO 3166) is listed; a code not in the list would pay in US dollars at a middle band, and a visitor whose country is unknown sees the British price. Prices look natural (4.99, 499, ¥849), and the same amount is charged at Stripe, which supports all the listed currencies. Yen, won, dong and other whole-unit currencies are handled. Payments are turned back into pounds for the owner's totals and affiliate commissions, so those stay in one currency.

- The rates are approximate pounds-to-currency rates in `src/region.js`. Look at them every few months, or set `FX_JSON` in your `wrangler.toml`, for example `FX_JSON = '{"USD":1.31,"EUR":1.18}'`.
- To charge one price everywhere, set `REGIONAL = "0"`.
- The static pages for search engines still show the British price.
- Tests: `tests/region.mjs` (every country and price) and `tests/regionapi.mjs` (the price list and the pricing page in Japan, the US and India). Trying it on your own computer: send an `x-country` header (test mode only).

## Prices in a spreadsheet for Stripe

`stripe/Always-Yours-Stripe-prices.xlsx` holds the plans, one row for every price to create in Stripe (see the sheet), and what each country sees. The same rows are in `stripe/stripe-prices.csv`. `npm run stripe:prices -- --dry` checks the file; with `STRIPE_SECRET_KEY` set (try `sk_test_...` first) `npm run stripe:prices` creates the products and prices, and running it again changes nothing. The site does not need them to take payments, because it sends each amount to Stripe as someone pays; they are there so Stripe's dashboard and reports match. `tests/region.mjs` checks the file holds exactly what the site charges.

For business there is one plan, 2,000 sends a month for £99.99 (or £999.90 a year), and Custom, which has no price: the customer calls you. To change the business price, change `BIZ_RATES` in the page and the two business rows in the spreadsheet.

## Company line

The company line ("Always Yours is a trading name of Amanstead Ltd, registered in England and Wales (Company No. 16952718)") sits under the Next button on the first page, as plain text, in every language.

## Privacy notice, complaints and security contact

`public/privacy/index.html` is the full privacy notice, with a complaints route (the UK now requires one). It is linked from About, Privacy. `public/.well-known/security.txt` gives a security contact; its `Expires` date (13 December 2027) needs renewing each year. Pastel shades draw their stars in a deeper shade of the card's own colour. Have a solicitor read the notice before relying on it.

## Getting a plan back (email link)

There are no accounts. A plan is found again by the **email on its Stripe payment**.

- **Asking:** on the pricing page, **Restore my plan** takes the email. The reply is always the same ("if that email has a plan, a link is on its way"), so nobody can learn who has one. Three links an hour per plan; the flood limiter also covers `/api/plan/signin`.
- **The link:** 256 random bits, stored only as a fingerprint (HMAC), good **once**, for **15 minutes**, and only in the **browser that asked** (a fingerprint of a random value kept in that browser). Opening it shows a **Continue** button, so mail apps that open links ahead of time cannot use it up. Another browser is refused without using the link up.
- **What is kept:** a fingerprint of the email on the plan (never the address), and the link fingerprints (deleted a day after they run out). Plans bought before this are found through Stripe (customer email, then subscription) and remembered.
- **Sending:** `src/mail.js`. With a Cloudflare Email Sending binding named `EMAIL` the Worker sends with no key; otherwise `RESEND_API_KEY`. If Cloudflare's send fails and Resend is set, Resend is used. `MAIL_FROM` is the sender (default `Always Yours <hello@alwaysyours.io>`); the sending domain needs the DNS records Cloudflare (or Resend) asks for. Cloudflare's sending needs the Workers Paid plan and was in beta when this was written.
- **Setup:** apply migration 0014 (`npx wrangler d1 migrations apply always-yours --remote`), add the `[[send_email]]` binding (see the commented block in `wrangler.toml`), set `MAIL_FROM`, deploy.
- **Tests:** `node --no-warnings tests/signin.mjs` (real SQLite) and `node tests/restore.mjs` (the real Worker and a browser).

Keeping the phone's own copy safe: the page asks the browser to protect its storage (`navigator.storage.persist()`), and **Save a backup** on a kept keepsake downloads a file the sender keeps. That file is **not encrypted**: whoever holds it can change that keepsake.

## Fault tests

`tests/chaos.mjs` hammers the server (ten sends at once on a plan with two left, the same card five times at once, rubbish bodies on every route, oversized files). `tests/faults.mjs` breaks the phone side (storage off, no network, a double tap on pay, a paid card whose link failed, bad photo and music files, every language). Both run in `npm run test:e2e`.

## Prices around the world

Every price is made on the server from the visitor's country (`src/region.js`): the UK price (£2.99 a card, £1.99 a week, £21.99 a quarter) times an exchange rate times a band (1 = full price, 0.85, 0.65, 0.45, 0.3 for the lowest-income countries, 0.92 for the United States so the plan is $9.99), then rounded to a price that reads naturally (x.49 or x.99, never more than 7% under the exact figure). Exchange rates were refreshed on 13 Dec 2026; look at them every few months, or set `FX_JSON` in `wrangler.toml`. After any change run `npm run stripe:csv` to rebuild `stripe/stripe-prices.csv` so the spreadsheet matches what the site charges (the site charges with inline prices, so Stripe needs nothing loaded for it to work).

Stripe costs used for checking margins: 1.5% + 20p (UK cards), 2.5% + 20p (EEA), 3.15% + 20p (other countries), plus 2% when the currency is converted. After those fees every price keeps at least 72% (one card) and 86% (the plan) of what the customer pays; after fees and a 50% affiliate share the weakest one card (lowest-income countries) still keeps about 19p.

The server slows a flood from one address on the forms anyone can send (60 a minute) and on everything else (180 a minute). It is kept in memory only. For a second wall, add a rate-limiting rule in the Cloudflare dashboard (Security, WAF, Rate limiting rules) for `/api/*`, for example 100 requests per 10 seconds per IP.

## Layout guardrails

`tests/layout.mjs` (in `npm run test:e2e`) opens the first screen, the pricing, About and business pages, every step of a keepsake and every kind of invitation (as it plays) on nine screen sizes, phones both ways, a tablet and a laptop, and fails if: the page scrolls sideways; anything sticks out of the screen; any writing or button sits on another; a button cuts its writing off; or a star sits on the writing of an invitation, even when the writing grows late (a font arriving, a long name). In the page itself, `layoutInv` measures the writing as it really is and moves the stars clear (shrinking the writing a little if it must), and it does so again whenever the writing changes size, so a late font can never put a star on the words. `SIZES=390x844,360x640 node tests/layout.mjs` runs just those sizes. Fixed by it so far: the seasonal button running off the right edge at 360 and 375 pixels wide, and the brand name sitting on Back on a tablet.


## Security review (14 December 2026)

A full review against the OWASP Top 10 (2021), OWASP ASVS 4.0 level 2 and NIST SP 800-63B for passwords. What is in place:

- **Scripts:** the CSP lists the SHA-256 fingerprint of every script in the page (`src/csp-hashes.js`, written by the build; the card page adds the fingerprint of the one script it inserts). A script slipped into a page does not run (`tests/csp.mjs` tries it). **Never edit `public/index.html` by hand**: rebuild it, or its scripts will be refused. No `eval` is allowed anywhere.
- **Headers on every response:** CSP (with `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'none'`, `upgrade-insecure-requests`), HSTS for two years on every subdomain, `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy: same-site`, a tight `Permissions-Policy`. API answers are `Cache-Control: no-store`.
- **No accounts, no cookies:** every request proves itself with a secret it carries (a plan key, an edit key, a signed link), so a forged cross-site request can do nothing.
- **Secrets:** compared in constant time; the owner code must be at least 24 characters; affiliate passwords at least 12, hashed with PBKDF2-SHA256 at 100,000 rounds (the most Cloudflare Workers allow) with a salt each; five wrong tries lock for 15 minutes; dashboard and sign-in keys are stored only as hashes; bank details are locked with AES-256-GCM.
- **Links:** signed with ECDSA P-256; the words, names and place never reach the server; files are locked in the browser (AES-GCM) with a key only the link holds.
- **Payments:** Stripe's webhook signature is checked (HMAC-SHA256, five-minute window); the price is set on the server, never taken from the page.
- **Input:** every request body is capped at 64 KB and must be a JSON object; every id, code and field is checked against a strict pattern; every database query uses bound values; uploads must state their size and are capped at 8 MB.
- **Test mode** (free sends, no throttling, a chosen country) only works when `ALLOW_FREE=1` **and** no Stripe key is set, so it can never switch on in the live site by mistake.
- **Floods:** 60 a minute per address on open forms, 180 on everything else, plus the Cloudflare rate-limit rule above.
- **Dependencies:** `npm audit` shows no known vulnerabilities (the Worker itself uses none at run time).

What only you can do: turn on two-factor sign-in for Cloudflare, Stripe, GitHub, your domain registrar and email; add the Cloudflare rate-limit rule; rotate `OWNER_CODE` (it was once pasted in a chat); keep `.dev.vars` and `wrangler.toml` secrets out of git; set Cloudflare's SSL mode to Full (strict) and turn on "Always Use HTTPS"; review who has access to each account.


## Sound files

`public/piano.js` holds the recorded Steinway (about 1.3 MB). It is fetched shortly after the page opens, so it is ready when the music starts; only the real piano plays.


## Business payment links

On the pricing page, the Business price and "Custom / Contact us" are buttons. To send them to your own payment links, add `bizPay: 'https://…'` and `customPay: 'https://…'` to `window.NL_SHOP` in `public/index.html`. Without them, Business opens the B2B set-up and Contact us opens an email to you.

## Storage by customer (owner dashboard)

The owner dashboard has **Storage by customer**: how much each customer's photos, music and voices take up, and what
that costs a month and a year, with a spreadsheet download. Sizes are read from the R2 bucket itself. Customers are
shown by their Stripe id (the plan's `sub_…`, or a one-off payment's `cs_…`): search it in Stripe to see who it is.
Cards made before migration `0017_card_owner.sql` that are not on a plan show as "Before tracking began".

The cost uses two numbers you can change in `wrangler.toml` under `[vars]` if Cloudflare's price or the exchange rate
moves: `R2_USD_PER_GB` (default `0.015`) and `USD_TO_GBP` (default `0.79`).

## Flags

The small flags in `public/flags/` and the colours used on National Day cards are taken from the open flag-icons set (MIT licence, © Panayiotis Lipiridis).
