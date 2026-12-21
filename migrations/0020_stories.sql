-- My stories: each sender's own list of timelines, kept online so it is never lost. The list is locked in the sender's
-- browser before it is sent, so this server holds only locked text it cannot read.
CREATE TABLE stories (owner TEXT PRIMARY KEY, data TEXT NOT NULL, updated INTEGER NOT NULL);
