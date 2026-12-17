-- One row per name per browser, holding its best Endless run.
CREATE TABLE scores (
  id INTEGER PRIMARY KEY,
  player TEXT NOT NULL,        -- random id made up by the browser; never sent back out
  key TEXT NOT NULL,           -- the name, lower case
  name TEXT NOT NULL,
  round INTEGER NOT NULL,
  score INTEGER NOT NULL,
  run TEXT NOT NULL UNIQUE,    -- a run can only be posted once
  at INTEGER NOT NULL,
  UNIQUE (player, key)
);
CREATE INDEX scores_rank ON scores (round DESC, score DESC, id);
