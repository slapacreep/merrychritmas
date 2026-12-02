# The Nice List

A Christmas, birthday, Hanukkah or any-occasion card made of drifting gold lights. Each light holds a kind word. The person it's for touches a light and it flares open like a burning star, while slow lo-fi music plays and every light shines on each note.

Buyers make a card in eight short steps, pay, and get two things:

- **A link to send.** It shows up in WhatsApp, iMessage and email as "Merry Christmas, Zain" (or "Happy Birthday, Zain", or whatever greeting the maker wrote, like "Happy Anniversary, Zain") with a picture, and opens straight onto the card.
- **A file to keep.** One `.html` file that works with no internet, for ever.

## What the buyer sees

1. What are we celebrating? (Christmas, Birthday, Hanukkah or Something else), and the greeting itself. It's filled in ("Merry Christmas") but can be changed to anything, up to 28 characters. For Something else, the maker writes their own, like "Happy Anniversary".
2. Who is this for?
3. And who is it from?
4. Pick a shade (nine to choose from)
5. A few kind words (choose 1 to 30, edit any of them)
6. Your final words (shown at the very end)
7. Music: the occasion's own tune, or their own song or voice note (MP3, M4A and so on, up to 4 MB)
8. A special place (optional): where it is ("Use where I am", or a pasted map link), and/or a photo or short video of the exact spot. The lights fade in as the receiver gets near, and open when their camera sees the spot.

Then **All wrapped**, with a free preview, and **Get your link / Download**. That goes to a Stripe payment page and comes back to **Ready to send**, which has:

- **Send it:** the phone's own share sheet, with the title filled in.
- **Copy link:** copies a titled hyperlink where the app supports one (email, Notes, Docs), and the plain address everywhere else.
- **Download to keep:** the offline file.
- **Change the photo or video:** swaps the special place behind the same link (or adds one).

The card file only appears after payment; the free preview doesn't have it. An **About** button, at the top of every setup screen and of the card itself, explains all this.

The person who receives the link can also download the file from the card itself.

## How it fits together

```
public/index.html      the whole app: maker, payment screens, share screen and the card itself
public/preview-*.png   the pictures that appear in link previews
api/checkout.js        POST: starts a payment for one card
api/link.js            POST: once paid, returns that card's link
api/keepsake.js        GET /k/<link>: serves the card with its title in the preview
api/place.js           POST: changes the special place behind a paid link
api/audio.js           POST/DELETE/GET: the maker's own audio for a card (only the buyer can change it)
api/manifest.js        GET /k/<link>/app.webmanifest: lets a card be kept on a Home Screen with its own name and icon
public/sw.js           keeps a kept card working with no internet
public/icon-*.png      the app icon (a gold star of light)
lib/places.js          stores special-place pictures (Vercel Blob, or a .data folder locally)
public/mindar.js       the camera finder (MindAR 1.2.5, MIT licence), loaded only for cards with a place
lib/payments.js        THE PAYWALL (Stripe). Swap these two functions for another provider.
lib/token.js           signs and checks links
lib/draft.js           tidies and checks a card before it's signed
server.js              runs it all on your own computer
```

There's no database. A card's words travel inside its own link, compressed and signed with your `LINK_SECRET`. Only your server can produce a link that opens, and it does so only after the payment for exactly that card has gone through. If anyone changes a single character of a link, it stops opening.

## Run it on your computer

You need Node 18 or newer. Run `npm install` once (one package, for Vercel Blob storage).

```bash
ALLOW_FREE=1 LINK_SECRET="$(openssl rand -base64 48)" npm start
```

Open http://localhost:3000.

**Opening `public/index.html` straight from the folder**, without the server, gives a free try-out: there's nothing to take payment, so the last screen offers a preview and a download instead of "Get your link". Links and payment only work when the server is running, on your computer or on Vercel. With `ALLOW_FREE=1` and no Stripe key, the payment step is skipped, so you can try the whole journey. `npm test` runs the self-checks.

## Put it live (Vercel)

