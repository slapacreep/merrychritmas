-- Who paid for each card that is not on a plan, so storage can be counted per customer.
-- ref is Stripe's own id for the payment (cs_...), which the owner can look up in Stripe; no name or email is kept.
-- Cards on a plan are already tied to their plan in subs.
CREATE TABLE IF NOT EXISTS card_owner (
  cid TEXT PRIMARY KEY,
  ref TEXT NOT NULL,
  created INTEGER NOT NULL
);
