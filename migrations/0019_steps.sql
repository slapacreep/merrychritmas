-- Check-ins on a shared itinerary or to-do list: one row per person per list. As with replies, the server keeps only
-- locked text (the person's name, an optional small photo, and which steps they have ticked off), readable only with
-- the list's own link. fp is the list's fingerprint; gid is one person's slot.
CREATE TABLE IF NOT EXISTS steps (
  fp TEXT NOT NULL,
  gid TEXT NOT NULL,
  data TEXT NOT NULL,
  updated INTEGER NOT NULL,
  PRIMARY KEY (fp, gid)
);
