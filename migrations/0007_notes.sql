-- One update from the host per invitation, locked in the host's browser; this server cannot read it.
CREATE TABLE notes (
  fp TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  updated INTEGER NOT NULL
);
