-- Phase 2: the log. One row per thing that happened (a bottle, a pumping
-- session, a nursing feed, a diaper, an activity), plus the milk stash.
--
-- Every row is named by a client_id made on the phone, so a log saved offline
-- and sent twice is still one row, and edits made offline find their row.
-- Times are ISO-8601 UTC; tz_offset is the phone's offset (minutes east of
-- UTC) when logged, so the day view stays right after travel.
-- Amounts are metric at full precision with the unit typed kept alongside.
-- Totals (oz today, diapers today, next side) are computed, never stored.

CREATE TABLE events (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id        TEXT NOT NULL UNIQUE,
  kind             TEXT NOT NULL CHECK (kind IN ('bottle', 'pump', 'nurse', 'diaper', 'activity')),
  started_at       TEXT NOT NULL,
  ended_at         TEXT,
  tz_offset        INTEGER NOT NULL DEFAULT 0,
  caregiver_id     INTEGER REFERENCES caregivers(id),
  device_id        INTEGER,
  note             TEXT,
  -- bottle (breast milk in v1)
  amount_ml        REAL,
  amount_unit      TEXT CHECK (amount_unit IN ('oz', 'ml')),
  stash_cid        TEXT,                -- the stash bag it came from, if any
  -- pump
  left_ml          REAL,
  right_ml         REAL,
  pump_unit        TEXT CHECK (pump_unit IN ('oz', 'ml')),
  -- nurse (seconds per side; last_side decides which side is next)
  left_s           INTEGER,
  right_s          INTEGER,
  last_side        TEXT CHECK (last_side IN ('left', 'right')),
  -- diaper
  wet              INTEGER,
  dirty            INTEGER,
  colour           TEXT,
  consistency      TEXT,
  rash             INTEGER,
  -- activity
  activity         TEXT,
  -- live timer (nurse, pump, activity): running until stopped. A nursing
  -- timer's current side and when that side's stretch began (NULL = paused).
  running          INTEGER NOT NULL DEFAULT 0,
  timer_side       TEXT CHECK (timer_side IN ('left', 'right')),
  timer_segment_at TEXT,
  deleted          INTEGER NOT NULL DEFAULT 0,   -- soft delete, so Undo can bring it back
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at       TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX events_started ON events (started_at);
CREATE INDEX events_running ON events (running) WHERE running = 1;

-- Milk stash: bags in the fridge or freezer, oldest used first. A bottle can
-- come from a bag (events.stash_cid), which marks the bag used.
CREATE TABLE stash (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id   TEXT NOT NULL UNIQUE,
  pump_cid    TEXT,                     -- the pumping session it came from, if any
  pumped_at   TEXT NOT NULL,
  amount_ml   REAL NOT NULL,
  amount_unit TEXT CHECK (amount_unit IN ('oz', 'ml')),
  place       TEXT NOT NULL CHECK (place IN ('fridge', 'freezer')),
  used_at     TEXT,
  used_by_cid TEXT,                     -- the bottle that used it
  note        TEXT,
  deleted     INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX stash_open ON stash (used_at, deleted);

-- Nursing stays tucked away until nursing starts.
INSERT INTO settings (key, value) VALUES ('show_nursing', '0');
