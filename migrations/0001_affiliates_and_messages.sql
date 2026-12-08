-- The only things this site keeps in a database: affiliates and their sales, payouts made by hand,
-- visit counts per affiliate link (no personal data), and contact messages people chose to send.
-- Cards are never stored here.
CREATE TABLE IF NOT EXISTS affiliates (
  code TEXT PRIMARY KEY,            -- the short code in their link, e.g. k7m2qa
  key_hash TEXT NOT NULL UNIQUE,    -- SHA-256 of their private dashboard key (the key itself is never stored)
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sales (
  session_id TEXT PRIMARY KEY,      -- the Stripe Checkout session: a sale can only ever count once
  code TEXT NOT NULL,
  amount INTEGER NOT NULL,          -- what the customer paid, in pence
  currency TEXT NOT NULL,
  share INTEGER NOT NULL,           -- the affiliate's share of it, in pence
  created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sales_by_code ON sales (code);
CREATE TABLE IF NOT EXISTS payouts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL,
  amount INTEGER NOT NULL,          -- in pence
  note TEXT,
  created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS payouts_by_code ON payouts (code);
CREATE TABLE IF NOT EXISTS visits (
  code TEXT NOT NULL,
  day TEXT NOT NULL,                -- YYYY-MM-DD
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (code, day)
);
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,               -- 'contact' or 'idea'
  name TEXT,
  email TEXT,
  body TEXT NOT NULL,
  created INTEGER NOT NULL
);
