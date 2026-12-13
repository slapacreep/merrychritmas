-- Signing in again with an email link. The plan remembers a fingerprint of the buyer's email (never the address itself),
-- and each link is kept only as a fingerprint too, for fifteen minutes, good once, for the browser that asked.
ALTER TABLE plans ADD COLUMN eh TEXT NOT NULL DEFAULT '';
CREATE INDEX plans_eh ON plans (eh);
CREATE TABLE signins (th TEXT PRIMARY KEY, pid TEXT NOT NULL, bh TEXT NOT NULL, exp INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0, made INTEGER NOT NULL);
CREATE INDEX signins_pid ON signins (pid, made);
