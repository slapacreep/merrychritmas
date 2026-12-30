-- Workplaces: a company pays for a number of seats and shares a schedule, tasks and notices with its people.
-- Names, the company's brand and everything written are locked in the browser with a key that never comes here; this
-- server keeps who may read and write, how many seats are paid for, and locked text it cannot open.
CREATE TABLE teams (
  tid TEXT PRIMARY KEY,
  seats INTEGER NOT NULL,
  sub TEXT NOT NULL,
  status TEXT NOT NULL,
  ends INTEGER NOT NULL DEFAULT 0,
  brand TEXT NOT NULL DEFAULT '',
  ch TEXT NOT NULL DEFAULT '',
  made INTEGER NOT NULL,
  updated INTEGER NOT NULL
);
CREATE INDEX teams_sub ON teams (sub);
CREATE TABLE team_members (
  tid TEXT NOT NULL,
  mid TEXT NOT NULL,
  role TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  joined INTEGER NOT NULL,
  seen INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (tid, mid)
);
CREATE TABLE team_items (
  tid TEXT NOT NULL,
  id TEXT NOT NULL,
  kind TEXT NOT NULL,
  mid TEXT NOT NULL,
  data TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (tid, id)
);
CREATE INDEX team_items_at ON team_items (at);
