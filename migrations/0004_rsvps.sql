-- Replies to invitations. The server keeps only locked text: who replied and what they said can be read
-- only with the invitation's own link. fp is the invitation's fingerprint; gid is one guest's slot.
CREATE TABLE rsvps (
  fp TEXT NOT NULL,
  gid TEXT NOT NULL,
  data TEXT NOT NULL,
  updated INTEGER NOT NULL,
  PRIMARY KEY (fp, gid)
);
