-- Short links. data is the long link's own text, locked in the maker's browser; this server cannot read it.
CREATE TABLE shorts (
  id TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  occ TEXT NOT NULL,
  shade TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  created INTEGER NOT NULL
);
