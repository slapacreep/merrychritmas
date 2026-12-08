-- Free keepsakes: a count per sender per day, so the free tier cannot be drained by one machine.
-- "who" is a one-way scramble of the network address, never the address itself.
CREATE TABLE IF NOT EXISTS free_uses (
  day TEXT NOT NULL,
  who TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, who)
);
