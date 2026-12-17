-- a bottle is breast milk (0, every bottle so far) or formula (1).
-- Formula never comes from the stash, and isn't stocked; it counts toward Fed.
ALTER TABLE events ADD COLUMN formula INTEGER NOT NULL DEFAULT 0;
