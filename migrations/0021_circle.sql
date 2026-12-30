-- Circles: a private group whose members see what each other has completed. Each update is locked in the member's
-- browser before it is sent, so this server holds only locked text it cannot read. cid is a hash of the circle's
-- token (itself made from a secret that lives only in the invite link), so a row cannot be traced to its circle's secret.
CREATE TABLE circle_posts (id INTEGER PRIMARY KEY AUTOINCREMENT, cid TEXT NOT NULL, data TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX circle_posts_cid ON circle_posts (cid, id);
CREATE INDEX circle_posts_at ON circle_posts (at);
