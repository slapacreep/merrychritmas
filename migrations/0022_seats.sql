-- Places taken on an invitation that has a set number of them. Only that a slot is coming: the name and the reply stay locked.
CREATE TABLE rsvp_seats (
  fp TEXT NOT NULL,
  gid TEXT NOT NULL,
  PRIMARY KEY (fp, gid)
);
