-- What people buy, counted without counting people: no name, no address, no card, no network address.
-- Only the kind of sale, the occasion, the plan size, the money, the country and region, and the time.
-- "sid" stops one payment being counted twice.
CREATE TABLE IF NOT EXISTS stats (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER NOT NULL,
  kind TEXT NOT NULL,
  occ TEXT NOT NULL DEFAULT '',
  tier TEXT NOT NULL DEFAULT '',
  seg TEXT NOT NULL DEFAULT 'p',
  amount INTEGER NOT NULL DEFAULT 0,
  cc TEXT NOT NULL DEFAULT '',
  rg TEXT NOT NULL DEFAULT '',
  sid TEXT UNIQUE
);
CREATE INDEX IF NOT EXISTS stats_ts ON stats (ts);
