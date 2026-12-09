-- A keepsake on the monthly plan can be changed after sending. cid is the keepsake's own id (the one its files use);
-- nothing here says who it is for or what it holds.
CREATE TABLE subs (
  cid TEXT PRIMARY KEY,
  sub TEXT NOT NULL,
  status TEXT NOT NULL,
  updated INTEGER NOT NULL
);
-- A short link remembers which keepsake it belongs to, and counts its versions so a kept copy can tell when to refresh.
ALTER TABLE shorts ADD COLUMN card TEXT NOT NULL DEFAULT '';
ALTER TABLE shorts ADD COLUMN ver INTEGER NOT NULL DEFAULT 1;
