-- A plan can be bigger than the standard one: the number of sends a year it was bought with (0 = the standard number).
ALTER TABLE plans ADD COLUMN cap INTEGER NOT NULL DEFAULT 0;
