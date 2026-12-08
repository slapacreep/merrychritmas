-- Affiliates can log in with their email and a password, and add the bank account their earnings are paid to.
-- The password is kept only as a slow, salted hash (PBKDF2). Bank details are locked (AES-GCM) with the
-- BANK_KEY secret before they are stored, so the database on its own never holds them readably.
ALTER TABLE affiliates ADD COLUMN pass_hash TEXT;
ALTER TABLE affiliates ADD COLUMN pass_salt TEXT;
ALTER TABLE affiliates ADD COLUMN bank TEXT;
ALTER TABLE affiliates ADD COLUMN bank_updated INTEGER;
ALTER TABLE affiliates ADD COLUMN fails INTEGER NOT NULL DEFAULT 0;
ALTER TABLE affiliates ADD COLUMN locked_until INTEGER NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX IF NOT EXISTS affiliates_by_email ON affiliates (email);
-- One row per signed-in device. Only a hash of each session key is kept.
CREATE TABLE IF NOT EXISTS sessions (
  key_hash TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_by_code ON sessions (code);
