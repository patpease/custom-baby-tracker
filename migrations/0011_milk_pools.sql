-- The milk stash as pools: Chilling → Chilled (the pitcher),
-- Frozen → Thawing → Chilled. What's in each pool is worked out from these
-- rows and the bottles (shared/stash.ts); nothing is stored as a total.
ALTER TABLE stash ADD COLUMN kind TEXT NOT NULL DEFAULT 'milk' CHECK (kind IN ('milk', 'toss'));
ALTER TABLE stash ADD COLUMN from_pool INTEGER NOT NULL DEFAULT 0;   -- a freezer bag poured from the Chilled pool
ALTER TABLE stash ADD COLUMN poured_at TEXT;
ALTER TABLE stash ADD COLUMN thaw_started_at TEXT;
ALTER TABLE stash ADD COLUMN thawed_at TEXT;
-- Bottles poured from the fridge pool (instead of one bag per bottle).
ALTER TABLE events ADD COLUMN from_stash INTEGER NOT NULL DEFAULT 0;
INSERT INTO changes (area) VALUES ('stash'), ('log');
