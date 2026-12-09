-- The yearly plan: one subscription, kept on the sender's own phone, good for a number of sends each year.
CREATE TABLE plans (pid TEXT PRIMARY KEY, sub TEXT NOT NULL, status TEXT NOT NULL, start INTEGER NOT NULL, sends INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL);
ALTER TABLE subs ADD COLUMN pid TEXT NOT NULL DEFAULT '';
CREATE INDEX subs_sub ON subs (sub);
