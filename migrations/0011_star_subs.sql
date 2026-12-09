-- "A new star": a phone that asked to be told leaves its push address beside the keepsake's short link.
-- who = 'r' is whoever received it (told on the days stars arrive, and when the sender changes it);
-- who = 's' is the sender (reminded a week before the day comes round). Only dates are kept, never words.
CREATE TABLE IF NOT EXISTS star_subs (
  sid TEXT NOT NULL,
  endpoint TEXT NOT NULL,
  who TEXT NOT NULL DEFAULT 'r',
  times TEXT NOT NULL DEFAULT '[]',
  next_at INTEGER NOT NULL,
  PRIMARY KEY (sid, endpoint)
);
CREATE INDEX IF NOT EXISTS star_subs_due ON star_subs (next_at);
