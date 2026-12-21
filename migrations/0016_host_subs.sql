-- Told when a guest replies: the host's phone leaves its push address here, for one invitation.
-- fp is the same fingerprint the replies use. Nothing of the invitation itself is kept, and the push is sent empty:
-- the host's phone puts the notice together itself. The row goes when the phone no longer accepts pushes.
CREATE TABLE IF NOT EXISTS host_subs (
  fp TEXT PRIMARY KEY,
  endpoint TEXT NOT NULL,
  updated INTEGER NOT NULL
);
