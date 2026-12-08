-- Sessions now say how they began: 'login' (the affiliate signed in, lasts a year) or 'owner'
-- (a dashboard or log-in link the owner made, which lasts 7 days, so a forwarded link soon stops working).
ALTER TABLE sessions ADD COLUMN kind TEXT NOT NULL DEFAULT 'login';
