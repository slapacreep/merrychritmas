-- Plans are weekly (w) or quarterly (q); older plans, paid monthly with a yearly count of sends, keep ''.
-- ends: when a plan cancelled to the end of what is paid will stop (0 = it carries on).
ALTER TABLE plans ADD COLUMN term TEXT NOT NULL DEFAULT '';
ALTER TABLE plans ADD COLUMN ends INTEGER NOT NULL DEFAULT 0;