1. Push this repository to GitHub.
2. In Vercel, choose **Add New → Project** and import the repository. Leave the framework as **Other**; `vercel.json` sets the rest.
3. Under **Settings → Environment Variables**, add the values from `.env.example`:
   - `LINK_SECRET`: a long random string (`openssl rand -base64 48`). **Never change it** once links have been sent, or they stop opening.
   - `STRIPE_SECRET_KEY`: start with your test key (`sk_test_…`), then switch to the live key (`sk_live_…`).
   - `PRICE_PENCE` and `CURRENCY` (default 2000 and gbp, which is £20), or a `STRIPE_PRICE_ID` from your Stripe dashboard.
   - **Storage for special places:** in Vercel, open **Storage → Create → Blob**, and connect it to this project. That adds `BLOB_READ_WRITE_TOKEN` for you.
4. Deploy. Pay with Stripe's test card `4242 4242 4242 4242` to check the journey, then switch to the live key.

**Change the price in two places:** on the server (`PRICE_PENCE` or `STRIPE_PRICE_ID`), and the label buyers see, in `public/index.html`:

```html
<script id="nl-config">window.NL_SHOP = { price: '£20', api: '/api', ar: '/mindar.js' };</script>
```

## Using a different payment provider

Everything about payment is in `lib/payments.js`:

- `createCheckout({ fingerprint, title, origin })` returns `{ url }`, the payment page. After paying, the buyer must come back to `origin + '/?paid=<payment id>'`.
- `isPaid({ sessionId, fingerprint })` returns `true` only when that payment went through **for that card**. Store the `fingerprint` with the payment when you create it, and compare it here, so one payment can't be reused for a different card.

Nothing else needs to change.

## Music: the tune, or your own

Each occasion plays its own soft tune, made in the page itself. In step 7 the maker can choose **Your own** instead: any song or voice note up to 4 MB (about 4 minutes of MP3). It's checked to play as soon as it's picked, and they can listen to it there.

- **On the card** it loops in place of the tune, gently evened out in volume. The lights flare on each strong moment in it (a beat, a word, a note), found once as it loads, just as they flare on the tune's notes.
- **Where it lives:** in the maker's browser until they pay; then it goes up to storage (Vercel Blob, or `.data/audio` locally) under the card's id and is served from `/api/audio`. A kept card stores it for offline; a downloaded file carries it inside.
- **Changing it later:** **Change the music** on Ready to send; the same link plays the new one.
- **Rights:** buyers must only upload music they have the right to share (their own recordings, voice notes, licensed tracks). Say so in your terms, and remove anything you're asked to. Popular commercial songs are the main legal risk here.
- **Starting by itself:** browsers don't let any page start sound before the person touches the screen, so the music joins on the first touch. The exception: Chrome on Android plays straight away for a card kept on the Home Screen.

## Getting close: location, then the exact spot

If the maker sets where the place is, the card uses the phone's location while it is open:

- **Far away** (over about 400 m), only the greeting and name show, with the distance ("About 1.2 km away").
- **Getting close**, the lights fade in one by one, and the closer they get, the more there are. They can't be touched yet.
- **At the place** (within about 35 m, allowing for a rough fix), all the lights are there. With a photo of the spot, the camera turns on and the card says "Find the special spot."; seeing it opens the lights. With no photo, the lights simply open.

Phone location is accurate to the house, not to a room, which is why the exact spot is found by the camera. Location only works while the card is open on screen. The maker can tap **Use where I am** at the place, or paste a map link or coordinates (Google Maps, Apple Maps, OpenStreetMap). Coordinates are stored to about a metre, with the card's place pictures, and anyone with the card's link can see them. In the maker's preview, **Pretend I am there** acts out the walk up.

## Keeping it on the phone

