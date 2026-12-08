-- Reply reminders: a guest who asks to be reminded leaves their phone's push address here, for one invitation.
-- Nothing of the invitation itself is kept: fp is the same fingerprint the replies use, gid the guest's own code.
-- A row is removed when the guest replies, when the event has passed, or when the phone no longer accepts it.
CREATE TABLE IF NOT EXISTS push_subs (
  fp TEXT NOT NULL,
  gid TEXT NOT NULL,
  endpoint TEXT NOT NULL,
  every_h INTEGER NOT NULL,
  until INTEGER NOT NULL,
  next_at INTEGER NOT NULL,
  sent INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (fp, gid)
);
CREATE INDEX IF NOT EXISTS push_subs_due ON push_subs (next_at);
