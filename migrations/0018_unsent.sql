-- Cards and invitations their sender has taken back. Only the fingerprint is kept: nothing about who or what.
CREATE TABLE IF NOT EXISTS unsent (
  fp TEXT PRIMARY KEY,
  at INTEGER NOT NULL
);
