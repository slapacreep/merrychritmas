# The Nice List

A Christmas, birthday or Hanukkah card made of drifting gold lights. Each light holds a kind word. The person it's for touches a light and it flares open like a burning star, while slow lo-fi music plays and every light shines on each note.

Buyers make a card in six short steps, pay, and get two things:

- **A link to send.** It shows up in WhatsApp, iMessage and email as "Merry Christmas, Zain" (or "Happy Birthday, Zain", or "Happy Hanukkah, Zain") with a picture, and opens straight onto the card.
- **A file to keep.** One `.html` file that works with no internet, for ever.

## What the buyer sees

1. What are we celebrating? (Christmas, Birthday or Hanukkah)
2. Who is this for?
3. And who is it from?
4. Pick a shade (nine to choose from)
5. A few kind words (choose 1 to 30, edit any of them)
6. Your final words (shown at the very end)

Then **All wrapped**, with a free preview, and **Get your link / Download**. That goes to a Stripe payment page and comes back to **Ready to send**, which has:

- **Send it:** the phone's own share sheet, with the title filled in.
- **Copy link:** copies a titled hyperlink where the app supports one (email, Notes, Docs), and the plain address everywhere else.
- **Download to keep:** the offline file.

The card file only appears after payment; the free preview doesn't have it. An **About** button, at the top of every setup screen and of the card itself, explains all this.

The person who receives the link can also download the file from the card itself.

## How it fits together

```
public/index.html      the whole app: maker, payment screens, share screen and the card itself
public/preview-*.png   the pictures that appear in link previews
api/checkout.js        POST: starts a payment for one card
api/link.js            POST: once paid, returns that card's link
api/keepsake.js        GET /k/<link>: serves the card with its title in the preview
lib/payments.js        THE PAYWALL (Stripe). Swap these two functions for another provider.
lib/token.js           signs and checks links
lib/draft.js           tidies and checks a card before it's signed
server.js              runs it all on your own computer
```

There's no database. A card travels inside its own link, compressed and signed with your `LINK_SECRET`. Only your server can produce a link that opens, and it does so only after the payment for exactly that card has gone through. If anyone changes a single character of a link, it stops opening.

## Run it on your computer

You need Node 18 or newer. There are no packages to install.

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
4. Deploy. Pay with Stripe's test card `4242 4242 4242 4242` to check the journey, then switch to the live key.

**Change the price in two places:** on the server (`PRICE_PENCE` or `STRIPE_PRICE_ID`), and the label buyers see, in `public/index.html`:

```html
<script id="nl-config">window.NL_SHOP = { price: '£20', api: '/api' };</script>
```

## Using a different payment provider

Everything about payment is in `lib/payments.js`:

- `createCheckout({ fingerprint, title, origin })` returns `{ url }`, the payment page. After paying, the buyer must come back to `origin + '/?paid=<payment id>'`.
- `isPaid({ sessionId, fingerprint })` returns `true` only when that payment went through **for that card**. Store the `fingerprint` with the payment when you create it, and compare it here, so one payment can't be reused for a different card.

Nothing else needs to change.

## Adding another occasion

Add it in two places: `OCC` (its name, greeting and emblem) and `SONGS` (its tune) in `public/index.html`, and `OCCASIONS` in `lib/draft.js`. Then add a `public/preview-<occasion>.png` picture, 1200 by 630 pixels.

## Good to know

- **Editing after paying:** changing a card after paying makes it a different card, so it needs a new payment. The share screen keeps the paid link for the card as it was.
- **Link length:** links carry the card inside them, so they're a few hundred to about two thousand characters long. Messaging apps handle this fine, and the preview shows the title, not the address.
- **The offline file on iPhone:** on Android and on computers it opens in the browser with everything working. On iPhone, the Files app can show a still preview without the animation or sound; opening the link is the reliable way there.
- **Refunds and receipts:** these come from your Stripe dashboard.

## Credits

- **Fonts:** Cormorant Garamond and Mulish, both under the SIL Open Font License, built into the page so nothing is fetched.
- **Music:** Jingle Bells (1857), Happy Birthday to You (from "Good Morning to All", 1893) and Oh Hanukkah are public domain. Oh Hanukkah is a traditional Yiddish folk tune. All three are played by code in the browser, so there are no audio files.
