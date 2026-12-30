# Owner mode: switched off on 23 December 2026

Owner mode held four things: sending free with the owner code, the affiliate dashboard (who is owed what, mark a
payout as paid, the payments report with bank details), the sales and storage reports, and the trailer studio.

It has been switched off, not deleted. All of its code and tests are still in the project.

## What is off now

- The site: nothing opens the code box (five taps on the name did), and a code saved on a phone from before is ignored.
  One line in `source/index.html`: `var OWNER_ON = navigator.webdriver === true;`
- The server: every owner request is refused, free owner sending included, and the trailer studio stays locked.
  One line in `src/index.js`, at the top of `ownerMatches`: `if (env.OWNER_MODE !== 'on') return false;`

## To bring it all back

1. In `wrangler.toml`, under `[vars]`, add: `OWNER_MODE = "on"`
2. Make a new owner code (the old one was pasted in a chat and must not be reused): `npm run keys -- --owner`,
   then `npx wrangler secret put OWNER_CODE`.
3. Ask Claude to "switch owner mode back on in the page" (it changes `OWNER_ON` to `true`), or send this file.
4. Deploy.

## To bring back only the affiliate dashboard

Send this file and say: "Re-add the affiliate dashboard as its own locked admin page, without free sending."
The server parts to reuse are in `src/affiliates.js` (`overview`, `markPaid`, `report`, `ownerOpen`, `deleteMessage`)
and the routes under `owner/` in `src/index.js`. The page parts are `ownerDash`, `ownerStore` and `ownerSheet` in
`source/index.html`. The tests are in `tests/e2e.mjs` (search for "owner").

## Until then

Affiliates still earn and are still recorded. To see what is owed, query the database directly:
`npx wrangler d1 execute always-yours --remote --command "select * from affiliates"`