Every card link can be kept on a Home Screen. The card shows a **Keep** button: on Android it offers to install; on iPhone it shows "Share, then Add to Home Screen". It then opens from its own gold-star icon, full screen, under the recipient's name. The first time it opens, the page (and the camera finder, if the card needs it) is stored on the phone, so from then on it works with **no internet**, even if your site is gone. A changed special place shows up the next time it opens with a connection. iPhones can clear a Home Screen app's storage if the phone runs very low on space, so the downloaded file is still the most durable copy on Android and computers.

## The special place (camera unlock)

The maker can add a photo, or a short video, of something at a place that matters. Every card opens by itself: a moment on who it's for, then straight into the lights (browsers keep the music silent until the first touch, so it joins in then). Without a place, that's it: the card plays as soon as it's opened. With a place, the camera turns on each time the card is opened, with one small line explaining that the lights only appear when the camera can see the special place, plus the optional clue. If the camera is refused or can't start, a **Try again** button appears. The lights only appear when the camera recognises the picture; then they bloom out from the middle of the screen and the card carries on as normal.

- **How it recognises it:** it matches the pattern of detail in the picture itself (MindAR image tracking, all done on the phone). Lighting, time of day, a slight angle and the years passing don't matter, as long as the thing itself is the same. It works best on flat, detailed things that stay put: a painting, a framed photo, a poster, a shop sign, a tiled wall. Plain walls, sky and faces don't work. The maker gets a warning if their picture looks too plain.
- **Photo or video:** a photo becomes one picture to look for. A video becomes three, taken from its start, middle and end, so any of those views will unlock it.
- **What is stored:** pictures are shrunk to 480 pixels and kept as small JPEGs (about 30 to 60 KB each). The camera finder prepares them on the receiver's phone when they tap the button, which takes a few seconds. Nothing from the camera leaves the phone.
- **Changing it later:** the buyer's browser keeps a private key for their card. From **Ready to send**, they can upload a new photo or video, and the same link looks for the new one within a minute. Anyone else trying to change it is refused. A file saved earlier keeps the old picture; download it again for the new one.
- **The offline file:** it carries the pictures and the camera finder inside it (about 1.4 MB in all), so it unlocks with no internet. Chrome on Android and computers allows the camera from a saved file. iPhones can't run the file at all, so the link is the way there.
- **No camera or permission refused:** the card explains what to do and offers **Try again**. Only the maker's own preview has **Skip the camera**; the person receiving it can't skip.
- **Rebuilding `public/mindar.js`:** `npm i mind-ar@1.2.5 --ignore-scripts esbuild`, then `npx esbuild node_modules/mind-ar/dist/mindar-image.prod.js --bundle --format=iife --minify --external:buffer --external:fs --external:util --external:crypto --external:path --outfile=public/mindar.js`.

## Adding another occasion

Add it in two places: `OCC` (its name, greeting and emblem) and `SONGS` (its tune) in `public/index.html`, and `OCCASIONS` in `lib/draft.js`. Then add a `public/preview-<occasion>.png` picture, 1200 by 630 pixels.

## Good to know

- **Editing after paying:** changing a card after paying makes it a different card, so it needs a new payment. The share screen keeps the paid link for the card as it was.
- **Link length:** links carry the card inside them, so they're a few hundred to about two thousand characters long. Messaging apps handle this fine, and the preview shows the title, not the address.
- **The offline file on iPhone:** on Android and on computers it opens in the browser with everything working. On iPhone, the Files app can show a still preview without the animation or sound; opening the link is the reliable way there.
- **Refunds and receipts:** these come from your Stripe dashboard.
- **Camera access** only works on `https://` pages (and `localhost`), which Vercel gives you.

## Credits

- **Camera finder:** MindAR by HiuKim Yuen, MIT licence (`public/mindar.LICENSE.txt`).
- **Fonts:** Cormorant Garamond and Mulish, both under the SIL Open Font License, built into the page so nothing is fetched.
- **Music:** Jingle Bells (1857), Happy Birthday to You (from "Good Morning to All", 1893), Oh Hanukkah and Twinkle, Twinkle, Little Star (for Something else) are public domain. Oh Hanukkah is a traditional Yiddish folk tune. All four are played by code in the browser, so there are no audio files.
