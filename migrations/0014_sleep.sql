-- Sleep (v2 #8): a new kind of entry, timed like nursing or an activity.
-- SQLite can't change a CHECK, so the events table is rebuilt with 'sleep'
-- allowed and two new columns: whether it was a nap or night sleep (set from
-- the start time and the night hours in Settings, and changeable), and where
-- they slept. Every column and row is carried over as it is.

CREATE TABLE events_new (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id        TEXT NOT NULL UNIQUE,
  kind             TEXT NOT NULL CHECK (kind IN ('bottle', 'pump', 'nurse', 'diaper', 'activity', 'sleep')),
  started_at       TEXT NOT NULL,
  ended_at         TEXT,
  tz_offset        INTEGER NOT NULL DEFAULT 0,
  caregiver_id     INTEGER REFERENCES caregivers(id),
  device_id        INTEGER,
  note             TEXT,
  -- bottle
  amount_ml        REAL,
  amount_unit      TEXT CHECK (amount_unit IN ('oz', 'ml')),
  stash_cid        TEXT,
  from_stash       INTEGER NOT NULL DEFAULT 0,
  -- pump
  left_ml          REAL,
  right_ml         REAL,
  total_ml         REAL,
  pump_unit        TEXT CHECK (pump_unit IN ('oz', 'ml')),
  -- nurse
  left_s           INTEGER,
  right_s          INTEGER,
  last_side        TEXT CHECK (last_side IN ('left', 'right')),
  start_side       TEXT CHECK (start_side IN ('left', 'right')),
  -- diaper
  wet              INTEGER,
  dirty            INTEGER,
  colour           TEXT,
  consistency      TEXT,
  rash             INTEGER,
  -- activity
  activity         TEXT,
  -- sleep
  sleep_type       TEXT CHECK (sleep_type IN ('nap', 'night')),
  sleep_where      TEXT,
  -- live timer (nurse, pump, activity, sleep)
  running          INTEGER NOT NULL DEFAULT 0,
  timer_side       TEXT CHECK (timer_side IN ('left', 'right')),
  timer_segment_at TEXT,
  deleted          INTEGER NOT NULL DEFAULT 0,
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at       TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT INTO events_new (
  id, client_id, kind, started_at, ended_at, tz_offset, caregiver_id, device_id, note,
  amount_ml, amount_unit, stash_cid, from_stash, left_ml, right_ml, total_ml, pump_unit,
  left_s, right_s, last_side, start_side, wet, dirty, colour, consistency, rash, activity,
  running, timer_side, timer_segment_at, deleted, created_at, updated_at
)
SELECT
  id, client_id, kind, started_at, ended_at, tz_offset, caregiver_id, device_id, note,
  amount_ml, amount_unit, stash_cid, from_stash, left_ml, right_ml, total_ml, pump_unit,
  left_s, right_s, last_side, start_side, wet, dirty, colour, consistency, rash, activity,
  running, timer_side, timer_segment_at, deleted, created_at, updated_at
FROM events;

DROP TABLE events;
ALTER TABLE events_new RENAME TO events;
CREATE INDEX events_started ON events (started_at);
CREATE INDEX events_running ON events (running) WHERE running = 1;

-- Night sleep is 7 PM to 7 AM unless changed in Settings.
INSERT OR IGNORE INTO settings (key, value) VALUES ('night_start', '19'), ('night_end', '7');
